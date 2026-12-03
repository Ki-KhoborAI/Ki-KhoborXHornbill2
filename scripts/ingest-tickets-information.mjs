/**
 * Ingest Hornbill Festival + Hornbill Music Festival ticket FAQs into Tickets_information.
 * Source: Hornbill_Festival_Ticket_Queries.pdf
 *
 * Two distinct products + URLs — do not mix them.
 * Usage:
 *   MONGODB_DB_NAME=kikhobor node --env-file=.env.local scripts/ingest-tickets-information.mjs
 */
import { MongoClient } from "mongodb";

const COLLECTION = "Tickets_information";
const SOURCE = "Hornbill Festival Ticket Queries PDF (AHIBI booking links)";

const SHARED = {
  year: 2026,
  status: "verified",
  source: SOURCE,
  category: "tickets",
};

const TICKETS = [
  {
    slug: "hornbill-festival-general-pass-2026",
    recordType: "ticket_type",
    ticketKey: "hornbill_festival_general_pass",
    title: "Hornbill Festival — General Pass",
    eventName: "Hornbill Festival 2026",
    eventKind: "hornbill_festival",
    fareInr: 150,
    fareLabel: "₹150",
    venue: "Main Festival (Kisama / festival grounds)",
    validity: "One day / one-time entry only",
    validFrom: null,
    validTo: null,
    timing: null,
    description:
      "Grants entry to the Main Festival for one day. Valid for one-time entry only. Separate ticket required for each additional day.",
    bookingUrl: "https://www.ahibi.in/hornbill-festival-2026",
    bookingLabel: "Book Hornbill Festival 2026 tickets",
  },
  {
    slug: "hornbill-music-festival-pass-2026",
    recordType: "ticket_type",
    ticketKey: "hornbill_music_festival_pass",
    title: "Hornbill Music Festival — Pass",
    eventName: "Hornbill Music Festival 2026",
    eventKind: "hornbill_music_festival",
    fareInr: 200,
    fareLabel: "₹200",
    venue: "Main Arena",
    validity: "One day / one-time entry only",
    validFrom: "2026-12-02",
    validTo: "2026-12-10",
    validDatesLabel: "2nd–10th December 2026",
    timing: "Starting at 5:00 PM",
    description:
      "Ticket for Hornbill Music Festival events at the Main Arena, starting at 5:00 PM from 2nd to 10th December. Valid for one-time entry only. Separate ticket required for each additional day. This is separate from the ₹150 Hornbill Festival Main Festival pass and from imagi.NATION EDM Stage.",
    bookingUrl: "https://www.ahibi.in/hornbill-music-festival-2026",
    bookingLabel: "Book Hornbill Music Festival 2026 tickets",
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
  slug: "hornbill-tickets-2026-overview",
  recordType: "tickets_overview",
  title: "Hornbill Festival & Music Festival Tickets 2026",
  summary:
    "Two different ticket products: Hornbill Festival General Pass (₹150) for Main Festival entry, and Hornbill Music Festival Pass (₹200) for Main Arena music events from 5:00 PM (2–10 Dec). Each ticket is one day / one-time entry only. Use the correct AHIBI URL for each product.",
  ...SHARED,
  bookingUrls: {
    hornbill_festival: "https://www.ahibi.in/hornbill-festival-2026",
    hornbill_music_festival: "https://www.ahibi.in/hornbill-music-festival-2026",
  },
  createdAt: now,
  updatedAt: now,
};

const bookingDoc = {
  slug: "hornbill-tickets-2026-booking-links",
  recordType: "ticket_booking_links",
  title: "Online ticket booking links (AHIBI)",
  ...SHARED,
  links: [
    {
      eventKind: "hornbill_festival",
      label: "Hornbill Festival 2026",
      url: "https://www.ahibi.in/hornbill-festival-2026",
      fareInr: 150,
    },
    {
      eventKind: "hornbill_music_festival",
      label: "Hornbill Music Festival 2026",
      url: "https://www.ahibi.in/hornbill-music-festival-2026",
      fareInr: 200,
    },
  ],
  notes:
    "Do not send Music Festival buyers to the Festival URL, or Festival buyers to the Music Festival URL.",
  createdAt: now,
  updatedAt: now,
};

const faqDocs = [
  {
    slug: "faq-ticket-types-difference-2026",
    recordType: "ticket_faq",
    faqKey: "ticket_types_difference",
    title: "Difference between Hornbill Festival and Music Festival tickets",
    question: "What are the different types of tickets?",
    answer:
      "Hornbill Festival General Pass (₹150) grants entry to the Main Festival for one day. Hornbill Music Festival Pass (₹200) is for music events at the Main Arena from 5:00 PM, 2nd–10th December. Both are one day / one-time entry only; book a separate ticket for each day you attend.",
    ...SHARED,
    relatedTicketKeys: [
      "hornbill_festival_general_pass",
      "hornbill_music_festival_pass",
    ],
    bookingUrls: {
      hornbill_festival: "https://www.ahibi.in/hornbill-festival-2026",
      hornbill_music_festival: "https://www.ahibi.in/hornbill-music-festival-2026",
    },
    createdAt: now,
    updatedAt: now,
  },
  {
    slug: "faq-general-pass-validity-2026",
    recordType: "ticket_faq",
    faqKey: "general_pass_validity",
    title: "Validity of General Pass (Main Entry)",
    question: "What is the validity of the General Pass?",
    answer:
      "The General Pass (₹150) grants access to the Main Festival for one day and is valid for one-time entry only.",
    ...SHARED,
    relatedTicketKeys: ["hornbill_festival_general_pass"],
    bookingUrl: "https://www.ahibi.in/hornbill-festival-2026",
    createdAt: now,
    updatedAt: now,
  },
  {
    slug: "faq-music-fest-ticket-validity-2026",
    recordType: "ticket_faq",
    faqKey: "music_fest_ticket_validity",
    title: "Validity of Music Fest Tickets",
    question: "What is the validity of Music Festival tickets?",
    answer:
      "The Hornbill Music Festival pass (₹200) grants access for one day and is valid for one-time entry only. For multiple days, book a separate ticket for each day.",
    ...SHARED,
    relatedTicketKeys: ["hornbill_music_festival_pass"],
    bookingUrl: "https://www.ahibi.in/hornbill-music-festival-2026",
    createdAt: now,
    updatedAt: now,
  },
];

const ticketDocs = TICKETS.map((t) => ({
  ...t,
  ...SHARED,
  createdAt: now,
  updatedAt: now,
}));

const docs = [overview, bookingDoc, ...ticketDocs, ...faqDocs];

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbName);

const existing = (await db.listCollections({ name: COLLECTION }).toArray())[0];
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
await col.createIndex({ recordType: 1, eventKind: 1 });
await col.createIndex({ ticketKey: 1 });

const counts = await col
  .aggregate([
    { $group: { _id: "$recordType", n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ])
  .toArray();

const ticketTypes = await col
  .find({ recordType: "ticket_type" })
  .project({ title: 1, fareInr: 1, bookingUrl: 1, eventKind: 1 })
  .toArray();

console.log(
  JSON.stringify(
    {
      database: dbName,
      collection: COLLECTION,
      writtenOrTouched: upserted,
      totalDocsAttempted: docs.length,
      countsByRecordType: counts,
      ticketTypes,
    },
    null,
    2
  )
);

await client.close();
