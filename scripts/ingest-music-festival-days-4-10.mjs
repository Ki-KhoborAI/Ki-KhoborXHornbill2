/**
 * Ingest Hornbill Music Festival 2026 Days 4–10 artist lineup into Music_Festival.
 * Sources:
 *   - Poster: Days 4–6 (CASIO / Mia by Tanishq / Spotify nights)
 *   - Poster: Days 7–10 Event Calendar (Unity Plaza)
 *
 * Writes ONLY to Music_Festival. Does not touch artist_lineup (imagi) or other collections.
 *
 * Usage:
 *   MONGODB_DB_NAME=kikhobor node --env-file=.env.local scripts/ingest-music-festival-days-4-10.mjs
 *   MONGODB_DB_NAME=kikhobor_dev node --env-file=.env.local scripts/ingest-music-festival-days-4-10.mjs
 */
import { MongoClient } from "mongodb";

const COLLECTION = "Music_Festival";
const SOURCE =
  "Hornbill Music Festival 2026 Artist Lineup posters (Days 4–6 + Days 7–10 Event Calendar) — Unity Plaza";

const SHARED = {
  event: "Hornbill Music Festival 2026",
  brand: "Toyota Hornbill Music Festival",
  venue: "Unity Plaza, Naga Heritage Village, Kisama",
  time: "5:00 PM onwards",
  timeAsOnPoster: "5:00 PM onwards",
  dates: "4–10 December 2026",
  status: "verified",
  source: SOURCE,
  category: "music_festival",
};

/** Exact poster billing, title-cased for consistency with Days 1–3 docs. */
const DAYS = [
  {
    dayNumber: 4,
    date: "2026-12-04",
    dateLabel: "4th December 2026",
    theme: "CASIO Night",
    artists: [
      "Rhythms of the Earth",
      "Nchanter",
      "Sariwar",
      "Thaikkudam Bridge",
    ],
  },
  {
    dayNumber: 5,
    date: "2026-12-05",
    dateLabel: "5th December 2026",
    theme: "Mia by Tanishq Night",
    artists: [
      "Bling Trybe",
      "Meba Ofilia",
      "Ranj X Cliffr",
      "E'Sekai (Japan)",
      "Monika Starling (USA)",
    ],
  },
  {
    dayNumber: 6,
    date: "2026-12-06",
    dateLabel: "6th December 2026",
    theme: "Spotify Night",
    artists: [
      "Imnainla (AJ)",
      "About Us",
      "Thermal and a Quarter",
      "Indian Ocean",
    ],
  },
  {
    dayNumber: 7,
    date: "2026-12-07",
    dateLabel: "7th December 2026",
    theme: "Standard Schedule",
    artists: [
      "Tim & Jonnic (Austria)",
      "Bound By Fire",
      "Mitch Tambo (Australia)",
      "Featherheads",
      "The Rudy Wallang Band",
    ],
  },
  {
    dayNumber: 8,
    date: "2026-12-08",
    dateLabel: "8th December 2026",
    theme: "Coca-Cola Night",
    artists: [
      "Chloe Sarah (Dubai)",
      "Velvet Siren",
      "Sylvia Falcon (Peru)",
      "Bright Lights Choir",
      "Terat",
      "Parikrama",
    ],
  },
  {
    dayNumber: 9,
    date: "2026-12-09",
    dateLabel: "9th December 2026",
    theme: "YouTube Music Night",
    artists: [
      "Monsieur Doumani (Cyprus)",
      "Thunders Cave",
      "Since 90's",
      "Blakc",
    ],
  },
  {
    dayNumber: 10,
    date: "2026-12-10",
    dateLabel: "10th December 2026",
    theme: "Closing Day",
    artists: [
      "Hornbill Festival Closing Ceremony",
      "When Chai Met Toast",
    ],
  },
];

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME;
if (!uri) {
  console.error("Missing MONGODB_URI");
  process.exit(1);
}
if (!dbName) {
  console.error(
    "Missing MONGODB_DB_NAME — refusing to guess (prevents DB leakage)."
  );
  process.exit(1);
}
if (dbName !== "kikhobor" && dbName !== "kikhobor_dev") {
  console.error(`Refusing unexpected database name: ${dbName}`);
  process.exit(1);
}

const now = new Date();

const overview = {
  slug: "hornbill-music-festival-2026-overview-days-4-10",
  recordType: "music_festival_overview",
  title: "Hornbill Music Festival 2026 — Artist Lineup (Days 4–10)",
  ...SHARED,
  dayRange: [4, 10],
  notes:
    "Day-by-day main-stage lineup for 4–10 December 2026 at Unity Plaza. Separate from imagi.NATION EDM Stage. Complements Days 1–3 overview.",
  createdAt: now,
  updatedAt: now,
};

const dayDocs = DAYS.map((day) => ({
  slug: `hornbill-music-festival-2026-day-${day.dayNumber}`,
  recordType: "music_festival_day",
  title: `Hornbill Music Festival — Day ${day.dayNumber}`,
  ...SHARED,
  dayNumber: day.dayNumber,
  date: day.date,
  dateLabel: day.dateLabel,
  theme: day.theme,
  artists: day.artists,
  artistCount: day.artists.length,
  createdAt: now,
  updatedAt: now,
}));

const performanceDocs = DAYS.flatMap((day) =>
  day.artists.map((artistName, index) => ({
    slug: `hornbill-music-festival-2026-day-${day.dayNumber}-${slugify(artistName)}`,
    recordType: "music_festival_performance",
    title: `${artistName} — Day ${day.dayNumber}`,
    ...SHARED,
    dayNumber: day.dayNumber,
    date: day.date,
    dateLabel: day.dateLabel,
    theme: day.theme,
    artistName,
    billingAsOnPoster: artistName,
    setOrder: index + 1,
    createdAt: now,
    updatedAt: now,
  }))
);

const docs = [overview, ...dayDocs, ...performanceDocs];

// Preflight: days must be 4–10 only; no imagi / ticket fields.
for (const day of DAYS) {
  if (day.dayNumber < 4 || day.dayNumber > 10) {
    console.error(`Invalid dayNumber ${day.dayNumber}`);
    process.exit(1);
  }
  if (!Array.isArray(day.artists) || day.artists.length === 0) {
    console.error(`Day ${day.dayNumber} has no artists`);
    process.exit(1);
  }
}

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbName);
const col = db.collection(COLLECTION);

// Guard: never write outside Music_Festival.
if (col.collectionName !== COLLECTION) {
  console.error("Collection mismatch — aborting");
  process.exit(1);
}

let upserted = 0;
for (const doc of docs) {
  const { createdAt, ...rest } = doc;
  const result = await col.updateOne(
    { slug: doc.slug },
    {
      $set: { ...rest, updatedAt: now },
      $setOnInsert: { createdAt },
    },
    { upsert: true }
  );
  if (result.upsertedCount || result.modifiedCount) upserted += 1;
}

await col.createIndex({ slug: 1 }, { unique: true });
await col.createIndex({ recordType: 1, dayNumber: 1 });
await col.createIndex({ dayNumber: 1, setOrder: 1 });

const daySummaries = await col
  .find({
    recordType: "music_festival_day",
    dayNumber: { $gte: 4, $lte: 10 },
  })
  .project({ dayNumber: 1, theme: 1, artists: 1, artistCount: 1, _id: 0 })
  .sort({ dayNumber: 1 })
  .toArray();

const counts = await col
  .aggregate([
    { $group: { _id: "$recordType", n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ])
  .toArray();

const dayNumbersPresent = (
  await col.distinct("dayNumber", { recordType: "music_festival_day" })
).sort((a, b) => a - b);

console.log(
  JSON.stringify(
    {
      database: dbName,
      collection: COLLECTION,
      writtenOrUpdated: upserted,
      totalDocsAttempted: docs.length,
      countsByRecordType: counts,
      musicFestivalDayNumbers: dayNumbersPresent,
      days4to10: daySummaries,
    },
    null,
    2
  )
);

await client.close();
