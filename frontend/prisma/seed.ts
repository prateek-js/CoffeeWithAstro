/**
 * Prisma database seed script.
 *
 * Seeds:
 *   - 11 initial ConditionType records (leaf condition types for the rule builder)
 *   - 6 default Category records
 *
 * Run via: npx prisma db seed
 * (Requires a live DATABASE_URL — used at deploy/setup time, not in CI.)
 */

import { PrismaClient } from "../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is not set");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter } as any);

// ---------------------------------------------------------------------------
// Condition Types
// Each record defines a leaf condition type used in AND/OR rule trees.
// paramSchema describes the parameters required by each condition type.
// ---------------------------------------------------------------------------

const conditionTypes = [
  {
    name: "Planet in House",
    slug: "planet_in_house",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["planet", "house"],
      properties: {
        planet: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
            "Uranus",
            "Neptune",
            "Pluto",
            "Ascendant",
          ],
          description: "The planet to check",
        },
        house: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "House number (1–12)",
        },
      },
    },
  },
  {
    name: "Planet in Sign",
    slug: "planet_in_sign",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["planet", "sign"],
      properties: {
        planet: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
            "Uranus",
            "Neptune",
            "Pluto",
            "Ascendant",
          ],
          description: "The planet to check",
        },
        sign: {
          type: "string",
          enum: [
            "Aries",
            "Taurus",
            "Gemini",
            "Cancer",
            "Leo",
            "Virgo",
            "Libra",
            "Scorpio",
            "Sagittarius",
            "Capricorn",
            "Aquarius",
            "Pisces",
          ],
          description: "Zodiac sign name",
        },
      },
    },
  },
  {
    name: "Planet in Nakshatra",
    slug: "planet_in_nakshatra",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["planet", "nakshatra"],
      properties: {
        planet: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
            "Uranus",
            "Neptune",
            "Pluto",
            "Ascendant",
          ],
          description: "The planet to check",
        },
        nakshatra: {
          type: "string",
          enum: [
            "Ashwini",
            "Bharani",
            "Krittika",
            "Rohini",
            "Mrigashira",
            "Ardra",
            "Punarvasu",
            "Pushya",
            "Ashlesha",
            "Magha",
            "Purva Phalguni",
            "Uttara Phalguni",
            "Hasta",
            "Chitra",
            "Swati",
            "Vishakha",
            "Anuradha",
            "Jyeshtha",
            "Mula",
            "Purva Ashadha",
            "Uttara Ashadha",
            "Shravana",
            "Dhanishtha",
            "Shatabhisha",
            "Purva Bhadrapada",
            "Uttara Bhadrapada",
            "Revati",
          ],
          description: "Nakshatra name (one of the 27 lunar mansions)",
        },
      },
    },
  },
  {
    name: "Planet in Nakshatra Pada",
    slug: "planet_in_pada",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["planet", "nakshatra", "pada"],
      properties: {
        planet: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
            "Uranus",
            "Neptune",
            "Pluto",
            "Ascendant",
          ],
          description: "The planet to check",
        },
        nakshatra: {
          type: "string",
          description: "Nakshatra name",
        },
        pada: {
          type: "integer",
          minimum: 1,
          maximum: 4,
          description: "Pada number within the nakshatra (1–4)",
        },
      },
    },
  },
  {
    name: "Planet State",
    slug: "planet_state",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["planet", "state"],
      properties: {
        planet: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
            "Uranus",
            "Neptune",
            "Pluto",
          ],
          description: "The planet to check",
        },
        state: {
          type: "string",
          enum: ["exalted", "debilitated", "own_sign", "combust"],
          description:
            "Dignity state: exalted, debilitated, in own sign, or combust (within 8° of Sun)",
        },
      },
    },
  },
  {
    name: "Retrograde Planet",
    slug: "retrograde",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["planet"],
      properties: {
        planet: {
          type: "string",
          enum: [
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
            "Uranus",
            "Neptune",
            "Pluto",
          ],
          description: "The planet to check for retrograde motion",
        },
      },
    },
  },
  {
    name: "Aspect Between Planets",
    slug: "aspect",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["planet1", "planet2", "aspectType", "aspectSystem"],
      properties: {
        planet1: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
            "Uranus",
            "Neptune",
            "Pluto",
            "Ascendant",
          ],
          description: "First planet",
        },
        planet2: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
            "Uranus",
            "Neptune",
            "Pluto",
            "Ascendant",
          ],
          description: "Second planet",
        },
        aspectType: {
          type: "string",
          enum: [
            "conjunction",
            "sextile",
            "square",
            "trine",
            "opposition",
            "graha_drishti",
          ],
          description:
            "Aspect type: Western aspect types or graha_drishti for Vedic",
        },
        aspectSystem: {
          type: "string",
          enum: ["vedic", "western"],
          description:
            "Vedic (graha drishti with special aspects for Mars/Jupiter/Saturn) or Western (degree-based orb checks)",
        },
      },
    },
  },
  {
    name: "House Lord Placement",
    slug: "house_lord_placement",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["lordOfHouse", "placedInHouse"],
      properties: {
        lordOfHouse: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "The house whose lord we are checking",
        },
        placedInHouse: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "The house where the lord must be placed",
        },
      },
    },
  },
  {
    name: "KP Sublord of House Cusp",
    slug: "kp_sublord_cusp",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["cusp", "sublord"],
      properties: {
        cusp: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "Placidus house cusp number (1–12)",
        },
        sublord: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
          ],
          description: "The expected KP sublord planet",
        },
      },
    },
  },
  {
    name: "KP Significators",
    slug: "kp_significators",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["house", "planet"],
      properties: {
        house: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "The house to check significators for",
        },
        planet: {
          type: "string",
          enum: [
            "Sun",
            "Moon",
            "Mercury",
            "Venus",
            "Mars",
            "Jupiter",
            "Saturn",
            "Rahu",
            "Ketu",
          ],
          description: "The planet that must be a significator of this house",
        },
      },
    },
  },
  {
    name: "Specific Yoga Present",
    slug: "yoga_present",
    createdBy: "system",
    paramSchema: {
      type: "object",
      required: ["yogaName"],
      properties: {
        yogaName: {
          type: "string",
          description:
            "Name of the yoga being asserted as present (manual assertion — not auto-detected)",
        },
        notes: {
          type: "string",
          description: "Optional notes describing why the yoga is present",
        },
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Categories
// Default category tags for grouping rule evaluation results.
// ---------------------------------------------------------------------------

const categories = [
  { name: "Career", slug: "career" },
  { name: "Marriage", slug: "marriage" },
  { name: "Health", slug: "health" },
  { name: "Finance", slug: "finance" },
  { name: "Children", slug: "children" },
  { name: "Spirituality", slug: "spirituality" },
];

// ---------------------------------------------------------------------------
// Seed function
// ---------------------------------------------------------------------------

async function main() {
  console.log("Seeding database...");

  // Seed condition types
  console.log(`Upserting ${conditionTypes.length} condition types...`);
  for (const conditionType of conditionTypes) {
    await (prisma as any).conditionType.upsert({
      where: { slug: conditionType.slug },
      update: {
        name: conditionType.name,
        paramSchema: conditionType.paramSchema,
      },
      create: {
        name: conditionType.name,
        slug: conditionType.slug,
        paramSchema: conditionType.paramSchema,
        createdBy: conditionType.createdBy,
      },
    });
    console.log(`  ✓ ${conditionType.name} (${conditionType.slug})`);
  }

  // Seed categories
  console.log(`\nUpserting ${categories.length} categories...`);
  for (const category of categories) {
    await (prisma as any).category.upsert({
      where: { slug: category.slug },
      update: { name: category.name },
      create: {
        name: category.name,
        slug: category.slug,
      },
    });
    console.log(`  ✓ ${category.name} (${category.slug})`);
  }

  console.log("\nSeed complete.");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
