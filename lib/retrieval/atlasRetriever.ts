import { publishedContentFilter } from "../admin/content/publication";
import { getDatabase } from "../db";
import {
  HORNBILL_HANDBOOK_COLLECTION,
  parseHandbookDayFromQuery,
  type HandbookOverviewDoc,
  type HandbookScheduleEventDoc,
} from "../festivalHandbook";
import {
  detectTribeSubCategory,
  findMatchingArtist,
  findMatchingStall,
  formatArtistDetailResponse,
  formatArtistLineupResponse,
  formatHandbookScheduleResponse,
  formatMultiTribeResponse,
  formatStallDetailResponse,
  formatStallListResponse,
  formatTribeComparisonDeclinedResponse,
  formatVenueBookingResponse,
  formatTribeAggregateResponse,
  formatTribeResponse,
  type ArtistLineupDoc,
  type StallCatalogDoc,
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
  origin?: string | null;
  event?: string | null;
  products?: string | string[] | null;
  lineup?: string[] | null;
  performances?: Array<{
    artiste?: string;
    district?: string;
    day?: number;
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
  ].filter((n) => q.includes(n));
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

  // 0b. Artist lineup catalogue (`artist_lineup`) — imagi.NATION / EDM Stage
  if (intent === "FACTUAL_ARTIST_LINEUP") {
    const artists = (await artistCol
      .find(CATALOG_VISIBLE_FILTER)
      .sort({ dayNumber: 1, artistName: 1, name: 1, title: 1 })
      .toArray()) as ArtistLineupDoc[];
    const matched = findMatchingArtist(artists, qLower);
    const askingImagi =
      /imagi\.?\s*nation|imagi\.?\s*land|edm\s+stage/i.test(qLower);
    const askingSchedule =
      (askingImagi ||
        /line\s*-?\s*up|all\s+artists|who\s+is\s+performing|performers?|information\s+(is\s+)?available|artist\s+line\s*-?\s*up\s+details?/i.test(
          qLower
        )) &&
      !/tree\s*cabin|cabin\s+booking|book(ing)?\s+(a\s+)?(tree\s*)?cabin|camp(ing)?/i.test(
        qLower
      );
    const askingCampOrStay =
      /camp(ing)?|tree\s*cabin|cabin\s+booking|stay\s+at\s+imagi|accommodation/i.test(
        qLower
      ) && !/blood\s+donation/i.test(qLower);

    // Camping / stay at imagi → Tree Cabin booking (verified stay option at Kisama)
    if (askingCampOrStay) {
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

    if (matched?.recordType === "venue_booking" && !askingSchedule) {
      return {
        kind: "structured_response",
        response: formatVenueBookingResponse(matched, "atlas"),
      };
    }
    if (
      matched &&
      matched.recordType !== "venue_booking" &&
      !askingImagi &&
      (matched.bio ||
        matched.profile ||
        matched.recordType === "artist_profile" ||
        /who\s+is|tell\s+me\s+about|details?\s+about|profile|bio/i.test(qLower))
    ) {
      return {
        kind: "structured_response",
        response: formatArtistDetailResponse(matched, "atlas"),
      };
    }
    if (
      matched &&
      matched.recordType !== "venue_booking" &&
      matched.artistName &&
      !askingSchedule
    ) {
      return {
        kind: "structured_response",
        response: formatArtistDetailResponse(matched, "atlas"),
      };
    }

    // Toyota / Coca-Cola / Busking live only in hornbill_information
    const wantsHiArtistCatalogue =
      /toyota|coca-?cola|busking|monika|tanishq|music\s+festival/i.test(qLower) &&
      !/imagination|imagi\s*nation|deedot|quills/i.test(qLower);
    if (wantsHiArtistCatalogue) {
      const hiArtistDocs = (await hornbillInfoCol
        .find({
          ...CATALOG_VISIBLE_FILTER,
          recordType: {
            $in: ["artist_lineup_overview", "artist_profile"],
          },
        })
        .toArray()) as HornbillInformationDoc[];
      const hiArtistMatch = findMatchingHornbillInfoDoc(hiArtistDocs, qLower);
      const docsToUse = hiArtistMatch ? [hiArtistMatch.doc] : hiArtistDocs;
      const records: RetrievedRecord[] = docsToUse
        .map(hornbillInfoToKnowledgeDoc)
        .filter((d): d is AtlasKnowledgeDoc => Boolean(d?.content))
        .slice(0, 4)
        .map((d) => ({
          id: d.slug || String(d._id),
          title: d.title,
          category: d.category || "Artists",
          content: d.content || "",
          attributes: d.attributes || {},
          source: d.source || "Hornbill Festival 2026 information catalogue",
        }));
      if (records.length > 0) {
        return { kind: "records", records, primaryScore: 200 };
      }
    }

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

  // 2b. Hornbill Handbook 2026 — day schedule, competitions, Cultural Connect
  if (intent === "FACTUAL_SCHEDULE" || intent === "FACTUAL_DATES") {
    let day = parseHandbookDayFromQuery(query);
    const wantsCultural =
      /cultural\s+connect|cultural\s+troupe|cultural\s+programme/i.test(qLower);
    const wantsMithun = /mithun|porba/i.test(qLower);
    const wantsOpening = /opening\s+ceremony/i.test(qLower);
    const wantsClosing = /closing\s+ceremony/i.test(qLower);

    // Opening / closing ceremony → Day 1 / Day 10 by default.
    if (wantsOpening && !day) day = 1;
    if (wantsClosing && !day) day = 10;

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
