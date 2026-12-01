"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  getImagiNationDay,
  imagiNationSchedule as EMPTY_IMAGI_SCHEDULE,
  type ImagiDayNumber,
  type ImagiNationScheduleDay,
  type ImagiNationScheduleEntry,
} from "../../data/imagiNationSchedule";
import { FESTIVAL_TIME_ZONE } from "../../data/festivalSchedule";
import { IconChevronDown } from "../icons";

function formatOptionalTime(iso?: string): string | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return null;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: FESTIVAL_TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(time);
}

function entryTimeLabel(entry: ImagiNationScheduleEntry): string | null {
  if (entry.timeLabel?.trim()) return entry.timeLabel.trim();
  const startLabel = formatOptionalTime(entry.start);
  const endLabel = formatOptionalTime(entry.end);
  if (startLabel && endLabel) return `${startLabel} – ${endLabel}`;
  return startLabel ?? endLabel;
}

function sortEntries(
  entries: ImagiNationScheduleEntry[]
): ImagiNationScheduleEntry[] {
  return [...entries].sort((a, b) => {
    const aStart = a.start ? Date.parse(a.start) : Number.POSITIVE_INFINITY;
    const bStart = b.start ? Date.parse(b.start) : Number.POSITIVE_INFINITY;
    if (
      aStart !== bStart &&
      !Number.isNaN(aStart) &&
      !Number.isNaN(bStart)
    ) {
      return aStart - bStart;
    }
    return a.title.localeCompare(b.title, "en");
  });
}

function dayOptionLabel(day: ImagiDayNumber, dateLabel: string): string {
  return `Day ${day} · ${dateLabel}`;
}

const HOVER_CLOSE_DELAY_MS = 160;

type ImagiScheduleSelectorProps = {
  schedule?: ImagiNationScheduleDay[];
};

export default function ImagiScheduleSelector({
  schedule,
}: ImagiScheduleSelectorProps) {
  const days = schedule?.length ? schedule : EMPTY_IMAGI_SCHEDULE;
  const [day, setDay] = useState<ImagiDayNumber>(1);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoverCapable, setHoverCapable] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const closeTimerRef = useRef<number | null>(null);
  const listboxId = useId();

  const selected = getImagiNationDay(days, day);
  const entries = useMemo(
    () => sortEntries(selected.entries),
    [selected.entries]
  );
  const selectionLabel = dayOptionLabel(selected.day, selected.dateLabel);

  useEffect(() => {
    const media = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setHoverCapable(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current != null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (event.target instanceof Node && !root.contains(event.target)) {
        setOpen(false);
      }
    };

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function clearCloseTimer() {
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function openMenu() {
    clearCloseTimer();
    const index = days.findIndex((item) => item.day === day);
    setActiveIndex(index >= 0 ? index : 0);
    setOpen(true);
  }

  function scheduleClose() {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      closeTimerRef.current = null;
    }, HOVER_CLOSE_DELAY_MS);
  }

  function selectDay(nextDay: ImagiDayNumber) {
    setDay(nextDay);
    setOpen(false);
    clearCloseTimer();
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) openMenu();
      else {
        const option = optionRefs.current[activeIndex];
        option?.focus();
      }
    }
  }

  function onListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, days.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(days.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const next = days[activeIndex];
      if (next) selectDay(next.day);
    }
  }

  useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.focus();
  }, [activeIndex, open]);

  return (
    <section
      className="pt-5 sm:pt-6"
      aria-label="imagi.NATION day schedule"
    >
      <div
        ref={rootRef}
        className="relative"
        onMouseEnter={() => {
          if (!hoverCapable) return;
          openMenu();
        }}
        onMouseLeave={() => {
          if (!hoverCapable) return;
          scheduleClose();
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          onClick={() => {
            if (open) {
              setOpen(false);
              return;
            }
            openMenu();
          }}
          onKeyDown={onTriggerKeyDown}
          className="flex w-full items-center justify-between rounded-xl border border-neutral-800 bg-[#111111] px-4 py-3 text-white transition hover:border-neutral-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40"
        >
          <span className="min-w-0 text-left">
            <span className="block text-[10px] uppercase tracking-[0.2em] text-neutral-400">
              Schedule
            </span>
            <span className="mt-1 block text-sm font-medium text-white">
              {selectionLabel}
            </span>
          </span>
          <IconChevronDown
            className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-200 ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {open ? (
          <div
            id={listboxId}
            role="listbox"
            aria-label="Select imagi.NATION day"
            tabIndex={-1}
            onKeyDown={onListKeyDown}
            className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-30 overflow-hidden rounded-xl border border-neutral-800 bg-[#111111] shadow-2xl divide-y divide-neutral-900"
          >
            {days.map((item, index) => {
              const active = item.day === day;
              const focused = index === activeIndex;
              const label = dayOptionLabel(item.day, item.dateLabel);
              return (
                <button
                  key={item.day}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  role="option"
                  aria-selected={active}
                  tabIndex={focused ? 0 : -1}
                  onClick={() => selectDay(item.day)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`flex w-full items-center px-4 py-3 text-left text-sm transition ${
                    active
                      ? "bg-white font-medium text-black"
                      : focused
                        ? "bg-neutral-900 text-white"
                        : "text-neutral-300"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="mt-4 space-y-3" aria-live="polite">
        {entries.length === 0 ? (
          <p className="rounded-xl border border-neutral-800/80 bg-[#111111] p-4 text-sm leading-6 text-neutral-400">
            No verified Imagi.NATION schedule entries recorded for Day{" "}
            {selected.day} yet.
          </p>
        ) : (
          entries.map((entry) => {
            const timeLabel = entryTimeLabel(entry);
            const place = [entry.stageOrZone, entry.venue]
              .filter(Boolean)
              .join(" · ");

            return (
              <article
                key={entry.id}
                className="rounded-xl border border-neutral-800/80 bg-[#111111] p-4"
              >
                {timeLabel ? (
                  <p className="text-[10px] uppercase tracking-[0.18em] text-neutral-400">
                    {timeLabel}
                  </p>
                ) : null}
                <h3 className="mt-1 text-sm font-medium text-white sm:text-base">
                  {entry.title}
                </h3>
                {place ? (
                  <p className="mt-1.5 text-xs text-neutral-400">{place}</p>
                ) : null}
                {entry.artistOrSpeaker &&
                entry.artistOrSpeaker !== entry.title ? (
                  <p className="mt-1 text-xs text-neutral-300">
                    {entry.artistOrSpeaker}
                  </p>
                ) : null}
                {entry.description ? (
                  <p className="mt-2 text-sm leading-6 text-neutral-400">
                    {entry.description}
                  </p>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
