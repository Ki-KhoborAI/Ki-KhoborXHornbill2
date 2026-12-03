/**
 * Ingest Helicopter Services for Hornbill Festival 2026 into Aihibi_Heli_Taxi.
 * Source PDF: Helicopter_Services_for_Hornbill_Festival_2026
 *
 * Writes ONLY to the target database + Aihibi_Heli_Taxi collection.
 * Usage:
 *   MONGODB_DB_NAME=kikhobor node --env-file=.env.local scripts/ingest-aihibi-heli-taxi.mjs
 */
import { MongoClient } from "mongodb";

const COLLECTION = "Aihibi_Heli_Taxi";
const SOURCE =
  "Helicopter Services for Hornbill Festival 2026 (AHIBI / HeliTaxii / Thumby Aviation)";

const SHARED = {
  event: "Hornbill Festival 2026",
  operator: "AHIBI / HeliTaxii / Thumby Aviation",
  serviceDates: "1st–10th December 2026",
  dateStart: "2026-12-01",
  dateEnd: "2026-12-10",
  gstInclusive: true,
  bookingSubjectToAvailability: true,
  status: "verified",
  source: SOURCE,
  category: "helicopter_services",
};

const CONTACT = {
  phones: ["+91 9400399999", "+91 8530004309"],
  website: "https://www.thumbyaviation.com",
  bookingUrls: {
    ahibi: "https://www.ahibi.in/HeliTaxii/book",
    helitaxii: "https://www.helitaxii.com/",
  },
};

const SERVICES = [
  {
    slug: "aihibi-heli-shuttle-dimapur-kohima-2026",
    recordType: "heli_service",
    serviceKey: "shuttle_dimapur_kohima",
    title: "Shuttle Services (Dimapur ↔ Kohima)",
    routes: ["Dimapur → Kohima", "Kohima → Dimapur"],
    departures: ["08:00 AM", "08:15 AM"],
    duration: "Approx. 15 minutes (one way)",
    fareInr: 26999,
    fareLabel: "₹26,999 per seat per sector",
    seatsPerDay: 6,
    notes: "6 seats/day; fare is per seat per sector.",
  },
  {
    slug: "aihibi-heli-kohima-by-sky-joyride-2026",
    recordType: "heli_service",
    serviceKey: "kohima_by_sky_joyride",
    title: "Kohima by Sky – Joyride",
    routes: ["Kohima joyride"],
    scheduleWindows: ["09:00 AM–12:00 Noon", "12:00–04:00 PM"],
    duration: "6–7 minutes",
    fareInr: 4800,
    fareLabel: "₹4,800 per seat",
    seatsPerDay: 48,
    notes: "48 seats per day across morning and afternoon windows.",
  },
  {
    slug: "aihibi-heli-dzukou-valley-by-sky-joyride-2026",
    recordType: "heli_service",
    serviceKey: "dzukou_valley_by_sky_joyride",
    title: "Dzukou Valley by Sky – Joyride",
    routes: ["Dzukou Valley joyride"],
    scheduleWindows: ["09:00 AM–12:00 Noon", "12:00–04:00 PM"],
    duration: "15–17 minutes",
    fareInr: 9999,
    fareLabel: "₹9,999 per seat",
    seatsPerDay: 12,
    notes: "12 seats per day across morning and afternoon windows.",
  },
];

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME;
if (!uri) {
  console.error("Missing MONGODB_URI");
  process.exit(1);
}
if (!dbName) {
  console.error("Missing MONGODB_DB_NAME — refusing to guess (prevents DB leakage).");
  process.exit(1);
}
if (dbName !== "kikhobor" && dbName !== "kikhobor_dev") {
  console.error(`Refusing unexpected database name: ${dbName}`);
  process.exit(1);
}

const now = new Date();
const overview = {
  slug: "aihibi-heli-taxi-hornbill-2026-overview",
  recordType: "heli_overview",
  title: "Helicopter Services for Hornbill Festival 2026",
  summary:
    "AHIBI / HeliTaxii helicopter services for Hornbill Festival 2026: Dimapur↔Kohima shuttle, Kohima by Sky joyride, and Dzukou Valley by Sky joyride. All fares inclusive of GST; bookings subject to seat availability.",
  ...SHARED,
  contact: CONTACT,
  serviceCount: SERVICES.length,
  createdAt: now,
  updatedAt: now,
};

const contactDoc = {
  slug: "aihibi-heli-taxi-hornbill-2026-contact-booking",
  recordType: "heli_contact",
  title: "AHIBI Heli Taxi — Booking & Enquiries",
  ...SHARED,
  contact: CONTACT,
  createdAt: now,
  updatedAt: now,
};

const serviceDocs = SERVICES.map((svc) => ({
  ...svc,
  ...SHARED,
  contact: CONTACT,
  createdAt: now,
  updatedAt: now,
}));

const docs = [overview, contactDoc, ...serviceDocs];

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbName);

// Safety: only write if collection already exists on this DB (user-created),
// or allow create only when explicitly targeting prod/dev that we verified.
const existing = (await db.listCollections({ name: COLLECTION }).toArray())[0];
if (!existing && dbName === "kikhobor") {
  // User already created empty collection on prod; if missing mid-run, still ok to upsert.
  console.warn(`Collection ${COLLECTION} not listed yet on ${dbName}; upsert will create it.`);
}
if (!existing && dbName === "kikhobor_dev") {
  console.error(
    `Refusing to create ${COLLECTION} on kikhobor_dev (no leakage). Collection exists on kikhobor only.`
  );
  await client.close();
  process.exit(1);
}

const col = db.collection(COLLECTION);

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
  if (result.upsertedCount || result.modifiedCount || result.matchedCount) {
    upserted += 1;
  }
}

await col.createIndex({ slug: 1 }, { unique: true });
await col.createIndex({ recordType: 1, serviceKey: 1 });

const counts = await col
  .aggregate([
    { $group: { _id: "$recordType", n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ])
  .toArray();

const slugs = await col.find({}).project({ slug: 1, recordType: 1, title: 1 }).toArray();

console.log(
  JSON.stringify(
    {
      database: dbName,
      collection: COLLECTION,
      writtenOrTouched: upserted,
      totalDocsAttempted: docs.length,
      countsByRecordType: counts,
      docs: slugs.map((d) => ({
        slug: d.slug,
        recordType: d.recordType,
        title: d.title,
      })),
    },
    null,
    2
  )
);

await client.close();
