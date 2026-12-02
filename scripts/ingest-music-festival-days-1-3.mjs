/**
 * Ingest Hornbill Music Festival 2026 Days 1–3 artist lineup into Music_Festival.
 * Source: Hornbill_Music_Festival_2026_-_Artist_Lineup__Days_1-3_.pdf
 *
 * Usage: node --env-file=.env.local scripts/ingest-music-festival-days-1-3.mjs
 */
import { MongoClient } from "mongodb";

const COLLECTION = "Music_Festival";
const SOURCE =
  "Hornbill Music Festival 2026 Artist Lineup (Days 1–3) PDF — Unity Plaza";

const SHARED = {
  event: "Hornbill Music Festival 2026",
  brand: "Toyota Hornbill Music Festival",
  venue: "Unity Plaza, Naga Heritage Village, Kisama",
  time: "5:00 PM onwards",
  timeAsOnPoster: "5:00 PM onwards",
  dates: "1–3 December 2026",
  status: "verified",
  source: SOURCE,
  category: "music_festival",
};

const DAYS = [
  {
    dayNumber: 1,
    date: "2026-12-01",
    dateLabel: "1st December 2026",
    theme: 'Opening Ceremony — "Threads of Nagaland – Woven in Global Sounds"',
    artists: [
      "Nagaland Folkloric Group",
      "Seyie Intripid",
      "Hot Buttered Rum (USA)",
      "Bagad Ronsed Mor (France)",
      "Coras Trio (UK)",
      "Drum Tao (Japan)",
      "Moko Koza",
      "DJ Lil Bomb",
    ],
  },
  {
    dayNumber: 2,
    date: "2026-12-02",
    dateLabel: "2nd December 2026",
    theme: "Toyota Night",
    artists: [
      "VK Khusoh",
      "Hentok Konyak",
      "Coras Trio (UK)",
      "Drum Tao",
      "Shau Evans",
      "Polar Lights",
    ],
  },
  {
    dayNumber: 3,
    date: "2026-12-03",
    dateLabel: "3rd December 2026",
    theme: "Standard Schedule",
    artists: [
      "Jeli Kayi Tamin Band",
      "Steel Falcon",
      "Dad N' Daughter",
      "Gluttones feat. H.O.M",
      "Chali",
    ],
  },
];

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const now = new Date();

const overview = {
  slug: "hornbill-music-festival-2026-overview-days-1-3",
  recordType: "music_festival_overview",
  title: "Hornbill Music Festival 2026 — Artist Lineup (Days 1–3)",
  ...SHARED,
  dayRange: [1, 3],
  notes:
    "Day-by-day main-stage lineup for 1–3 December 2026 at Unity Plaza. Separate from imagi.NATION EDM Stage.",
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

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME || "kikhobor_dev";
if (!uri) {
  console.error("Missing MONGODB_URI");
  process.exit(1);
}

const client = new MongoClient(uri);
await client.connect();
const col = client.db(dbName).collection(COLLECTION);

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

const counts = await col
  .aggregate([{ $group: { _id: "$recordType", n: { $sum: 1 } } }, { $sort: { _id: 1 } }])
  .toArray();

console.log(
  JSON.stringify(
    {
      database: dbName,
      collection: COLLECTION,
      writtenOrUpdated: upserted,
      totalDocsAttempted: docs.length,
      countsByRecordType: counts,
      day2Artists: DAYS[1].artists,
    },
    null,
    2
  )
);

await client.close();
