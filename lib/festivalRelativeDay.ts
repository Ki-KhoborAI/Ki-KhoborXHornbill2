import type { FestivalDayNumber } from "../data/festivalSchedule";

/** Calendar day in Asia/Kolkata as { year, month, day }. */
function kolkataYmd(ref: Date): {
  year: number;
  month: number;
  day: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ref);
  const num = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value || 0);
  return { year: num("year"), month: num("month"), day: num("day") };
}

/**
 * Map today/tomorrow onto Hornbill days 1–10 (1–10 Dec 2026, Asia/Kolkata).
 * Ask-only helper — keep `new Date()` out of modules used by prerendered pages.
 */
export function resolveFestivalRelativeDay(
  query: string,
  refDate: Date
): FestivalDayNumber | null {
  const lower = query.toLowerCase();
  const wantsToday = /\b(today|tonight)\b/i.test(lower);
  const wantsTomorrow = /\btomorrow\b/i.test(lower);
  if (!wantsToday && !wantsTomorrow) return null;

  const { year, month, day } = kolkataYmd(refDate);
  if (year !== 2026 || month !== 12) return null;

  let target = day;
  if (wantsTomorrow) target = day + 1;
  if (target >= 1 && target <= 10) return target as FestivalDayNumber;
  return null;
}
