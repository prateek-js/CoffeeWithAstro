📜 Product & Engineering Specification: "Coffee with Astro"

> **What this file is:** the ORIGINAL product spec (the vision — 7
> functional modules + screen hierarchy). It is aspirational, not a status
> document: check `docs/tasks.md` (feature ledger) and
> `docs/bugs.md` before assuming anything here is unbuilt or built.
> Designer-facing inventories of what actually ships: `docs/ui-features-web.md`
> + `docs/ui-features-mobile.md`. Overridden in part by Amendments 6 (admin
> network-exposure) and **7 (web chat removed — chat is mobile-only)** —
> see `docs/README.md`.

🌌 Core Concept
An artisanal Vedic astrology, tasseography (coffee cup reading), and specialty coffee pairing platform that translates complex cosmic calculations (Kundli charts, planetary transits, dashas, horoscopes) into mindful daily coffee rituals, roast recommendations, and AI oracle readings.
1. 🖥️ Core Functional Modules & Features
   Module 1: Daily Cosmic Brew & Rituals (/daily-brew)
   Panchang & Planetary Clock: Real-time Tithi, Nakshatra, Yoga, and Auspicious Planetary Hora calculation (e.g., Sun Hora for solar activation, Jupiter Hora for wisdom).
   Daily Roasted Coffee Pairing: Dynamic roast recommendation (e.g., High-altitude Ethiopian Yirgacheffe or Sumatran Dark Roast) paired with spices (cardamom, cinnamon, nutmeg) to balance the seeker's daily planetary energies.
   Interactive "Brew Ritual" State: Interactive timer and brewing guide with celebratory particle effects (confetti/steam) and daily mantra/affirmation.
   Planetary Energy Barometers: Visual energy gauges (Focus, Creativity, Serenity, Vitality) dynamically driven by current transit aspects.
   Module 2: Vedic Kundli Natal Chart & Ephemeris (/kundli-chart)
   Multi-Style Chart Renderer:
   North Indian Style: SVG diamond chart with 12 distinct bhava polygons.
   South Indian Style: 12-box clockwise square chart with fixed zodiac sign coordinates.
   Planetary Ephemeris Table: Detailed degree positions, signs, nakshatra padas, retrograde indicators (Rx), and dignity status (Exalted, Moolatrikona, Own, Debilitated).
   12 Bhava (House) Inspector: Interactive tap/click hotspots on any house displaying its Karakas (significations), occupying planets, and aspect rays.
   Vimshottari Dasha Engine: Visual progress timeline of Mahadasha, Antardasha, and Pratyantardasha periods with start and end dates.
   Module 3: Tasseography Coffee Cup Grounds Scanner (/cup-reader)
   Topographic Sediment Scanner: Simulated or camera-enabled scan of circular coffee cup grounds.
   Hotspot Detection Matrix: Divides the cup into Rim (immediate future / 24-48h), Body (mid-term / weeks), and Base (deep emotional subconscious).
   Symbol Recognition & Archetypes: Identifies symbolic grounds patterns (Crown, Anchor, Bird, Tree, Ring) and outputs astrological interpretations.
   AI Oracle Synthesis: Connects cup sediment patterns directly with the seeker's current planetary transits.
   Module 4: yearly Transit & Prediction Engine (/transits)
   Major Ingress Timeline: Tracks movements of slow-moving planets (Saturn through Pisces, Jupiter through Gemini/Cancer, Rahu-Ketu nodal shift).
   Special Transit Focus: Dedicated analysis for Saturn Sade Sati (phases 1, 2, 3) and Dhaiya.
   Category Filter Tabs: All Transits, Career & Dharma, Relationships & Kama, Health & Vitality.
   Artisanal Coffee Remedies: Specific brew methods, bean origins, and mineral balancing recipes to mitigate challenging malefic aspects.
   Module 5: Cosmic Synastry & 36-Guna Matching (/synastry)
   Ashta Koota 36-Point Compatibility Matrix:
   Varna (Ego/Work - 1 pt)
   Vashya (Dominance - 2 pts)
   Tara (Destiny/Birth Star - 3 pts)
   Yoni (Intimacy/Nature - 4 pts)
   Graha Maitri (Mental Harmony - 5 pts)
   Gana (Temperament - 6 pts)
   Bhakoot (Emotional Welfare - 7 pts)
   Nadi (Genetics/Physiology - 8 pts)
   Dual Seeker Profile Switcher: Compare two birth charts simultaneously.
   "Dual Blend" Coffee Synthesis: Blends Partner A's solar bean profile with Partner B's lunar roast profile into a unified tasting recipe.
   Module 6: "Barista Astro" AI Chatbot (/chat)
   Multi-Turn Contextual Chat: Full conversation memory powered by Gemini (gemini-3.7-flash / gemini-3.5-flash).
   Personalized Chart Injection: Chat responses dynamically reference the seeker's Lagna, Moon sign, current Dasha, and transit pressures.
   Dynamic Suggested Follow-Ups: Contextual 3-question prompts after every response.
   Voice & Accessibility: Integrated Text-to-Speech (TTS) audio narration and one-click copy.
   Persona Modes: Toggle between Holistic, Vedic Kundli, and Coffee Alchemy.
   Module 7: UI Wireframe & Architecture Tools
   Dossier Export: One-click download of the complete astrological report as a formatted Markdown or PDF document.

Screen Hierarchy:
   DailyBrewScreen (Home / Daily Ritual)
   KundliChartScreen (SVG Kundli Chart & Bhava Inspector)
   CoffeeCupReaderScreen (Camera / Cup Topography Reader)
   PredictionEngineScreen (Transit Cards & Timeline)
   SynastryScreen (36-Guna Matcher)
   BaristaChatScreen (Conversational Chatbot with Voice Playback)
   Navigation: Bottom Tab Navigator (5 tabs) + Modals for Profile Editor and Dossier Export.
Create the backend Express service connecting to the Gemini API (@google/genai) for multi-turn chart-aware chat and coffee rituals.
   Implement the 6 core screens: Daily Brew & Hora, Kundli Natal Diamond Chart with North/South Indian modes, Coffee Cup Tasseography Reader, yearly Transit Prediction Timeline, 36-Guna Synastry Matcher, and the Barista Astro Chatbot.
