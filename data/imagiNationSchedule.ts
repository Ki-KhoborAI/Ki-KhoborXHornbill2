/**
 * Day 1–10 imagi.NATION schedule types + empty fallback buckets.
 *
 * Live rows are loaded from Mongo `artist_lineup` via
 * `lib/imagiNationSchedule.ts`. Do not invent artists or timings here.
 */

export type ImagiDayNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type ImagiNationScheduleEntry = {
  id: string;
  /** Session / billing title shown on the card. */
  title: string;
  /** ISO-8601 with +05:30 when available. */
  start?: string;
  end?: string;
  /** Poster / sheet time text (e.g. "09 PM ONWARDS") when no ISO start exists. */
  timeLabel?: string;
  stageOrZone?: string;
  venue?: string;
  artistOrSpeaker?: string;
  description?: string;
  dateLabel?: string;
};

export type ImagiNationScheduleDay = {
  day: ImagiDayNumber;
  /** Short calendar label shown in the Day selector, e.g. "Dec 1". */
  dateLabel: string;
  entries: ImagiNationScheduleEntry[];
};

/** Empty Day 1–10 scaffold used when Mongo is unreachable. */
export const imagiNationSchedule: ImagiNationScheduleDay[] = [
  { day: 1, dateLabel: "Dec 1", entries: [] },
  { day: 2, dateLabel: "Dec 2", entries: [] },
  { day: 3, dateLabel: "Dec 3", entries: [] },
  { day: 4, dateLabel: "Dec 4", entries: [] },
  { day: 5, dateLabel: "Dec 5", entries: [] },
  { day: 6, dateLabel: "Dec 6", entries: [] },
  { day: 7, dateLabel: "Dec 7", entries: [] },
  { day: 8, dateLabel: "Dec 8", entries: [] },
  { day: 9, dateLabel: "Dec 9", entries: [] },
  { day: 10, dateLabel: "Dec 10", entries: [] },
];

export function getImagiNationDay(
  schedule: ImagiNationScheduleDay[],
  day: ImagiDayNumber
): ImagiNationScheduleDay {
  return (
    schedule.find((item) => item.day === day) ??
    schedule[0] ??
    imagiNationSchedule[0]
  );
}
