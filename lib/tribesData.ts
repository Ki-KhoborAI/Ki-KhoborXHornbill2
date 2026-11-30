/**
 * Shared tribe data — single authoritative source for tribe slugs, names,
 * and festival-to-tribe mappings used across the orchestration layer.
 *
 * knowledgeSearch.ts (client-side fallback) maintains its own copy so the
 * offline bundle remains self-contained.
 *
 * Official recognition (Govt. of Nagaland / IPR Basic Facts framing):
 * - 15 Official Naga Tribes
 * - 4 Recognised Non-Naga Indigenous Tribes (Garo, Kachari, Kuki, Mikir)
 * Hornbill cultural programmes commonly feature 18 troupes
 * (15 Naga + Garo, Kachari, Kuki).
 */

/** Official Naga tribes (15). */
export const NAGA_TRIBE_SLUGS: readonly string[] = [
  "angami",
  "ao",
  "chakhesang",
  "chang",
  "khiamniungan",
  "konyak",
  "lotha",
  "phom",
  "pochury",
  "rengma",
  "sangtam",
  "sumi",
  "tikhir",
  "yimkhiung",
  "zeliang",
];

/** Recognised Non-Naga indigenous tribes (4). */
export const NON_NAGA_INDIGENOUS_TRIBE_SLUGS: readonly string[] = [
  "garo",
  "kachari",
  "kuki",
  "mikir",
];

export const OFFICIAL_NAGA_TRIBE_COUNT = NAGA_TRIBE_SLUGS.length;
export const OFFICIAL_NON_NAGA_INDIGENOUS_TRIBE_COUNT =
  NON_NAGA_INDIGENOUS_TRIBE_SLUGS.length;

/**
 * Catalogue slugs used for detection / Hornbill-facing profiles.
 * Includes the 15 Naga tribes plus Garo, Kachari, Kuki (18 troupes).
 * Mikir is recognised officially but is not part of the usual 18-troupe set.
 */
export const TRIBE_SLUGS: readonly string[] = [
  "angami", "ao", "chakhesang", "chang", "garo", "kachari",
  "khiamniungan", "konyak", "kuki", "lotha", "phom", "pochury",
  "rengma", "sangtam", "sumi", "tikhir", "yimkhiung", "zeliang",
];

/** Human-readable tribe names indexed by slug. */
export const TRIBE_NAMES: Readonly<Record<string, string>> = {
  angami: "Angami", ao: "Ao", chakhesang: "Chakhesang", chang: "Chang",
  garo: "Garo", kachari: "Kachari", khiamniungan: "Khiamniungan",
  konyak: "Konyak", kuki: "Kuki", lotha: "Lotha", mikir: "Mikir",
  phom: "Phom", pochury: "Pochury", rengma: "Rengma", sangtam: "Sangtam",
  sumi: "Sumi", tikhir: "Tikhir", yimkhiung: "Yimkhiung", zeliang: "Zeliang",
};

export type TribeClassification =
  | "official_naga"
  | "recognised_non_naga_indigenous"
  | "other";

export function classifyTribeSlug(slug: string | null | undefined): TribeClassification {
  const key = (slug || "").trim().toLowerCase();
  if (!key) return "other";
  if (NAGA_TRIBE_SLUGS.includes(key)) return "official_naga";
  if (NON_NAGA_INDIGENOUS_TRIBE_SLUGS.includes(key)) {
    return "recognised_non_naga_indigenous";
  }
  return "other";
}

export function tribeClassificationLabel(kind: TribeClassification): string {
  switch (kind) {
    case "official_naga":
      return "Official Naga";
    case "recognised_non_naga_indigenous":
      return "Recognised Non-Naga indigenous";
    default:
      return "Other";
  }
}

/** Maps traditional festival names (lowercase) to their tribe slug. */
export const FESTIVAL_TO_TRIBE: Readonly<Record<string, string>> = {
  sekrenyi: "angami", phousanyi: "angami",
  moatsu: "ao", tsungremmong: "ao",
  tsukhenyie: "chakhesang", sukhrunye: "chakhesang",
  naknyulum: "chang", kundaglum: "chang",
  wangala: "garo",
  "busu dima": "kachari",
  miu: "khiamniungan", tsokum: "khiamniungan",
  aoleang: "konyak", "lao-ong mo": "konyak", "lao ong mo": "konyak",
  lingnyu: "konyak", "bong-ong": "konyak",
  mimkut: "kuki", "chavang kut": "kuki",
  "tokhu emong": "lotha", tokhu: "lotha",
  monyu: "phom",
  yemshe: "pochury",
  ngada: "rengma",
  mongmong: "sangtam",
  tuluni: "sumi", ahuna: "sumi",
  tsungkamneo: "tikhir",
  metumneo: "yimkhiung",
  hega: "zeliang", langsimyi: "zeliang", "chaga gadi": "zeliang",
};

/**
 * Returns every tribe slug mentioned in the text (order of appearance).
 * Checks tribe slugs first (word-boundary match), then festival names.
 */
export function detectAllTribeSlugs(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  const seen = new Set<string>();

  const push = (slug: string) => {
    if (seen.has(slug)) return;
    seen.add(slug);
    found.push(slug);
  };

  const detectionSlugs = [
    ...TRIBE_SLUGS,
    ...NON_NAGA_INDIGENOUS_TRIBE_SLUGS.filter(
      (slug) => !TRIBE_SLUGS.includes(slug)
    ),
  ];

  // Collect slug matches with index so order follows the user question.
  const indexed: Array<{ slug: string; index: number }> = [];
  for (const slug of detectionSlugs) {
    const match = lower.match(new RegExp(`\\b${slug}\\b`, "i"));
    if (match?.index != null) indexed.push({ slug, index: match.index });
  }
  if (/\bkarbi\b/i.test(lower)) {
    const match = lower.match(/\bkarbi\b/i);
    if (match?.index != null) indexed.push({ slug: "mikir", index: match.index });
  }
  indexed.sort((a, b) => a.index - b.index);
  for (const row of indexed) push(row.slug);

  if (found.length === 0) {
    for (const [fest, slug] of Object.entries(FESTIVAL_TO_TRIBE)) {
      if (lower.includes(fest)) push(slug);
    }
  }

  return found;
}

/**
 * Returns the first tribe slug found in the given text, or null.
 */
export function detectTribeSlug(text: string): string | null {
  return detectAllTribeSlugs(text)[0] ?? null;
}

/** Ranking / superiority language — Ki-Khobor never ranks tribes. */
const TRIBE_COMPARISON_LANGUAGE_PATTERN =
  /\b(better|best|worse|worst|superior|inferior|stronger|weaker|vs\.?|versus|compare[ds]?|comparison|favourites?|favorites?|prefer(?:able|red)?|who\s+wins|which\s+(one|tribe)\s+is\s+(better|best|superior|stronger)|more\s+(important|powerful|advanced|civilized))\b/i;

/**
 * True when the visitor asks to rank or compare tribes against each other.
 */
export function isTribeComparisonQuery(text: string): boolean {
  const lower = text.toLowerCase();
  if (!TRIBE_COMPARISON_LANGUAGE_PATTERN.test(lower)) return false;
  const slugs = detectAllTribeSlugs(lower);
  if (slugs.length >= 2) return true;
  // "Which tribe is better?" with no names still asks for a ranking.
  return /\bwhich\s+tribe\b|\bbest\s+tribe\b|\bfavourite\s+tribe\b|\bfavorite\s+tribe\b/i.test(
    lower
  );
}
