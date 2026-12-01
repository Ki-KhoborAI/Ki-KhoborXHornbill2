"use client";

import { useMemo, useState } from "react";
import type {
  ImagiDayNumber,
  ImagiDaySchedule,
  ImagiScheduleSlot,
} from "../../lib/imagiLineup";

const DAYS: ImagiDayNumber[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function kindLabel(kind: ImagiScheduleSlot["kind"]): string {
  if (kind === "daytime") return "Daytime";
  if (kind === "stage_open") return "Stage";
  return "Artist";
}

export default function ImagiNationSchedule({
  schedule,
}: {
  schedule: ImagiDaySchedule[];
}) {
  const [day, setDay] = useState<ImagiDayNumber>(1);

  const selected = useMemo(() => {
    return (
      schedule.find((item) => item.day === day) ?? {
        day,
        dateLabel: `Day ${day}`,
        slots: [],
      }
    );
  }, [day, schedule]);

  return (
    <section className="pt-6 sm:pt-8" aria-label="imagi.NATION day schedule">
      <p className="text-[10px] uppercase tracking-[0.2em] text-white/40">
        Daily schedule · 1–10 Dec 2026
      </p>
      <h2 className="mt-2 text-lg font-medium tracking-tight sm:text-xl">
        imagi.LAND by day
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">
        Children&apos;s Park runs 11:00 AM–4:00 PM. The EDM Stage opens at 6:00 PM,
        with the day&apos;s billed artist from 9:00 PM onwards.
      </p>

      <div
        className="mt-5 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Select festival day"
      >
        {DAYS.map((dayNumber) => {
          const active = dayNumber === day;
          return (
            <button
              key={dayNumber}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setDay(dayNumber)}
              className={
                active
                  ? "shrink-0 rounded-full border border-white/25 bg-white px-3.5 py-1.5 text-xs font-medium text-black"
                  : "shrink-0 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs text-white/70 hover:border-white/20 hover:text-white"
              }
            >
              Day {dayNumber}
            </button>
          );
        })}
      </div>

      <div className="mt-5 rounded-2xl border border-white/10 bg-[#151515] p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-base font-medium tracking-tight">
            Day {selected.day}
          </h3>
          <p className="text-xs uppercase tracking-[0.16em] text-white/45">
            {selected.dateLabel}
          </p>
        </div>

        {selected.slots.length === 0 ? (
          <p className="mt-4 text-sm text-white/55">
            Schedule details for this day are not published yet.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {selected.slots.map((slot) => (
              <li
                key={slot.id}
                className="rounded-xl border border-white/8 bg-black/25 px-3.5 py-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-white/40">
                    {kindLabel(slot.kind)}
                  </span>
                  {slot.stage ? (
                    <span className="text-[10px] uppercase tracking-[0.14em] text-white/35">
                      · {slot.stage}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-sm font-medium text-white">
                  {slot.title}
                </p>
                <p className="mt-1 text-xs text-white/55">{slot.time}</p>
                {slot.subtitle ? (
                  <p className="mt-1 text-xs text-white/40">{slot.subtitle}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
