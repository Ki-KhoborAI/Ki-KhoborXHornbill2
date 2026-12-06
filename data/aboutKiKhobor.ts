/**
 * Verified About Ki-Khobor facts shared by `/about` and Ask identity answers.
 * Do not invent founders, dates, or partnership claims beyond this source.
 */

export const ABOUT_KI_KHOBOR = {
  eyebrow: "ABOUT KI-KHOBOR",
  heading: "About Ki-Khobor",
  tagline: "Ask. Know. Do.",
  officialUrl: "https://hornbill.ki-khobor.com",
  partnershipBadge: "Official Information Partner · Hornbill Festival 2026",
  overview: [
    "Ki-Khobor is an AI-powered information and community platform founded by Kohli Rudy Thongru and Mhachen Kithan. Built with the vision of making information more accessible, relevant and useful, the platform connects people with local knowledge, opportunities, events and experiences through technology.",
  ],
  founders: [
    {
      name: "Kohli Rudy Thongru",
      role: "Co-Founder, Ki-Khobor",
    },
    {
      name: "Mhachen Kithan",
      role: "Co-Founder, Ki-Khobor",
    },
  ],
  partnership: [
    "As the Official Information Partner of the Hornbill Festival 2026, Ki-Khobor aims to enhance the visitor experience through an accessible digital information platform. The platform brings together festival schedules, event information, tribal morung details, cultural insights and an AI-powered assistant, enabling visitors to discover and navigate the festival more conveniently.",
  ],
  vision:
    "To bridge the gap between people and information through technology, while promoting local culture, strengthening community connections and making regional knowledge accessible to everyone.",
} as const;

/** Structured Ask answer grounded only in ABOUT_KI_KHOBOR. */
export function formatAboutKiKhoborAnswer(): string {
  const founderLines = ABOUT_KI_KHOBOR.founders
    .map((founder) => `- ${founder.name} (${founder.role})`)
    .join("\n");

  return (
    `${ABOUT_KI_KHOBOR.overview[0]}\n\n` +
    `Founders:\n${founderLines}\n\n` +
    `Ki-Khobor × Hornbill Festival 2026:\n` +
    `${ABOUT_KI_KHOBOR.partnership[0]}\n\n` +
    `Our Vision:\n` +
    `${ABOUT_KI_KHOBOR.vision}\n\n` +
    `- Official website: ${ABOUT_KI_KHOBOR.officialUrl}\n` +
    `- Tagline: ${ABOUT_KI_KHOBOR.tagline}`
  );
}
