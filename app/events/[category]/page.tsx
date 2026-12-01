import { Suspense } from "react";
import { notFound } from "next/navigation";
import EventsCategoryClient from "../../../components/events/EventsCategoryClient";
import {
  eventCategories,
  type EventCategorySlug,
} from "../../../data/eventCategories";
import { getImagiNationDaySchedule } from "../../../lib/imagiLineup";

export function generateStaticParams() {
  return Object.keys(eventCategories).map((category) => ({ category }));
}

async function ImagiNationCategoryPage({
  category,
}: {
  category: (typeof eventCategories)[EventCategorySlug];
}) {
  const imagiSchedule = await getImagiNationDaySchedule();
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
      <Suspense fallback={<EventsCategoryClient category={category} />}>
        <ImagiNationCategoryPage category={category} />
      </Suspense>
    );
  }

  return <EventsCategoryClient category={category} />;
}
