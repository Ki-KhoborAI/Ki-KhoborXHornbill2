"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import KiKhoborLogo from "./KiKhoborLogo";

const SPLASH_KEY = "kk_splash_seen";
const HOLD_MS = 950;
const FADE_MS = 250;

type SplashPhase = "boot" | "visible" | "fading" | "done";

function hasSeenSplash(): boolean {
  try {
    return sessionStorage.getItem(SPLASH_KEY) === "1";
  } catch {
    return false;
  }
}

function markSplashSeen(): void {
  try {
    sessionStorage.setItem(SPLASH_KEY, "1");
  } catch {
    // Private mode / blocked storage — still run once this mount.
  }
}

function splashHoldMs(): number {
  try {
    // Optional QA hook: /?kk_splash_hold=1 freezes the intro until the next load.
    if (
      new URLSearchParams(window.location.search).get("kk_splash_hold") === "1"
    ) {
      return 120_000;
    }
  } catch {
    // ignore
  }
  return HOLD_MS;
}

/**
 * One-shot Instagram-style intro overlay for public QR entry routes.
 * Skips /admin and does not replay within the same browser session.
 */
export default function SplashScreen() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<SplashPhase>("boot");
  const [entered, setEntered] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      window.setTimeout(() => setReduceMotion(media.matches), 0);
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (pathname.startsWith("/admin")) {
      const id = window.setTimeout(() => setPhase("done"), 0);
      return () => window.clearTimeout(id);
    }

    // Mark seen only when the intro finishes so React Strict Mode remounts
    // (dev) do not cancel the first-paint splash mid-flight.
    if (hasSeenSplash()) {
      const id = window.setTimeout(() => setPhase("done"), 0);
      return () => window.clearTimeout(id);
    }

    const holdMs = splashHoldMs();
    const startId = window.setTimeout(() => {
      setPhase("visible");
      setEntered(true);
    }, 0);
    const fadeId = window.setTimeout(() => setPhase("fading"), holdMs);
    const doneId = window.setTimeout(() => {
      markSplashSeen();
      setPhase("done");
    }, holdMs + FADE_MS);

    return () => {
      window.clearTimeout(startId);
      window.clearTimeout(fadeId);
      window.clearTimeout(doneId);
    };
  }, [pathname]);

  // Admin routes never show the splash (also covers the brief boot frame).
  if (pathname.startsWith("/admin") || phase === "boot" || phase === "done") {
    return null;
  }

  const fading = phase === "fading";
  const motionClass = reduceMotion
    ? entered
      ? "opacity-100"
      : "opacity-0"
    : entered
      ? "scale-100 opacity-100"
      : "scale-95 opacity-0";

  return (
    <div
      aria-hidden="true"
      data-kk-splash="true"
      className={`fixed inset-0 z-[9999] flex select-none flex-col items-center justify-center bg-black transition-opacity duration-[250ms] ease-out ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div
        className={`flex h-20 w-20 items-center justify-center rounded-full bg-white text-black shadow-2xl transition duration-500 ease-out ${motionClass}`}
      >
        <KiKhoborLogo className="h-10 w-10" />
      </div>

      <div
        className="absolute inset-x-0 flex flex-col items-center px-6 text-center"
        style={{
          bottom: "calc(3rem + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <p className="text-xs tracking-[0.25em] text-neutral-400 uppercase">
          KI-KHOBOR × HORNBILL
        </p>
        <p className="mt-1 text-[10px] tracking-[0.2em] text-neutral-600 uppercase">
          ASK. KNOW. DO.
        </p>
      </div>
    </div>
  );
}
