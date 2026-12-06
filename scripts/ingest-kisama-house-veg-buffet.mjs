/**
 * Upsert All Day Veg Buffet @ Kisama House into knowledge_items.
 *
 * Writes ONLY knowledge_items (slug upsert). No other collections.
 *
 * Usage:
 *   MONGODB_DB_NAME=kikhobor node --env-file=.env.local scripts/ingest-kisama-house-veg-buffet.mjs
 */
import { MongoClient } from "mongodb";

const COLLECTION = "knowledge_items";
const SLUG = "kisama-heritage-kisama-house-all-day-veg-buffet";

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

const doc = {
  slug: SLUG,
  category: "kisama_heritage",
  title: "All Day Veg Buffet at Kisama House",
  subtitle: "Exclusive vegetarian buffet at Kisama Heritage Village",
  status: "published",
  source: "Hornbill Festival 2026 on-site dining note — Kisama House",
  content: [
    "All Day Veg Buffet is available only at Kisama House during Hornbill Festival 2026.",
    "",
    "Key fact for visitors looking for vegetarian food:",
    "- The all-day vegetarian buffet is exclusive to Kisama House.",
    "- It is not offered as an all-day veg buffet at other stalls or morungs.",
    "",
    "If someone asks for vegetarian / veg food options at Kisama or Hornbill:",
    "1. Lead with Kisama House All Day Veg Buffet (the only all-day veg buffet).",
    "2. Other food stalls or morungs may still have individual vegetarian dishes on their menus, but those are not an all-day veg buffet.",
  ].join("\n"),
  attributes: {
    recordType: "dining_option",
    venue: "Kisama House",
    venueLocation: "Kisama Heritage Village / Hornbill Festival grounds",
    offering: "All Day Veg Buffet",
    diet: "vegetarian",
    dietTags: ["vegetarian", "veg", "pure veg", "veg buffet"],
    availability: "all day",
    exclusivity: "only_at_kisama_house",
    exclusivityNote:
      "All Day Veg Buffet is available only at Kisama House — not at other stalls or morungs.",
    festival: "Hornbill Festival 2026",
  },
  updatedAt: now,
};

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbName);
const col = db.collection(COLLECTION);

if (col.collectionName !== COLLECTION) {
  console.error("Collection mismatch — aborting");
  process.exit(1);
}

const existing = await col.findOne({ slug: SLUG });
const result = await col.updateOne(
  { slug: SLUG },
  {
    $set: doc,
    $setOnInsert: { createdAt: now },
  },
  { upsert: true }
);

const after = await col.findOne(
  { slug: SLUG },
  {
    projection: {
      slug: 1,
      title: 1,
      category: 1,
      status: 1,
      "attributes.venue": 1,
      "attributes.offering": 1,
      "attributes.exclusivity": 1,
      content: 1,
    },
  }
);

// Leakage check: this slug must not appear elsewhere.
const leakChecks = {};
for (const name of [
  "stalls_information",
  "tribes",
  "Cultural_Updates",
  "Music_Festival",
  "hornbill_information",
]) {
  const exists = (await db.listCollections({ name }).toArray()).length > 0;
  leakChecks[name] = exists
    ? await db.collection(name).countDocuments({ slug: SLUG })
    : null;
}

console.log(
  JSON.stringify(
    {
      database: dbName,
      collection: COLLECTION,
      slug: SLUG,
      existedBefore: Boolean(existing),
      upserted: result.upsertedCount,
      modified: result.modifiedCount,
      after,
      leakageSlugHitsElsewhere: leakChecks,
    },
    null,
    2
  )
);

await client.close();
