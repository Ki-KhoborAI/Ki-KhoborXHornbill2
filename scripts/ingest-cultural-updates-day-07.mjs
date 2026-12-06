/**
 * Ingest Hornbill Festival Day 07 Cultural Programme into Cultural_Updates.
 * Source: Ki_Khobor_x_Hornbill_-_Day_07_Cultural_Programme PDF
 *
 * Writes ONLY to Cultural_Updates. Slug upserts prevent duplicates.
 * Does not touch handbook, Music_Festival, stalls, tribes, or the empty
 * mistyped collection "Cultural_Updates." (trailing period).
 *
 * Usage:
 *   MONGODB_DB_NAME=kikhobor node --env-file=.env.local scripts/ingest-cultural-updates-day-07.mjs
 */
import { MongoClient } from "mongodb";

const COLLECTION = "Cultural_Updates";
const FORBIDDEN_COLLECTIONS = ["Cultural_Updates."];
const SOURCE =
  "Ki Khobor × Hornbill — Day 07 Cultural Programme data sheet (7th December 2026)";

const SHARED = {
  festival: "Hornbill Festival 2026",
  theme:
    "Cultural Extravaganza from the Tribes of Nagaland (Cultural Connect)",
  organizingDepartment: "Department of Art and Culture, Nagaland : Kohima",
  dayNumber: 7,
  date: "2026-12-07",
  dateLabel: "7th December 2026",
  timeSlot: "11:00 AM – 01:00 PM",
  venue: "Unity Plaza, Naga Heritage Village, Kisama",
  announcementSource:
    "Official Hornbill Festival & Nagaland Tourism announcement (@hornbillfestivalofficial & @nagalandtourism)",
  status: "verified",
  source: SOURCE,
  category: "cultural_updates",
};

const PERFORMANCES = [
  {
    sn: 1,
    troupe: "Ao Cultural Troupe",
    tribeSlug: "ao",
    itemTitle: "Tsung Sapang Yar",
    itemType: "Warrior Dance",
    itemAsOnSheet: "Tsung Sapang Yar (Warrior Dance)",
    durationMinutes: 7,
  },
  {
    sn: 2,
    troupe: "Chakhesang Cultural Troupe",
    tribeSlug: "chakhesang",
    itemTitle: "Nokro Küvü Chele",
    itemType: "Folk Song",
    itemAsOnSheet: "Nokro Küvü Chele (Folk Song)",
    durationMinutes: 5,
  },
  {
    sn: 3,
    troupe: "Kachari Cultural Troupe",
    tribeSlug: "kachari",
    itemTitle: "Bai Jaba",
    itemType: "War Dance",
    itemAsOnSheet: "Bai Jaba (War Dance)",
    durationMinutes: 7,
  },
  {
    sn: 4,
    troupe: "Khiamniungan Cultural Troupe",
    tribeSlug: "khiamniungan",
    itemTitle: "Leh",
    itemType: "Seed sowing Demonstration",
    itemAsOnSheet: "Leh (Seed sowing Demonstration)",
    durationMinutes: 10,
  },
  {
    sn: 5,
    troupe: "Kuki Cultural Troupe",
    tribeSlug: "kuki",
    itemTitle: "Khulkon lam",
    itemType: "Folk Dance",
    itemAsOnSheet: "Khulkon lam (Folk Dance)",
    durationMinutes: 7,
  },
  {
    sn: 6,
    troupe: "Phom Cultural Troupe",
    tribeSlug: "phom",
    itemTitle: "Oh Langmiyu Anyih Hannyü Langmiyü",
    itemType: "Folk Song",
    itemAsOnSheet: "Oh Langmiyu Anyih Hannyü Langmiyü (Folk Song)",
    durationMinutes: 5,
  },
  {
    sn: 7,
    troupe: "Pochury Cultural Troupe",
    tribeSlug: "pochury",
    itemTitle: "Chie-o",
    itemType: "Traditional Game",
    itemAsOnSheet: "Chie-o (Traditional Game)",
    durationMinutes: 10,
  },
  {
    sn: 8,
    troupe: "Tikhir Cultural Troupe",
    tribeSlug: "tikhir",
    itemTitle: "Yamlo Sü Shomi Taoti",
    itemType: "Demonstration",
    itemAsOnSheet: "Yamlo Sü Shomi Taoti (Demonstration)",
    durationMinutes: 10,
  },
  {
    sn: 9,
    troupe: "Zeliang Cultural Troupe",
    tribeSlug: "zeliang",
    itemTitle: "Hanglei Lim",
    itemType: "Folk Dance",
    itemAsOnSheet: "Hanglei Lim (Folk Dance)",
    durationMinutes: 7,
  },
];

function slugify(value) {
  return String(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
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

if (PERFORMANCES.length !== 9) {
  console.error(`Expected 9 performances, got ${PERFORMANCES.length}`);
  process.exit(1);
}
const sns = new Set(PERFORMANCES.map((p) => p.sn));
if (sns.size !== 9) {
  console.error("Duplicate SN values in performances");
  process.exit(1);
}

const now = new Date();

const overview = {
  slug: "cultural-updates-2026-day-07-overview",
  recordType: "cultural_day_overview",
  title: "Hornbill Festival — Day 07 Cultural Programme",
  ...SHARED,
  notes: [
    "Session Announcement: Photography Session For Second Phase Cultural Troupes",
  ],
  performanceCount: PERFORMANCES.length,
  createdAt: now,
  updatedAt: now,
};

const dayDoc = {
  slug: "cultural-updates-2026-day-07",
  recordType: "cultural_day",
  title: "Day 07 — Cultural Connect Programme",
  ...SHARED,
  performances: PERFORMANCES.map((p) => ({
    sn: p.sn,
    troupe: p.troupe,
    tribeSlug: p.tribeSlug,
    itemTitle: p.itemTitle,
    itemType: p.itemType,
    itemAsOnSheet: p.itemAsOnSheet,
    durationMinutes: p.durationMinutes,
  })),
  performanceCount: PERFORMANCES.length,
  additionalNotes: [
    "Session Announcement: Photography Session For Second Phase Cultural Troupes",
  ],
  createdAt: now,
  updatedAt: now,
};

const performanceDocs = PERFORMANCES.map((p) => ({
  slug: `cultural-updates-2026-day-07-${String(p.sn).padStart(2, "0")}-${slugify(p.tribeSlug)}-${slugify(p.itemTitle)}`,
  recordType: "cultural_performance",
  title: `${p.troupe} — ${p.itemAsOnSheet}`,
  ...SHARED,
  sn: p.sn,
  troupe: p.troupe,
  tribeSlug: p.tribeSlug,
  itemTitle: p.itemTitle,
  itemType: p.itemType,
  itemAsOnSheet: p.itemAsOnSheet,
  durationMinutes: p.durationMinutes,
  createdAt: now,
  updatedAt: now,
}));

const docs = [overview, dayDoc, ...performanceDocs];
const slugs = docs.map((d) => d.slug);
if (new Set(slugs).size !== slugs.length) {
  console.error("Duplicate slugs in payload — aborting");
  process.exit(1);
}

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbName);

// Refuse to write into the mistyped trailing-period collection.
for (const bad of FORBIDDEN_COLLECTIONS) {
  if (COLLECTION === bad) {
    console.error(`Refusing forbidden collection name: ${bad}`);
    process.exit(1);
  }
}

const col = db.collection(COLLECTION);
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
await col.createIndex({ dayNumber: 1, sn: 1 });
await col.createIndex({ tribeSlug: 1, dayNumber: 1 });

const day = await col.findOne(
  { slug: "cultural-updates-2026-day-07" },
  { projection: { _id: 0, slug: 1, date: 1, performances: 1, performanceCount: 1 } }
);
const counts = await col
  .aggregate([
    { $group: { _id: "$recordType", n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ])
  .toArray();
const duplicateSlugGroups = await col
  .aggregate([
    { $group: { _id: "$slug", n: { $sum: 1 } } },
    { $match: { n: { $gt: 1 } } },
  ])
  .toArray();

const typoExists =
  (await db.listCollections({ name: "Cultural_Updates." }).toArray()).length >
  0;
const typoCount = typoExists
  ? await db.collection("Cultural_Updates.").countDocuments({})
  : null;

console.log(
  JSON.stringify(
    {
      database: dbName,
      collection: COLLECTION,
      writtenOrUpdated: upserted,
      totalDocsAttempted: docs.length,
      countsByRecordType: counts,
      duplicateSlugs: duplicateSlugGroups,
      day07PerformanceCount: day?.performanceCount,
      day07Troupes: (day?.performances || []).map((p) => `${p.sn}. ${p.troupe}`),
      leakageCheck: {
        mistypedCollectionCultural_Updates_dot: {
          exists: typoExists,
          count: typoCount,
          note: "Left untouched on purpose",
        },
      },
    },
    null,
    2
  )
);

await client.close();
