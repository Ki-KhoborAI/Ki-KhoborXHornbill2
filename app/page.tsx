import { Suspense } from "react";
import { connection } from "next/server";
import HomeExperience from "../components/home/HomeExperience";
import { getFestivalScheduleFromHandbook } from "../lib/festivalHandbook";

/**
 * Handbook schedule hits Mongo at request time (BSON Dates / IO).
 * `connection()` opts this Suspense child into dynamic request rendering so
 * Cache Components can still prerender the home shell without a blocking
 * `new Date()` / unstable-time error.
 */
async function HomeWithHandbookSchedule() {
  await connection();
  const schedule = await getFestivalScheduleFromHandbook();
  return <HomeExperience schedule={schedule} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeExperience />}>
      <HomeWithHandbookSchedule />
    </Suspense>
  );
}
