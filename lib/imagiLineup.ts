import { getDatabase } from "./db";

export const ARTIST_LINEUP_COLLECTION = "artist_lineup";

export type ImagiDayNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type ImagiScheduleSlot = {
  id: string;
  kind: "daytime" | "stage_open" | "performance";
  time: string;
  title: string;
  subtitle?: string | null;
  stage?: string | null;
};

export type ImagiDaySchedule = {
  day: ImagiDayNumber;
  dateLabel: string;
  slots: ImagiScheduleSlot[];
};

type LineupDoc = {
  _id?: unknown;
  slug?: string;
  recordType?: string;
  includeInLineupSchedule?: boolean;
  name?: string;
  artistName?: string;
  title?: string;
  dayNumber?: number | null;
  dateAsOnPoster?: string | null;
  date?: string | null;
  time?: string | null;
  stage?: string | null;
  brand?: string | null;
  status?: string | null;
};

const DAY_NUMBERS: ImagiDayNumber[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const FALLBACK_DATE_LABEL: Record<ImagiDayNumber, string> = {
  1: "01st DEC 2026",
  2: "02nd DEC 2026",
  3: "03rd DEC 2026",
  4: "04th DEC 2026",
  5: "05th DEC 2026",
  6: "06th DEC 2026",
  7: "07th DEC 2026",
  8: "08th DEC 2026",
  9: "09th DEC 2026",
  10: "10th DEC 2026",
};

function isImagiDay(value: unknown): value is ImagiDayNumber {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 10
  );
}

function displayName(doc: LineupDoc): string {
  return (
    doc.artistName ||
    doc.name ||
    doc.title ||
    doc.slug ||
    "imagi.LAND listing"
  ).trim();
}

function sortKeyForTime(time: string | null | undefined): number {
  const raw = (time || "").toLowerCase();
  const m = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if (!m) return 9999;
  let hour = Number(m[1]);
  const minute = Number(m[2] || 0);
  const ap = m[3];
  if (ap === "pm" && hour < 12) hour += 12;
  if (ap === "am" && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function toSlot(doc: LineupDoc): ImagiScheduleSlot | null {
  const recordType = (doc.recordType || "").toLowerCase();
  const name = displayName(doc);
  const time = (doc.time || "").trim() || "Time TBA";

  if (recordType === "daytime_activity") {
    return {
      id: doc.slug || String(doc._id),
      kind: "daytime",
      time,
      title: name,
      subtitle: "Daytime at imagi.LAND",
      stage: doc.stage || "CHILDREN'S PARK",
    };
  }

  if (recordType === "stage_hours") {
    return {
      id: doc.slug || String(doc._id),
      kind: "stage_open",
      time,
      title: name,
      subtitle: "imagi.NATION EDM Stage",
      stage: doc.stage || "EDM STAGE",
    };
  }

  // Performance / billed artist — skip profiles and bookings.
  if (
    recordType === "artist_profile" ||
    recordType === "venue_booking" ||
    recordType === "daytime_schedule_overview" ||
    recordType === "overview" ||
    doc.includeInLineupSchedule === false
  ) {
    return null;
  }

  // Only treat as a performance when it looks like a day billing.
  if (!isImagiDay(doc.dayNumber)) return null;
  if (/overview|lineup|opens|children/i.test(name)) return null;

  return {
    id: doc.slug || String(doc._id),
    kind: "performance",
    time,
    title: name,
    subtitle: "Billed artist · EDM Stage",
    stage: doc.stage || "EDM STAGE",
  };
}

/**
 * Day 1–10 imagi.LAND schedule: daytime activities + EDM open + billed artist.
 */
export async function getImagiNationDaySchedule(): Promise<ImagiDaySchedule[]> {
  const empty: ImagiDaySchedule[] = DAY_NUMBERS.map((day) => ({
    day,
    dateLabel: FALLBACK_DATE_LABEL[day],
    slots: [],
  }));

  try {
    const db = await getDatabase();
    const docs = (await db
      .collection(ARTIST_LINEUP_COLLECTION)
      .find({
        status: { $nin: ["archived"] },
        $or: [
          { brand: /imagi/i },
          { venue: /imagi/i },
          { slug: /imagi/i },
          { stage: /edm|children/i },
        ],
      })
      .project({
        slug: 1,
        recordType: 1,
        includeInLineupSchedule: 1,
        name: 1,
        artistName: 1,
        title: 1,
        dayNumber: 1,
        dateAsOnPoster: 1,
        date: 1,
        time: 1,
        stage: 1,
        brand: 1,
        status: 1,
      })
      .toArray()) as LineupDoc[];

    const byDay = new Map<ImagiDayNumber, ImagiDaySchedule>();
    for (const day of DAY_NUMBERS) {
      byDay.set(day, {
        day,
        dateLabel: FALLBACK_DATE_LABEL[day],
        slots: [],
      });
    }

    for (const doc of docs) {
      if (!isImagiDay(doc.dayNumber)) continue;
      const slot = toSlot(doc);
      if (!slot) continue;
      const bucket = byDay.get(doc.dayNumber);
      if (!bucket) continue;
      if (doc.dateAsOnPoster) bucket.dateLabel = doc.dateAsOnPoster;
      bucket.slots.push(slot);
    }

    for (const day of DAY_NUMBERS) {
      const bucket = byDay.get(day);
      if (!bucket) continue;
      bucket.slots.sort(
        (a, b) => sortKeyForTime(a.time) - sortKeyForTime(b.time)
      );
    }

    return DAY_NUMBERS.map(
      (day) => byDay.get(day) ?? { day, dateLabel: FALLBACK_DATE_LABEL[day], slots: [] }
    );
  } catch {
    return empty;
  }
}
