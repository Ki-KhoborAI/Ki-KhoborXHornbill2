import type { Metadata } from "next";
import Link from "next/link";
import { IconArrowLeft, IconArrowUpRight } from "../../components/icons";
import { ABOUT_KI_KHOBOR } from "../../data/aboutKiKhobor";

export const metadata: Metadata = {
  title: "About Ki-Khobor | Hornbill Festival 2026",
  description:
    "Learn about Ki-Khobor, founded by Kohli Rudy Thongru and Mhachen Kithan, Official Information Partner of Hornbill Festival 2026.",
};

export const instant = false;

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-black pb-[calc(64px+env(safe-area-inset-bottom))] text-white">
      <header className="border-b border-neutral-800/80">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-3.5 sm:px-8 sm:py-5">
          <Link href="/" className="text-xs font-semibold tracking-[0.12em]">
            KI-KHOBOR <span className="text-white/50">×</span> HORNBILL
            <span className="mt-1 block text-[9px] font-normal uppercase tracking-[0.2em] text-white/45">
              Ask. Know. Do.
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-white/60 transition hover:text-white"
          >
            <IconArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-8 px-5 py-8 sm:space-y-10 sm:px-8 sm:py-12">
        <section className="rounded-xl border border-neutral-800/80 bg-[#111111] p-5 sm:p-7">
          <p className="text-[10px] uppercase tracking-[0.22em] text-white/40">
            {ABOUT_KI_KHOBOR.eyebrow}
          </p>
          <h1 className="mt-4 text-3xl font-medium tracking-[-0.04em] text-white sm:text-4xl">
            {ABOUT_KI_KHOBOR.heading}
          </h1>
          <span className="mt-4 inline-flex items-center rounded-full border border-neutral-800/80 bg-black/40 px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-neutral-300">
            {ABOUT_KI_KHOBOR.tagline}
          </span>
          <div className="mt-5 space-y-4 text-sm leading-7 text-neutral-300">
            {ABOUT_KI_KHOBOR.overview.map((paragraph) => (
              <p key={paragraph.slice(0, 48)}>{paragraph}</p>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
            Founders
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            {ABOUT_KI_KHOBOR.founders.map((founder) => (
              <article
                key={founder.name}
                className="rounded-xl border border-neutral-800/80 bg-[#111111] p-4"
              >
                <h3 className="text-base font-medium tracking-tight text-white">
                  {founder.name}
                </h3>
                <p className="mt-1.5 text-sm text-neutral-300">{founder.role}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-neutral-800/80 bg-[#111111] p-5 sm:p-7">
          <h2 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
            Ki-Khobor × Hornbill Festival 2026
          </h2>
          <span className="mt-4 inline-flex max-w-full items-center rounded-full border border-neutral-800/80 bg-black/40 px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-neutral-300">
            {ABOUT_KI_KHOBOR.partnershipBadge}
          </span>
          <div className="mt-5 space-y-4 text-sm leading-7 text-neutral-300">
            {ABOUT_KI_KHOBOR.partnership.map((paragraph) => (
              <p key={paragraph.slice(0, 48)}>{paragraph}</p>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-neutral-800/80 bg-[#111111] p-5 sm:p-7">
          <h2 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
            Our Vision
          </h2>
          <p className="mt-4 text-sm leading-7 text-neutral-300">
            {ABOUT_KI_KHOBOR.vision}
          </p>
          <div className="mt-6 border-t border-neutral-800/80 pt-5">
            <p className="text-sm text-neutral-300">
              Official Website:{" "}
              <a
                href={ABOUT_KI_KHOBOR.officialUrl}
                className="break-all text-white underline-offset-4 transition hover:underline"
              >
                {ABOUT_KI_KHOBOR.officialUrl}
              </a>
            </p>
            <p className="mt-2 text-[10px] uppercase tracking-[0.2em] text-white/45">
              {ABOUT_KI_KHOBOR.tagline}
            </p>
          </div>
        </section>

        <div className="pb-2">
          <Link
            href="/ask"
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-800/80 bg-[#111111] px-4 py-3 text-sm text-white transition hover:border-white/30"
          >
            Ask Ki-Khobor
            <IconArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </main>
  );
}
