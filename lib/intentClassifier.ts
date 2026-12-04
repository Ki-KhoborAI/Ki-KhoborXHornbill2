import { GEMINI_MODEL, getGeminiClient } from "./gemini";
import { detectAllTribeSlugs, isTribeComparisonQuery } from "./tribesData";
import type { IntentClass } from "./types";

// ---------------------------------------------------------------------------
// Deterministic Intent Patterns
// ---------------------------------------------------------------------------

const GREETING_PATTERN =
  /^(hi|hello|hey|howdy|greetings|good\s+morning|good\s+afternoon|good\s+evening|good\s+day|how\s+are\s+you|how\s+r\s+u|hiya|yo|namaste|welcome|thanks|thank\s+you|cheers|bye|goodbye|see\s+ya)(\s+(there|everyone|all|ki[-\s]?khobor|friend|bot|assistant|so\s+much|very\s+much|a\s+lot))?\s*[!?.]*$/i;

const IDENTITY_PATTERN =
  /\b(who\s+are\s+you|what\s+is\s+ki-?khobor|what\s+can\s+you\s+(do|help|tell)|about\s+ki-?khobor|what\s+are\s+you|tell\s+me\s+about\s+yourself|help\s+me|your\s+capabilities|how\s+can\s+you\s+help|who\s+founded\s+ki-?khobor|founders?\s+of\s+ki-?khobor|ki-?khobor\s+founders?|kohli\s+rudy(\s+thongru)?|mhachen\s+kithan)\b/i;

const PRIVATE_INFO_PATTERN =
  /wi[-\s]?fi\s*(password|pass|code|key|credential|access)|password\s*(for|at|of|to)|hotel\s*(pass|wifi|wi[-\s]?fi|credential|room\s*key|check[- ]?in\s*code)|booking\s*(confirm|reference|code|number|pin)|room\s*(number|key|access)|check[- ]?in\s*(code|pin|password)/i;

const POLITICAL_QUERY_PATTERN =
  /\b(chief\s+minister|cm\s+of|governor\s+of|cm\b|mla\b|mp\b|minister\s+of|home\s+minister|cabinet\s+minister|government\s+official|politician|election|vote|party\s+(in\s+)?(power|government))\b/i;

const PACKING_QUERY_PATTERN =
  /\b(pack(ing)?|bring(ing)?|luggage|gear|what\s+to\s+wear|what\s+should\s+.*(bring|pack|carry)|items?\s+to\s+bring)\b/i;

const FESTIVAL_ACTIVITIES_PATTERN =
  /\b(what\s+can\s+(i|we)\s+(do|see|experience|enjoy)|what\s+(is\s+there|are\s+there)\s+to\s+(do|see)|things?\s+to\s+do|activities?\s+(to\s+do\s+(at|during|in|around)|at|during|in|around)|experiences?\s+(at|during|at\s+the|during\s+the)|what\s+activities|what\s+can\s+visitors?\s+(do|see)|what\s+to\s+do|what\s+do\s+(you|they)\s+do|what\s+happens\s+(at|during)|what\s+is\s+(there|on)\s+to\s+(do|see))\b/i;

const TRIBE_AGGREGATE_PATTERN =
  /how\s+many\s+.*tribes?|number\s+of\s+.*tribes?|count\s+of\s+.*tribes?|tribes?\s+count|name\s+(all\s+)?(the\s+)?(\d+\s+)?(naga\s+)?tribes|list\s+(all\s+)?(the\s+)?(\d+\s+)?(naga\s+)?tribes|what\s+are\s+the\s+(different\s+)?(\d+\s+)?(naga\s+)?tribes|tell\s+me\s+all\s+(the\s+)?(naga\s+)?tribe\s+names|give\s+me\s+(the\s+)?names\s+of\s+(the\s+)?tribes|which\s+tribes\s+(are\s+there|exist|live|are\s+represented)|all\s+(the\s+)?(\d+\s+)?(naga\s+)?tribes|list\s+of\s+tribes|naga\s+tribes(\s+and\s+their\s+cultures?)?/i;

const LOCATION_PATTERN =
  /\b(where\s+(is|was)\s+(the\s+)?(hornbill|festival|venue|held|located|taking\s+place|imagi\.?\s*land|imagi\.?\s*nation)|where\s+(is|was)\s+imagi|location\s+of\s+(the\s+)?(hornbill|festival|imagi)|venue\s+of\s+(the\s+)?(hornbill|festival|imagi)|imagi\.?\s*land\s+(located|location|venue)|how\s+to\s+reach\s+(kisama|hornbill|imagi))\b/i;

const DATES_PATTERN =
  /\b(when\s+is\s+(the\s+)?(hornbill|festival)|dates?\s+of\s+(the\s+)?(hornbill|festival)|duration\s+of\s+(the\s+)?(hornbill|festival)|how\s+many\s+days?\s+(is|are|does|do)?\s*(the\s+)?(hornbill|festival)|how\s+long\s+(is|does)\s+(the\s+)?(hornbill|festival)|(hornbill|festival)\s+(is\s+)?celebrated\s+(for\s+)?how\s+many\s+days?|festival\s+dates?|timing\s+of\s+(the\s+)?(hornbill|festival)|which\s+month\s+is\s+hornbill)\b/i;

const FESTIVAL_OVERVIEW_PATTERN =
  /\b(what\s+is\s+(the\s+)?hornbill\s+festival|history\s+of\s+hornbill|why\s+is\s+(the\s+)?hornbill(\s+festival)?\s+celebrated|why\s+(do|does|is)\s+(they|people|nagaland|we)?\s*.{0,20}hornbill|why\s+is\s+it\s+called\s+hornbill|significance\s+of\s+hornbill\s+festival|purpose\s+of\s+(the\s+)?hornbill\s+festival|introduction\s+to\s+nagaland|land\s+of\s+festivals)\b/i;

const STALLS_PATTERN =
  /\b(stalls?|food\s+stalls?|food\s+vendors?|vendors?|where\s+to\s+eat|eating\s+at\s+(kisama|hornbill)|naga\s+hill\s+platter|de\s+aurora)\b/i;

const ARTIST_LINEUP_PATTERN =
  /\b(artist\s+line[- ]?ups?|line[- ]?ups?|who\s+is\s+(perf|berf|pref)?orming|who'?s\s+(perf|berf|pref)?orming|whos\s+(perf|berf|pref)?orming|who\s+are\s+(the\s+)?(artists?|performers?)|perform(?:ing)?\s+(today|tonight|tomorrow)|performers?\s+(today|tonight|tomorrow)|artists?\s+(today|tonight|tomorrow)|performers?|concert\s+artists?|music\s+line[- ]?up|music\s+festival|toyota\s+hornbill|busking|artists?\s+(at|for)\s+(the\s+)?hornbill|artist\s+performing|who\s+is\s+(the\s+)?artist|details?\s+about\s+(the\s+)?artist|tell\s+me\s+about\s+(the\s+)?artist|deedot|dee\s*dot|deetdot|aiom|aayan|dj\s*quills|quills|meban\s+wahlang|zelo|knack|neme|adrian\s*c|cj\s*gurung|tony|cray\s*prod|tree\s*cabin|imagi(?:\.?\s*nation|\.?\s*land)?|edm\s+stage|cabin\s+booking|book(ing)?\s+(a\s+)?(tree\s*)?cabin|camp(ing)?\s+(at|in|inside)\s+(imagi|kisama)|camp\s+at\s+imagi)\b/i;

const IMAGI_NATION_PATTERN =
  /\b(imagi(?:\.?\s*nation|\.?\s*land)?|edm\s+stage)\b/i;

/** Hornbill Music Festival (Toyota / Unity Plaza / busking) — not imagi.NATION EDM. */
const MUSIC_FESTIVAL_PATTERN =
  /\b(music\s+festival|toyota\s+hornbill|busking(\s+zone)?|coca-?cola\s+busking|unity\s+plaza)\b/i;

const SCHEDULE_PATTERN =
  /\b(schedule|programme|program|what'?s\s+on|events?\s+(on|for|today|tomorrow|this\s+day|day)|day\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)|competitions?|cultural\s+connect|cultural\s+performances?|mithun\s+fest|hornbill\s+handbook|daily\s+(events?|schedule|programme)|opening\s+ceremony|closing\s+ceremony)\b/i;

const PARTNERS_PATTERN =
  /\b(partners?|sponsors?|presented\s+by|co-?presenters?)\b/i;

/** Entry tickets / passes — must win over music-festival artist intent. */
const TICKETS_PATTERN =
  /\b(tickets?|general\s+pass|music\s+fest(?:ival)?\s+(?:tickets?|pass)|festival\s+(?:tickets?|pass)|entry\s+(?:pass|ticket)|ticket\s+(?:price|cost|fare|types?|validity|difference)|book(?:ing)?\s+(?:a\s+)?(?:ticket|pass)|where\s+(?:to\s+)?(?:buy|book)\s+tickets?|₹\s?150|₹\s?200|rs\.?\s*150|rs\.?\s*200)\b/i;

/** AHIBI / HeliTaxii helicopter services — not Music_Festival / imagi. */
const HELI_TAXI_PATTERN =
  /\b(helicopters?|heli\s*-?\s*taxi+i?|helitaxii|thumby(?:\s+aviation)?|joyrides?|dzukou\s+(?:valley\s+)?(?:by\s+sky|joyride)|kohima\s+by\s+sky|(?:dimapur|kohima).{0,24}(?:shuttle|heli|helicopter)|(?:shuttle).{0,24}(?:dimapur|kohima)|heli\s+services?)\b/i;

/**
 * Tier 1: Fast deterministic classification.
 * Returns null if the intent is ambiguous or requires Gemini interpretation.
 */
export function classifyIntentDeterministically(
  question: string,
  detectedTribeSlug: string | null
): IntentClass | null {
  const trimmed = question.trim();
  const lower = trimmed.toLowerCase();

  // 1. Guard against private information queries
  if (PRIVATE_INFO_PATTERN.test(lower)) {
    return "OUT_OF_SCOPE_PRIVATE";
  }

  // 2. Guard against political inquiries
  if (POLITICAL_QUERY_PATTERN.test(lower)) {
    return "OUT_OF_SCOPE_POLITICAL";
  }

  // 3. Guard against packing queries
  if (PACKING_QUERY_PATTERN.test(lower)) {
    return "OUT_OF_SCOPE_PACKING";
  }

  // 3b. Never rank or compare tribes against each other
  if (isTribeComparisonQuery(trimmed)) {
    return "OUT_OF_SCOPE_TRIBE_COMPARISON";
  }

  // 4. Conversational / greeting check (standalone)
  if (GREETING_PATTERN.test(trimmed)) {
    return "CONVERSATIONAL";
  }

  // 5. Identity inquiry
  if (IDENTITY_PATTERN.test(lower)) {
    return "IDENTITY_QUERY";
  }

  // 6. Morung queries - check BEFORE general tribe to ensure morung priority
  if (lower.includes("morung")) {
    return "FACTUAL_MORUNG";
  }

  // 7. Tribe list / aggregate queries (how many tribes, list 18 tribes)
  if (TRIBE_AGGREGATE_PATTERN.test(lower)) {
    return "FACTUAL_TRIBE_LIST";
  }

  // 8. Festival activities queries
  if (FESTIVAL_ACTIVITIES_PATTERN.test(lower)) {
    return "FACTUAL_ACTIVITIES";
  }

  // 9. Location queries (before artist — "Where was Imagi.LAND located?")
  if (LOCATION_PATTERN.test(lower)) {
    return "FACTUAL_LOCATION";
  }

  // 10. Dates / timing / festival duration
  if (DATES_PATTERN.test(lower)) {
    return "FACTUAL_DATES";
  }

  // 11. Festival overview / purpose / Nagaland intro nicknames
  if (FESTIVAL_OVERVIEW_PATTERN.test(lower)) {
    return "FACTUAL_FESTIVAL";
  }

  // 11b. Tickets / passes — before artist lineup so "music festival tickets"
  // does not return performer cards.
  if (TICKETS_PATTERN.test(lower)) {
    return "FACTUAL_KNOWLEDGE";
  }

  // 11c. Helicopter / HeliTaxii services
  if (HELI_TAXI_PATTERN.test(lower)) {
    return "FACTUAL_KNOWLEDGE";
  }

  // 12. Music festival / imagi / performers — before handbook schedule so
  // "music festival schedule today" and "who's performing today" do not dump
  // the full handbook programme.
  if (
    MUSIC_FESTIVAL_PATTERN.test(lower) ||
    IMAGI_NATION_PATTERN.test(lower) ||
    ARTIST_LINEUP_PATTERN.test(lower) ||
    /\b(who'?s|whos|who\s+is|who\s+are).{0,24}\b(perform|performing|performers?|artists?)\b/i.test(
      lower
    )
  ) {
    return "FACTUAL_ARTIST_LINEUP";
  }

  // 13. Handbook day programme / competitions / cultural connect
  if (SCHEDULE_PATTERN.test(lower)) {
    return "FACTUAL_SCHEDULE";
  }

  // 13b. Festival partners / sponsors (structured hornbill_information list)
  if (PARTNERS_PATTERN.test(lower)) {
    return "FACTUAL_KNOWLEDGE";
  }

  // 14. Food stalls / vendors at Kisama (not generic food words alone)
  if (STALLS_PATTERN.test(lower)) {
    return "FACTUAL_STALLS";
  }

  // 15. Multi-tribe factual (not ranking) — still FACTUAL_TRIBE
  // 16. Specific tribe query if a tribe slug is already identified
  if (detectedTribeSlug || detectAllTribeSlugs(trimmed).length > 0) {
    return "FACTUAL_TRIBE";
  }

  return null;
}

/**
 * Tier 2: Gemini-powered intent classification for ambiguous messages.
 * Uses a small schema-focused prompt and short timeout (3.5s).
 */
export async function classifyIntentWithGemini(question: string): Promise<IntentClass> {
  const prompt = `You are an intent classifier for the Ki-Khobor Hornbill Festival assistant.
Classify the user's message into EXACTLY ONE of the following intent classes:

CONVERSATIONAL: Greetings, thanks, polite chit-chat, farewells
IDENTITY_QUERY: Asking who the assistant is or what it can do
FACTUAL_ACTIVITIES: Asking what to do, see, enjoy, or experience at the festival
FACTUAL_MORUNG: Inquiries about morungs (traditional dormitories)
FACTUAL_TRIBE_LIST: Inquiries about all 18 tribes or the count of tribes ONLY (not festival duration)
FACTUAL_TRIBE: Inquiries about a specific Naga tribe, their culture, or traditions
FACTUAL_LOCATION: Where the festival / Kisama / imagi.LAND is held or located, or how to reach
FACTUAL_DATES: When the festival occurs, festival dates, or how many days the Hornbill Festival lasts
FACTUAL_SCHEDULE: Daily schedule, day programme, competitions, opening/closing ceremony, Cultural Connect, or handbook events for Hornbill 2026
FACTUAL_FESTIVAL: Overview, history, purpose, or why the Hornbill Festival is celebrated; also "land of festivals" / introduction to Nagaland
FACTUAL_STALLS: Food stalls, vendors, menus, or where to eat at Kisama / Hornbill (NOT generic foods like rice beer alone)
FACTUAL_ARTIST_LINEUP: Hornbill Music Festival (Toyota / Unity Plaza / busking) performers or schedule; who is / who's performing today; OR imagi.NATION / imagi.LAND / EDM Stage lineup; tree cabin / camping at imagi. Prefer this over FACTUAL_SCHEDULE when the user says music festival. NOT ticket prices or booking links.
FACTUAL_KNOWLEDGE: Festival/Music Festival tickets or passes (₹150 / ₹200) and booking URLs; helicopter / HeliTaxii / AHIBI heli joyrides; partners/sponsors; or other factual knowledge (e.g. rice beer/zutho)
OUT_OF_SCOPE_PRIVATE: Strictly hotel Wi-Fi passwords, personal booking codes, room key credentials
OUT_OF_SCOPE_POLITICAL: Current government leaders, CM, governor, politics, elections
OUT_OF_SCOPE_PACKING: Packing lists, luggage advice, what clothing to pack
OUT_OF_SCOPE_TRIBE_COMPARISON: Asking which tribe is better, best, superior, or otherwise ranking tribes against each other

User message: "${question.replace(/"/g, '\\"')}"

Respond with ONLY the exact intent class name, nothing else.`;

  try {
    const gemini = getGeminiClient();
    const callPromise = gemini.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => reject(new Error("Intent classification timeout")), 3500);
      if (typeof timer.unref === "function") timer.unref();
    });

    const response = await Promise.race([callPromise, timeoutPromise]);
    const rawClass = response.text?.trim().toUpperCase();

    const VALID_CLASSES: IntentClass[] = [
      "CONVERSATIONAL",
      "IDENTITY_QUERY",
      "FACTUAL_ACTIVITIES",
      "FACTUAL_MORUNG",
      "FACTUAL_TRIBE_LIST",
      "FACTUAL_TRIBE",
      "FACTUAL_LOCATION",
      "FACTUAL_DATES",
      "FACTUAL_SCHEDULE",
      "FACTUAL_FESTIVAL",
      "FACTUAL_STALLS",
      "FACTUAL_ARTIST_LINEUP",
      "FACTUAL_KNOWLEDGE",
      "OUT_OF_SCOPE_PRIVATE",
      "OUT_OF_SCOPE_POLITICAL",
      "OUT_OF_SCOPE_PACKING",
      "OUT_OF_SCOPE_TRIBE_COMPARISON",
    ];

    for (const valid of VALID_CLASSES) {
      if (rawClass?.includes(valid)) {
        return valid;
      }
    }
  } catch (err) {
    console.warn("[IntentClassifier] Gemini classification error/timeout, defaulting to FACTUAL_KNOWLEDGE:", err);
  }

  return "FACTUAL_KNOWLEDGE";
}

/**
 * Unified intent classifier: Tier 1 deterministic first, Tier 2 Gemini if ambiguous.
 */
export async function classifyIntent(
  question: string,
  detectedTribeSlug: string | null
): Promise<IntentClass> {
  const deterministicResult = classifyIntentDeterministically(question, detectedTribeSlug);
  if (deterministicResult) {
    return deterministicResult;
  }
  return classifyIntentWithGemini(question);
}
