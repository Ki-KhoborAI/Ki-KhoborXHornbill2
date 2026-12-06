/**
 * Shared Ask routing keywords for festival catalogue collections.
 * Keep intentClassifier + atlasRetriever early branches in sync via this file
 * so keyword expansion does not duplicate or diverge.
 *
 * Guards (order enforced by callers):
 * - Tickets win over music artists.
 * - Cultural_Updates wins over Music_Festival / imagi for "cultural performance".
 * - Heli wins over generic travel/schedule.
 * - Veg dining wins over generic stalls; never treat "Non-Veg" as veg (filter elsewhere).
 * - Music_Festival vs imagi stay separate (imagi / EDM vs music festival / Unity Plaza nights).
 *
 * Extraction safety: patterns only route to catalogue collections — they never
 * invent facts. Formatters must still read Atlas docs only.
 */

/** Tickets_information */
export const TICKETS_QUERY_PATTERN =
  /\b(tickets?|general\s+pass|entry\s+(?:pass|ticket|fee|fees)|music\s+fest(?:ival)?\s+(?:tickets?|pass|entry)|festival\s+(?:tickets?|pass|entry)|ticket\s+(?:price|cost|fare|types?|validity|difference|link|booking|online)|pass\s+(?:price|cost|fare|types?)|entry\s+(?:price|cost)|how\s+much\s+(?:(?:is|are|for)\s+)?(?:the\s+)?(?:tickets?|pass|entry)|book(?:ing)?\s+(?:a\s+)?(?:ticket|pass)|where\s+(?:to\s+)?(?:buy|book)\s+tickets?|buy\s+tickets?|get\s+tickets?|ahibi\s+tickets?|online\s+ticket(?:s|ing)?|gate\s+entry\s+(?:fee|ticket|pass)|₹\s?150|₹\s?200|rs\.?\s*150|rs\.?\s*200)\b/i;

/** Aihibi_Heli_Taxi */
export const HELI_TAXI_QUERY_PATTERN =
  /\b(helicopters?|heli\s*-?\s*taxi+i?|helitaxii|helitaxi|ahibi\s+heli|thumby(?:\s+aviation)?|joyrides?|chopper(?:\s+ride)?|dzukou\s+(?:valley\s+)?(?:by\s+sky|joyride|heli)|kohima\s+by\s+sky|(?:dimapur|kohima).{0,24}(?:shuttle|heli|helicopter|chopper)|(?:shuttle).{0,24}(?:dimapur|kohima)|heli\s+(?:services?|booking|fare|rides?|taxi)|air\s+shuttle\s+(?:dimapur|kohima)|scenic\s+(?:heli|helicopter|chopper)|helicopter\s+(?:fare|price|cost|booking|ride))\b/i;

/**
 * Cultural_Updates / Cultural Connect.
 * Requires cultural/troupe language — does NOT match bare Unity Plaza
 * (that venue is shared with Music_Festival).
 */
export const CULTURAL_UPDATES_QUERY_PATTERN =
  /\b(cultural\s+updates?|cultural\s+program(?:me)?|cultural\s+connect|cultural\s+troupes?|cultural\s+performances?|cultural\s+shows?|cultural\s+night(?:s)?|cultural\s+schedule|tribal\s+cultural\s+(?:program(?:me)?|performance|show)|folk\s+(?:dance|song)\s+program(?:me)?|which\s+troupe|troupe\s+(?:schedule|line\s*-?\s*up|today|tomorrow)|first\s+cultural\s+performance|(?:who'?s|whos|who\s+is|who\s+are).{0,48}cultural\s+perform|cultural\s+perform.{0,48}(?:first|today|tomorrow|day\s+\d+|schedule|line\s*-?\s*up)|cultural\s+(?:for|on)\s+(?:today|tomorrow|day\s+\d+))\b/i;

/** Music_Festival (Hornbill Music Festival / Unity Plaza nights) — not imagi. */
export const MUSIC_FESTIVAL_QUERY_PATTERN =
  /\b(music\s+festival|hornbill\s+music|toyota\s+hornbill|toyota\s+night|casio\s+night|spotify\s+night|youtube\s+music\s+night|mia\s+by\s+tanishq\s+night|tanishq\s+night|busking(\s+zone)?|coca-?cola\s+busking|unity\s+plaza|main\s+arena\s+(?:music|line\s*-?\s*up|artists?)|music\s+fest(?:ival)?\s+(?:line\s*-?\s*up|artists?|schedule|tonight|today|performers?)|who(?:'?s|\s+is|\s+are).{0,32}(?:music\s+festival|unity\s+plaza|toyota\s+night))\b/i;

/** imagi.NATION / EDM — separate from Music_Festival. */
export const IMAGI_NATION_QUERY_PATTERN =
  /\b(imagi(?:\.?\s*nation|\.?\s*land)?|edm\s+stage|dj\s+line\s*-?\s*up|tree\s*cabin|cabin\s+booking|stay\s+at\s+imagi)\b/i;

/**
 * Vegetarian dining / Kisama House buffet (knowledge_items).
 * Avoid bare \bveg\b alone in Non-Veg contexts — formatters use isVegetarianMenuItem.
 * Pattern still requires veg/vegetarian language; menu filter excludes Non-Veg.
 */
export const VEGETARIAN_DINING_QUERY_PATTERN =
  /\b(vegetarian|veg\s+food|veg\s+options?|veg\s+buffet|all\s*-?\s*day\s+veg|pure\s+veg|plant[-\s]?based|serves?\s+veg|veg\s+at|get\s+veg|any\s+veg|kisama\s+house\s+(?:veg|buffet)|veg\s+(?:at|in|for)\s+(?:the\s+)?(?:morung|kisama)|where\s+.*\bveg\b|veg\s+menu|vegetarian\s+(?:menu|options?|food|buffet|at))\b/i;

/** stalls_information */
export const STALLS_QUERY_PATTERN =
  /\b(stalls?|food\s+stalls?|food\s+vendors?|vendors?|where\s+to\s+eat|eating\s+at\s+(kisama|hornbill)|street\s+food\s+at\s+(kisama|hornbill)|food\s+court|naga\s+hill\s+platter|de\s+aurora|flame\s+and\s+flavours|seoul\s+hour|lamliu|bamboo\s+shoot\s+restaurant)\b/i;

/** hornbill_information partners */
export const PARTNERS_QUERY_PATTERN =
  /\b(partners?|sponsors?|presented\s+by|co-?presenters?|title\s+sponsor|official\s+partner|festival\s+partners?)\b/i;

/** True when query is clearly about Cultural_Updates, not Music_Festival/imagi. */
export function isCulturalUpdatesQuery(qLower: string): boolean {
  if (
    /music\s+festival|imagi|edm\s+stage|toyota\s+hornbill|busking|toyota\s+night|casio\s+night|spotify\s+night/i.test(
      qLower
    )
  ) {
    return false;
  }
  return CULTURAL_UPDATES_QUERY_PATTERN.test(qLower);
}

/** Cabin / camping must not hijack ticket or cultural paths. */
export function isCabinOrCampQuery(qLower: string): boolean {
  if (/blood\s+donation/i.test(qLower)) return false;
  return /\b(tree\s*cabin|cabin\s+booking|camp(?:ing)?|stay\s+at\s+imagi)\b/i.test(
    qLower
  );
}
