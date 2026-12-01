import { getDatabase } from "./db";
import type { ArtistLineupDoc } from "./responseBuilder";
import {
  imagiNationSchedule as EMPTY_IMAGI_SCHEDULE,
  type ImagiDayNumber,
  type ImagiNationScheduleDay,
  type ImagiNationScheduleEntry,
} from "../data/imagiNationSchedule";

export const ARTIST_LINEUP_COLLECTION = "artist_lineup";

const DATE_LABELS: Record<ImagiDayNumber, string> = {
  1: "Dec 1",
  2: "Dec 2",
  3: "Dec 3",
  4: "Dec 4",
  5: "Dec 5",
  6: "Dec 6",
  7: "Dec 7",
  8: "Dec 8",
  9: "Dec 9",
  10: "Dec 10",
};

function isImagiDay(value: number | null | undefined): value is ImagiDayNumber {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 10
  );
}

function isImagiNationBrand(doc: ArtistLineupDoc): boolean {
  const brand = String(doc.brand || "").toLowerCase();
  const event = String(doc.event || "").toLowerCase();
  const stage = String(doc.stage || "").toLowerCase();
  const venue = String(doc.venue || "").toLowerCase();
  const slug = String(doc.slug || "").toLowerCase();
  return (
    /imagi\.?\s*nation/.test(brand) ||
    /imagi\.?\s*nation/.test(slug) ||
    (/imagi\.?\s*land/.test(venue) && /edm/.test(stage)) ||
    (/imagi\.?\s*nation/.test(event) && /edm/.test(stage))
  );
}

function isScheduleListable(doc: ArtistLineupDoc): boolean {
  if (doc.includeInLineupSchedule === false) return false;
  if (
    doc.recordType === "overview" ||
    doc.recordType === "daytime_schedule_overview" ||
    doc.recordType === "artist_profile" ||
    doc.recordType === "venue_booking"
  ) {
    return false;
  }
  return isImagiDay(doc.dayNumber);
}

function artistDisplayName(doc: ArtistLineupDoc): string {
  return (
    doc.billingAsOnPoster ||
    doc.artistName ||
    doc.name ||
    doc.title ||
    "Featured artist"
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

function toEntry(doc: ArtistLineupDoc): ImagiNationScheduleEntry {
  const name = artistDisplayName(doc);
  const recordType = String(doc.recordType || "");
  const isDaytime = recordType === "daytime_activity";
  const isStageOpen = recordType === "stage_hours";

  return {
    id: doc.slug || `${doc.dayNumber}-${name}`,
    title: name,
    timeLabel: doc.time || undefined,
    stageOrZone: doc.stage || undefined,
    venue: doc.venue || undefined,
    artistOrSpeaker:
      isDaytime || isStageOpen
        ? undefined
        : doc.artistName || doc.billingAsOnPoster || undefined,
    description: isDaytime
      ? "Daytime at imagi.LAND"
      : isStageOpen
        ? "imagi.NATION EDM Stage"
        : doc.title && doc.title !== name
          ? doc.title
          : undefined,
    dateLabel: doc.dateAsOnPoster || doc.date || undefined,
  };
}

function emptySchedule(): ImagiNationScheduleDay[] {
  return EMPTY_IMAGI_SCHEDULE.map((day) => ({
    day: day.day,
    dateLabel: day.dateLabel,
    entries: [],
  }));
}

/**
 * Load Day 1–10 imagi.NATION EDM Stage performances from Mongo `artist_lineup`.
 * Returns empty day buckets when Mongo is unavailable — never fabricates artists.
 */
export async function getImagiNationScheduleFromArtistLineup(): Promise<
  ImagiNationScheduleDay[]
> {
  try {
    const db = await getDatabase();
    const docs = (await db
      .collection(ARTIST_LINEUP_COLLECTION)
      .find({
        status: { $nin: ["archived"] },
        brand: { $regex: /imagi\.?\s*NATION/i },
      })
      .sort({ dayNumber: 1, artistName: 1, name: 1 })
      .toArray()) as ArtistLineupDoc[];

    const byDay = new Map<ImagiDayNumber, ImagiNationScheduleDay>();
    for (const day of emptySchedule()) {
      byDay.set(day.day, { ...day, entries: [] });
    }

    for (const doc of docs) {
      if (!isImagiNationBrand(doc) || !isScheduleListable(doc)) continue;
      const day = doc.dayNumber as ImagiDayNumber;
      const bucket = byDay.get(day);
      if (!bucket) continue;
      if (!bucket.dateLabel || bucket.dateLabel === DATE_LABELS[day]) {
        // Prefer short Dec N labels for the selector; keep poster date on entries.
        bucket.dateLabel = DATE_LABELS[day];
      }
      bucket.entries.push(toEntry(doc));
    }

    for (const day of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as ImagiDayNumber[]) {
      const bucket = byDay.get(day);
      if (!bucket) continue;
      bucket.entries.sort(
        (a, b) => sortKeyForTime(a.timeLabel) - sortKeyForTime(b.timeLabel)
      );
    }

    return ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as ImagiDayNumber[]).map(
      (day) => byDay.get(day) ?? { day, dateLabel: DATE_LABELS[day], entries: [] }
    );
  } catch {
    return emptySchedule();
  }
}
