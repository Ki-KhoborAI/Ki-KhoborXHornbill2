export type EventCategorySlug =
  | "imagi-nation"
  | "cultural-programmes"
  | "exhibitions-competitions"
  | "across-nagaland";

export type EventCategory = {
  slug: EventCategorySlug;
  title: string;
  image: string;
  description: string;
  cardDescription?: string;
  welcomeLabel?: string;
  heroEyebrow?: string;
  heroMetadata?: string;
  aboutTitle?: string;
  about?: string;
  suggestedQuestions: string[];
};

export const eventCategories: Record<EventCategorySlug, EventCategory> = {
  "imagi-nation": {
    slug: "imagi-nation",
    title: "Imagi Nation",
    image: "/images/events/imagi-nation.webp",
    cardDescription: "Art, music and contemporary creative experiences.",
    description:
      "Discover imagi.NATION at imagi.LAND, Kisama — daytime Children's Park, evening EDM Stage, and the Hornbill Music Festival artist billings for 1–10 December 2026.",
    aboutTitle: "About imagi.NATION 2026",
    about:
      "During Hornbill Festival 2026 (1–10 December), imagi.LAND at Kisama runs Children's Park from 11:00 AM to 4:00 PM. The EDM Stage opens at 6:00 PM, and each night features a billed artist from 9:00 PM onwards. Use the schedule selector above for the verified day-by-day programme from the Ki-Khobor artist lineup catalogue.",
    suggestedQuestions: [
      "What is the imagi.LAND daytime schedule?",
      "What time does the EDM Stage open?",
      "Who is performing at imagi on Day 1?",
      "Can I camp at imagi?",
      "Where was imagi.LAND located?",
      "Show me the imagi.NATION artist lineup",
    ],
  },
  "cultural-programmes": {
    slug: "cultural-programmes",
    title: "Cultural Programmes",
    image: "/images/events/cultural-programmes.webp",
    cardDescription:
      "Traditional dances, folk songs and cultural performances from across Nagaland.",
    welcomeLabel: "Welcome",
    description:
      "Explore the traditional performances and cultural expressions showcased during Hornbill Festival.",
    aboutTitle: "About Cultural Programmes",
    about:
      "For Hornbill Festival 2026, the Department of Art & Culture has announced daily performances by 18 cultural troupes from across Nagaland at Unity Plaza, Kisama. The programme includes folk dances, songs, indigenous games, traditional ritual demonstrations and folk dramas.",
    suggestedQuestions: [
      "What cultural performances are happening at Hornbill?",
      "Which cultural troupes are participating?",
      "What traditional dances will be performed?",
      "Are there indigenous games and demonstrations?",
      "What's the cultural programme schedule for Day 1?",
      "Show me the daily performance timings.",
    ],
  },
  "exhibitions-competitions": {
    slug: "exhibitions-competitions",
    title: "Exhibitions & Competitions",
    image: "/images/events/exhibitions-competitions.webp",
    cardDescription: "Explore visual art, historical archives and creative works.",
    welcomeLabel: "Welcome",
    description:
      "Discover the art, history and archival collections featured during Hornbill Festival.",
    aboutTitle: "About Exhibitions & Competitions",
    about:
      "The Department of Art & Culture will organise the annual Hornbill Festival Art Exhibition-cum-Fair at the Exhibition Hall on the lower floor of the 2nd World War Museum Complex, Kisama, alongside the separate archival exhibition 'Colonial Inroads & Resistance (1832–1947)'. Visitors can also explore departmental publications and the World War-II Museum's collection of historical artefacts.",
    suggestedQuestions: [
      "What exhibitions can I visit at Kisama?",
      "Where is the Hornbill Festival Art Exhibition-cum-Fair?",
      "What is Colonial Inroads & Resistance about?",
      "What historical publications will be available?",
      "What are the World War-II Museum timings?",
      "Are any competitions scheduled for Hornbill 2026?",
    ],
  },
  "across-nagaland": {
    slug: "across-nagaland",
    title: "Events Across Nagaland",
    image: "/images/events/events-across-nagaland.webp",
    cardDescription:
      "Discover festivals, village experiences and cultural events across Nagaland.",
    welcomeLabel: "Welcome",
    heroEyebrow: "Nagaland experiences",
    heroMetadata: "Tourism Nagaland · Event listings",
    description:
      "Go beyond Kisama and discover more of Nagaland during the Hornbill Festival season.",
    aboutTitle: "About Events Across Nagaland",
    about:
      "The Hornbill Festival Mon Extension is scheduled at the Konyak Heritage Complex, Mon, from 8–10 December 2026. Separately, the Tourism Nagaland calendar lists the People's Festival at Khezhakeno and the Kapamodzü and Zhavame Village experience.",
    suggestedQuestions: [
      "What events are happening outside Kisama?",
      "Tell me about the Hornbill Festival Mon Extension.",
      "What can I experience at Khezhakeno?",
      "Tell me about the Zhavame Village experience.",
      "What festivals are happening in other districts?",
      "Show me events happening from December 1–10.",
    ],
  },
};
