import { Suspense } from "react";
import HomeExperience from "../components/home/HomeExperience";
import { getFestivalScheduleFromHandbook } from "../lib/festivalHandbook";

/**
 * Handbook schedule hits Mongo at request time. Keep it inside Suspense so
 * Cache Components can prerender the home shell without a blocking prerender.
 */
async function HomeWithHandbookSchedule() {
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
