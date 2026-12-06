import { parseHandbookDayFromQuery } from "./festivalHandbook";
import { resolveFestivalRelativeDay } from "./festivalRelativeDay";
import { GEMINI_MODEL, getGeminiClient } from "./gemini";
import { usableKnowledgeText } from "./knowledgeQuality";
import {
  NAGA_TRIBE_SLUGS,
  NON_NAGA_INDIGENOUS_TRIBE_SLUGS,
  OFFICIAL_NAGA_TRIBE_COUNT,
  OFFICIAL_NON_NAGA_INDIGENOUS_TRIBE_COUNT,
  TRIBE_NAMES,
} from "./tribesData";
import {
  asString,
  tribeString,
  type AssistantResponse,
  type ConversationTurn,
  type RetrievedRecord,
  type TribeLike,
} from "./types";

const OFFICIAL_TRIBES_BULLET =
  `• Official Naga tribes (${OFFICIAL_NAGA_TRIBE_COUNT}) and Recognised Non-Naga indigenous tribes (${OFFICIAL_NON_NAGA_INDIGENOUS_TRIBE_COUNT})`;

function numberedOfficialTribeNames(slugs: readonly string[]): string {
  return slugs
    .map((slug, idx) => `${idx + 1}. ${TRIBE_NAMES[slug] || slug}`)
    .join("\n");
}

/** Prefer flat/attribute tribe text, but never surface corrupted serialization. */
function usableTribeField(
  flat: string | null | undefined,
  attributes: Record<string, unknown> | undefined,
  key: string
): string | undefined {
  return usableKnowledgeText(tribeString(flat, attributes, key));
}

// ---------------------------------------------------------------------------
// Controlled responses (Zero DB / Zero hallucination)
// ---------------------------------------------------------------------------

export function buildGreetingResponse(): AssistantResponse {
  return {
    title: "Ki-Khobor Assistant",
    category: "General",
    answer:
      "Namaste! 🎉 Welcome to Ki-Khobor — your guide to the Hornbill Festival 2026 and the cultures of Nagaland.\n\n" +
      "You can ask me about:\n" +
      "• The Hornbill Festival — dates, venue, history\n" +
      `${OFFICIAL_TRIBES_BULLET}\n` +
      "• Traditional festivals, attire, and customs\n" +
      "• Morungs at Kisama Heritage Village\n" +
      "• Dzukou Valley trek and natural attractions",
    source: null,
    relatedItems: [
      { id: "what-the-hornbill-festival-is", title: "What the Hornbill Festival is", category: "festival_overview" },
      { id: "kisama-naga-heritage-village", title: "Kisama Heritage Village", category: "kisama_heritage" },
      { id: "introduction-to-nagaland-for-visitors", title: "Introduction to Nagaland", category: "festival_overview" },
    ],
    dataSourceUsed: "controlled",
  };
}

export function buildIdentityResponse(): AssistantResponse {
  return {
    title: "About Ki-Khobor",
    category: "About",
    answer:
      "I am Ki-Khobor (meaning 'What's the News / Greetings'), the AI information assistant for the Hornbill Festival 2026.\n\n" +
      "I can assist you with:\n" +
      `• Detailed profiles of Official Naga tribes (${OFFICIAL_NAGA_TRIBE_COUNT}) and Recognised Non-Naga indigenous tribes (${OFFICIAL_NON_NAGA_INDIGENOUS_TRIBE_COUNT})\n` +
      "• Kisama Heritage Village and its tribal Morungs\n" +
      "• Hornbill Festival dates, venue, and cultural events\n" +
      "• Traditional attire, music, crafts, and festivals\n" +
      "• Trekking, nature, and adventure destinations like Dzukou Valley\n\n" +
      "How can I help you explore Nagaland today?",
    source: null,
    relatedItems: [
      { id: "what-the-hornbill-festival-is", title: "What the Hornbill Festival is", category: "festival_overview" },
      { id: "kisama-naga-heritage-village", title: "Kisama Heritage Village", category: "kisama_heritage" },
    ],
    dataSourceUsed: "controlled",
  };
}

export function buildPrivateInfoResponse(): AssistantResponse {
  return {
    title: "Private Information",
    category: "General",
    answer:
      "I'm sorry, but I'm not able to provide hotel credentials, Wi-Fi passwords, booking confirmation codes, or other private account information.\n\n" +
      "For hotel-specific queries, please contact your accommodation directly or check your booking confirmation email.\n\n" +
      "I can help you with:\n" +
      "• The Hornbill Festival — venue, dates, and history\n" +
      "• The 18 indigenous tribes of Nagaland\n" +
      "• Cultural activities and attractions at Kisama Heritage Village\n" +
      "• Trekking and adventure experiences around Nagaland",
    source: null,
    relatedItems: [
      { id: "what-the-hornbill-festival-is", title: "What the Hornbill Festival is", category: "festival_overview" },
      { id: "kisama-naga-heritage-village", title: "Kisama Heritage Village", category: "kisama_heritage" },
    ],
    dataSourceUsed: "controlled",
  };
}

export function buildPoliticalResponse(): AssistantResponse {
  return {
    title: "Out of Scope",
    category: "General",
    answer:
      "Information about current government officials, political matters, and elected representatives is outside the scope of the Ki-Khobor knowledge base.\n\n" +
      "For verified and up-to-date information, please consult official Government of Nagaland sources or reputable news outlets.\n\n" +
      "I can help you with:\n" +
      "• The Hornbill Festival — venue, dates, and history\n" +
      `${OFFICIAL_TRIBES_BULLET} and their traditions\n` +
      "• Cultural activities at Kisama Heritage Village\n" +
      "• Morungs and their significance\n" +
      "• Trekking and adventure experiences around Nagaland",
    source: null,
    relatedItems: [
      { id: "what-the-hornbill-festival-is", title: "What the Hornbill Festival is", category: "festival_overview" },
      { id: "kisama-naga-heritage-village", title: "Kisama - Naga Heritage Village", category: "kisama_heritage" },
      { id: "introduction-to-nagaland-for-visitors", title: "Introduction to Nagaland", category: "festival_overview" },
    ],
    dataSourceUsed: "controlled",
  };
}

/**
 * Refuse tribe ranking while still offering equal, factual profiles when tribes are named.
 */
export function formatTribeComparisonDeclinedResponse(
  tribes: TribeLike[],
  sourceProvider: "atlas" | "local" | "controlled" = "atlas"
): AssistantResponse {
  const preface =
    "Ki-Khobor does not compare or rank tribes. Every Official Naga tribe and Recognised Non-Naga indigenous community is respected equally — there is no “better” tribe.\n\n" +
    "Here are verified facts about the communities you mentioned, presented side by side without ranking:";

  if (!tribes.length) {
    return {
      title: "Equal Respect for All Tribes",
      category: "Culture & Tribes",
      answer:
        "Ki-Khobor does not compare or rank tribes. Every Official Naga tribe and Recognised Non-Naga indigenous community is respected equally — there is no “better” tribe.\n\n" +
        "Ask about any tribe by name (for example, “Tell me about the Angami tribe” or “Tell me about the Lotha tribe”) and I’ll share verified cultural facts from our knowledge base.",
      source: null,
      relatedItems: [
        {
          id: "what-the-hornbill-festival-is",
          title: "What the Hornbill Festival is",
          category: "festival_overview",
        },
      ],
      dataSourceUsed: "controlled",
    };
  }

  const sections = tribes.map((tribe) => {
    const profile = formatTribeResponse(tribe, "overview", sourceProvider === "controlled" ? "atlas" : sourceProvider);
    return `### ${profile.title}\n${profile.answer}`;
  });

  const names = tribes
    .map((t) => usableTribeField(t.name, t.attributes, "tribeName") || t.slug || "Tribe")
    .filter(Boolean);

  return {
    title:
      names.length >= 2
        ? `${names.join(" & ")} — Equal Profiles`
        : "Equal Respect for All Tribes",
    category: "Culture & Tribes",
    answer: `${preface}\n\n${sections.join("\n\n")}`,
    source: "Hornbill Festival Official Handbook / verified tribe records",
    relatedItems: tribes.slice(0, 4).map((t) => ({
      id: `tribe-${t.slug || t.id}`,
      title: `${usableTribeField(t.name, t.attributes, "tribeName") || "Tribe"} Tribe`,
      category: "tribe_profile",
    })),
    dataSourceUsed: sourceProvider === "controlled" ? "controlled" : sourceProvider,
  };
}

/** Factual profiles for multiple named tribes (no ranking language). */
export function formatMultiTribeResponse(
  tribes: TribeLike[],
  sourceProvider: "atlas" | "local" = "atlas"
): AssistantResponse {
  if (tribes.length === 0) {
    return buildMissingInfoResponse("tribe");
  }
  if (tribes.length === 1) {
    return formatTribeResponse(tribes[0], "overview", sourceProvider);
  }

  const sections = tribes.map((tribe) => {
    const profile = formatTribeResponse(tribe, "overview", sourceProvider);
    return `### ${profile.title}\n${profile.answer}`;
  });
  const names = tribes.map(
    (t) => usableTribeField(t.name, t.attributes, "tribeName") || "Tribe"
  );

  return {
    title: `${names.join(" & ")} Tribes`,
    category: "Culture & Tribes",
    answer:
      "Here are verified profiles for each community you asked about. Ki-Khobor presents tribes with equal respect and does not rank them.\n\n" +
      sections.join("\n\n"),
    source: "Hornbill Festival Official Handbook / verified tribe records",
    relatedItems: tribes.slice(0, 4).map((t) => ({
      id: `tribe-${t.slug || t.id}`,
      title: `${usableTribeField(t.name, t.attributes, "tribeName") || "Tribe"} Tribe`,
      category: "tribe_profile",
    })),
    dataSourceUsed: sourceProvider,
  };
}

export function buildPackingUnavailableResponse(): AssistantResponse {
  return {
    title: "Information Not Available",
    category: "General",
    answer:
      "A specific visitor packing list or gear guide is not currently available in the Ki-Khobor knowledge base.\n\n" +
      "Generally, Nagaland in December experiences cool to cold winter temperatures, especially in the evenings at Kisama (elevation ~1,400m). Visitors typically recommend carrying warm layers, comfortable walking shoes for hilly terrain, and necessary personal essentials.\n\n" +
      "You can ask me about:\n" +
      "• The Hornbill Festival — dates, venue, history\n" +
      `${OFFICIAL_TRIBES_BULLET}\n` +
      "• Cultural activities at Kisama Heritage Village\n" +
      "• Morungs and their significance\n" +
      "• Trekking — Dzukou Valley, Japfü Peak",
    source: null,
    relatedItems: [
      { id: "what-the-hornbill-festival-is", title: "What the Hornbill Festival is", category: "festival_overview" },
      { id: "kisama-naga-heritage-village", title: "Kisama Heritage Village", category: "kisama_heritage" },
      { id: "geography-basics-climate-best-time-to-visit", title: "Best time to visit", category: "geography_basics" },
    ],
    dataSourceUsed: "controlled",
  };
}

export function buildFestivalActivitiesResponse(): AssistantResponse {
  return {
    title: "Things to Do at the Hornbill Festival",
    category: "Festival Overview",
    answer:
      "The Hornbill Festival — the Festival of Festivals — offers a wide range of experiences for visitors.\n\n" +
      `- Cultural Performances: Witness traditional dances, songs, and ceremonies by Official Naga tribes and Recognised Non-Naga indigenous communities at Kisama Heritage Village.\n` +
      "- Hornbill Music Festival: Enjoy live performances blending traditional Naga music with contemporary artists.\n" +
      "- Traditional Sports: Watch and participate in indigenous Naga sports and games.\n" +
      "- Food Festival: Taste authentic Naga cuisine, traditional smoked meats, rice beer, and more.\n" +
      "- Craft & Handloom Sales: Browse and buy traditional Naga shawls, cane-bamboo crafts, and handloom textiles.\n" +
      "- Morung Visits: Explore tribal morungs (traditional dormitories) at Kisama, each showcasing tribal architecture and artefacts.\n" +
      "- Adventure Activities: Trekking in Dzukou Valley, village walks in Khonoma, offroading, and heritage walks are available nearby.\n\n" +
      "Ask about a specific day (for example, Day 1) for the verified Hornbill Festival 2026 handbook schedule.",
    source: "Hornbill Festival Handbook 2026",
    relatedItems: [
      { id: "kisama-heritage-venue-kisama-naga-heritage-village", title: "Kisama - Naga Heritage Village", category: "kisama_heritage" },
      { id: "adventure-trekking-trekking-dzukou-valley-trek", title: "Dzukou Valley Trek", category: "adventure_trekking" },
      { id: "morungs-overview-kisama-heritage-village-general-morung-description", title: "Kisama Heritage Village - General Morung Description", category: "morungs_overview" },
    ],
    dataSourceUsed: "controlled",
  };
}

export function buildMissingInfoResponse(query: string): AssistantResponse {
  return {
    title: "Information Not Available",
    category: "General",
    answer:
      `I don't have specific information about "${query}" in the Ki-Khobor knowledge base.\n\n` +
      "You can ask me about:\n" +
      "• The Hornbill Festival — dates, venue, and history\n" +
      `${OFFICIAL_TRIBES_BULLET} and their traditions\n` +
      "• Cultural activities at Kisama Heritage Village\n" +
      "• Morungs and their significance\n" +
      "• Trekking — Dzukou Valley, Japfü Peak\n" +
      "• Any specific tribe (Angami, Ao, Konyak, Sumi, Lotha, etc.)",
    source: null,
    relatedItems: [
      { id: "what-the-hornbill-festival-is", title: "What the Hornbill Festival is", category: "festival_overview" },
      { id: "kisama-naga-heritage-village", title: "Kisama Heritage Village", category: "kisama_heritage" },
      { id: "introduction-to-nagaland-for-visitors", title: "Introduction to Nagaland", category: "festival_overview" },
    ],
    dataSourceUsed: "controlled",
  };
}

// ---------------------------------------------------------------------------
// Tribe Formatting
// ---------------------------------------------------------------------------

export type TribeSubCategory =
  | "geography"
  | "festival"
  | "attire"
  | "traditions"
  | "cultural_significance"
  | "overview";

export function detectTribeSubCategory(query: string): TribeSubCategory {
  const qLower = query.toLowerCase();

  if (/where\s+(do|are|is|live)|district|region|inhabit|geograph/i.test(qLower)) {
    return "geography";
  }
  if (/attire|dress|cloth(es|ing)?|wear|costume|shawl/i.test(qLower)) {
    return "attire";
  }
  if (/significance|important|importance|why\s+is\s+.*important/i.test(qLower)) {
    return "cultural_significance";
  }
  if (/festival|celebrat|when\s+is|timing|dates?/i.test(qLower)) {
    return "festival";
  }
  if (/tradition|custom|practice|ritual/i.test(qLower)) {
    return "traditions";
  }
  return "overview";
}

export function formatTribeResponse(
  tribe: TribeLike,
  subCategory: TribeSubCategory,
  sourceProvider: "atlas" | "local" = "atlas"
): AssistantResponse {
  const attrs = tribe.attributes;
  const tribeName =
    usableTribeField(tribe.name, attrs, "tribeName") || "Tribe";
  const slug = tribe.slug || tribe.id?.replace(/^tribe-/, "") || "";
  const region = usableTribeField(
    tribe.regionOrDistricts,
    attrs,
    "regionOrDistricts"
  );
  const festName = usableTribeField(
    tribe.traditionalFestivalName,
    attrs,
    "traditionalFestivalName"
  );
  const festDate = usableTribeField(
    tribe.festivalDateOrSeason,
    attrs,
    "festivalDateOrSeason"
  );
  const traditions = usableTribeField(tribe.traditions, attrs, "traditions");
  const attire = usableTribeField(
    tribe.traditionalAttire,
    attrs,
    "traditionalAttire"
  );
  const significance = usableTribeField(
    tribe.culturalSignificance,
    attrs,
    "culturalSignificance"
  );
  const source = tribe.source || "Hornbill Festival Official Handbook";

  let title = `${tribeName} Tribe`;
  let answer: string;

  switch (subCategory) {
    case "geography":
      title = `${tribeName} Tribe · Region & Districts`;
      answer = region
        ? `The ${tribeName} people primarily inhabit ${region}.`
        : `The geographic and district information for the ${tribeName} tribe is not currently available in our database.`;
      break;

    case "festival":
      title = `${tribeName} Tribe · Traditional Festival`;
      if (festName && festDate) {
        answer = `The traditional festival of the ${tribeName} tribe is ${festName}.\n\nFestival Date / Season: ${festDate}`;
      } else if (festName) {
        answer = `The traditional festival of the ${tribeName} tribe is ${festName}.`;
      } else if (festDate) {
        answer = `The traditional festival of the ${tribeName} tribe is observed during: ${festDate}.`;
      } else {
        answer = `The traditional festival information for the ${tribeName} tribe is not currently available in our database.`;
      }
      break;

    case "attire":
      title = `${tribeName} Tribe · Traditional Attire`;
      answer = attire
        ? attire
        : `The traditional attire information for the ${tribeName} tribe is not currently available in our database.`;
      break;

    case "traditions":
      title = `${tribeName} Tribe · Traditions & Customs`;
      answer = traditions
        ? traditions
        : `The traditions and customs information for the ${tribeName} tribe is not currently available in our database.`;
      break;

    case "cultural_significance":
      title = `${tribeName} Tribe · Cultural Significance`;
      answer = significance
        ? significance
        : `The cultural significance information for the ${tribeName} tribe is not currently available in our database.`;
      break;

    case "overview":
    default: {
      const details: string[] = [];
      if (region) details.push(`• Region / Districts: ${region}`);
      if (festName) details.push(`• Traditional Festival: ${festName}`);
      if (festDate) details.push(`• Festival Date / Season: ${festDate}`);
      if (significance) details.push(`\nCultural Significance:\n${significance}`);
      if (traditions) details.push(`\nTraditions & Customs:\n${traditions}`);

      answer =
        details.length > 0
          ? `The ${tribeName} tribe is one of the recognized indigenous tribes of Nagaland.\n\n${details.join("\n")}`
          : `The ${tribeName} tribe is one of the recognized indigenous tribes of Nagaland. Detailed records are currently being updated in our database.`;
      break;
    }
  }

  return {
    title,
    category: "Culture & Tribes",
    answer,
    source,
    relatedItems: [
      {
        id: `morungs-overview-${slug}-morung`,
        title: `${tribeName} Morung`,
        category: "morungs_overview",
      },
      {
        id: "kisama-naga-heritage-village",
        title: "Kisama Heritage Village",
        category: "kisama_heritage",
      },
    ],
    dataSourceUsed: sourceProvider,
  };
}

/** Stall document shape stored in Mongo `stalls_information`. */
export type StallCatalogDoc = {
  slug?: string;
  stallName?: string;
  location?: {
    stallNumberAndZone?: string;
    area?: string;
    landmark?: string;
  };
  tribeOrGroup?: string;
  inCharge?: { name?: string; role?: string };
  contact?: { phone?: string; whatsapp?: boolean };
  hours?: string;
  paymentMethods?: string[];
  paymentNotes?: string;
  signatureDishes?: string[];
  cuisineType?: string;
  keyIngredients?: string[];
  menu?: Array<{
    dish?: string;
    type?: string;
    priceInr?: number;
    ingredients?: string[];
    spiceLevel?: string;
  }>;
  menuStatus?: string;
  menuNotes?: string;
  priceRangeInr?: { min?: number; max?: number };
  allergenAdvisory?: string;
  takeaway?: {
    available?: boolean;
    dineInAvailable?: boolean;
    notes?: string;
  };
  verification?: {
    verifiedBy?: string;
    designation?: string;
    dateAsOnSheet?: string;
  };
  publicationNote?: string;
};

/** Artist document shape stored in Mongo `artist_lineup` (flexible for future fields). */
export type ArtistLineupDoc = {
  slug?: string;
  name?: string;
  artistName?: string;
  title?: string;
  artists?: string[];
  billingType?: string;
  billingAsOnPoster?: string;
  day?: string;
  dayNumber?: number;
  date?: string;
  dateAsOnPoster?: string;
  time?: string;
  stage?: string;
  venue?: string;
  brand?: string;
  event?: string;
  genre?: string;
  genres?: string[];
  bio?: string;
  description?: string;
  notes?: string;
  status?: string;
  recordType?:
    | "performance"
    | "artist_profile"
    | "overview"
    | "venue_booking"
    | string;
  includeInLineupSchedule?: boolean;
  booking?: {
    status?: string;
    priceInr?: number;
    timing?: string;
    capacityPax?: number;
    features?: string[];
  };
  contact?: {
    phone?: string;
    phoneAsOnPoster?: string;
    notes?: string;
  };
  basedIn?: string;
  roles?: string[];
  affiliations?: string[];
  selectedPerformances?: string[];
  pressContact?: {
    instagram?: string;
    email?: string;
    phone?: string;
    facebook?: string;
    bookingNotes?: string;
  };
  source?: string;
  realName?: string;
  profile?: {
    summary?: string;
    beyondTheBooth?: string;
    style?: string;
  };
};

function stallDisplayName(stall: StallCatalogDoc): string {
  return (stall.stallName || stall.slug || "Unnamed stall").trim();
}

export function findMatchingStall(
  stalls: StallCatalogDoc[],
  query: string
): StallCatalogDoc | null {
  const q = query.toLowerCase();
  const scored = stalls
    .map((stall) => {
      const name = stallDisplayName(stall).toLowerCase();
      const slug = (stall.slug || "").toLowerCase();
      let score = 0;
      if (name && q.includes(name)) score += 100;
      if (slug && q.includes(slug.replace(/-/g, " "))) score += 90;
      if (slug && q.includes(slug)) score += 80;
      // Partial token overlap on stall name words longer than 3 chars
      for (const part of name.split(/\s+/)) {
        if (part.length > 3 && q.includes(part)) score += 20;
      }
      return { stall, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.stall ?? null;
}

export function formatStallListResponse(
  stalls: StallCatalogDoc[],
  sourceProvider: "atlas" | "local" = "atlas"
): AssistantResponse {
  if (stalls.length === 0) {
    return {
      title: "Food Stalls",
      category: "Stalls",
      answer:
        "Food stall information for Hornbill Festival 2026 is not available in the catalogue yet.",
      source: "Ki-Khobor stalls catalogue",
      relatedItems: [],
      dataSourceUsed: sourceProvider,
    };
  }

  const sorted = [...stalls].sort((a, b) =>
    stallDisplayName(a).localeCompare(stallDisplayName(b))
  );
  const lines = sorted.map((stall, idx) => {
    const zone = stall.location?.stallNumberAndZone || "Zone not listed";
    const specialty =
      stall.signatureDishes?.[0] || stall.cuisineType || "Specialty not listed";
    return `${idx + 1}. ${stallDisplayName(stall)} — ${zone}\n   Specialty: ${specialty}`;
  });

  const answer =
    `Here are the food stalls currently available in the Ki-Khobor catalogue (${sorted.length}):\n\n` +
    `${lines.join("\n\n")}\n\n` +
    `Ask about a specific stall by name for menu, prices, contact, and payment details.`;

  return {
    title: "Food Stalls at Hornbill Festival 2026",
    category: "Stalls",
    answer,
    source: "Ki-Khobor Official Food Stall Data Collection",
    relatedItems: sorted.slice(0, 4).map((stall) => ({
      id: `stall-${stall.slug || stallDisplayName(stall)}`,
      title: stallDisplayName(stall),
      category: "stall",
    })),
    dataSourceUsed: sourceProvider,
  };
}

export type VegMenuItemLike = {
  dish?: string;
  type?: string;
  section?: string;
  complementary?: boolean;
};

/** True only for clearly vegetarian items — never matches "Non-Veg". */
export function isVegetarianMenuItem(item: VegMenuItemLike): boolean {
  const dish = (item.dish || "").toLowerCase().trim();
  const type = (item.type || "").toLowerCase().trim();
  const section = (item.section || "").toLowerCase().trim();
  const blob = `${dish} ${type} ${section}`;

  if (!dish) return false;
  // "Non-Veg" contains the substring "veg" — must exclude explicitly.
  if (/non[-\s]?veg|nonveg/.test(blob)) return false;
  if (
    /\b(pork|chicken|beef|fish|mutton|duck|dog|snail|silk\s*worms?|silkworm|spider|grasshoppers?|hornets?|innards|eel|mithun|hamuk|hammok|meat|egg|omlette|omelette|rice\s+beer|wine|beer)\b/i.test(
      blob
    )
  ) {
    return false;
  }

  if (/^veg(?:etarian)?$/.test(type) || /\bvegetarian\b/.test(type)) return true;
  if (/^veg(?:etarian)?$/.test(section) || /\bvegetarian\b/.test(section)) {
    return true;
  }
  if (
    /\b(mix-veg|veg\.?\s*curry|veg\.?\s*thali|veg\.?\s*chutney|veg\.?\s*samosa|sticky rice with veg|dal\s+kholar|chana(?:\s+fry|\s+mix)?|puri\s+with\s+sabji|pakora|samosa|khulumai|vins[uü]ru|rej\s+vin|steamed sticky rice|white rice|millet(?:\s+rice)?)\b/i.test(
      dish
    )
  ) {
    return true;
  }
  if (item.complementary === true && /\brice\b/i.test(dish)) return true;
  // Typed veg beverages only when type/section says veg (not Non-Veg).
  if (
    /^(tea|black tea|green tea|lemon tea|coffee|roselle|peach green tea|sumac tea|honey with lemon tea|gooseberry)/i.test(
      dish
    ) &&
    (/^veg/.test(type) || /^veg/.test(section))
  ) {
    return true;
  }
  return false;
}

/** Vegetarian dining options — lead with exclusive Kisama House buffet. */
export function formatVegetarianDiningResponse(params: {
  query: string;
  kisamaHouseNote?: string | null;
  vegStalls?: StallCatalogDoc[];
  morungName?: string | null;
  morungVegDishes?: string[];
  morungsWithVeg?: Array<{ name: string; dishes: string[] }>;
  sourceProvider?: "atlas" | "local";
}): AssistantResponse {
  const {
    kisamaHouseNote = null,
    vegStalls = [],
    morungName = null,
    morungVegDishes = [],
    morungsWithVeg = [],
    sourceProvider = "atlas",
  } = params;

  const bullets: string[] = [
    "- All Day Veg Buffet: available only at Kisama House (not at morungs or other stalls).",
  ];

  if (morungName) {
    bullets.push("");
    if (morungVegDishes.length > 0) {
      bullets.push(
        `- At ${morungName}: individual veg items on the menu include ${morungVegDishes
          .slice(0, 8)
          .join(", ")}${morungVegDishes.length > 8 ? "…" : ""}.`
      );
      bullets.push(
        `- ${morungName} does not serve the All Day Veg Buffet — that is only at Kisama House.`
      );
    } else {
      bullets.push(
        `- No clearly labelled vegetarian dishes are listed yet for ${morungName} in the verified morung menu.`
      );
      bullets.push(
        "- For an all-day vegetarian buffet, go to Kisama House."
      );
    }
  } else if (morungsWithVeg.length > 0) {
    bullets.push(
      "- Morungs with some individual vegetarian menu items (not an all-day buffet):"
    );
    for (const m of morungsWithVeg.slice(0, 8)) {
      bullets.push(
        `  · ${m.name}: ${m.dishes.slice(0, 4).join(", ")}${
          m.dishes.length > 4 ? "…" : ""
        }`
      );
    }
  }

  const stallLines: string[] = [];
  for (const stall of vegStalls.slice(0, 6)) {
    const vegDishes = (stall.menu || [])
      .filter((m) => isVegetarianMenuItem(m))
      .map((m) => m.dish)
      .filter((d): d is string => Boolean(d))
      .slice(0, 3);
    if (vegDishes.length === 0) continue;
    stallLines.push(
      `- ${stallDisplayName(stall)}: ${vegDishes.join(", ")}${
        vegDishes.length >= 3 ? "…" : ""
      }`
    );
  }

  if (!morungName && stallLines.length > 0) {
    bullets.push(
      "- Other individual vegetarian dishes at food stalls (not an all-day buffet):"
    );
    bullets.push(...stallLines);
  }

  return {
    title: morungName
      ? `Vegetarian Food — ${morungName}`
      : "Vegetarian Food Options",
    category: "Dining",
    answer: [
      "For vegetarian visitors at Hornbill Festival 2026:",
      "",
      ...bullets,
    ].join("\n"),
    source: morungName
      ? `${morungName} menu + Kisama House dining note`
      : "Kisama House dining note + Ki-Khobor food stall catalogue",
    relatedItems: [
      {
        id: "kisama-heritage-kisama-house-all-day-veg-buffet",
        title: "All Day Veg Buffet at Kisama House",
        category: "kisama_heritage",
      },
      ...vegStalls.slice(0, 3).map((stall) => ({
        id: `stall-${stall.slug || stallDisplayName(stall)}`,
        title: stallDisplayName(stall),
        category: "stall",
      })),
    ],
    dataSourceUsed: sourceProvider,
  };
}

export function formatStallDetailResponse(
  stall: StallCatalogDoc,
  sourceProvider: "atlas" | "local" = "atlas"
): AssistantResponse {
  const name = stallDisplayName(stall);
  const parts: string[] = [
    `${name} is listed in the verified Ki-Khobor food stall catalogue.`,
    "",
  ];

  if (stall.location?.stallNumberAndZone) {
    parts.push(`- Location / Zone: ${stall.location.stallNumberAndZone}`);
  }
  if (stall.tribeOrGroup) {
    parts.push(`- Tribe / Group: ${stall.tribeOrGroup}`);
  }
  if (stall.inCharge?.name) {
    parts.push(
      `- In-charge: ${stall.inCharge.name}${
        stall.inCharge.role ? ` (${stall.inCharge.role})` : ""
      }`
    );
  }
  if (stall.contact?.phone) {
    parts.push(
      `- Contact: ${stall.contact.phone}${
        stall.contact.whatsapp ? " (WhatsApp)" : ""
      }`
    );
  }
  if (stall.hours) parts.push(`- Hours: ${stall.hours}`);
  if (stall.paymentNotes) {
    parts.push(`- Payment: ${stall.paymentNotes}`);
  } else if (stall.paymentMethods?.length) {
    parts.push(`- Payment: ${stall.paymentMethods.join(", ")}`);
  }
  if (stall.cuisineType) parts.push(`- Cuisine: ${stall.cuisineType}`);
  if (stall.signatureDishes?.length) {
    parts.push(
      `- Signature dishes: ${stall.signatureDishes.slice(0, 4).join(", ")}`
    );
  }
  if (stall.keyIngredients?.length) {
    parts.push(`- Key ingredients: ${stall.keyIngredients.join(", ")}`);
  }

  if (stall.menu?.length) {
    const menuPreview = stall.menu
      .slice(0, 4)
      .map((item) => {
        const price =
          typeof item.priceInr === "number" ? ` (₹${item.priceInr})` : "";
        return `${item.dish || "Item"}${price}`;
      })
      .join(", ");
    parts.push(`- Menu: ${menuPreview}`);
  } else if (stall.menuStatus === "to_be_confirmed" || stall.menuNotes) {
    parts.push(
      `- Menu: ${
        stall.menuNotes ||
        "Full menu items are still to be confirmed with the stall."
      }`
    );
    if (stall.priceRangeInr?.min != null && stall.priceRangeInr?.max != null) {
      parts.push(
        `- Price range: ₹${stall.priceRangeInr.min}–₹${stall.priceRangeInr.max}`
      );
    }
  }

  if (stall.allergenAdvisory) {
    parts.push(`- Allergy advisory: ${stall.allergenAdvisory}`);
  }
  if (stall.takeaway?.notes) {
    parts.push(`- Takeaway: ${stall.takeaway.notes}`);
  } else if (stall.takeaway?.available) {
    parts.push("- Takeaway: Available");
  }
  if (stall.verification?.verifiedBy) {
    parts.push(
      `- Verified by: ${stall.verification.verifiedBy}${
        stall.verification.dateAsOnSheet
          ? ` · ${stall.verification.dateAsOnSheet}`
          : ""
      }`
    );
  }
  if (stall.publicationNote) {
    parts.push(`- Note: ${stall.publicationNote}`);
  }

  return {
    title: name,
    category: "Stalls",
    answer: parts.filter(Boolean).join("\n"),
    source: "Ki-Khobor Official Food Stall Data Collection",
    relatedItems: [
      {
        id: `stall-${stall.slug || name}`,
        title: name,
        category: "stall",
      },
    ],
    dataSourceUsed: sourceProvider,
  };
}

function artistDisplayName(artist: ArtistLineupDoc): string {
  return (
    artist.artistName ||
    artist.name ||
    artist.title ||
    artist.slug ||
    "Unnamed artist"
  ).trim();
}

function artistSearchNames(artist: ArtistLineupDoc): string[] {
  const names = new Set<string>();
  for (const value of [
    artist.artistName,
    artist.name,
    ...(artist.artists || []),
  ]) {
    if (typeof value === "string" && value.trim()) {
      names.add(value.trim().toLowerCase());
    }
  }
  return [...names];
}

const ARTIST_MATCH_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "who",
  "whos",
  "who's",
  "what",
  "when",
  "where",
  "today",
  "tonight",
  "tomorrow",
  "music",
  "festival",
  "hornbill",
  "artist",
  "artists",
  "perform",
  "performing",
  "performer",
  "performers",
  "lineup",
  "line",
  "up",
  "stage",
  "edm",
  "land",
  "nation",
  "imagi",
  "kisama",
  "booking",
  "book",
  "camp",
  "camping",
  "day",
]);

export function findMatchingArtist(
  artists: ArtistLineupDoc[],
  query: string
): ArtistLineupDoc | null {
  const q = query.toLowerCase();
  // Common misspelling from visitors
  const normalizedQ = q
    .replace(/\bdeetdot\b/g, "deedot")
    .replace(/\bdee\s+dot\b/g, "deedot")
    .replace(/\bdj\s+quills\b/g, "quills");
  const askingVenueBooking =
    /tree\s*cabin|cabin\s+booking|book(ing)?\s+(a\s+)?(tree\s*)?cabin|camp(ing)?\s+(at|in|inside)|stay\s+at\s+imagi/i.test(
      normalizedQ
    );

  const scored = artists
    .map((artist) => {
      if (artist.recordType === "venue_booking" && !askingVenueBooking) {
        return { artist, score: 0 };
      }

      const display = artistDisplayName(artist).toLowerCase();
      const slug = (artist.slug || "").toLowerCase();
      const names = artistSearchNames(artist);
      let score = 0;

      if (display && display.length >= 3 && normalizedQ.includes(display)) {
        score += 100;
      }
      for (const name of names) {
        if (name.length >= 3 && normalizedQ.includes(name)) score += 90;
        // Match individual tokens for collab billings / multi-word names
        for (const part of name
          .split(/[\sx&+/]+/)
          .filter((p) => p.length > 2 && !ARTIST_MATCH_STOPWORDS.has(p))) {
          if (normalizedQ.includes(part)) score += 40;
        }
      }
      if (slug && normalizedQ.includes(slug.replace(/-/g, " "))) score += 70;
      if (artist.recordType === "artist_profile" && score > 0) score += 50;
      // Never let bio/summary alone invent a "match".
      if (score > 0 && (artist.bio || artist.profile?.summary)) score += 10;
      return { artist, score };
    })
    .filter((row) => row.score >= 70)
    .sort((a, b) => b.score - a.score);

  return scored[0]?.artist ?? null;
}

export function formatArtistDetailResponse(
  artist: ArtistLineupDoc,
  sourceProvider: "atlas" | "local" = "atlas"
): AssistantResponse {
  const name = artistDisplayName(artist);
  const intro = `${name} appears in the verified Ki-Khobor artist lineup for Hornbill Festival 2026.`;
  const bullets: string[] = [];

  if (artist.realName) bullets.push(`- Real name: ${artist.realName}`);
  if (artist.roles?.length) bullets.push(`- Role: ${artist.roles.join(", ")}`);
  if (artist.basedIn) bullets.push(`- Based in: ${artist.basedIn}`);
  if (artist.profile?.style || artist.genre || artist.genres?.length) {
    bullets.push(
      `- Style: ${
        artist.profile?.style ||
        artist.genre ||
        (artist.genres || []).join(", ")
      }`
    );
  }
  if (artist.date || artist.dateAsOnPoster || artist.dayNumber) {
    bullets.push(
      `- Performance: ${
        artist.dateAsOnPoster || artist.date || `Day ${artist.dayNumber}`
      }${artist.time ? ` · ${artist.time}` : ""}`
    );
  }
  if (artist.stage || artist.venue) {
    bullets.push(
      `- Stage / Venue: ${[artist.stage, artist.venue].filter(Boolean).join(" · ")}`
    );
  }
  if (artist.brand || artist.event) {
    bullets.push(
      `- Event: ${[artist.brand, artist.event].filter(Boolean).join(" · ")}`
    );
  }
  if (artist.profile?.summary || artist.bio) {
    const summary = (artist.profile?.summary || artist.bio || "").trim();
    if (summary) bullets.push(`- Profile: ${summary}`);
  }

  const trimmedBullets = bullets.slice(0, 6);
  const answer = [intro, "", ...trimmedBullets].join("\n");

  return {
    title: name,
    category: "Artist Lineup",
    answer,
    source:
      artist.source ||
      "Artist Electronic Press Kit / imagi.NATION EDM Stage",
    relatedItems: [
      {
        id: `artist-${artist.slug || name}`,
        title: name,
        category: "artist_lineup",
      },
    ],
    dataSourceUsed: sourceProvider,
  };
}

export function formatVenueBookingResponse(
  booking: ArtistLineupDoc,
  sourceProvider: "atlas" | "local" = "atlas"
): AssistantResponse {
  const name = artistDisplayName(booking);
  const intro =
    booking.profile?.summary || booking.bio
      ? `${name}. ${(booking.profile?.summary || booking.bio || "").trim()}`
      : `${name} is a verified stay / venue option at imagi.LAND, Kisama during Hornbill Festival 2026.`;
  const bullets: string[] = [];

  if (booking.booking?.status) {
    bullets.push(`- Bookings: ${booking.booking.status}`);
  }
  if (booking.booking?.priceInr != null) {
    bullets.push(`- Cost: ₹${booking.booking.priceInr}`);
  }
  if (booking.booking?.timing) {
    bullets.push(`- Timing: ${booking.booking.timing}`);
  }
  if (booking.booking?.capacityPax != null) {
    bullets.push(`- Capacity: ${booking.booking.capacityPax} PAX`);
  }
  if (booking.dateAsOnPoster || booking.date) {
    bullets.push(
      `- Dates: ${booking.dateAsOnPoster || booking.date}${
        booking.time ? ` · ${booking.time}` : ""
      }`
    );
  }
  if (booking.venue || booking.stage) {
    bullets.push(
      `- Venue: ${[booking.venue, booking.stage].filter(Boolean).join(" · ")}`
    );
  }
  if (booking.contact?.phone) {
    bullets.push(`- Contact: ${booking.contact.phone}`);
  }

  const answer = [intro.trim(), "", ...bullets.slice(0, 6)].join("\n");

  return {
    title: name,
    category: "imagi.land",
    answer,
    source:
      booking.source ||
      "imagi.land / Hornbill Music Festival 2026 EDM Stage",
    relatedItems: [
      {
        id: `artist-${booking.slug || name}`,
        title: name,
        category: "artist_lineup",
      },
    ],
    dataSourceUsed: sourceProvider,
  };
}

function isImagiNationArtistDoc(artist: ArtistLineupDoc): boolean {
  const brand = String(artist.brand || "").toLowerCase();
  const event = String(artist.event || "").toLowerCase();
  const stage = String(artist.stage || "").toLowerCase();
  const venue = String(artist.venue || "").toLowerCase();
  const slug = String(artist.slug || "").toLowerCase();
  return (
    /imagi\.?\s*nation/.test(brand) ||
    /imagi\.?\s*nation/.test(slug) ||
    (/imagi\.?\s*land/.test(venue) && /edm/.test(stage)) ||
    (/imagi\.?\s*nation/.test(event) && /edm/.test(stage))
  );
}

function parseImagiDayFromQuery(query: string): number | null {
  // Request-time only (Ask API) — never import this path into prerendered pages.
  return (
    parseHandbookDayFromQuery(query) ??
    resolveFestivalRelativeDay(query, new Date())
  );
}

export function formatArtistLineupResponse(
  artists: ArtistLineupDoc[],
  sourceProvider: "atlas" | "local" = "atlas",
  query: string = ""
): AssistantResponse {
  if (artists.length === 0) {
    return {
      title: "Artist Lineup",
      category: "Artist Lineup",
      answer:
        "The artist lineup catalogue is ready, but no artist entries have been added yet. Check back once the official Hornbill Festival 2026 lineup is published in Ki-Khobor.",
      source: "Ki-Khobor artist lineup catalogue",
      relatedItems: [],
      dataSourceUsed: sourceProvider,
    };
  }

  const qLower = query.toLowerCase();
  const wantsImagi =
    /\bimagi(?:\.?\s*nation|\.?\s*land)?\b|\bedm\s+stage\b/i.test(qLower);
  const askingWhoIsPerforming =
    /who'?s\s+(perf|berf|pref)?orming|whos\s+(perf|berf|pref)?orming|who\s+is\s+(perf|berf|pref)?orming|who\s+are\s+(the\s+)?(artists?|performers?)|(?:perf|berf|pref)orming\s+(today|tonight|tomorrow)|performers?\s+(today|tonight|tomorrow)|artists?\s+(today|tonight|tomorrow)|line\s*-?\s*ups?/i.test(
      qLower
    );
  const requestedDay = parseImagiDayFromQuery(query);

  // Prefer day performances for the schedule list.
  // Exclude overview, artist profiles, and venue bookings (e.g. Tree Cabin).
  const listables = artists.filter(
    (a) =>
      a.includeInLineupSchedule !== false &&
      a.recordType !== "overview" &&
      a.recordType !== "artist_profile" &&
      a.recordType !== "venue_booking" &&
      a.dayNumber != null &&
      (!wantsImagi || isImagiNationArtistDoc(a))
  );
  const pool =
    listables.length > 0
      ? listables
      : artists.filter(
          (a) =>
            a.includeInLineupSchedule !== false &&
            a.recordType !== "venue_booking" &&
            a.recordType !== "artist_profile" &&
            (!wantsImagi || isImagiNationArtistDoc(a))
        );

  // "Who's performing" → artists only (not Children's Park / stage-hours rows).
  const performerPool = askingWhoIsPerforming
    ? pool.filter(
        (a) =>
          a.recordType === "performance" ||
          (!a.recordType && Boolean(a.artistName || a.billingAsOnPoster))
      )
    : pool;
  const effectivePool =
    askingWhoIsPerforming && performerPool.length > 0 ? performerPool : pool;

  const sorted = [...effectivePool].sort((a, b) => {
    const dayA = a.dayNumber ?? 999;
    const dayB = b.dayNumber ?? 999;
    if (dayA !== dayB) return dayA - dayB;
    return artistDisplayName(a).localeCompare(artistDisplayName(b));
  });

  if (sorted.length === 0) {
    return {
      title: wantsImagi ? "imagi.NATION" : "Artist Lineup",
      category: "Artist Lineup",
      answer: wantsImagi
        ? "I don't have verified imagi.NATION lineup rows in the Ki-Khobor catalogue yet. Ask again once Day 1–10 artist billings are published."
        : "The artist lineup catalogue is ready, but no listable performance entries are available yet.",
      source: "Ki-Khobor artist lineup catalogue",
      relatedItems: [],
      dataSourceUsed: sourceProvider,
    };
  }

  const dayScoped =
    requestedDay != null
      ? sorted.filter((artist) => artist.dayNumber === requestedDay)
      : sorted;

  if (requestedDay != null && dayScoped.length === 0) {
    return {
      title: askingWhoIsPerforming
        ? `Day ${requestedDay} Performers`
        : `Day ${requestedDay} Lineup`,
      category: "Artist Lineup",
      answer: askingWhoIsPerforming
        ? `I don't have verified artist billings for Day ${requestedDay} yet. Ask for another day (1–10) or the full imagi.NATION lineup.`
        : `No verified lineup rows for Day ${requestedDay} yet. Ask for another day (1–10).`,
      source: "Ki-Khobor artist lineup catalogue",
      relatedItems: [],
      dataSourceUsed: sourceProvider,
    };
  }

  // Focused day card — artists for that day only (imagi when asked).
  if (askingWhoIsPerforming && requestedDay != null) {
    const bullets = dayScoped.slice(0, 8).map((artist) => {
      const name =
        artist.billingAsOnPoster || artistDisplayName(artist);
      const bits = [
        artist.time,
        artist.stage || artist.venue || "EDM Stage",
      ].filter(Boolean);
      return `- ${name}${bits.length ? ` · ${bits.join(" · ")}` : ""}`;
    });
    const relative =
      /\btoday\b/i.test(qLower)
        ? "today"
        : /\btonight\b/i.test(qLower)
          ? "tonight"
          : /\btomorrow\b/i.test(qLower)
            ? "tomorrow"
            : `Day ${requestedDay}`;
    const scope = wantsImagi ? "imagi.NATION EDM Stage" : "artist lineup";
    return {
      title: wantsImagi
        ? `imagi.NATION — Day ${requestedDay}`
        : `Performers — Day ${requestedDay}`,
      category: "Artist Lineup",
      answer: [
        `Verified ${scope} artists for ${relative} (Day ${requestedDay}, December ${requestedDay} 2026):`,
        "",
        ...bullets,
      ].join("\n"),
      source: "Ki-Khobor artist lineup catalogue",
      relatedItems: dayScoped.slice(0, 4).map((artist) => ({
        id: `artist-${artist.slug || artistDisplayName(artist)}`,
        title: artistDisplayName(artist),
        category: "artist_lineup",
      })),
      dataSourceUsed: sourceProvider,
    };
  }

  const byDay = new Map<number, ArtistLineupDoc[]>();
  for (const artist of dayScoped) {
    const day = artist.dayNumber ?? 0;
    const bucket = byDay.get(day) ?? [];
    bucket.push(artist);
    byDay.set(day, bucket);
  }

  const dayNumbers = [...byDay.keys()].filter((day) => day >= 1).sort((a, b) => a - b);
  const sampleVenue =
    dayScoped.find((a) => a.venue)?.venue ||
    dayScoped.find((a) => a.stage)?.stage ||
    "imagi.LAND, Kisama";
  const sampleStage =
    dayScoped.find((a) => a.stage)?.stage || "EDM Stage";
  const sampleTime = dayScoped.find((a) => a.time)?.time;

  const intro = wantsImagi
    ? requestedDay != null
      ? `imagi.NATION Day ${requestedDay} has verified EDM Stage billings in the Ki-Khobor artist lineup.`
      : `imagi.NATION returns for Hornbill Festival 2026 with a verified EDM Stage lineup across Days ${dayNumbers[0] ?? 1}–${dayNumbers[dayNumbers.length - 1] ?? 10}.`
    : requestedDay != null
      ? `Verified Hornbill Festival 2026 lineup for Day ${requestedDay}.`
      : `Here is a concise snapshot of the verified Hornbill Festival 2026 artist lineup. Ask for today or a specific Day 1–10 for that night's artists only.`;

  const bullets: string[] = [];
  if (wantsImagi && requestedDay == null) {
    bullets.push(`- Venue: ${sampleVenue}`);
    bullets.push(`- Stage: ${sampleStage}`);
    if (sampleTime) bullets.push(`- Typical timing: ${sampleTime}`);
  }

  const metaCount = bullets.length;
  const includeMoreTip = !requestedDay && dayNumbers.length > 3;
  const dayBudget = Math.max(1, 6 - metaCount - (includeMoreTip ? 1 : 0));
  const daysForBullets = dayNumbers.slice(0, dayBudget);
  for (const day of daysForBullets) {
    const rows = byDay.get(day) ?? [];
    const names = rows
      .map((artist) => artist.billingAsOnPoster || artistDisplayName(artist))
      .filter(Boolean)
      .slice(0, requestedDay != null ? 8 : 4);
    const time = rows.find((artist) => artist.time)?.time;
    const detail = [names.join(", "), time].filter(Boolean).join(" · ");
    if (detail) bullets.push(`- Day ${day}: ${detail}`);
  }

  if (includeMoreTip) {
    bullets.push(
      `- Tip: Ask “who’s performing today” or a specific Day 1–10 for that night only.`
    );
  }

  const answer = [intro, "", ...bullets.slice(0, 6)].join("\n");

  return {
    title: wantsImagi
      ? requestedDay != null
        ? `imagi.NATION — Day ${requestedDay}`
        : "imagi.NATION — EDM Stage Lineup"
      : requestedDay != null
        ? `Artist Lineup — Day ${requestedDay}`
        : "Artist Lineup — Hornbill Festival 2026",
    category: "Artist Lineup",
    answer,
    source: "Ki-Khobor artist lineup catalogue",
    relatedItems: dayScoped.slice(0, 4).map((artist) => ({
      id: `artist-${artist.slug || artistDisplayName(artist)}`,
      title: artistDisplayName(artist),
      category: "artist_lineup",
    })),
    dataSourceUsed: sourceProvider,
  };
}

type MusicFestivalOverviewDoc = {
  slug?: string;
  title?: string;
  venue?: string | null;
  schedule?: string | null;
  dates?: string | null;
  lineup?: string[] | null;
  notes?: string | null;
  source?: string | null;
  performances?: Array<{
    day?: number;
    date?: string;
    artiste?: string;
    district?: string;
  }> | null;
};

function parseArtistsFromEnrichmentDescription(
  description: string | null | undefined
): string[] {
  if (!description) return [];
  const featuring = description.match(
    /featuring\s+(.+?)(?:\.|$)/i
  );
  const raw = featuring?.[1] || "";
  if (!raw) return [];
  return raw
    .split(/,|\band\b/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 1);
}

type MusicFestivalDayLineup = {
  slug?: string;
  title?: string;
  dayNumber?: number;
  dateLabel?: string;
  theme?: string;
  artists?: string[];
  venue?: string | null;
  time?: string | null;
  timeAsOnPoster?: string | null;
  source?: string | null;
};

/**
 * Structured Hornbill Music Festival answer from `Music_Festival`
 * (Unity Plaza day lineups). Separate from imagi.NATION EDM Stage.
 */
export function formatHornbillMusicFestivalResponse(params: {
  query: string;
  day: number | null;
  toyota: MusicFestivalOverviewDoc | null;
  busking: MusicFestivalOverviewDoc | null;
  dayHighlight?: {
    name?: string;
    description?: string;
    timeAsOnSheet?: string | null;
    venue?: string | null;
  } | null;
  musicDay?: MusicFestivalDayLineup | null;
  musicDays?: MusicFestivalDayLineup[];
  sourceProvider?: "atlas" | "local";
}): AssistantResponse {
  const {
    query,
    day,
    toyota,
    busking,
    dayHighlight = null,
    musicDay = null,
    musicDays = [],
    sourceProvider = "atlas",
  } = params;
  const qLower = query.toLowerCase();
  const wantsBuskingOnly = /busking|coca-?cola/i.test(qLower);
  const wantsArtists =
    /who'?s|whos|who\s+is|who\s+are|artist|perform|line\s*-?\s*up|roster/i.test(
      qLower
    );
  const wantsFullRoster =
    /full\s+line\s*-?up|master\s+roster|all\s+artists|complete\s+list/i.test(
      qLower
    );
  const relativeLabel = /\btoday\b/i.test(qLower)
    ? "today"
    : /\btonight\b/i.test(qLower)
      ? "tonight"
      : /\btomorrow\b/i.test(qLower)
        ? "tomorrow"
        : day != null
          ? `Day ${day}`
          : null;

  const buskingToday =
    day != null
      ? (busking?.performances || []).filter((p) => p.day === day)
      : [];
  const highlightArtists = parseArtistsFromEnrichmentDescription(
    dayHighlight?.description
  );
  const dayArtists = (musicDay?.artists || []).filter(Boolean);
  const hasMusicFestivalDay = dayArtists.length > 0;
  const roster = (toyota?.lineup || []).filter(Boolean);
  const rosterBudget = wantsFullRoster ? 24 : wantsArtists ? 16 : 10;

  const bullets: string[] = [];

  if (!wantsBuskingOnly) {
    bullets.push(
      `- Main stage: ${toyota?.title || "Toyota Hornbill Music Festival"}`
    );
    bullets.push(
      `- Venue: ${musicDay?.venue || toyota?.venue || "Unity Plaza, Kisama"}`
    );
    bullets.push(
      `- Timing: ${
        musicDay?.time ||
        musicDay?.timeAsOnPoster ||
        toyota?.schedule ||
        "5:00 PM onwards"
      }`
    );
    if (musicDay?.theme) {
      bullets.push(`- Theme: ${musicDay.theme}`);
    }
    if (musicDay?.dateLabel) {
      bullets.push(`- Date: ${musicDay.dateLabel}`);
    }
  }

  // Primary: day artists from Music_Festival collection.
  if (!wantsBuskingOnly && hasMusicFestivalDay) {
    bullets.push(
      `- Artists ${relativeLabel ? `(${relativeLabel})` : `Day ${day}`}:`
    );
    for (const name of dayArtists) {
      bullets.push(`  · ${name}`);
    }
  } else if (!wantsBuskingOnly && highlightArtists.length > 0) {
    bullets.push(
      `- ${dayHighlight?.name || `Day ${day} highlight`} (${dayHighlight?.timeAsOnSheet || "as scheduled"}):`
    );
    for (const name of highlightArtists.slice(0, 10)) {
      bullets.push(`  · ${name}`);
    }
  } else if (
    !wantsBuskingOnly &&
    day == null &&
    musicDays.length > 0 &&
    (wantsArtists || wantsFullRoster)
  ) {
    for (const d of musicDays.slice(0, 5)) {
      const names = (d.artists || []).slice(0, 6).join(", ");
      if (!names) continue;
      bullets.push(
        `- Day ${d.dayNumber}${d.theme ? ` (${d.theme})` : ""}: ${names}${(d.artists || []).length > 6 ? "…" : ""}`
      );
    }
  }

  if (busking && (wantsBuskingOnly || (!hasMusicFestivalDay && day != null) || wantsBuskingOnly)) {
    if (day != null && buskingToday.length > 0) {
      bullets.push(
        `- Coca-Cola Busking Zone (${relativeLabel || `Day ${day}`}):`
      );
      for (const act of buskingToday.slice(0, 8)) {
        const who = act.artiste || "Artist TBA";
        const where = act.district ? ` (${act.district})` : "";
        bullets.push(`  · ${who}${where}`);
      }
    } else if (wantsBuskingOnly) {
      bullets.push(
        `- Coca-Cola Busking Zone: ${busking.venue || "Unity Plaza, Kisama"}`
      );
      bullets.push(`- Dates: ${busking.dates || "2–10 Dec 2026"}`);
      bullets.push(`- Tip: Ask for today or a Day 2–10 busking list.`);
    }
  }

  // If a specific day was asked but Music_Festival has no day doc, do NOT dump
  // the old undated master roster as "tonight/today" artists.
  if (!wantsBuskingOnly && day != null && !hasMusicFestivalDay) {
    if (musicDays.length > 0) {
      const available = musicDays
        .map((d) => d.dayNumber)
        .filter((n): n is number => typeof n === "number")
        .join(", ");
      bullets.push(
        `- Day ${day} main-stage lineup is not in Music_Festival yet. Verified days available: ${available || "none"}.`
      );
    } else if (wantsFullRoster && roster.length > 0) {
      bullets.push(
        `- Undated master roster only (${roster.length} acts) — not a Day ${day} billing:`
      );
      for (const name of roster.slice(0, rosterBudget)) {
        bullets.push(`  · ${name}`);
      }
    }
  } else if (
    !wantsBuskingOnly &&
    day == null &&
    !hasMusicFestivalDay &&
    roster.length > 0 &&
    (wantsArtists || wantsFullRoster)
  ) {
    bullets.push(
      `- Main-stage artists (${roster.length} on the undated master roster):`
    );
    for (const name of roster.slice(0, rosterBudget)) {
      bullets.push(`  · ${name}`);
    }
    if (roster.length > rosterBudget) {
      bullets.push(
        `  · …and ${roster.length - rosterBudget} more. Ask for a specific day for the Music_Festival lineup.`
      );
    }
  }

  if (bullets.length === 0) {
    bullets.push(
      "- Verified Hornbill Music Festival details are not available in the catalogue yet."
    );
  }

  const titleDay =
    day != null ? ` — Day ${day}` : relativeLabel ? ` — ${relativeLabel}` : "";
  const intro = wantsBuskingOnly
    ? `Coca-Cola Busking Zone${titleDay} (Hornbill Music Festival, Unity Plaza).`
    : `Hornbill Music Festival${titleDay} at Unity Plaza, Kisama — separate from imagi.NATION EDM Stage.`;

  return {
    title: wantsBuskingOnly
      ? `Busking Zone${titleDay}`
      : `Hornbill Music Festival${titleDay}`,
    category: "Hornbill Music Festival",
    answer: [intro, "", ...bullets.slice(0, 28)].join("\n"),
    source:
      musicDay?.source ||
      toyota?.source ||
      busking?.source ||
      "Music_Festival catalogue",
    relatedItems: [
      musicDay
        ? {
            id: `mf-day-${musicDay.slug || musicDay.dayNumber}`,
            title: musicDay.title || `Day ${musicDay.dayNumber}`,
            category: "music_festival",
          }
        : null,
      toyota
        ? {
            id: `mf-${toyota.slug || "toyota"}`,
            title: toyota.title || "Toyota Hornbill Music Festival",
            category: "music_festival",
          }
        : null,
    ].filter(Boolean) as Array<{ id: string; title: string; category: string }>,
    dataSourceUsed: sourceProvider,
  };
}

export type TicketTypeDoc = {
  slug?: string;
  ticketKey?: string;
  title?: string;
  eventName?: string;
  eventKind?: string;
  fareInr?: number;
  fareLabel?: string;
  venue?: string;
  validity?: string;
  validDatesLabel?: string;
  timing?: string;
  description?: string;
  bookingUrl?: string;
  bookingLabel?: string;
  source?: string | null;
};

export type TicketBookingLinksDoc = {
  links?: Array<{
    eventKind?: string;
    label?: string;
    url?: string;
    fareInr?: number;
  }>;
  source?: string | null;
};

/** Tickets_information — keep Festival vs Music Festival URLs separate. */
export function formatTicketsInformationResponse(params: {
  query: string;
  ticketTypes: TicketTypeDoc[];
  bookingLinks?: TicketBookingLinksDoc | null;
  sourceProvider?: "atlas" | "local";
}): AssistantResponse {
  const {
    query,
    ticketTypes,
    bookingLinks = null,
    sourceProvider = "atlas",
  } = params;
  const qLower = query.toLowerCase();
  const wantsMusic =
    /music\s+fest|₹\s?200|rs\.?\s*200|main\s+arena|5\s*:\s*00\s*pm|5\s*pm/i.test(
      qLower
    ) && !/general\s+pass|₹\s?150|rs\.?\s*150|main\s+festival/i.test(qLower);
  const wantsFestivalOnly =
    /general\s+pass|₹\s?150|rs\.?\s*150|main\s+festival|festival\s+pass/i.test(
      qLower
    ) && !/music\s+fest/i.test(qLower);

  const festival =
    ticketTypes.find((t) => t.eventKind === "hornbill_festival") || null;
  const music =
    ticketTypes.find((t) => t.eventKind === "hornbill_music_festival") || null;

  const selected = wantsMusic
    ? music
      ? [music]
      : []
    : wantsFestivalOnly
      ? festival
        ? [festival]
        : []
      : [festival, music].filter(Boolean) as TicketTypeDoc[];

  const bullets: string[] = [];
  for (const ticket of selected) {
    bullets.push(`- ${ticket.title || ticket.eventName || "Ticket"}`);
    if (ticket.fareLabel || ticket.fareInr != null) {
      bullets.push(
        `  · Price: ${ticket.fareLabel || `₹${ticket.fareInr}`}`
      );
    }
    if (ticket.venue) bullets.push(`  · Venue / access: ${ticket.venue}`);
    if (ticket.timing) bullets.push(`  · Timing: ${ticket.timing}`);
    if (ticket.validDatesLabel) {
      bullets.push(`  · Dates: ${ticket.validDatesLabel}`);
    }
    if (ticket.validity) bullets.push(`  · Validity: ${ticket.validity}`);
    if (ticket.bookingUrl) {
      bullets.push(
        `  · Book here: ${ticket.bookingUrl}`
      );
    }
  }

  if (!wantsMusic && !wantsFestivalOnly && festival && music) {
    bullets.push(
      "- Important: these are two different tickets with two different booking links — do not mix them."
    );
  }

  if (selected.length === 0 && bookingLinks?.links?.length) {
    for (const link of bookingLinks.links) {
      bullets.push(
        `- ${link.label || link.eventKind}: ${link.url || "URL TBA"}`
      );
    }
  }

  if (bullets.length === 0) {
    bullets.push(
      "- Verified ticket details are not available in Tickets_information yet."
    );
  }

  const title = wantsMusic
    ? "Hornbill Music Festival Tickets"
    : wantsFestivalOnly
      ? "Hornbill Festival Tickets"
      : "Hornbill Festival & Music Festival Tickets";

  const intro = wantsMusic
    ? "Hornbill Music Festival tickets (Main Arena) — separate from the ₹150 Main Festival pass and from imagi.NATION."
    : wantsFestivalOnly
      ? "Hornbill Festival General Pass — Main Festival entry (separate from Music Festival tickets)."
      : "Two ticket products for Hornbill 2026. Use the matching AHIBI link for each.";

  return {
    title,
    category: "Tickets",
    answer: [intro, "", ...bullets.slice(0, 18)].join("\n"),
    source:
      selected[0]?.source ||
      bookingLinks?.source ||
      "Tickets_information catalogue",
    relatedItems: selected.slice(0, 2).map((t) => ({
      id: `ticket-${t.slug || t.ticketKey || t.title}`,
      title: t.title || t.eventName || "Ticket",
      category: "tickets",
    })),
    dataSourceUsed: sourceProvider,
  };
}

export type HeliServiceDoc = {
  slug?: string;
  title?: string;
  fareInr?: number;
  fareLabel?: string;
  duration?: string;
  seatsPerDay?: number;
  departures?: string[];
  scheduleWindows?: string[];
  routes?: string[];
  notes?: string;
  serviceDates?: string;
  contact?: {
    phones?: string[];
    website?: string;
    bookingUrls?: { ahibi?: string; helitaxii?: string };
  };
  source?: string | null;
};

export type HeliOverviewDoc = {
  title?: string;
  summary?: string;
  serviceDates?: string;
  contact?: HeliServiceDoc["contact"];
  source?: string | null;
};

/** Aihibi_Heli_Taxi — helicopter shuttle / joyride services. */
export function formatHeliTaxiResponse(params: {
  query: string;
  overview?: HeliOverviewDoc | null;
  services: HeliServiceDoc[];
  contact?: HeliServiceDoc["contact"] | null;
  sourceProvider?: "atlas" | "local";
}): AssistantResponse {
  const {
    query,
    overview = null,
    services,
    contact = null,
    sourceProvider = "atlas",
  } = params;
  const qLower = query.toLowerCase();
  const wantsShuttle = /shuttle|dimapur|sector/i.test(qLower);
  const wantsDzukou = /dzukou/i.test(qLower);
  const wantsKohimaSky = /kohima\s+by\s+sky|kohima\s+joyride/i.test(qLower);

  let list = services;
  if (wantsDzukou) {
    list = services.filter((s) => /dzukou/i.test(s.title || s.slug || ""));
  } else if (wantsKohimaSky) {
    list = services.filter((s) =>
      /kohima\s+by\s+sky/i.test(s.title || s.slug || "")
    );
  } else if (wantsShuttle) {
    list = services.filter((s) => /shuttle/i.test(s.title || s.slug || ""));
  }
  if (list.length === 0) list = services;

  const bullets: string[] = [];
  if (overview?.serviceDates || list[0]?.serviceDates) {
    bullets.push(
      `- Service dates: ${overview?.serviceDates || list[0]?.serviceDates}`
    );
  }
  bullets.push("- All fares inclusive of GST; bookings subject to seat availability.");

  for (const svc of list.slice(0, 3)) {
    bullets.push(`- ${svc.title || "Helicopter service"}`);
    if (svc.fareLabel || svc.fareInr != null) {
      bullets.push(`  · Fare: ${svc.fareLabel || `₹${svc.fareInr}`}`);
    }
    if (svc.duration) bullets.push(`  · Duration: ${svc.duration}`);
    if (svc.departures?.length) {
      bullets.push(`  · Departures: ${svc.departures.join(" & ")}`);
    }
    if (svc.scheduleWindows?.length) {
      bullets.push(`  · Schedule: ${svc.scheduleWindows.join("; ")}`);
    }
    if (svc.seatsPerDay != null) {
      bullets.push(`  · Seats/day: ${svc.seatsPerDay}`);
    }
  }

  const phones = contact?.phones || list[0]?.contact?.phones || [];
  const booking =
    contact?.bookingUrls || list[0]?.contact?.bookingUrls || null;
  if (booking?.ahibi) bullets.push(`- Book (AHIBI): ${booking.ahibi}`);
  if (booking?.helitaxii) {
    bullets.push(`- Book (HeliTaxii): ${booking.helitaxii}`);
  }
  if (phones.length) bullets.push(`- Enquiries: ${phones.join(" / ")}`);

  return {
    title: overview?.title || "Helicopter Services — Hornbill 2026",
    category: "Helicopter Services",
    answer: [
      overview?.summary ||
        "AHIBI / HeliTaxii helicopter services for Hornbill Festival 2026.",
      "",
      ...bullets.slice(0, 20),
    ].join("\n"),
    source: list[0]?.source || "Aihibi_Heli_Taxi catalogue",
    relatedItems: list.slice(0, 3).map((s) => ({
      id: `heli-${s.slug || s.title}`,
      title: s.title || "Heli service",
      category: "helicopter_services",
    })),
    dataSourceUsed: sourceProvider,
  };
}

export function formatFestivalPartnersResponse(
  partners: Array<{
    title?: string;
    name?: string;
    slug?: string;
    content?: string;
    attributes?: Record<string, unknown>;
  }>,
  sourceProvider: "atlas" | "local" = "atlas"
): AssistantResponse {
  const names = partners
    .map((p) => (p.title || p.name || p.slug || "").trim())
    .filter(Boolean);
  const unique = [...new Set(names)];
  if (unique.length === 0) {
    return {
      title: "Festival Partners",
      category: "Partners",
      answer:
        "I don't have a verified partner list published in the Ki-Khobor catalogue yet.",
      source: "Hornbill Festival 2026 information catalogue",
      relatedItems: [],
      dataSourceUsed: sourceProvider,
    };
  }

  const bullets = unique.slice(0, 14).map((name) => `- ${name}`);
  const more =
    unique.length > 14
      ? `\n- …and ${unique.length - 14} more verified partners.`
      : "";

  return {
    title: "Festival Partners",
    category: "Partners",
    answer: [
      "Verified Hornbill Festival 2026 partners / sponsors:",
      "",
      ...bullets,
    ].join("\n") + more,
    source: "Hornbill Festival 2026 information catalogue",
    relatedItems: partners.slice(0, 4).map((p) => ({
      id: `partner-${p.slug || p.title || p.name}`,
      title: p.title || p.name || p.slug || "Partner",
      category: "festival_partner",
    })),
    dataSourceUsed: sourceProvider,
  };
}

export function formatTribeAggregateResponse(
  tribes: TribeLike[],
  intent: "count" | "list",
  sourceProvider: "atlas" | "local" = "atlas"
): AssistantResponse {
  const cleanName = (t: TribeLike) =>
    t.name ||
    asString(t.attributes?.tribeName) ||
    t.title?.replace(/\s+Tribe$/i, "") ||
    t.slug ||
    "";

  const sorted = [...tribes].sort((a, b) => cleanName(a).localeCompare(cleanName(b)));
  const nagaList = numberedOfficialTribeNames(NAGA_TRIBE_SLUGS);
  const nonNagaList = numberedOfficialTribeNames(NON_NAGA_INDIGENOUS_TRIBE_SLUGS);

  const intro =
    intent === "count"
      ? `Nagaland officially recognises ${OFFICIAL_NAGA_TRIBE_COUNT} Official Naga Tribes and ${OFFICIAL_NON_NAGA_INDIGENOUS_TRIBE_COUNT} Recognised Non-Naga indigenous tribes.`
      : `Here are Nagaland’s officially recognised indigenous communities, grouped clearly:`;

  const answer =
    `${intro}\n\n` +
    `Official Naga Tribes (${OFFICIAL_NAGA_TRIBE_COUNT}):\n${nagaList}\n\n` +
    `Recognised Non-Naga Indigenous Tribes (${OFFICIAL_NON_NAGA_INDIGENOUS_TRIBE_COUNT}):\n${nonNagaList}\n\n` +
    `Note: Hornbill Festival cultural programmes commonly feature 18 troupes (the ${OFFICIAL_NAGA_TRIBE_COUNT} Official Naga Tribes plus Garo, Kachari and Kuki). Mikir is also a Recognised Non-Naga indigenous tribe.`;

  return {
    title: "Indigenous Tribes of Nagaland",
    category: "Culture & Tribes",
    answer,
    source: "Govt. of Nagaland / IPR Basic Facts; Hornbill Festival Official Handbook",
    relatedItems: sorted.slice(0, 4).map((t) => ({
      id: `tribe-${t.slug || t.id}`,
      title: `${cleanName(t)} Tribe`,
      category: "tribe_profile",
    })),
    dataSourceUsed: sourceProvider,
  };
}

export type CulturalUpdatesDayDoc = {
  slug?: string;
  title?: string;
  dayNumber?: number;
  date?: string;
  dateLabel?: string;
  theme?: string;
  timeSlot?: string;
  venue?: string;
  performances?: Array<{
    sn?: number;
    troupe?: string;
    tribeSlug?: string;
    itemTitle?: string;
    itemType?: string;
    itemAsOnSheet?: string;
    durationMinutes?: number;
  }>;
  additionalNotes?: string[];
  notes?: string[];
  source?: string | null;
  performanceCount?: number;
};

/** Cultural_Updates — day cultural programme / Cultural Connect line-up. */
export function formatCulturalUpdatesResponse(params: {
  query: string;
  day: number | null;
  dayDoc: CulturalUpdatesDayDoc;
  sourceProvider?: "atlas" | "local";
}): AssistantResponse {
  const { dayDoc, day, sourceProvider = "atlas" } = params;
  const dayNum = dayDoc.dayNumber ?? day;
  const performances = [...(dayDoc.performances || [])].sort(
    (a, b) => (a.sn ?? 99) - (b.sn ?? 99)
  );

  const bullets: string[] = [];
  if (dayDoc.theme) bullets.push(`- Theme: ${dayDoc.theme}`);
  if (dayDoc.dateLabel || dayDoc.date) {
    bullets.push(`- Date: ${dayDoc.dateLabel || dayDoc.date}`);
  }
  if (dayDoc.timeSlot) bullets.push(`- Time: ${dayDoc.timeSlot}`);
  if (dayDoc.venue) bullets.push(`- Venue: ${dayDoc.venue}`);
  bullets.push("");
  bullets.push("Performance schedule:");

  for (const p of performances) {
    const label = p.itemAsOnSheet || p.itemTitle || "Performance";
    const mins =
      p.durationMinutes != null ? ` — ${p.durationMinutes} min` : "";
    bullets.push(
      `${p.sn ?? "•"}. ${p.troupe || "Cultural Troupe"}: ${label}${mins}`
    );
  }

  const notes = dayDoc.additionalNotes || dayDoc.notes || [];
  if (notes.length > 0) {
    bullets.push("");
    bullets.push("Notes:");
    for (const note of notes) bullets.push(`- ${note}`);
  }

  return {
    title:
      dayDoc.title ||
      (dayNum != null
        ? `Day ${String(dayNum).padStart(2, "0")} Cultural Programme`
        : "Cultural Programme"),
    category: "Cultural Updates",
    answer: bullets.join("\n"),
    source: dayDoc.source || "Cultural_Updates catalogue",
    relatedItems: [
      {
        id: `cultural-day-${dayDoc.slug || dayNum || "update"}`,
        title:
          dayDoc.title ||
          (dayNum != null ? `Day ${dayNum} Cultural Programme` : "Cultural Programme"),
        category: "cultural_updates",
      },
    ],
    dataSourceUsed: sourceProvider,
  };
}

/** Handbook 2026 schedule / competition / Cultural Connect answer. */
export function formatHandbookScheduleResponse(params: {
  query: string;
  day: number | null;
  events: Array<{
    name?: string;
    venue?: string;
    start?: string | null;
    end?: string | null;
    timeAsOnSheet?: string | null;
    onwards?: boolean;
    dateLabel?: string;
    eventCategory?: string;
  }>;
  overview?: {
    title?: string;
    name?: string;
    phases?: Array<{ name?: string; dates?: string; troupes?: string[] }>;
    notes?: string[];
    activities?: string[];
    venue?: string;
    timeAsOnSheet?: string | null;
  } | null;
  promo?: {
    name?: string;
    title?: string;
    venue?: string;
    dates?: string[];
    timeAsOnSheet?: string | null;
    activities?: string[];
  } | null;
}): AssistantResponse {
  const { query, day, events, overview, promo } = params;
  const qLower = query.toLowerCase();
  const wantsCompetitions =
    /competition|championship|wrestling|angling|pickleball|darts|e-?sports|war\s+cry|tug\s+of\s+war|chef|badminton/i.test(
      qLower
    );
  const wantsCultural =
    /cultural\s+connect|cultural\s+troupe|cultural\s+programme|cultural\s+performances?/i.test(
      qLower
    );
  const wantsMithun = /mithun|porba/i.test(qLower);
  const wantsOpening = /opening\s+ceremony/i.test(qLower);
  const wantsClosing = /closing\s+ceremony/i.test(qLower);

  if (wantsCultural && overview) {
    const phaseLines = (overview.phases || []).map((phase) => {
      const troupes = (phase.troupes || []).join(", ");
      return `• ${phase.name || "Phase"} (${phase.dates || "dates TBA"}): ${troupes}`;
    });
    const notes = (overview.notes || []).map((n) => `• ${n}`).join("\n");
    return {
      title: overview.title || "Cultural Connect",
      category: "Festival Schedule",
      answer:
        `${overview.title || "Cultural Connect — Tribal Cultural Extravaganza"}\n` +
        `Venue: ${overview.venue || "Unity Plaza, Naga Heritage Village, Kisama"}\n\n` +
        `${phaseLines.join("\n")}` +
        (notes ? `\n\nNotes:\n${notes}` : ""),
      source: "Hornbill Festival Handbook 2026",
      relatedItems: [],
      dataSourceUsed: "atlas",
    };
  }

  if (wantsMithun && promo) {
    const acts = (promo.activities || []).map((a) => `• ${a}`).join("\n");
    return {
      title: promo.name || promo.title || "Nagami Mithun Fest",
      category: "Festival Schedule",
      answer:
        `${promo.name || promo.title}\n` +
        `Venue: ${promo.venue || "Porba Village"}\n` +
        `Timing: ${promo.timeAsOnSheet || "10:00 AM onwards"}\n` +
        `Dates: ${(promo.dates || []).join(", ") || "4–5 December 2026"}\n\n` +
        (acts ? `Activities:\n${acts}` : ""),
      source: "Hornbill Festival Handbook 2026",
      relatedItems: [],
      dataSourceUsed: "atlas",
    };
  }

  const filtered = wantsCompetitions
    ? events.filter((e) =>
        /competition|championship|wrestling|angling|pickleball|darts|e-?sports|war\s+cry|tug\s+of\s+war|chef|badminton|martyrs|apukhu|fire\s+making|standing\s+board|dog\s+show|football|ifl/i.test(
          `${e.name || ""} ${e.eventCategory || ""}`
        )
      )
    : wantsOpening
      ? events.filter((e) => /opening\s+ceremony/i.test(String(e.name || "")))
      : wantsClosing
        ? events.filter((e) => /closing\s+ceremony/i.test(String(e.name || "")))
        : events;

  const list = filtered.length > 0 ? filtered : events;
  if (list.length === 0) {
    return {
      title: "Hornbill Festival 2026 Dates",
      category: "Festival Schedule",
      answer:
        "According to the Hornbill Festival Handbook 2026, the festival runs from 1–10 December 2026 (10 days) at Kisama Heritage Village (Unity Plaza) and partner venues across Nagaland.\n\n" +
        "- Dates: 1–10 December 2026\n" +
        "- Duration: 10 days\n" +
        "- Main venue: Kisama Heritage Village (Unity Plaza)\n" +
        "- Tip: Ask for a specific day (for example, Day 1 or Day 5 competitions) for the verified daily programme.",
      source: "Hornbill Festival Handbook 2026",
      relatedItems: [],
      dataSourceUsed: "atlas",
    };
  }

  const label = wantsOpening
    ? "Official Opening Ceremony — Hornbill Festival 2026"
    : wantsClosing
      ? "Official Closing Ceremony — Hornbill Festival 2026"
      : day
        ? list[0]?.dateLabel || `Day ${day} — December ${day}, 2026`
        : "Hornbill Festival 2026 programme";

  const culturalFocused = /cultural\s+performances?/i.test(qLower)
    ? list.filter((e) =>
        /cultural|troupe|performance|dance|music|folk|connect/i.test(
          `${e.name || ""} ${e.eventCategory || ""}`
        )
      )
    : [];
  const displayList =
    culturalFocused.length > 0 ? culturalFocused : list;
  const lineBudget = day ? 10 : 8;
  const lines = displayList.slice(0, lineBudget).map((doc) => {
    const time =
      doc.timeAsOnSheet ||
      (() => {
        const m = String(doc.start || "").match(/T(\d{2}):(\d{2})/);
        if (!m) return "Time as per handbook";
        let h = Number(m[1]);
        const min = m[2];
        const ap = h >= 12 ? "PM" : "AM";
        h = h % 12 || 12;
        const start = `${h}:${min} ${ap}`;
        return doc.onwards ? `${start} onwards` : start;
      })();
    return `• ${time} — ${doc.name} @ ${doc.venue || "Venue as per handbook"}`;
  });

  const more =
    displayList.length > lineBudget
      ? `\n\n…and ${displayList.length - lineBudget} more. Ask a narrower question (e.g. competitions or a specific venue) for a shorter list.`
      : "";

  return {
    title: wantsOpening
      ? "Opening Ceremony"
      : wantsClosing
        ? "Closing Ceremony"
        : wantsCompetitions
          ? day
            ? `Day ${day} Competitions`
            : "Hornbill 2026 Competitions"
          : day
            ? `Day ${day} Schedule`
            : "Hornbill Festival 2026 Schedule",
    category: "Festival Schedule",
    answer: `${label}\n\n${lines.join("\n")}${more}`,
    source: "Hornbill Festival Handbook 2026",
    relatedItems: [],
    dataSourceUsed: "atlas",
  };
}

// ---------------------------------------------------------------------------
// Gemini Response Synthesis (Grounded in Retrieved Context)
// ---------------------------------------------------------------------------

export async function synthesizeGroundedResponse(
  question: string,
  records: RetrievedRecord[],
  conversationHistory: ConversationTurn[] = [],
  sourceProvider: "atlas" | "local" = "atlas"
): Promise<AssistantResponse> {
  if (records.length === 0) {
    return buildMissingInfoResponse(question);
  }

  const primary = records[0];
  const contextBlocks = records.map((r) => {
    let block = `[TITLE: ${r.title} | CATEGORY: ${r.category}]\n${r.content}`;
    if (r.attributes && Object.keys(r.attributes).length > 0) {
      block += `\nAttributes: ${JSON.stringify(r.attributes)}`;
    }
    return block;
  }).join("\n\n---\n\n");

  // Format recent conversation history for prompt
  const historyText = conversationHistory
    .slice(-4)
    .map((m) => `${m.role.toUpperCase()}: ${m.text}`)
    .join("\n");

  const prompt = `You are an AI assistant for the Ki-Khobor × Hornbill Festival 2026 platform.
Answer the user's question accurately and politely using ONLY the verified knowledge base context below.

STRICT GROUNDING:
1. Answer using ONLY the facts present in the CONTEXT below.
2. Do NOT invent festival dates, tribal information, performers, prices, stages, or schedules.
3. If the inquiry is NOT covered in the context, say clearly: "I don't have that specific information in the Ki-Khobor knowledge base."
4. If a field is missing or unavailable, say so honestly rather than guessing.
5. Keep your tone informative, warm, and respectful of Naga culture.
6. Prefer Hornbill Festival Handbook 2026 facts for general schedules, competitions, and Cultural Connect. Prefer artist_lineup facts for imagi.NATION / EDM Stage. Do not present 2025 programme details as the 2026 schedule.
7. If context marks dates or claims as unverified, unconfirmed, or requiring official confirmation, say so clearly and do not restate them as official facts.
8. Never rank, compare, or declare any tribe as better, worse, superior, or inferior to another. Present tribes with equal respect only.
9. Do NOT invent tribe-specific disclaimers (for example about the Angami tribe) unless the user asked about that tribe. Answer the question directly from the best matching context title.
10. Never mention MongoDB, collection names, raw source tags, workbook paths, or bracketed citations in the answer.

ANSWER FORMAT (required for multi-detail answers):
- Target about 60–140 words: not a one-line stub and not a dense wall of text.
- Start with 1–2 crisp sentences that directly answer the question.
- Then add 3–6 scannable bullet lines using exactly this shape: "- Label: Detail"
- Separate the intro and bullets with a blank line.
- Do NOT use asterisk characters (* or **), markdown headings, numbered lists, or long unbroken paragraphs.
- For short conversational replies (greeting / thanks), a brief sentence without bullets is fine.

${historyText ? `RECENT CONVERSATION:\n${historyText}\n\n` : ""}KNOWLEDGE BASE CONTEXT:
${contextBlocks}

USER QUESTION:
${question}`;

  try {
    const gemini = getGeminiClient();
    const callPromise = gemini.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => reject(new Error("Gemini response timeout")), 8000);
      if (typeof timer.unref === "function") timer.unref();
    });

    const response = await Promise.race([callPromise, timeoutPromise]);
    const answer = response.text?.trim() || primary.content || "Information available.";

    const relatedItems = records.slice(1, 4).map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
    }));

    return {
      title: primary.title,
      category: primary.category.replace(/_/g, " "),
      answer,
      source: primary.source || "Hornbill Festival Official Handbook",
      attributes: primary.attributes,
      relatedItems,
      dataSourceUsed: sourceProvider,
    };
  } catch (err) {
    console.warn("[ResponseBuilder] Gemini synthesis failed/timed out, falling back to direct document text:", err);
    // Fall back to clean primary document content without LLM rewrite
    const relatedItems = records.slice(1, 4).map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
    }));

    return {
      title: primary.title,
      category: primary.category.replace(/_/g, " "),
      answer: primary.content || "Information available.",
      source: primary.source || "Hornbill Festival Official Handbook",
      attributes: primary.attributes,
      relatedItems,
      dataSourceUsed: sourceProvider,
    };
  }
}
