/**
 * Attach Hornbill Festival 2026 food menus to each tribe morung
 * in knowledge_items (category morungs_overview).
 *
 * Writes ONLY attributes.menu* on exact morung slugs.
 * Does NOT touch stalls_information, tribes, Music_Festival, or imagi.
 *
 * Usage:
 *   MONGODB_DB_NAME=kikhobor node --env-file=.env.local scripts/ingest-morung-menus-2026.mjs
 *   MONGODB_DB_NAME=kikhobor_dev node --env-file=.env.local scripts/ingest-morung-menus-2026.mjs
 */
import { MongoClient } from "mongodb";

const COLLECTION = "knowledge_items";
const SOURCE =
  "Hornbill Festival 2026 Morung food menus (on-site photos, Dec 2026)";

const item = (dish, opts = {}) => {
  const row = { dish, ...opts };
  return row;
};

/** tribeSlug → menu payload. Keys must match tribes.slug / morung knowledge slug. */
const MENUS_BY_TRIBE = {
  chakhesang: {
    stallLabel: "Chakhesang Morung",
    notes: "Hornbill 2026 Chakhesang Morung Menu board.",
    menu: [
      item("Local pork with dried bamboo shoot", {
        section: "Non-Vegetarian",
        priceInr: 350,
      }),
      item("Mithun", { section: "Non-Vegetarian", priceInr: 350 }),
      item("Smoked pork", { section: "Non-Vegetarian", priceInr: 400 }),
      item("Dried fish", { section: "Non-Vegetarian", priceInr: 400 }),
      item("Dog meat", { section: "Non-Vegetarian", priceInr: 400 }),
      item("Mix-veg curry", { section: "Vegetarian", priceInr: 300 }),
      item("Dal kholar", { section: "Vegetarian", priceInr: 300 }),
      item("Lemon tea", { section: "Beverages", priceInr: 50 }),
      item("Rakhrani tea (roselle)", { section: "Beverages", priceInr: 50 }),
      item("Maize tea", { section: "Beverages", priceInr: 100 }),
      item("Jobstear", {
        section: "Beverages",
        priceInr: 100,
        notes: "As labelled on board (Job's tear).",
      }),
    ],
  },

  angami: {
    stallLabel: "Angami Morung",
    notes:
      "Printed Angami Morung banner plus handwritten price updates on the board. Muodi and Muodi Curry stored as separate items.",
    menu: [
      item("Muodi", { section: "Main", priceInr: 1000 }),
      item("Muodi Curry", { section: "Main", priceInr: 200 }),
      item("Thutshe", { section: "Main", priceInr: 300 }),
      item("Pork with rice", { section: "Main", priceInr: 350 }),
      item("Pork curry", { section: "Main", priceInr: 200 }),
      item("Dog meat with rice", { section: "Main", priceInr: 350 }),
      item("Dog meat curry", { section: "Main", priceInr: 200 }),
      item("Beef innards with rice", { section: "Main", priceInr: 350 }),
      item("Beef innards curry", { section: "Main", priceInr: 200 }),
      item("Snail", {
        section: "Main",
        priceInr: 100,
        unit: "per plate",
      }),
      item("Silk worm", {
        section: "Main",
        priceInr: 200,
        unit: "per plate",
      }),
      item("Galho", { section: "Vegetarian", priceInr: 100, notes: "Veg" }),
      item("Angami veg thali", { section: "Vegetarian", priceInr: 150 }),
      item("Bee (hornet)", { section: "Main", priceInr: 500 }),
      item("Chicken curry", { section: "Handwritten", priceInr: 200 }),
      item("Chicken with rice", { section: "Handwritten", priceInr: 300 }),
      item("Mineral water", { section: "Extras", priceInr: 10 }),
    ],
  },

  ao: {
    stallLabel: "Ao Morung",
    notes: "Ao Morung Hornbill Festival 2026 printed menu.",
    menu: [
      item("Smoked pork with anishi", {
        section: "Main",
        priceInr: 400,
        ingredients: [
          "Pork",
          "Fermented taro leaf cakes (anishi)",
          "Sichuan peppercorn",
          "Red chilli",
          "Fermented fish",
        ],
      }),
      item("Fresh pork with dry bamboo shoot", {
        section: "Main",
        priceInr: 350,
        ingredients: [
          "Pork",
          "Dry bamboo shoot",
          "Red chilli",
          "Fermented bamboo shoot juice",
        ],
      }),
      item("Fish pongsen (bamboo-hollow roasted fish)", {
        section: "Pongsen",
        priceInr: 700,
        ingredients: ["Fish", "Red chilli", "Wild herbs"],
      }),
      item("Pork pongsen (bamboo-hollow roasted pork)", {
        section: "Pongsen",
        priceInr: 1000,
        ingredients: ["Pork", "Fermented bamboo shoot", "Red chilli"],
      }),
      item("Spicy beef gall curry", {
        section: "Main",
        priceInr: 200,
        ingredients: [
          "Beef gallbladder",
          "Rice gruel",
          "Fermented fish",
          "Red chilli",
        ],
      }),
      item("Amsu / rice porridge", {
        section: "Main",
        priceOptions: [
          { label: "Half", priceInr: 100 },
          { label: "Full", priceInr: 150 },
        ],
        priceAsOnSheet: "Half ₹100 | Full ₹150",
        ingredients: [
          "Chicken",
          "Ground rice",
          "Crushed ginger",
          "Garlic",
          "Green chilli",
          "Local herbs",
        ],
      }),
      item("Dry meat chuteny", {
        section: "Chutney",
        priceInr: 100,
        notes: "Spelling as on menu.",
      }),
      item("Beans chuteny", {
        section: "Chutney",
        priceOptions: [
          { label: "Half", priceInr: 50 },
          { label: "Full", priceInr: 100 },
        ],
        priceAsOnSheet: "Half ₹50 | Full ₹100",
        notes: "Spelling as on menu.",
      }),
      item("Sticky rice beer", {
        section: "Beverages",
        priceInr: 200,
        unit: "600 ml",
      }),
      item("Cassava beer", {
        section: "Beverages",
        priceInr: 200,
        unit: "600 ml",
      }),
    ],
  },

  chang: {
    stallLabel: "Chang Morung",
    notes: "Handwritten Chang Morung whiteboard menu.",
    menu: [
      item("Rice beer", { section: "Beverages", priceInr: 100 }),
      item("Smoke pork (kholan)", { section: "Thali", priceInr: 350 }),
      item("Fresh pork", { section: "Thali", priceInr: 350 }),
      item("Chicken", { section: "Thali", priceInr: 300 }),
      item("Smoke pork", { section: "Curry", priceInr: 200 }),
      item("Fresh pork", { section: "Curry", priceInr: 200 }),
      item("Chicken", { section: "Curry", priceInr: 150 }),
      item("Silk worm", { section: "Curry", priceInr: 100 }),
      item("Innards", { section: "Curry", priceInr: 200 }),
    ],
  },

  khiamniungan: {
    stallLabel: "Khiamniungan Morung",
    notes:
      "White (local) rice and millet rice are complementary with curry (no separate charge).",
    menu: [
      item("Traditional curry", { section: "Curry", priceInr: 350 }),
      item("Smoke pork with axone", { section: "Curry", priceInr: 350 }),
      item("White rice (local)", {
        section: "Rice",
        complementary: true,
        priceInr: null,
        notes: "Complementary — comes with curry.",
      }),
      item("Millet rice", {
        section: "Rice",
        complementary: true,
        priceInr: null,
        notes: "Complementary — comes with curry.",
      }),
      item("Tea", { section: "Drinks", priceInr: 20 }),
      item("Black tea", { section: "Drinks", priceInr: 10 }),
      item("Boiled egg", { section: "Egg Boiled", priceInr: 30 }),
    ],
  },

  kachari: {
    stallLabel: "Kachari Morung",
    notes: "Kachari stall whiteboard menu.",
    menu: [
      item("Tea", { section: "Menu", priceInr: 20 }),
      item("Egg", { section: "Menu", priceInr: 15 }),
      item("Fish", { section: "Menu", priceInr: 100 }),
      item("Chicken", { section: "Menu", priceInr: 200 }),
      item("Pork", { section: "Menu", priceInr: 200 }),
      item("Plain rice", { section: "Menu", priceInr: 200 }),
      item("Fish rice", { section: "Menu", priceInr: 300 }),
      item("Chicken rice", { section: "Menu", priceInr: 350 }),
      item("Pork rice", { section: "Menu", priceInr: 350 }),
    ],
  },

  garo: {
    stallLabel: "Garo Morung",
    notes: 'Board "Today Special" stored under section "Special" per ingest rule.',
    menu: [
      item("Chana fry", { section: "Menu", priceInr: 50 }),
      item("Omlette", { section: "Menu", priceInr: 50 }),
      item("Puri with sabji", { section: "Menu", priceInr: 50 }),
      item("Coffee", { section: "Menu", priceInr: 50 }),
      item("Black coffee", { section: "Menu", priceInr: 50 }),
      item("Tea", { section: "Menu", priceInr: 30 }),
      item("Black tea", { section: "Menu", priceInr: 20 }),
      item("Silk worm", { section: "Menu", priceInr: 150 }),
      item("Sticky rice beer", { section: "Menu", priceInr: 150 }),
      item("Local wine (vodka)", { section: "Menu", priceInr: 150 }),
      item("Pakora", { section: "Menu", priceInr: 50 }),
      item("Rice with local chicken", { section: "Special", priceInr: 400 }),
      item("Rice with fresh pork", { section: "Special", priceInr: 400 }),
      item("Veg curry", { section: "Special", priceInr: 300 }),
    ],
  },

  konyak: {
    stallLabel: "Konyak Flavours",
    notes:
      "Every thali includes dal, boiled vegetables, local nuts, yam curry, traditional chutney, papad. Complimentary black tea with every thali.",
    menu: [
      item("Pork thali", { section: "Special Thalis", priceInr: 350 }),
      item("Chicken thali", { section: "Special Thalis", priceInr: 350 }),
      item("Vegetarian thali", { section: "Special Thalis", priceInr: 250 }),
    ],
  },

  kuki: {
    stallLabel: "Kuki Nupi Kiloikhom (KNK) Kohima Tea Stall",
    notes: "Updated prices where older amounts were crossed out on the sheet.",
    menu: [
      item("Chachang tea", {
        section: "Menu",
        priceInr: 50,
        notes: "Previously ₹20 (crossed out).",
      }),
      item("Milk tea", { section: "Menu", priceInr: 20 }),
      item("Coffee", { section: "Menu", priceInr: 50 }),
      item("Russell tea", { section: "Menu", priceInr: 30 }),
      item("Green tea", { section: "Menu", priceInr: 30 }),
      item("Lemon tea", { section: "Menu", priceInr: 30 }),
      item("Red tea", { section: "Menu", priceInr: 10 }),
      item("Sticky rice cake", {
        section: "Menu",
        priceInr: 50,
        notes: "Previously ₹40 (crossed out).",
      }),
      item("Egg", { section: "Menu", priceInr: 20 }),
      item("Cup cake", { section: "Menu", priceInr: 10 }),
    ],
  },

  pochury: {
    stallLabel: "Pochury Morung — Flavours from the Land of Fortunes",
    notes: "Black tea and roselle tea are self-help and free.",
    menu: [
      item("Tizü fish with axone", { section: "Dishes", priceInr: 500 }),
      item("Tizü fish thali", { section: "Dishes", priceInr: 500 }),
      item("Pork with axone", { section: "Dishes", priceInr: 350 }),
      item("Mutton (local)", { section: "Dishes", priceInr: 350 }),
      item("Hornet", { section: "Appetizer", priceInr: 400 }),
      item("Snail", { section: "Appetizer", priceInr: 200 }),
      item("Naga dal", { section: "Appetizer", priceInr: 150 }),
      item("Tizü fish chutney", { section: "Appetizer", priceInr: 150 }),
      item("Black tea", {
        section: "Drinks",
        complementary: true,
        notes: "Self help & free.",
      }),
      item("Roselle tea", {
        section: "Drinks",
        complementary: true,
        notes: "Self help & free.",
      }),
    ],
  },

  sumi: {
    stallLabel: "Sümi Ethnic Food",
    notes:
      "Each thali ₹400 includes plain rice, boiled veggies (mustard leaves with yam), chutney, and mineral water 300 ml.",
    menu: [
      item("Smoked local pork with axone (fermented soya bean)", {
        section: "Thali",
        priceInr: 400,
      }),
      item("Fresh local pork (with fermented bamboo shoot)", {
        section: "Thali",
        priceInr: 400,
      }),
      item("Fresh local pork trotters (with fermented bamboo shoot)", {
        section: "Thali",
        priceInr: 400,
      }),
      item("Smoked local pork innards with axone", {
        section: "Thali",
        priceInr: 400,
      }),
      item("Hot scented black tea", {
        section: "Beverages",
        priceInr: 10,
        unit: "per cup",
      }),
    ],
  },

  rengma: {
    stallLabel: "Rengma's Morung",
    notes:
      "Obscured bottom printed dish excluded. Rice beer shown as two sizes on handwritten strip.",
    menu: [
      item("Silkworm", { section: "Handwritten", priceInr: 200 }),
      item("Snail", { section: "Handwritten", priceInr: 150 }),
      item("Rice beer", {
        section: "Handwritten",
        priceOptions: [
          { label: "Option A", priceInr: 150 },
          { label: "Option B", priceInr: 100 },
        ],
        priceAsOnSheet: "150 / 100",
      }),
      item("Motor mixers", { section: "Printed", priceInr: 100 }),
      item("Pork with dry bamboo shoot", {
        section: "Printed",
        priceInr: 350,
      }),
      item("Local chicken with perilla seeds", {
        section: "Printed",
        priceInr: 400,
      }),
      item("Dry pork with axone", { section: "Printed", priceInr: 350 }),
      item("Pork chilly", { section: "Printed", priceInr: 250 }),
      item("Pork innards", { section: "Printed", priceInr: 350 }),
    ],
  },

  phom: {
    stallLabel: "Phom Morung",
    notes:
      "Beef and chicken use handwritten updated prices. Silk worm, snail, and beef innards listed on board without visible prices.",
    menu: [
      item("Smoke pork", { section: "Thali", priceInr: 400 }),
      item("Fresh pork", { section: "Thali", priceInr: 300 }),
      item("Crispy fried fish", { section: "Thali", priceInr: 300 }),
      item("Beef", {
        section: "Thali",
        priceInr: 350,
        notes: "Printed ₹400 crossed out; handwritten ₹350.",
      }),
      item("Chicken", {
        section: "Thali",
        priceInr: 300,
        notes: "Printed ₹350 crossed out; handwritten ₹300.",
      }),
      item("Stink bugs", { section: "Thali", priceInr: 30 }),
      item("Silk worm", {
        section: "Handwritten",
        priceInr: null,
        notes: "Listed on board; price not visible in photo.",
      }),
      item("Snail", {
        section: "Handwritten",
        priceInr: null,
        notes: "Listed on board; price not visible in photo.",
      }),
      item("Beef innards", {
        section: "Handwritten",
        priceInr: null,
        notes: "Listed on board; price not visible in photo.",
      }),
      item("Local rice beer", {
        section: "Drinks",
        priceInr: 100,
        notes: "Full; half entry crossed out on board.",
      }),
      item("Black tea", { section: "Drinks", priceInr: 10 }),
      item("Lemon tea", { section: "Drinks", priceInr: 30 }),
      item("Roselle", { section: "Drinks", priceInr: 30 }),
    ],
  },

  tikhir: {
    stallLabel: "Yaye Stall (Tikhir Morung)",
    notes: "Yaye Stall menu labelled Tikhir.",
    menu: [
      item("Smoke pork with axone", { section: "Non-Veg", priceInr: 350 }),
      item("Local pork", { section: "Non-Veg", priceInr: 360 }),
      item("Fried chicken", { section: "Non-Veg", priceInr: 320 }),
      item("Cup noodles (chicken)", {
        section: "Non-Veg",
        priceOptions: [
          { label: "Option A", priceInr: 50 },
          { label: "Option B", priceInr: 60 },
        ],
        priceAsOnSheet: "₹50 / ₹60",
      }),
      item("Chana mix", {
        section: "Non-Veg",
        priceOptions: [
          { label: "Option A", priceInr: 30 },
          { label: "Option B", priceInr: 50 },
        ],
        priceAsOnSheet: "₹30 / ₹50",
      }),
      item("Boiled eggs", { section: "Non-Veg", priceInr: 30 }),
      item("Khulumai (kholar/rajma)", {
        section: "Veg",
        priceOptions: [
          { label: "Option A", priceInr: 70 },
          { label: "Option B", priceInr: 100 },
        ],
        priceAsOnSheet: "₹70 / ₹100",
      }),
      item("Vinsüru (Tikhir special)", {
        section: "Veg",
        priceOptions: [
          { label: "Option A", priceInr: 100 },
          { label: "Option B", priceInr: 150 },
        ],
        priceAsOnSheet: "₹100 / ₹150",
      }),
      item("Rej vin (perilla seeds)", { section: "Veg", priceInr: 100 }),
      item("Steamed sticky rice", { section: "Veg", priceInr: 50 }),
      item("Milk tea", { section: "Beverages", priceInr: 30 }),
      item("Lemon tea", { section: "Beverages", priceInr: 20 }),
    ],
  },

  sangtam: {
    stallLabel: "Ethnic Sangtam Naga Flavours",
    notes:
      "Thali includes rice / yam with bamboo shoot gravy / main dish / Naga king chilli chutney with pumpkin seed / boiled vegetables.",
    menu: [
      item("Smoked pork served with axone & lomba leaves", {
        section: "Curry",
        priceInr: 150,
      }),
      item("Fresh pork with kholar broth", {
        section: "Curry",
        priceInr: 150,
      }),
      item("Pork with kholar seasoned Sichuan peppers", {
        section: "Curry",
        priceInr: 150,
      }),
      item("Chicken with shredded dried bamboo shoot", {
        section: "Curry",
        priceInr: 150,
      }),
      item("Smoked pork served with axone & lomba leaves", {
        section: "Thali",
        priceInr: 350,
      }),
      item("Fresh pork served with kholar", {
        section: "Thali",
        priceInr: 350,
      }),
      item("Pork with kholar seasoned Sichuan peppers", {
        section: "Thali",
        priceInr: 350,
      }),
      item("Chicken with shredded dried bamboo shoot", {
        section: "Thali",
        priceInr: 350,
      }),
      item("Veg thali (excluding main dish)", {
        section: "Thali",
        priceInr: 350,
      }),
      item("Pork innards", { section: "Starters", priceInr: 150 }),
      item("Hammok with perilla seeds", {
        section: "Starters",
        priceInr: 150,
      }),
      item("Chicken salad", { section: "Starters", priceInr: 150 }),
      item("Naga dal with ginger", { section: "Starters", priceInr: 100 }),
      item("Naga dal with chives", { section: "Starters", priceInr: 100 }),
      item("Green salad", { section: "Starters", priceInr: 100 }),
      item("Foxtail millet beer", {
        section: "Traditional Beverages",
        priceInr: 150,
      }),
      item("Rice beer", { section: "Traditional Beverages", priceInr: 150 }),
      item("Maize & sorghum millet beer", {
        section: "Traditional Beverages",
        priceInr: 150,
      }),
      item("Steamed sticky rice", { section: "Snacks", priceInr: 100 }),
      item("Fried sticky rice", { section: "Snacks", priceInr: 100 }),
      item("Deep fried kholar", { section: "Snacks", priceInr: 100 }),
      item("Roselle tea", { section: "Beverages", priceInr: 30 }),
      item("Gooseberry tea with ginger tea", {
        section: "Beverages",
        priceInr: 30,
      }),
      item("Honey with lemon tea", { section: "Beverages", priceInr: 30 }),
      item("Sumac tea", { section: "Beverages", priceInr: 30 }),
      item("Peach green tea", { section: "Beverages", priceInr: 30 }),
      item("Coffee", { section: "Beverages", priceInr: 30 }),
      item("Tea", { section: "Beverages", priceInr: 20 }),
    ],
  },

  yimkhiung: {
    stallLabel: "Yimkhiung Stall",
    notes: "Yimkhiung Stall printed menu.",
    menu: [
      item("Pork trotters with kholar (Yimkhiung special)", {
        section: "Menu",
        priceInr: 300,
      }),
      item("Smoked pork with axone", { section: "Menu", priceInr: 300 }),
      item("Smoked chicken with perilla seeds (Yimkhiung special)", {
        section: "Menu",
        priceInr: 300,
      }),
      item("Silk worm", { section: "Menu", priceInr: 150 }),
      item("Snail", { section: "Menu", priceInr: 150 }),
      item("Kholar (Yimkhiung special)", { section: "Menu", priceInr: 100 }),
    ],
  },

  zeliang: {
    stallLabel: "Zeliang Morung (Rehangki / Khangchuki)",
    notes: "Crossed-out item #4 on the board was excluded.",
    menu: [
      item("Zutho / Zauchang", { section: "Menu", priceInr: 150 }),
      item("Rice beer", { section: "Menu", priceInr: 200 }),
      item("Sticky rice beer", { section: "Menu", priceInr: 250 }),
      item("Hornet", { section: "Menu", priceInr: 200 }),
      item("Grasshopper", { section: "Menu", priceInr: 150 }),
      item("Pork", { section: "Menu", priceInr: 150 }),
      item("Beef innards", { section: "Menu", priceInr: 150 }),
      item("Silk worm", { section: "Menu", priceInr: 150 }),
      item("Snail", { section: "Menu", priceInr: 150 }),
      item("Local fish", { section: "Menu", priceInr: 300 }),
      item("Coffee", { section: "Menu", priceInr: 50 }),
      item("Smoke pork", { section: "Zeliang Thali", priceInr: 450 }),
      item("Pork", { section: "Zeliang Thali", priceInr: 350 }),
      item("Beef innards", { section: "Zeliang Thali", priceInr: 400 }),
      item("Local chicken", { section: "Zeliang Thali", priceInr: 450 }),
    ],
  },

  lotha: {
    stallLabel: "Lotha Morung",
    notes:
      "Any dish without rice (non-thali) ₹250. Complimentary black tea with all thalis.",
    menu: [
      item("Fresh local pork", { section: "Thalis", priceInr: 380 }),
      item("Smoked local pork", { section: "Thalis", priceInr: 380 }),
      item("Local pork innards", { section: "Thalis", priceInr: 380 }),
      item("Doyang river fish Lotha style", {
        section: "Thalis",
        priceInr: 380,
      }),
      item("Chicken with bamboo shoot", { section: "Thalis", priceInr: 380 }),
      item("Penjung (black sesame with dried beef)", {
        section: "Thalis",
        priceInr: 380,
      }),
      item("Silkworm", { section: "Thalis", priceInr: 380 }),
      item("Local rice beer", {
        section: "Beverages",
        priceOptions: [
          { label: "Small", priceInr: 100 },
          { label: "Large", priceInr: 150 },
        ],
        priceAsOnSheet: "Small ₹100 | Large ₹150",
      }),
      item("Roselle tea", { section: "Beverages", priceInr: 30 }),
      item("Lemon tea", { section: "Beverages", priceInr: 30 }),
      item("Any dish without rice (non-thali)", {
        section: "Note",
        priceInr: 250,
      }),
    ],
  },
};

function morungSlugForTribe(tribeSlug) {
  if (tribeSlug === "sumi") return "morungs-overview-sumi-sema-morung";
  return `morungs-overview-${tribeSlug}-morung`;
}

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

const tribeSlugs = Object.keys(MENUS_BY_TRIBE);
if (tribeSlugs.length !== 18) {
  console.error(`Expected 18 tribe menus, got ${tribeSlugs.length}`);
  process.exit(1);
}

// Rule checks before write
const angami = MENUS_BY_TRIBE.angami.menu;
if (
  !angami.some((m) => m.dish === "Muodi" && m.priceInr === 1000) ||
  !angami.some((m) => m.dish === "Muodi Curry" && m.priceInr === 200)
) {
  console.error("Angami rule failed: Muodi and Muodi Curry must be separate.");
  process.exit(1);
}
const khi = MENUS_BY_TRIBE.khiamniungan.menu.filter((m) =>
  /rice/i.test(m.dish)
);
if (
  khi.length !== 2 ||
  !khi.every((m) => m.complementary === true)
) {
  console.error("Khiamniungan rule failed: both rices must be complementary.");
  process.exit(1);
}
if (
  MENUS_BY_TRIBE.garo.menu.some((m) => /today/i.test(m.section || "")) ||
  !MENUS_BY_TRIBE.garo.menu.some((m) => m.section === "Special")
) {
  console.error('Garo rule failed: use section "Special" only.');
  process.exit(1);
}
if (MENUS_BY_TRIBE.rengma.menu.length !== 9) {
  console.error("Rengma rule failed: expected 9 items (no obscured dish).");
  process.exit(1);
}
if (MENUS_BY_TRIBE.zeliang.menu.some((m) => /crossed|illegible/i.test(m.dish))) {
  console.error("Zeliang rule failed: crossed-out item must not be present.");
  process.exit(1);
}

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbName);
const col = db.collection(COLLECTION);
const stallsCol = db.collection("stalls_information");
const tribesCol = db.collection("tribes");

const now = new Date();
const results = [];

for (const tribeSlug of tribeSlugs) {
  const payload = MENUS_BY_TRIBE[tribeSlug];
  const slug = morungSlugForTribe(tribeSlug);

  const existing = await col.findOne({
    slug,
    category: "morungs_overview",
  });
  if (!existing) {
    console.error(`Missing morung knowledge doc: ${slug}`);
    await client.close();
    process.exit(1);
  }

  // Leakage guard: never write menu into a different tribe's morung.
  const title = `${existing.title || ""} ${existing.slug || ""}`.toLowerCase();
  if (tribeSlug !== "sumi" && !title.includes(tribeSlug)) {
    console.error(`Slug/title mismatch for ${tribeSlug} -> ${slug}`);
    await client.close();
    process.exit(1);
  }

  const update = {
    "attributes.menu": payload.menu,
    "attributes.menuStatus": "verified",
    "attributes.menuSource": SOURCE,
    "attributes.menuStallLabel": payload.stallLabel,
    "attributes.menuNotes": payload.notes,
    "attributes.menuItemCount": payload.menu.length,
    "attributes.menuUpdatedAt": now.toISOString(),
    updatedAt: now,
  };

  const res = await col.updateOne(
    { _id: existing._id, slug, category: "morungs_overview" },
    { $set: update }
  );

  const after = await col.findOne(
    { _id: existing._id },
    {
      projection: {
        slug: 1,
        title: 1,
        "attributes.menuItemCount": 1,
        "attributes.menuStatus": 1,
        "attributes.menu": 1,
      },
    }
  );

  results.push({
    tribeSlug,
    slug,
    matched: res.matchedCount,
    modified: res.modifiedCount,
    menuItemCount: after?.attributes?.menuItemCount,
    firstDishes: (after?.attributes?.menu || [])
      .slice(0, 3)
      .map((m) => m.dish),
  });
}

// Leakage checks: stalls and tribes must be untouched by this script's writes
// (we only queried them for awareness; confirm no morung-* stall slugs created).
const accidentalStalls = await stallsCol.countDocuments({
  slug: /morung/i,
  updatedAt: { $gte: new Date(now.getTime() - 60_000) },
});
const tribeMenuFields = await tribesCol.countDocuments({
  menu: { $exists: true },
});

console.log(
  JSON.stringify(
    {
      database: dbName,
      collection: COLLECTION,
      tribesUpdated: results.length,
      results,
      leakage: {
        stallsNamedMorungUpdatedLastMinute: accidentalStalls,
        tribesWithTopLevelMenuField: tribeMenuFields,
      },
      ruleSpotChecks: {
        angamiMuodi: MENUS_BY_TRIBE.angami.menu
          .filter((m) => /muodi/i.test(m.dish))
          .map((m) => ({ dish: m.dish, priceInr: m.priceInr })),
        khiamniunganRice: MENUS_BY_TRIBE.khiamniungan.menu
          .filter((m) => /rice/i.test(m.dish))
          .map((m) => ({
            dish: m.dish,
            complementary: m.complementary,
          })),
        garoSpecialSections: [
          ...new Set(MENUS_BY_TRIBE.garo.menu.map((m) => m.section)),
        ],
        rengmaCount: MENUS_BY_TRIBE.rengma.menu.length,
        zeliangCount: MENUS_BY_TRIBE.zeliang.menu.length,
      },
    },
    null,
    2
  )
);

await client.close();
