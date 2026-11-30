import HomeExperience from "../components/home/HomeExperience";
import { getFestivalScheduleFromHandbook } from "../lib/festivalHandbook";

export default async function HomePage() {
  const schedule = await getFestivalScheduleFromHandbook();
  return <HomeExperience schedule={schedule} />;
}
