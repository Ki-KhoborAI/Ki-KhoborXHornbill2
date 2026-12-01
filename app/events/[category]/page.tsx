import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import EventsCategoryClient from "../../../components/events/EventsCategoryClient";
import {
  eventCategories,
  type EventCategorySlug,
} from "../../../data/eventCategories";
import { imagiNationSchedule as EMPTY_IMAGI_SCHEDULE } from "../../../data/imagiNationSchedule";
import { getImagiNationScheduleFromArtistLineup } from "../../../lib/imagiNationSchedule";

export function generateStaticParams() {
  return Object.keys(eventCategories).map((category) => ({ category }));
}

async function ImagiNationCategoryPage({
  category,
}: {
  category: (typeof eventCategories)[EventCategorySlug];
}) {
  // Mongo schedule is request-time only (Cache Components / prerender safety).
  await connection();
  const imagiSchedule = await getImagiNationScheduleFromArtistLineup();
  return (
    <EventsCategoryClient category={category} imagiSchedule={imagiSchedule} />
  );
}

export default async function EventCategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category: slug } = await params;
  const category = eventCategories[slug as EventCategorySlug];

  if (!category) notFound();

  if (slug === "imagi-nation") {
    return (
      <Suspense
        fallback={
          <EventsCategoryClient
            category={category}
            imagiSchedule={EMPTY_IMAGI_SCHEDULE}
          />
        }
      >
        <ImagiNationCategoryPage category={category} />
      </Suspense>
    );
  }

  return <EventsCategoryClient category={category} />;
}
