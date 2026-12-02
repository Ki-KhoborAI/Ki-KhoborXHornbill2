import { getDatabase } from "./db";
import type {
  FestivalDayNumber,
  FestivalScheduleDay,
  FestivalScheduleEvent,
} from "../data/festivalSchedule";

export const HORNBILL_HANDBOOK_COLLECTION = "hornbill_handbook_2026";

export type HandbookScheduleEventDoc = {
  slug?: string;
  recordType?: string;
  category?: string;
  eventCategory?: string;
  day?: number;
  date?: string;
  dateLabel?: string;
  id?: string;
  name?: string;
  venue?: string;
  start?: string;
  end?: string | null;
  timeAsOnSheet?: string | null;
  onwards?: boolean;
  description?: string;
  status?: string;
  source?: string | null;
};

export type HandbookOverviewDoc = {
  slug?: string;
  recordType?: string;
  title?: string;
  name?: string;
  venue?: string;
  dates?: string[];
  timeAsOnSheet?: string | null;
  phases?: Array<{ name?: string; dates?: string; troupes?: string[] }>;
  activities?: string[];
  notes?: string[];
  status?: string;
  source?: string | null;
};

const DAY_WORD_TO_NUM: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
};

/**
 * Parse Hornbill day 1–10 from natural language (Day N / Dec N).
 * Today/tonight/tomorrow live in `festivalRelativeDay.ts` so this module stays
 * free of `new Date()` for Cache Components prerender (home page).
 */
export function parseHandbookDayFromQuery(query: string): FestivalDayNumber | null {
  const lower = query.toLowerCase();
  const dayNum = lower.match(/\bday\s*(\d{1,2})\b/i);
  if (dayNum) {
    const n = Number(dayNum[1]);
    if (n >= 1 && n <= 10) return n as FestivalDayNumber;
  }
  const dayWord = lower.match(
    /\bday\s+(one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/i
  );
  if (dayWord) {
    const n = DAY_WORD_TO_NUM[dayWord[1].toLowerCase()];
    if (n) return n as FestivalDayNumber;
  }
  const dec = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(dec|december)\b/i);
  if (dec) {
    const n = Number(dec[1]);
    if (n >= 1 && n <= 10) return n as FestivalDayNumber;
  }
  const decPrefix = lower.match(/\b(?:dec|december)\s*(\d{1,2})(?:st|nd|rd|th)?\b/i);
  if (decPrefix) {
    const n = Number(decPrefix[1]);
    if (n >= 1 && n <= 10) return n as FestivalDayNumber;
  }
  return null;
}

function formatClock(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = String(iso).match(/T(\d{2}):(\d{2})/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2];
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${min} ${ap}`;
}

export function formatHandbookEventLine(doc: HandbookScheduleEventDoc): string {
  const time =
    doc.timeAsOnSheet ||
    (() => {
      const start = formatClock(doc.start);
      const end = formatClock(doc.end);
      if (start && end) return `${start} – ${end}`;
      if (start && doc.onwards) return `${start} onwards`;
      return start || "Time as per handbook";
    })();
  return `• ${time} — ${doc.name} @ ${doc.venue || "Venue as per handbook"}`;
}

const EMPTY_SCHEDULE: FestivalScheduleDay[] = (
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as FestivalDayNumber[]
).map((day) => ({ day, events: [] }));

function isFestivalDay(value: number): value is FestivalDayNumber {
  return Number.isInteger(value) && value >= 1 && value <= 10;
}

function toScheduleEvent(
  doc: HandbookScheduleEventDoc
): FestivalScheduleEvent | null {
  if (!doc.id || !doc.name || !doc.venue || !doc.start) return null;
  return {
    id: doc.id,
    name: doc.name,
    venue: doc.venue,
    start: doc.start,
    end: doc.end ?? null,
    description: doc.description,
  };
}

/** Build Day 1–10 schedule from verified handbook festival_schedule_event docs. */
export async function getFestivalScheduleFromHandbook(): Promise<
  FestivalScheduleDay[]
> {
  try {
    const db = await getDatabase();
    const docs = (await db
      .collection(HORNBILL_HANDBOOK_COLLECTION)
      .find({
        recordType: "festival_schedule_event",
        status: { $ne: "archived" },
      })
      .sort({ day: 1, start: 1 })
      .toArray()) as HandbookScheduleEventDoc[];

    const byDay = new Map<FestivalDayNumber, FestivalScheduleDay>();
    for (const day of EMPTY_SCHEDULE) {
      byDay.set(day.day, { day: day.day, events: [] });
    }

    for (const doc of docs) {
      if (!doc.day || !isFestivalDay(doc.day)) continue;
      const event = toScheduleEvent(doc);
      if (!event) continue;
      const bucket = byDay.get(doc.day);
      if (!bucket) continue;
      if (doc.dateLabel && !bucket.label) bucket.label = doc.dateLabel;
      bucket.events.push(event);
    }

    return ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as FestivalDayNumber[]).map(
      (day) => byDay.get(day) ?? { day, events: [] }
    );
  } catch {
    return EMPTY_SCHEDULE.map((day) => ({ ...day, events: [] }));
  }
}
