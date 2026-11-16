-- CreateTable
CREATE TABLE "consultation_packages" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "priceInr" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "duration" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "includes" TEXT[] NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "consultation_packages_pkey" PRIMARY KEY ("id")
);

-- SeedData: the 5 cards previously hardcoded in frontend/lib/contact-config.ts
-- (CONSULTATION_PACKAGES), keeping their ids so existing ?plan= links keep working.
INSERT INTO "consultation_packages" ("id", "title", "priceInr", "sortOrder", "duration", "scope", "summary", "includes", "createdAt", "updatedAt")
VALUES
    ('general-phone', 'General Consultation on Phone', 250, 0, '15-20 min phone call', 'Single focus area', 'Focused one-on-one verbal guidance on an immediate question, current planetary transit mood, or short-term decision.', ARRAY['Direct phone consultation', 'Current Dasha and Gochar transit check', 'Actionable clarity for your key question'], CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('deep-dive', 'Deep Dive — Marriage, Child, Career & Business', 502, 1, '45 min detailed session', 'Natal + Divisional chart', 'Comprehensive reading tailored to marriage timing, progeny, career progression, or business strategy using divisional charts.', ARRAY['Lagna + D9/D10/D7 divisional review', '12 to 24 month planetary timeline', 'Targeted guidance and practical remedies'], CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('marriage-compatibility', 'Marriage Compatibility Check', 502, 2, '40 min synastry review', 'Two prospective charts', 'Thorough Vedic Kundli matching beyond surface scorecards—evaluating Navamsha strength, Doshas, and long-term temperament.', ARRAY['Ashtakoot Milan and Manglik analysis', 'Emotional, financial, and family synergy', 'Auspicious period and alignment notes'], CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('couple-analysis', 'Couple Analysis', 1006, 3, '60 min dual-chart consultation', 'Both partners together', 'Full comparative reading of both partners'' horoscopes, intersecting Mahadasha cycles, communication rhythms, and shared milestones.', ARRAY['Complete study of both natal charts', 'Shared wealth, career, and home timings', 'Combined Q&A session for both partners'], CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('family-analysis', 'Family Analysis (Up to 4 Members)', 2005, 4, '90 min household session', 'Up to 4 family charts', 'Holistic multi-chart consultation aligning parents and children—covering education, career paths, property, and household harmony.', ARRAY['Up to 4 family birth charts analyzed', 'Cross-chart dynamics and supportive periods', 'Structured follow-up summary of key dates'], CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
