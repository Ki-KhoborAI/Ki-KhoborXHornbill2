import { publishedContentFilter } from "../admin/content/publication";
import {
  HELI_TAXI_QUERY_PATTERN,
  IMAGI_NATION_QUERY_PATTERN,
  MUSIC_FESTIVAL_QUERY_PATTERN,
  TICKETS_QUERY_PATTERN,
  VEGETARIAN_DINING_QUERY_PATTERN,
  isCabinOrCampQuery,
  isCulturalUpdatesQuery,
} from "../askCatalogPatterns";
import { getDatabase } from "../db";
import {
  HORNBILL_HANDBOOK_COLLECTION,
  parseHandbookDayFromQuery,
  type HandbookOverviewDoc,
  type HandbookScheduleEventDoc,
} from "../festivalHandbook";
import { resolveFestivalRelativeDay } from "../festivalRelativeDay";
import {
  detectTribeSubCategory,
  findMatchingArtist,
  findMatchingStall,
  formatArtistDetailResponse,
  formatArtistLineupResponse,
  formatFestivalPartnersResponse,
  formatHeliTaxiResponse,
  formatHornbillMusicFestivalResponse,
  formatHandbookScheduleResponse,
  formatTicketsInformationResponse,
  formatMultiTribeResponse,
  formatStallDetailResponse,
  formatStallListResponse,
  formatTribeComparisonDeclinedResponse,
  formatCulturalUpdatesResponse,
  formatVegetarianDiningResponse,
  formatVenueBookingResponse,
  formatTribeAggregateResponse,
  formatTribeResponse,
  isVegetarianMenuItem,
  type ArtistLineupDoc,
  type CulturalUpdatesDayDoc,
  type HeliOverviewDoc,
  type HeliServiceDoc,
  type StallCatalogDoc,
  type TicketBookingLinksDoc,
  type TicketTypeDoc,
  type VegMenuItemLike,
} from "../responseBuilder";
import { festivalDateContextScoreAdjustment } from "../knowledgeQuality";
import { detectAllTribeSlugs } from "../tribesData";
import type {
  IntentClass,
  RetrievalOutcome,
  RetrievedRecord,
  TribeLike,
} from "../types";
import { evaluateRetrievalRelevance } from "./relevanceEvaluator";

/** New festival catalogue collections (not on the tribes/knowledge publish workflow yet). */
const STALLS_COLLECTION = "stalls_information";
const ARTIST_LINEUP_COLLECTION = "artist_lineup";
/** Day-by-day Hornbill Music Festival (Unity Plaza) — separate from imagi `artist_lineup`. */
const MUSIC_FESTIVAL_COLLECTION = "Music_Festival";
/** AHIBI / HeliTaxii helicopter services (prod catalogue). */
const HELI_TAXI_COLLECTION = "Aihibi_Heli_Taxi";
/** Hornbill Festival + Music Festival ticket types and booking URLs. */
const TICKETS_COLLECTION = "Tickets_information";
/** Day cultural programme updates (Cultural Connect line-ups). */
const CULTURAL_UPDATES_COLLECTION = "Cultural_Updates";
/** Additional verified festival partners / events / lineups / stalls from ingestion audit. */
const HORNBILL_INFORMATION_COLLECTION = "hornbill_information";

/** Exclude archived only — stalls/artists may be verified before a publish workflow exists. */
const CATALOG_VISIBLE_FILTER = {
  status: { $nin: ["archived"] },
};

const SYNONYMS: Record<string, string[]> = {
  where: ["location", "located", "venue", "place", "kisama", "kohima", "site", "address", "situated"],
  located: ["location", "venue", "place", "kisama", "kohima"],
  location: ["where", "venue", "place", "kisama", "kohima"],
  when: ["date", "dates", "timing", "timings", "december", "schedule", "time", "calendar"],
  dates: ["when", "schedule", "timing", "december", "calendar"],
  timing: ["timings", "time", "hours", "when", "schedule"],
  who: ["organises", "organizer", "organizers", "government", "department", "tafma"],
  why: ["purpose", "objectives", "history", "significance"],
  tribes: ["tribe", "angami", "ao", "konyak", "sumi", "lotha", "chakhesang", "communities"],
  morung: ["morungs", "dormitory", "village", "architecture", "kisama"],
  dzukou: ["valley", "trek", "trekking", "nature", "trail"],
  nagaland: ["introduction", "visitors", "land", "festivals", "kohima"],
  festivals: ["land", "nagaland", "hornbill", "purpose"],
  beer: ["rice", "zutho", "thutshe", "brew"],
};

const STOPWORDS = new Set([
  "is", "the", "a", "an", "in", "at", "of", "to", "for", "about", "and", "or", "can", "i", "tell", "me", "please", "give", "show", "know"
]);

export interface RetrieveParams {
  query: string;
  intent: IntentClass;
  tribeSlug: string | null;
  /** All tribe slugs named in the question (order of appearance). */
  tribeSlugs?: string[];
  activeLocationId?: string | null;
  activeTribe?: string | null;
}

/** Shape of knowledge_items documents used by Atlas scoring (fields actually read). */
type AtlasKnowledgeDoc = {
  _id?: unknown;
  slug?: string;
  title: string;
  category?: string;
  content?: string | null;
  attributes?: Record<string, unknown>;
  source?: string | null;
};

/** Flexible shape for `hornbill_information` docs (partners, stalls, artists, promos). */
type HornbillInformationDoc = {
  _id?: unknown;
  slug?: string;
  recordType?: string;
  category?: string;
  title?: string;
  name?: string;
  stallName?: string;
  artistName?: string;
  partnerRole?: string;
  content?: string | null;
  details?: string | null;
  description?: string | null;
  venue?: string | null;
  dates?: string | null;
  timeAsOnSheet?: string | null;
  day?: number;
  origin?: string | null;
  event?: string | null;
  products?: string | string[] | null;
  lineup?: string[] | null;
  schedule?: string | null;
  notes?: string | null;
  performances?: Array<{
    artiste?: string;
    district?: string;
    day?: number;
    date?: string;
  }> | null;
  contacts?: string[] | null;
  contact?: Record<string, unknown> | null;
  attributes?: Record<string, unknown>;
  source?: string | null;
  status?: string;
};

function productsToText(products: HornbillInformationDoc["products"]): string {
  if (!products) return "";
  if (Array.isArray(products)) return products.filter(Boolean).join(", ");
  return String(products);
}

function hornbillInfoDisplayName(doc: HornbillInformationDoc): string {
  return (
    doc.title ||
    doc.name ||
    doc.stallName ||
    doc.artistName ||
    doc.slug ||
    ""
  );
}

/** Score a catalogue display name / slug against the user query. */
function scoreCatalogNameMatch(
  nameRaw: string,
  slugRaw: string,
  query: string
): number {
  const q = query.toLowerCase();
  const name = (nameRaw || "").toLowerCase();
  const slug = (slugRaw || "").toLowerCase();
  let score = 0;
  if (name && q.includes(name)) score += 100;
  if (slug && q.includes(slug.replace(/-/g, " "))) score += 90;
  if (slug && q.includes(slug)) score += 80;
  for (const part of name.split(/\s+/)) {
    if (part.length > 3 && q.includes(part)) score += 20;
  }
  return score;
}

/** Match stalls whose menu / specialty mentions a dish or drink in the query. */
function findStallsByDishOrDrink(
  stalls: StallCatalogDoc[],
  query: string
): StallCatalogDoc[] {
  const q = query.toLowerCase();
  const needles = [
    "rice beer",
    "zutho",
    "thutshe",
    "thutso",
    "local beer",
    "vegetarian",
    "veg buffet",
  ].filter((n) => q.includes(n));
  // Short token "veg" is otherwise dropped by the length>4 filter below.
  // Do not push bare "veg" — it false-matches "Non-Veg" menu types.
  // Also allow free-text dish tokens longer than 4 chars when query is short.
  if (needles.length === 0) {
    const tokens = q
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 4);
    needles.push(...tokens);
  }
  if (needles.length === 0) return [];

  return stalls.filter((stall) => {
    const hay = [
      stall.stallName,
      stall.cuisineType,
      ...(stall.signatureDishes || []),
      ...(stall.menu || []).flatMap((m) => [m.dish, m.type]),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return needles.some((n) => hay.includes(n));
  });
}

/** Best-effort name match against hornbill_information catalogue docs. */
function findMatchingHornbillInfoDoc(
  docs: HornbillInformationDoc[],
  query: string
): { doc: HornbillInformationDoc; score: number } | null {
  const scored = docs
    .map((doc) => ({
      doc,
      score: scoreCatalogNameMatch(
        hornbillInfoDisplayName(doc),
        doc.slug || "",
        query
      ),
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored[0] ?? null;
}

/** Map a hornbill_information document into the scorer's knowledge shape. */
function hornbillInfoToKnowledgeDoc(
  doc: HornbillInformationDoc
): AtlasKnowledgeDoc | null {
  if (!doc || doc.recordType === "ingestion_manifest") return null;
  if (doc.status === "archived") return null;

  const title =
    doc.title ||
    doc.name ||
    doc.stallName ||
    doc.artistName ||
    doc.slug ||
    "Hornbill information";

  const parts: string[] = [];
  if (doc.partnerRole) parts.push(`Partner role: ${doc.partnerRole}`);
  if (doc.content) parts.push(String(doc.content));
  if (doc.details) parts.push(String(doc.details));
  if (doc.description) parts.push(String(doc.description));
  if (doc.venue) parts.push(`Venue: ${doc.venue}`);
  if (doc.dates) parts.push(`Dates: ${doc.dates}`);
  if (doc.timeAsOnSheet) parts.push(`Time: ${doc.timeAsOnSheet}`);
  if (doc.origin) parts.push(`Origin: ${doc.origin}`);
  if (doc.event) parts.push(`Event: ${doc.event}`);
  const productText = productsToText(doc.products);
  if (productText) parts.push(`Products: ${productText}`);
  if (doc.contacts?.length) parts.push(`Contacts: ${doc.contacts.join(", ")}`);
  if (doc.contact && typeof doc.contact === "object") {
    parts.push(`Contact: ${JSON.stringify(doc.contact)}`);
  }
  if (doc.lineup?.length) {
    parts.push(`Lineup (${doc.lineup.length}): ${doc.lineup.join(" · ")}`);
  }
  if (doc.performances?.length) {
    parts.push(
      `Performances: ${doc.performances
        .map(
          (p) =>
            `Day ${p.day ?? "?"} ${p.artiste || "Artist"}${
              p.district ? ` (${p.district})` : ""
            }`
        )
        .join("; ")}`
    );
  }
  if (doc.attributes && Object.keys(doc.attributes).length > 0) {
    parts.push(`Attributes: ${JSON.stringify(doc.attributes)}`);
  }

  const content = parts.join("\n").trim();
  if (!content && !title) return null;

  return {
    _id: doc._id,
    slug: doc.slug,
    title,
    category: doc.category || doc.recordType || "hornbill_information",
    content,
    attributes: {
      ...(doc.attributes || {}),
      recordType: doc.recordType || null,
      collection: HORNBILL_INFORMATION_COLLECTION,
    },
    source: doc.source || "Hornbill Festival 2026 information catalogue",
  };
}

function scoreKnowledgeItem(
  item: AtlasKnowledgeDoc,
  ctx: {
    qLower: string;
    intent: IntentClass;
    rawTokens: string[];
    expandedTokens: Set<string>;
    tribeSlug: string | null;
    activeTribe?: string | null;
    activeLocationId?: string | null;
  }
): number {
  const { qLower, intent, rawTokens, expandedTokens, tribeSlug, activeTribe, activeLocationId } =
    ctx;
  let score = 0;
  const t = (item.title || "").toLowerCase();
  const c = (item.content || "").toLowerCase();
  const slug = (item.slug || "").toLowerCase();
  const cat = (item.category || "").toLowerCase();
  const recordType = String(item.attributes?.recordType || "").toLowerCase();

  if (t === qLower) score += 150;
  else if (t.includes(qLower)) score += 70;
  if (c.includes(qLower)) score += 40;

  if (
    intent === "FACTUAL_LOCATION" ||
    rawTokens.includes("where") ||
    rawTokens.includes("location") ||
    rawTokens.includes("located") ||
    rawTokens.includes("venue")
  ) {
    if (slug === "location" || t === "location") score += 140;
    if (slug.includes("kisama") || t.includes("kisama")) score += 60;
  }

  if (
    intent === "FACTUAL_DATES" ||
    rawTokens.includes("when") ||
    rawTokens.includes("date") ||
    rawTokens.includes("dates") ||
    rawTokens.includes("timing") ||
    rawTokens.includes("timings")
  ) {
    if (slug.includes("date") || t.includes("date")) score += 140;
    if (slug.includes("timing") || t.includes("timing")) score += 100;
    score += festivalDateContextScoreAdjustment({
      id: slug || item.title || "",
      title: item.title || "",
      category: item.category,
      queryLower: qLower,
      attributes: item.attributes,
    });
  }

  if (
    rawTokens.includes("who") ||
    rawTokens.includes("organizer") ||
    rawTokens.includes("organises") ||
    rawTokens.includes("organized")
  ) {
    if (slug.includes("organise") || t.includes("organise")) score += 140;
  }

  if (
    intent === "FACTUAL_MORUNG" ||
    rawTokens.includes("morung") ||
    rawTokens.includes("morungs") ||
    qLower.includes("morung")
  ) {
    const tribeNamedInQuery = detectAllTribeSlugs(qLower).length > 0;
    const wantsGeneralMorung =
      /what\s+is\s+a\s+morung|general\s+morung|kisama\s+heritage\s+village\s*[-–—:]?\s*general/i.test(
        qLower
      ) ||
      (!tribeNamedInQuery &&
        /what\s+is\s+.*morung|morungs?\s+overview|significance\s+of\s+(the\s+)?morungs?/i.test(
          qLower
        ));

    if (wantsGeneralMorung) {
      if (
        slug ===
          "morungs-overview-kisama-heritage-village-general-morung-description" ||
        (slug.includes("general") && slug.includes("morung"))
      ) {
        score += 450;
      } else if (
        slug.includes("count-and-meaning") ||
        slug.includes("morungs-at-kisama")
      ) {
        score += 200;
      } else if (slug.includes("morung") || t.includes("morung")) {
        // Keep tribe morungs discoverable as related, but never above general.
        score += 40;
      }
    } else if (tribeSlug && tribeNamedInQuery) {
      const targetSlug =
        tribeSlug === "sumi"
          ? "morungs-overview-sumi-sema-morung"
          : `morungs-overview-${tribeSlug}-morung`;
      if (slug === targetSlug) score += 400;
      else if (
        (slug.includes(tribeSlug) || t.includes(tribeSlug)) &&
        (slug.includes("morung") || t.includes("morung"))
      ) {
        score += 250;
      }
    } else if (/significance|count|meaning|how\s+many/i.test(qLower)) {
      if (
        slug.includes("count-and-meaning") ||
        slug.includes("morungs-at-kisama")
      ) {
        score += 350;
      } else if (slug.includes("morung") || t.includes("morung")) {
        score += 80;
      }
    } else if (
      slug ===
        "morungs-overview-kisama-heritage-village-general-morung-description" ||
      (slug.includes("general") && slug.includes("morung"))
    ) {
      score += 350;
    } else if (slug.includes("morung") || t.includes("morung")) {
      score += 80;
    }
  }

  if (
    rawTokens.includes("performance") ||
    rawTokens.includes("performances") ||
    (rawTokens.includes("cultural") && !rawTokens.includes("significance"))
  ) {
    if (
      slug === "what-the-hornbill-festival-is" ||
      t.includes("what the hornbill festival is")
    ) {
      score += 200;
    }
  }

  if (
    intent === "FACTUAL_ACTIVITIES" ||
    rawTokens.includes("activit") ||
    rawTokens.includes("activities") ||
    rawTokens.includes("experience") ||
    rawTokens.includes("experiences")
  ) {
    const kisamaMentioned =
      qLower.includes("kisama") || rawTokens.includes("kisama");
    if (kisamaMentioned) {
      if (
        slug.includes("kisama-naga-heritage-village") ||
        t.includes("kisama naga heritage village") ||
        t.includes("kisama heritage")
      ) {
        score += 250;
      } else if (
        slug.includes("morung") ||
        t.includes("morung") ||
        cat.includes("morung")
      ) {
        score += 150;
      }
    } else {
      if (
        slug === "what-the-hornbill-festival-is" ||
        t.includes("what the hornbill festival is")
      ) {
        score += 200;
      }
      if (cat.includes("adventure") || cat.includes("trekking")) score += 60;
    }
  }

  if (intent === "FACTUAL_FESTIVAL") {
    if (
      slug === "what-the-hornbill-festival-is" ||
      t.includes("what the hornbill festival is")
    ) {
      score += 200;
    }
    if (slug.includes("history") || slug.includes("purpose")) score += 120;
  }

  // Nagaland intro / "land of festivals" / festival purpose & duration.
  if (
    /introduction\s+to\s+nagaland|land\s+of\s+festivals|nagaland\s+known\s+as/i.test(
      qLower
    )
  ) {
    if (
      slug === "introduction-to-nagaland-for-visitors" ||
      t.includes("introduction to nagaland")
    ) {
      score += 320;
    }
  }
  if (
    /why\s+.*hornbill|purpose\s+of\s+(the\s+)?(hornbill|festival)|why\s+.*celebrated/i.test(
      qLower
    )
  ) {
    if (slug.includes("purpose") || t.includes("purpose")) score += 260;
    if (
      slug === "what-the-hornbill-festival-is" ||
      t.includes("what the hornbill festival is")
    ) {
      score += 180;
    }
    // Avoid tribe traditional-festival docs for Hornbill purpose questions.
    if (cat.includes("tribe") || slug.startsWith("tribe-")) score -= 200;
  }
  if (
    /how\s+many\s+days|how\s+long|duration|festival\s+dates|1\s*[-–—]\s*10|ten\s+days/i.test(
      qLower
    )
  ) {
    if (slug.includes("duration") || t.includes("duration")) score += 260;
    if (slug.includes("date") || t.includes("date")) score += 160;
    if (cat.includes("tribe") || slug.startsWith("tribe-")) score -= 200;
  }
  if (/rice\s+beer|zutho|thutshe|zutho\/thutshe/i.test(qLower)) {
    if (/rice\s+beer|zutho|thutshe|brew/i.test(`${t} ${c}`)) score += 180;
    if (cat.includes("tribe") && !/rice\s+beer|zutho|thutshe/i.test(t)) {
      score -= 120;
    }
  }
  if (VEGETARIAN_DINING_QUERY_PATTERN.test(qLower)) {
    if (
      slug === "kisama-heritage-kisama-house-all-day-veg-buffet" ||
      (/kisama\s+house/i.test(`${t} ${c}`) && /veg|buffet/i.test(`${t} ${c}`))
    ) {
      score += 420;
    } else if (/veg|vegetarian|buffet/i.test(`${t} ${c}`)) {
      score += 80;
    } else if (cat.includes("morung")) {
      // Morung cultural profiles must not outrank the Kisama House buffet fact.
      score -= 120;
    }
  }
  if (/imagi\.?\s*land|imagi\.?\s*nation/i.test(qLower)) {
    if (/imagi|tree\s*cabin|edm/i.test(`${t} ${slug} ${c}`)) score += 200;
  }
  if (
    /camp(ing)?|tree\s*cabin|accommodation|stay\s+at\s+imagi/i.test(qLower) &&
    !/blood\s+donation/i.test(qLower)
  ) {
    if (/tree\s*cabin|imagi|accommodation|stay/i.test(`${t} ${slug} ${c}`)) {
      score += 220;
    }
    // "Blood Donation Camp" must not win camping questions.
    if (/blood\s+donation|donation\s+camp/i.test(`${t} ${slug}`)) score -= 400;
  }

  // Boost hornbill_information partners / events when the query names them.
  if (recordType === "festival_partner") {
    if (/\bpartners?\b/i.test(qLower)) score += 220;
    if (
      /bank|hotel|merch|kitkat|maggi|servo|sbi|rbi|nestle|digitek|ne360|reckitt|polo|baroda|union bank|slice/i.test(
        qLower
      )
    ) {
      score += 120;
    }
    // Prefer a partner whose title is explicitly named in the question.
    if (t.length > 2 && qLower.includes(t)) score += 160;
  }
  if (
    recordType === "special_event_promo" ||
    recordType === "festival_schedule_enrichment"
  ) {
    if (
      /competition|prize|futsal|pickleball|10k|run|smash|table tennis|cooking|circuit|jeep|futsal|doyang|niuland|mithun|night carnival|kigwema|peace rally|blood donation/i.test(
        qLower
      ) &&
      !/camp(ing)?\s+(at|in|inside)|tree\s*cabin/i.test(qLower)
    ) {
      score += 70;
    }
  }
  if (
    recordType === "artist_lineup_overview" ||
    recordType === "artist_profile"
  ) {
    if (
      /toyota|music festival|busking|coca-?cola|monika|tanishq|line\s*-?\s*up|performer/i.test(
        qLower
      )
    ) {
      score += 100;
    }
  }
  if (recordType === "stall") {
    if (/stall|coffee|anghya|kense|tuophema|tribal coffee|handicraft/i.test(qLower)) {
      score += 90;
    }
  }

  if (activeTribe) {
    const atLower = activeTribe.toLowerCase();
    if (t.includes(atLower) || slug.includes(atLower)) score += 50;
  }
  if (activeLocationId) {
    const alLower = activeLocationId.toLowerCase();
    if (slug.includes(alLower)) score += 40;
  }

  for (const tok of expandedTokens) {
    if (t === tok) score += 40;
    else if (t.includes(tok)) score += 20;
    if (slug === tok) score += 35;
    else if (slug.includes(tok)) score += 15;
    if (cat.includes(tok)) score += 10;
    if (c.includes(tok)) score += 5;
  }

  return score;
}

type MusicFestivalDayDoc = {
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
  brand?: string | null;
};

async function loadHornbillMusicFestivalBundle(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  hornbillInfoCol: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  musicFestivalCol: any,
  day: number | null
): Promise<{
  toyota: HornbillInformationDoc | null;
  busking: HornbillInformationDoc | null;
  dayHighlight: {
    name?: string;
    description?: string;
    timeAsOnSheet?: string | null;
    venue?: string | null;
  } | null;
  musicDay: MusicFestivalDayDoc | null;
  musicDays: MusicFestivalDayDoc[];
}> {
  // Primary: day-scoped Unity Plaza lineup from Music_Festival.
  const musicDays = (await musicFestivalCol
    .find({
      ...CATALOG_VISIBLE_FILTER,
      recordType: "music_festival_day",
    })
    .sort({ dayNumber: 1 })
    .toArray()) as MusicFestivalDayDoc[];
  const musicDay =
    day != null
      ? musicDays.find((d) => d.dayNumber === day) ||
        ((await musicFestivalCol.findOne({
          ...CATALOG_VISIBLE_FILTER,
          recordType: "music_festival_day",
          dayNumber: day,
        })) as MusicFestivalDayDoc | null)
      : null;
  const musicOverview = (await musicFestivalCol.findOne({
    ...CATALOG_VISIBLE_FILTER,
    recordType: "music_festival_overview",
  })) as (MusicFestivalDayDoc & {
    title?: string;
    time?: string;
    timeAsOnPoster?: string;
    venue?: string;
    source?: string;
  }) | null;

  // Supplemental: HI Toyota overview + Coca-Cola busking (not imagi).
  const hiArtistDocs = (await hornbillInfoCol
    .find({
      ...CATALOG_VISIBLE_FILTER,
      recordType: {
        $in: ["artist_lineup_overview", "artist_profile"],
      },
    })
    .toArray()) as HornbillInformationDoc[];
  const toyotaHi =
    hiArtistDocs.find((d) =>
      /toyota-hornbill-music-festival|toyota\s+hornbill\s+music/i.test(
        `${d.slug || ""} ${d.title || ""}`
      )
    ) || null;
  const busking =
    hiArtistDocs.find((d) =>
      /busking|coca-?cola/i.test(`${d.slug || ""} ${d.title || ""}`)
    ) || null;

  // Prefer Music_Festival overview for venue/timing metadata when present.
  const toyota: HornbillInformationDoc | null = musicOverview
    ? {
        slug: (musicOverview as { slug?: string }).slug,
        title:
          musicOverview.title ||
          toyotaHi?.title ||
          "Toyota Hornbill Music Festival",
        venue: musicOverview.venue || toyotaHi?.venue || null,
        schedule:
          musicOverview.time ||
          musicOverview.timeAsOnPoster ||
          toyotaHi?.schedule ||
          "5:00 PM onwards",
        lineup: toyotaHi?.lineup || null,
        source: musicOverview.source || toyotaHi?.source || null,
        recordType: "artist_lineup_overview",
      }
    : toyotaHi;

  return {
    toyota,
    busking,
    dayHighlight: null,
    musicDay: musicDay || null,
    musicDays,
  };
}

export async function retrieveFromAtlas(params: RetrieveParams): Promise<RetrievalOutcome> {
  const { query, intent, tribeSlug, activeLocationId, activeTribe } = params;
  const qLower = query.toLowerCase().trim();
  const tribeSlugs =
    params.tribeSlugs && params.tribeSlugs.length > 0
      ? params.tribeSlugs
      : detectAllTribeSlugs(query);

  const db = await getDatabase();
  const tribesCol = db.collection("tribes");
  const kiCol = db.collection("knowledge_items");
  const stallsCol = db.collection(STALLS_COLLECTION);
  const artistCol = db.collection(ARTIST_LINEUP_COLLECTION);
  const musicFestivalCol = db.collection(MUSIC_FESTIVAL_COLLECTION);
  const heliTaxiCol = db.collection(HELI_TAXI_COLLECTION);
  const ticketsCol = db.collection(TICKETS_COLLECTION);
  const culturalUpdatesCol = db.collection(CULTURAL_UPDATES_COLLECTION);
  const handbookCol = db.collection(HORNBILL_HANDBOOK_COLLECTION);
  const hornbillInfoCol = db.collection(HORNBILL_INFORMATION_COLLECTION);

  // 0. Tribe ranking / comparison — never declare a winner; show equal facts.
  if (intent === "OUT_OF_SCOPE_TRIBE_COMPARISON") {
    const slugs = tribeSlugs.length > 0 ? tribeSlugs : [];
    if (slugs.length === 0) {
      return {
        kind: "structured_response",
        response: formatTribeComparisonDeclinedResponse([], "controlled"),
      };
    }
    const tribes = (await tribesCol
      .find({ slug: { $in: slugs }, ...publishedContentFilter })
      .toArray()) as TribeLike[];
    const ordered = slugs
      .map((slug) => tribes.find((t) => t.slug === slug))
      .filter((t): t is TribeLike => Boolean(t));
    return {
      kind: "structured_response",
      response: formatTribeComparisonDeclinedResponse(ordered, "atlas"),
    };
  }

  // 0-tickets. Tickets_information — before artist lineup / music festival.
  // Reads ONLY Tickets_information (no join to Music_Festival / artist_lineup).
  if (TICKETS_QUERY_PATTERN.test(qLower) && !isCabinOrCampQuery(qLower)) {
    const ticketTypes = (await ticketsCol
      .find({
        ...CATALOG_VISIBLE_FILTER,
        recordType: "ticket_type",
      })
      .toArray()) as TicketTypeDoc[];
    const bookingLinks = (await ticketsCol.findOne({
      ...CATALOG_VISIBLE_FILTER,
      recordType: "ticket_booking_links",
    })) as TicketBookingLinksDoc | null;
    // Always short-circuit ticket queries here — never fall through to
    // Music_Festival / artist_lineup / knowledge when the catalogue is empty.
    return {
      kind: "structured_response",
      response: formatTicketsInformationResponse({
        query,
        ticketTypes,
        bookingLinks,
      }),
    };
  }

  // 0-heli. Aihibi_Heli_Taxi — helicopter shuttle / joyrides only.
  // Reads ONLY Aihibi_Heli_Taxi (no join to tickets / music / imagi).
  if (HELI_TAXI_QUERY_PATTERN.test(qLower)) {
    const services = (await heliTaxiCol
      .find({
        ...CATALOG_VISIBLE_FILTER,
        recordType: "heli_service",
      })
      .toArray()) as HeliServiceDoc[];
    const overview = (await heliTaxiCol.findOne({
      ...CATALOG_VISIBLE_FILTER,
      recordType: "heli_overview",
    })) as HeliOverviewDoc | null;
    const contactDoc = (await heliTaxiCol.findOne({
      ...CATALOG_VISIBLE_FILTER,
      recordType: "heli_contact",
    })) as HeliServiceDoc | null;
    // Always short-circuit heli queries — never fall through to music/imagi/tickets.
    return {
      kind: "structured_response",
      response: formatHeliTaxiResponse({
        query,
        overview,
        services,
        contact: contactDoc?.contact || overview?.contact || null,
      }),
    };
  }

  // 0-veg. Vegetarian / veg buffet — Kisama House exclusivity first.
  // Morung+veg questions use that morung's menu; never treat "Non-Veg" as veg.
  if (VEGETARIAN_DINING_QUERY_PATTERN.test(qLower)) {
    const kisamaVeg = await kiCol.findOne({
      ...publishedContentFilter,
      slug: "kisama-heritage-kisama-house-all-day-veg-buffet",
    });
    const kisamaNote =
      (kisamaVeg?.attributes as { exclusivityNote?: string } | undefined)
        ?.exclusivityNote ||
      (kisamaVeg
        ? "All Day Veg Buffet is available only at Kisama House — not at other stalls or morungs."
        : null);

    const namedTribe =
      tribeSlug ||
      tribeSlugs[0] ||
      detectAllTribeSlugs(query)[0] ||
      null;
    const asksMorung = /\bmorungs?\b/i.test(qLower);

    if (namedTribe && asksMorung) {
      const morungSlug =
        namedTribe === "sumi"
          ? "morungs-overview-sumi-sema-morung"
          : `morungs-overview-${namedTribe}-morung`;
      const morungDoc = await kiCol.findOne({
        ...publishedContentFilter,
        slug: morungSlug,
        category: "morungs_overview",
      });
      const menu = ((morungDoc?.attributes as { menu?: VegMenuItemLike[] } | undefined)
        ?.menu || []) as VegMenuItemLike[];
      const morungVegDishes = menu
        .filter((m) => isVegetarianMenuItem(m))
        .map((m) => m.dish)
        .filter((d): d is string => Boolean(d));
      const morungName =
        (morungDoc?.title as string | undefined) ||
        `${namedTribe[0].toUpperCase()}${namedTribe.slice(1)} Morung`;
      return {
        kind: "structured_response",
        response: formatVegetarianDiningResponse({
          query,
          kisamaHouseNote: kisamaNote,
          morungName,
          morungVegDishes,
          vegStalls: [],
        }),
      };
    }

    if (asksMorung && !namedTribe) {
      const morungDocs = await kiCol
        .find({
          ...publishedContentFilter,
          category: "morungs_overview",
          slug: /^morungs-overview-.*-morung$/,
          "attributes.menu": { $exists: true },
        })
        .project({ title: 1, slug: 1, attributes: 1 })
        .toArray();
      const morungsWithVeg = morungDocs
        .map((doc) => {
          const menu = ((doc.attributes as { menu?: VegMenuItemLike[] } | undefined)
            ?.menu || []) as VegMenuItemLike[];
          const dishes = menu
            .filter((m) => isVegetarianMenuItem(m))
            .map((m) => m.dish)
            .filter((d): d is string => Boolean(d));
          return {
            name: (doc.title as string) || String(doc.slug || "Morung"),
            dishes,
          };
        })
        .filter((m) => m.dishes.length > 0);
      return {
        kind: "structured_response",
        response: formatVegetarianDiningResponse({
          query,
          kisamaHouseNote: kisamaNote,
          morungsWithVeg,
          vegStalls: [],
        }),
      };
    }

    const stalls = (await stallsCol
      .find(CATALOG_VISIBLE_FILTER)
      .sort({ stallName: 1 })
      .toArray()) as StallCatalogDoc[];
    const vegStalls = stalls.filter((stall) =>
      (stall.menu || []).some((m) => isVegetarianMenuItem(m))
    );
    if (kisamaVeg || vegStalls.length > 0) {
      return {
        kind: "structured_response",
        response: formatVegetarianDiningResponse({
          query,
          kisamaHouseNote: kisamaNote,
          vegStalls,
        }),
      };
    }
  }

  // 0-cultural. Cultural_Updates — BEFORE music/artist lineup.
  // "who's performing first for cultural performance" must not hit Music_Festival.
  if (isCulturalUpdatesQuery(qLower)) {
    const culturalDay =
      parseHandbookDayFromQuery(query) ??
      resolveFestivalRelativeDay(query, new Date());
    const dayDoc =
      culturalDay != null
        ? ((await culturalUpdatesCol.findOne({
            ...CATALOG_VISIBLE_FILTER,
            recordType: "cultural_day",
            dayNumber: culturalDay,
          })) as CulturalUpdatesDayDoc | null)
        : null;
    if (dayDoc && (dayDoc.performances?.length || 0) > 0) {
      return {
        kind: "structured_response",
        response: formatCulturalUpdatesResponse({
          query,
          day: culturalDay,
          dayDoc,
        }),
      };
    }
    const available = (await culturalUpdatesCol
      .find({
        ...CATALOG_VISIBLE_FILTER,
        recordType: "cultural_day",
      })
      .project({ dayNumber: 1, dateLabel: 1, title: 1, performances: 1, _id: 0 })
      .sort({ dayNumber: 1 })
      .toArray()) as CulturalUpdatesDayDoc[];
    const pickDayNum =
      available.length >= 1 ? available[0]?.dayNumber ?? null : null;
    if (culturalDay == null && pickDayNum != null) {
      const full = (await culturalUpdatesCol.findOne({
        ...CATALOG_VISIBLE_FILTER,
        recordType: "cultural_day",
        dayNumber: pickDayNum,
      })) as CulturalUpdatesDayDoc | null;
      if (full && (full.performances?.length || 0) > 0) {
        const first = [...(full.performances || [])].sort(
          (a, b) => (a.sn ?? 99) - (b.sn ?? 99)
        )[0];
        if (
          first &&
          /\b(first|who'?s\s+performing\s+first|whos\s+performing\s+first|performing\s+first)\b/i.test(
            qLower
          )
        ) {
          return {
            kind: "structured_response",
            response: {
              title: `Day ${full.dayNumber} Cultural Programme — First Performance`,
              category: "Cultural Updates",
              answer: [
                `First cultural performance on Day ${full.dayNumber}${
                  full.dateLabel ? ` (${full.dateLabel})` : ""
                }:`,
                "",
                `- ${first.troupe || "Cultural Troupe"}: ${
                  first.itemAsOnSheet || first.itemTitle || "Performance"
                }${
                  first.durationMinutes != null
                    ? ` — ${first.durationMinutes} min`
                    : ""
                }`,
                full.timeSlot ? `- Session time: ${full.timeSlot}` : null,
                full.venue ? `- Venue: ${full.venue}` : null,
                "",
                "Ask for the full Day cultural programme for the complete troupe list.",
              ]
                .filter(Boolean)
                .join("\n"),
              source: full.source || "Cultural_Updates catalogue",
              relatedItems: [
                {
                  id: `cultural-day-${full.slug || full.dayNumber}`,
                  title:
                    full.title || `Day ${full.dayNumber} Cultural Programme`,
                  category: "cultural_updates",
                },
              ],
              dataSourceUsed: "atlas",
            },
          };
        }
        if (available.length === 1) {
          return {
            kind: "structured_response",
            response: formatCulturalUpdatesResponse({
              query,
              day: pickDayNum,
              dayDoc: full,
            }),
          };
        }
      }
    }
  }

  // 0a. Food stalls catalogue (`stalls_information`), then `hornbill_information` stalls
  if (intent === "FACTUAL_STALLS") {
    const stalls = (await stallsCol
      .find(CATALOG_VISIBLE_FILTER)
      .sort({ stallName: 1 })
      .toArray()) as StallCatalogDoc[];
    const matched = findMatchingStall(stalls, qLower);
    const matchedScore = matched
      ? scoreCatalogNameMatch(matched.stallName || "", matched.slug || "", qLower)
      : 0;

    // Specific stall named in hornbill_information (e.g. Naga Tribal Coffee)
    const hiStallDocs = (await hornbillInfoCol
      .find({
        ...CATALOG_VISIBLE_FILTER,
        recordType: "stall",
      })
      .toArray()) as HornbillInformationDoc[];
    const hiStallMatch = findMatchingHornbillInfoDoc(hiStallDocs, qLower);

    // Prefer the stronger name match so weak token hits (e.g. "tribal") don't win.
    if (hiStallMatch && hiStallMatch.score > matchedScore) {
      const asKnowledge = hornbillInfoToKnowledgeDoc(hiStallMatch.doc);
      if (asKnowledge?.content) {
        return {
          kind: "records",
          records: [
            {
              id: asKnowledge.slug || String(asKnowledge._id),
              title: asKnowledge.title,
              category: asKnowledge.category || "Stalls",
              content: asKnowledge.content,
              attributes: asKnowledge.attributes || {},
              source:
                asKnowledge.source ||
                "Hornbill Festival 2026 information catalogue",
            },
          ],
          primaryScore: 200,
        };
      }
    }

    if (matched) {
      return {
        kind: "structured_response",
        response: formatStallDetailResponse(matched, "atlas"),
      };
    }

    // Dish / drink keyword → only stalls that mention it (e.g. Thutshe / rice beer)
    const dishHits = findStallsByDishOrDrink(stalls, qLower);
    if (dishHits.length > 0) {
      return {
        kind: "structured_response",
        response: formatStallListResponse(dishHits, "atlas"),
      };
    }

    // Generic foods without "stall/vendor/eat" should fall through to KB scoring
    // instead of dumping the entire catalogue ("Rice beer" bug).
    const wantsFullCatalogue =
      /\b(stalls?|vendors?|where\s+to\s+eat|food\s+stalls?|eating\s+at)\b/i.test(
        qLower
      );
    if (wantsFullCatalogue) {
      return {
        kind: "structured_response",
        response: formatStallListResponse(stalls, "atlas"),
      };
    }
  }

  // 0b. Artists / music — Hornbill Music Festival (HI) vs imagi.NATION (artist_lineup)
  if (intent === "FACTUAL_ARTIST_LINEUP") {
    const artists = (await artistCol
      .find(CATALOG_VISIBLE_FILTER)
      .sort({ dayNumber: 1, artistName: 1, name: 1, title: 1 })
      .toArray()) as ArtistLineupDoc[];
    const matched = findMatchingArtist(artists, qLower);
    // Bare "imagi" counts — visitors rarely say imagi.NATION / imagi.LAND.
    const askingImagi = IMAGI_NATION_QUERY_PATTERN.test(qLower);
    const askingMusicFestival =
      MUSIC_FESTIVAL_QUERY_PATTERN.test(qLower) && !askingImagi;
    const askingPerformers =
      /who'?s\s+(perf|berf|pref)?orming|whos\s+(perf|berf|pref)?orming|who\s+is\s+(perf|berf|pref)?orming|who\s+are\s+(the\s+)?(artists?|performers?)|(?:perf|berf|pref)orming\s+(today|tonight|tomorrow)|performers?\s+(today|tonight|tomorrow)|artists?\s+(today|tonight|tomorrow)|line\s*-?\s*up|all\s+artists|performers?|artist\s+line\s*-?\s*up/i.test(
        qLower
      );
    const askingCampOrStay =
      isCabinOrCampQuery(qLower) ||
      (/stay\s+at\s+imagi|accommodation/i.test(qLower) &&
        !/blood\s+donation/i.test(qLower));
    const day =
      parseHandbookDayFromQuery(query) ??
      resolveFestivalRelativeDay(query, new Date());

    // Camping / stay at imagi → Tree Cabin booking
    if (askingCampOrStay && !askingPerformers && !askingMusicFestival) {
      const cabin =
        artists.find((a) => a.recordType === "venue_booking") ||
        artists.find((a) =>
          /tree\s*cabin|imagi-land-tree-cabin/i.test(
            `${a.slug || ""} ${a.title || ""} ${a.name || ""} ${a.artistName || ""}`
          )
        );
      if (cabin) {
        return {
          kind: "structured_response",
          response: formatVenueBookingResponse(cabin, "atlas"),
        };
      }
    }

    // Named imagi artist profile (e.g. "tell me about Quills") — only when not a
    // generic "who's performing" / music-festival question.
    if (
      matched &&
      matched.recordType !== "venue_booking" &&
      askingImagi === false &&
      !askingPerformers &&
      !askingMusicFestival &&
      (matched.bio ||
        matched.profile ||
        matched.recordType === "artist_profile" ||
        matched.artistName)
    ) {
      return {
        kind: "structured_response",
        response: formatArtistDetailResponse(matched, "atlas"),
      };
    }

    // imagi.NATION / EDM Stage only when explicitly asked.
    if (askingImagi) {
      if (matched?.recordType === "venue_booking" && askingCampOrStay) {
        return {
          kind: "structured_response",
          response: formatVenueBookingResponse(matched, "atlas"),
        };
      }
      if (
        matched &&
        matched.recordType !== "venue_booking" &&
        !askingPerformers &&
        (matched.bio ||
          matched.profile ||
          matched.recordType === "artist_profile" ||
          matched.artistName)
      ) {
        return {
          kind: "structured_response",
          response: formatArtistDetailResponse(matched, "atlas"),
        };
      }
      return {
        kind: "structured_response",
        response: formatArtistLineupResponse(artists, "atlas", query),
      };
    }

    // Default performer / music-festival path → Music_Festival (not imagi).
    const { toyota, busking, dayHighlight, musicDay, musicDays } =
      await loadHornbillMusicFestivalBundle(
        hornbillInfoCol,
        musicFestivalCol,
        day
      );

    if (toyota || busking || musicDay || musicDays.length > 0) {
      return {
        kind: "structured_response",
        response: formatHornbillMusicFestivalResponse({
          query,
          day,
          toyota,
          busking,
          dayHighlight,
          musicDay,
          musicDays,
        }),
      };
    }

    // Fallback: only if HI music docs missing.
    return {
      kind: "structured_response",
      response: formatArtistLineupResponse(artists, "atlas", query),
    };
  }

  // 1. Tribe Aggregate Request — published documents only
  if (intent === "FACTUAL_TRIBE_LIST") {
    const tribes = await tribesCol
      .find({ ...publishedContentFilter })
      .sort({ name: 1 })
      .toArray();
    if (tribes.length > 0) {
      const isCount = /how\s+many|number\s+of|count/i.test(qLower);
      const response = formatTribeAggregateResponse(tribes, isCount ? "count" : "list", "atlas");
      return { kind: "structured_response", response };
    }
    return { kind: "no_match" };
  }

  // 2. Specific / multi tribe request — published documents only
  if (intent === "FACTUAL_TRIBE") {
    const slugs =
      tribeSlugs.length > 0
        ? tribeSlugs
        : tribeSlug
          ? [tribeSlug]
          : [];
    if (slugs.length > 1) {
      const tribes = (await tribesCol
        .find({ slug: { $in: slugs }, ...publishedContentFilter })
        .toArray()) as TribeLike[];
      const ordered = slugs
        .map((slug) => tribes.find((t) => t.slug === slug))
        .filter((t): t is TribeLike => Boolean(t));
      if (ordered.length > 0) {
        return {
          kind: "structured_response",
          response: formatMultiTribeResponse(ordered, "atlas"),
        };
      }
    } else if (slugs.length === 1) {
      const tribe = await tribesCol.findOne({
        slug: slugs[0],
        ...publishedContentFilter,
      });
      if (tribe) {
        const subCat = detectTribeSubCategory(query);
        const response = formatTribeResponse(tribe, subCat, "atlas");
        return { kind: "structured_response", response };
      }
    }
  }

  // 2a0. Camping / stay inside Kisama or at imagi → verified Tree Cabin booking
  // (Artist-lineup intent already handled camping above and returned.)
  if (
    /camp(ing)?(\s+spot)?|tree\s*cabin|stay\s+at\s+imagi|accommodation\s+(at|in|inside)\s+(imagi|kisama)/i.test(
      qLower
    ) &&
    !/blood\s+donation/i.test(qLower)
  ) {
    const cabin = (await artistCol.findOne({
      ...CATALOG_VISIBLE_FILTER,
      $or: [
        { recordType: "venue_booking" },
        { slug: /tree-cabin|imagi-land-tree-cabin/i },
      ],
    })) as ArtistLineupDoc | null;
    if (cabin) {
      return {
        kind: "structured_response",
        response: formatVenueBookingResponse(cabin, "atlas"),
      };
    }
  }

  // 2a. imagi.LAND / venue location questions
  if (
    intent === "FACTUAL_LOCATION" &&
    /imagi\.?\s*land|imagi\.?\s*nation/i.test(qLower)
  ) {
    const imagiDoc = (await artistCol.findOne({
      ...CATALOG_VISIBLE_FILTER,
      $or: [
        { recordType: "venue_booking" },
        { slug: /imagi/i },
        { venue: /imagi/i },
        { title: /imagi/i },
      ],
    })) as ArtistLineupDoc | null;
    const venue =
      imagiDoc?.venue ||
      "IMAGI.LAND, Kisama, Naga Heritage Village, Nagaland";
    return {
      kind: "structured_response",
      response: {
        title: "imagi.LAND location",
        category: "Location",
        answer:
          `imagi.LAND is located at Kisama Naga Heritage Village (near Kohima, Nagaland). ` +
          `It hosts the imagi.NATION / Hornbill Music Festival stage during the festival.\n\n` +
          `Venue listing: ${venue}`,
        source: "Ki-Khobor artist lineup catalogue",
        relatedItems: [
          {
            id: "imagi-land-tree-cabin-booking",
            title: "Tree Cabin at imagi.LAND",
            category: "venue_booking",
          },
        ],
        dataSourceUsed: "atlas",
      },
    };
  }

  // 2a0. Traditional pottery location — handbook venue, not handicrafts KB
  if (
    /\bpotter(y|ies)?\b/i.test(qLower) &&
    /\b(where|location|venue|happening|held|taking\s+place|exact(?:ly)?)\b/i.test(
      qLower
    )
  ) {
    const potteryDay =
      parseHandbookDayFromQuery(query) ??
      resolveFestivalRelativeDay(query, new Date());
    const potteryFilter: Record<string, unknown> = {
      recordType: "festival_schedule_event",
      status: { $ne: "archived" },
      name: /potter/i,
    };
    if (potteryDay) potteryFilter.day = potteryDay;
    const potteryEvents = (await handbookCol
      .find(potteryFilter)
      .sort({ day: 1, start: 1 })
      .limit(8)
      .toArray()) as HandbookScheduleEventDoc[];
    if (potteryEvents.length > 0) {
      const sample = potteryEvents[0];
      const timing = sample.timeAsOnSheet || "10:00 AM onwards";
      const venue = sample.venue || "The Naga Heritage Village, Kisama";
      const dayNote =
        potteryDay != null
          ? `Day ${potteryDay}`
          : `Days ${(
              [
                ...new Set(
                  potteryEvents
                    .map((e) => e.day)
                    .filter((d): d is number => typeof d === "number")
                ),
              ] as number[]
            )
              .slice(0, 8)
              .join(", ")}`;
      return {
        kind: "structured_response",
        response: {
          title: "Traditional Pottery",
          category: "Festival Schedule",
          answer: [
            "Traditional Pottery (Traditional Pottery Club) during Hornbill Festival 2026:",
            "",
            `- Venue: ${venue}`,
            `- Timing: ${timing}`,
            `- When: ${dayNote}`,
          ].join("\n"),
          source: "Hornbill Festival Handbook 2026",
          relatedItems: [
            {
              id: `pottery-${sample.slug || sample.id || sample.day}`,
              title: sample.name || "Traditional Pottery",
              category: "festival_schedule_event",
            },
          ],
          dataSourceUsed: "atlas",
        },
      };
    }
  }

  // 2a. Festival partners / sponsors — short structured list only
  if (
    intent === "FACTUAL_KNOWLEDGE" &&
    /\b(partners?|sponsors?|co-?presenters?)\b/i.test(qLower)
  ) {
    const partners = await hornbillInfoCol
      .find({
        ...CATALOG_VISIBLE_FILTER,
        recordType: "festival_partner",
      })
      .project({ title: 1, name: 1, slug: 1, content: 1, attributes: 1 })
      .sort({ title: 1 })
      .limit(24)
      .toArray();
    if (partners.length > 0) {
      return {
        kind: "structured_response",
        response: formatFestivalPartnersResponse(partners, "atlas"),
      };
    }
  }

  // Cultural_Updates is handled in 0-cultural (shared isCulturalUpdatesQuery).
  // Do not duplicate that branch here — avoids double-read / drift.

  // 2b. Hornbill Handbook 2026 — day schedule, competitions, Cultural Connect
  if (intent === "FACTUAL_SCHEDULE" || intent === "FACTUAL_DATES") {
    // Music-festival schedule must not fall through to the full handbook dump.
    if (MUSIC_FESTIVAL_QUERY_PATTERN.test(qLower)) {
      const mfDay =
        parseHandbookDayFromQuery(query) ??
        resolveFestivalRelativeDay(query, new Date());
      const { toyota, busking, dayHighlight, musicDay, musicDays } =
        await loadHornbillMusicFestivalBundle(
          hornbillInfoCol,
          musicFestivalCol,
          mfDay
        );
      if (toyota || busking || musicDay || musicDays.length > 0) {
        return {
          kind: "structured_response",
          response: formatHornbillMusicFestivalResponse({
            query,
            day: mfDay,
            toyota,
            busking,
            dayHighlight,
            musicDay,
            musicDays,
          }),
        };
      }
    }

    let day =
      parseHandbookDayFromQuery(query) ??
      resolveFestivalRelativeDay(query, new Date());
    const wantsCultural =
      /cultural\s+updates?|cultural\s+connect|cultural\s+troupe|cultural\s+program(?:me)?|cultural\s+performances?/i.test(
        qLower
      );
    const wantsMithun = /mithun|porba/i.test(qLower);
    const wantsOpening = /opening\s+ceremony/i.test(qLower);
    const wantsClosing = /closing\s+ceremony/i.test(qLower);

    // Opening / closing ceremony → Day 1 / Day 10 by default.
    if (wantsOpening && !day) day = 1;
    if (wantsClosing && !day) day = 10;

    // Bare schedule with no day → ask which day (avoid dumping the whole handbook).
    if (
      intent === "FACTUAL_SCHEDULE" &&
      !day &&
      !wantsCultural &&
      !wantsMithun &&
      !wantsOpening &&
      !wantsClosing &&
      !/competition|championship/i.test(qLower)
    ) {
      return {
        kind: "structured_response",
        response: {
          title: "Festival Schedule",
          category: "Festival Schedule",
          answer:
            "Which day do you need?\n\n" +
            "- Ask for today / tonight, or Day 1–10 (1–10 December 2026)\n" +
            "- Or ask for competitions, Cultural Connect, opening / closing ceremony",
          source: "Hornbill Festival Handbook 2026",
          relatedItems: [],
          dataSourceUsed: "atlas",
        },
      };
    }

    const overview = wantsCultural
      ? ((await handbookCol.findOne({
          recordType: "cultural_programme_overview",
          status: { $ne: "archived" },
        })) as HandbookOverviewDoc | null)
      : null;
    const promo = wantsMithun
      ? ((await handbookCol.findOne({
          recordType: "special_event_promo",
          status: { $ne: "archived" },
        })) as HandbookOverviewDoc | null)
      : null;

    const eventFilter: Record<string, unknown> = {
      recordType: "festival_schedule_event",
      status: { $ne: "archived" },
    };
    if (day) eventFilter.day = day;
    if (wantsOpening) {
      eventFilter.name = /opening\s+ceremony/i;
    } else if (wantsClosing) {
      eventFilter.name = /closing\s+ceremony/i;
    }

    let events = (await handbookCol
      .find(eventFilter)
      .sort({ day: 1, start: 1 })
      .limit(day ? 80 : 40)
      .toArray()) as HandbookScheduleEventDoc[];

    // If the name filter missed, fall back to day events then filter in memory.
    if ((wantsOpening || wantsClosing) && events.length === 0 && day) {
      const dayEvents = (await handbookCol
        .find({
          recordType: "festival_schedule_event",
          status: { $ne: "archived" },
          day,
        })
        .sort({ start: 1 })
        .limit(80)
        .toArray()) as HandbookScheduleEventDoc[];
      const re = wantsOpening ? /opening\s+ceremony/i : /closing\s+ceremony/i;
      events = dayEvents.filter((e) => re.test(String(e.name || "")));
      if (events.length === 0) events = dayEvents;
    }

    // For bare "when is the festival" / "how many days" with no day, answer dates.
    if (
      intent === "FACTUAL_DATES" &&
      !day &&
      !wantsCultural &&
      !wantsMithun &&
      !wantsOpening &&
      !wantsClosing &&
      !/schedule|programme|program|competition|what'?s\s+on/i.test(qLower)
    ) {
      return {
        kind: "structured_response",
        response: formatHandbookScheduleResponse({
          query,
          day: null,
          events: [],
          overview: null,
          promo: null,
        }),
      };
    }

    if (events.length > 0 || overview || promo) {
      return {
        kind: "structured_response",
        response: formatHandbookScheduleResponse({
          query,
          day,
          events,
          overview,
          promo,
        }),
      };
    }
  }

  // 3. Knowledge Items Scoring (+ hornbill_information catalogue)
  const rawTokens = qLower
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));

  const expandedTokens = new Set(rawTokens);
  for (const t of rawTokens) {
    if (SYNONYMS[t]) {
      for (const s of SYNONYMS[t]) expandedTokens.add(s);
    }
  }

  const items = (await kiCol
    .find({ ...publishedContentFilter })
    .toArray()) as AtlasKnowledgeDoc[];

  const hiDocs = (await hornbillInfoCol
    .find({
      ...CATALOG_VISIBLE_FILTER,
      recordType: { $ne: "ingestion_manifest" },
    })
    .toArray()) as HornbillInformationDoc[];
  const hiKnowledge = hiDocs
    .map(hornbillInfoToKnowledgeDoc)
    .filter((d): d is AtlasKnowledgeDoc => Boolean(d));

  const scoreCtx = {
    qLower,
    intent,
    rawTokens,
    expandedTokens,
    tribeSlug,
    activeTribe,
    activeLocationId,
  };

  const scored = [...items, ...hiKnowledge].map((item) => ({
    item,
    score: scoreKnowledgeItem(item, scoreCtx),
  }));

  scored.sort((a, b) => b.score - a.score);
  const topMatch = scored[0];

  if (!topMatch || topMatch.score <= 0) {
    return { kind: "no_match" };
  }

  const records: RetrievedRecord[] = scored
    .filter((s) => s.score > 0)
    .slice(0, 4)
    .map((s) => ({
      id: s.item.slug || String(s.item._id),
      title: s.item.title,
      category: s.item.category || "General",
      content: s.item.content || "",
      attributes: s.item.attributes || {},
      source:
        s.item.source ||
        (s.item.attributes?.collection === HORNBILL_INFORMATION_COLLECTION
          ? "Hornbill Festival 2026 information catalogue"
          : "Hornbill Festival Official Handbook"),
    }));

  const relevance = evaluateRetrievalRelevance(query, records, topMatch.score);
  if (!relevance.isRelevant) {
    return { kind: "no_match" };
  }

  return {
    kind: "records",
    records,
    primaryScore: topMatch.score,
  };
}
