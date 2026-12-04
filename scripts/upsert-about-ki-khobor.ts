/**
 * Idempotent upsert for the canonical Ki-Khobor platform profile
 * into MongoDB knowledge_items (slug: about-ki-khobor, status: published).
 *
 * Safe to re-run. Requires MONGODB_URI (and optional DB write guards).
 *
 * Usage: npx tsx scripts/upsert-about-ki-khobor.ts
 */
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { connectToDatabase, closeDatabase } from "../lib/db.js";
import { ABOUT_KI_KHOBOR } from "../data/aboutKiKhobor.js";

const SLUG = "about-ki-khobor";

const CONTENT = [
  ABOUT_KI_KHOBOR.overview[0],
  `Founders: ${ABOUT_KI_KHOBOR.founders
    .map((founder) => `${founder.name} (${founder.role})`)
    .join(" and ")}.`,
  ABOUT_KI_KHOBOR.partnership[0],
  `Vision: ${ABOUT_KI_KHOBOR.vision}`,
  `Official website: ${ABOUT_KI_KHOBOR.officialUrl}.`,
  `Tagline: ${ABOUT_KI_KHOBOR.tagline}.`,
].join(" ");

async function main() {
  console.log("\nUpserting knowledge_items slug:", SLUG);

  const db = await connectToDatabase(process.env.MONGODB_URI);
  const col = db.collection("knowledge_items");

  await col.createIndex({ slug: 1 }, { unique: true });

  const now = new Date();
  const doc = {
    slug: SLUG,
    category: "platform_about",
    title: ABOUT_KI_KHOBOR.heading,
    subtitle: ABOUT_KI_KHOBOR.tagline,
    content: CONTENT,
    attributes: {
      founders: ABOUT_KI_KHOBOR.founders.map((founder) => founder.name),
      founderRoles: ABOUT_KI_KHOBOR.founders.map((founder) => founder.role),
      partnership: ABOUT_KI_KHOBOR.partnershipBadge,
      tagline: ABOUT_KI_KHOBOR.tagline,
      officialUrl: ABOUT_KI_KHOBOR.officialUrl,
      vision: ABOUT_KI_KHOBOR.vision,
    },
    source: "Ki-Khobor verified platform profile",
    status: "published",
    updatedAt: now,
  };

  const result = await col.updateOne(
    { slug: SLUG },
    {
      $set: doc,
      $setOnInsert: { createdAt: now },
    },
    { upsert: true }
  );

  if (result.upsertedCount > 0) {
    console.log("Inserted published profile for", SLUG);
  } else if (result.modifiedCount > 0) {
    console.log("Updated published profile for", SLUG);
  } else {
    console.log("Unchanged —", SLUG, "already matches canonical text");
  }

  await closeDatabase();
}

main().catch(async (err) => {
  console.error("Upsert failed:", err);
  await closeDatabase();
  process.exit(1);
});
