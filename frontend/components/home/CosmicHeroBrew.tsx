"use client";

import { useState } from "react";
import Link from "next/link";
import { CoffeeCupArt } from "@/components/ui/CoffeeCupArt";
import { GlassCard } from "@/components/ui/GlassCard";

interface SignProfile {
  name: string;
  symbol: string;
  element: "Fire" | "Earth" | "Air" | "Water";
  brewName: string;
  planetaryGovernor: string;
  governorPlanet: string;
  flavorNotes: string[];
  vibe: string;
  bestHora: string;
  energy: {
    focus: number;
    vitality: number;
    serenity: number;
    creativity: number;
  };
}

const ZODIAC_PROFILES: Record<string, SignProfile> = {
  Aries: {
    name: "Aries",
    symbol: "♈",
    element: "Fire",
    brewName: "Cinnamon Red-Eye Espresso",
    planetaryGovernor: "Mangala (Mars)",
    governorPlanet: "♂ Mars",
    flavorNotes: ["Dark Cacao", "Fiery Cinnamon", "Volcanic Crema"],
    vibe: "High momentum, pioneering energy, courageous breakthrough.",
    bestHora: "07:15 AM – 08:30 AM (Mars Hora)",
    energy: { focus: 95, vitality: 98, serenity: 60, creativity: 88 },
  },
  Taurus: {
    name: "Taurus",
    symbol: "♉",
    element: "Earth",
    brewName: "Velveteen Hazelnut Cortado",
    planetaryGovernor: "Shukra (Venus)",
    governorPlanet: "♀ Venus",
    flavorNotes: ["Roasted Hazelnut", "Brown Butter", "Bourbon Vanilla"],
    vibe: "Grounded abundance, artisanal pleasure, serene perseverance.",
    bestHora: "09:00 AM – 10:45 AM (Venus Hora)",
    energy: { focus: 88, vitality: 82, serenity: 96, creativity: 84 },
  },
  Gemini: {
    name: "Gemini",
    symbol: "♊",
    element: "Air",
    brewName: "Cascara Starlight Cold Brew",
    planetaryGovernor: "Budha (Mercury)",
    governorPlanet: "☿ Mercury",
    flavorNotes: ["Meyer Lemon Zest", "Bergamot", "Sparkling Caramel"],
    vibe: "Electric curiosity, witty conversations, rapid connections.",
    bestHora: "11:00 AM – 12:15 PM (Mercury Hora)",
    energy: { focus: 92, vitality: 90, serenity: 70, creativity: 98 },
  },
  Cancer: {
    name: "Cancer",
    symbol: "♋",
    element: "Water",
    brewName: "Oat Milk Moonlit Latte",
    planetaryGovernor: "Chandra (Moon)",
    governorPlanet: "☽ Moon",
    flavorNotes: ["Steamed Sweet Oats", "Nutmeg", "White Peach Crema"],
    vibe: "Gentle intuition, emotional sanctuary, cozy creative warmth.",
    bestHora: "08:15 AM – 09:30 AM (Moon Hora)",
    energy: { focus: 78, vitality: 80, serenity: 98, creativity: 90 },
  },
  Leo: {
    name: "Leo",
    symbol: "♌",
    element: "Fire",
    brewName: "Golden Solar Crema Americano",
    planetaryGovernor: "Surya (Sun)",
    governorPlanet: "☉ Sun",
    flavorNotes: ["Blood Orange", "Golden Honeycomb", "Toasted Pecan"],
    vibe: "Radiant self-expression, natural leadership, infectious warmth.",
    bestHora: "06:30 AM – 08:00 AM (Sun Hora)",
    energy: { focus: 96, vitality: 99, serenity: 75, creativity: 94 },
  },
  Virgo: {
    name: "Virgo",
    symbol: "♍",
    element: "Earth",
    brewName: "Single-Origin Yirgacheffe Pour-Over",
    planetaryGovernor: "Budha (Mercury)",
    governorPlanet: "☿ Mercury",
    flavorNotes: ["Jasmine Blossoms", "Lemongrass", "Crisp Green Apple"],
    vibe: "Refined precision, crystal-clear strategy, practical magic.",
    bestHora: "10:00 AM – 11:30 AM (Mercury Hora)",
    energy: { focus: 98, vitality: 85, serenity: 88, creativity: 86 },
  },
  Libra: {
    name: "Libra",
    symbol: "♎",
    element: "Air",
    brewName: "Rose Water Honey Macchiato",
    planetaryGovernor: "Shukra (Venus)",
    governorPlanet: "♀ Venus",
    flavorNotes: ["Damascus Rose", "Wildflower Honey", "Almond Silk"],
    vibe: "Harmonious partnerships, aesthetic elegance, balanced diplomacy.",
    bestHora: "02:00 PM – 03:30 PM (Venus Hora)",
    energy: { focus: 84, vitality: 82, serenity: 94, creativity: 96 },
  },
  Scorpio: {
    name: "Scorpio",
    symbol: "♏",
    element: "Water",
    brewName: "Black Obsidian Chili Dark Mocha",
    planetaryGovernor: "Ketu & Mangala",
    governorPlanet: "♂ Mars",
    flavorNotes: ["85% Dark Chocolate", "Smoked Ancho", "Espresso Crema"],
    vibe: "Deep metamorphosis, penetrating insight, magnetic focus.",
    bestHora: "01:15 PM – 02:45 PM (Mars Hora)",
    energy: { focus: 99, vitality: 92, serenity: 76, creativity: 92 },
  },
  Sagittarius: {
    name: "Sagittarius",
    symbol: "♐",
    element: "Fire",
    brewName: "Jupiter Spiced Cardamom Flat White",
    planetaryGovernor: "Brihaspati (Jupiter)",
    governorPlanet: "♃ Jupiter",
    flavorNotes: ["Green Cardamom", "Star Anise", "Velvet Espresso"],
    vibe: "Expansive philosophy, serendipitous luck, thirst for adventure.",
    bestHora: "08:45 AM – 10:15 AM (Jupiter Hora)",
    energy: { focus: 90, vitality: 96, serenity: 86, creativity: 98 },
  },
  Capricorn: {
    name: "Capricorn",
    symbol: "♑",
    element: "Earth",
    brewName: "Slow-Drip Kyoto Style Dark Roast",
    planetaryGovernor: "Shani (Saturn)",
    governorPlanet: "♄ Saturn",
    flavorNotes: ["Smoked Oak", "Dark Molasses", "Blackberry Reduction"],
    vibe: "Steadfast mastery, long-term legacy, quiet unstoppable resolve.",
    bestHora: "06:00 AM – 07:30 AM (Saturn Hora)",
    energy: { focus: 98, vitality: 88, serenity: 90, creativity: 82 },
  },
  Aquarius: {
    name: "Aquarius",
    symbol: "♒",
    element: "Air",
    brewName: "Nitro Cold Brew with Nebula Foam",
    planetaryGovernor: "Rahu & Shani",
    governorPlanet: "♄ Saturn",
    flavorNotes: ["Nitro Cascade", "Blue Lotus Essence", "Roasted Cacao Nibs"],
    vibe: "Futuristic visions, community resonance, unconventional brilliance.",
    bestHora: "03:30 PM – 05:00 PM (Saturn Hora)",
    energy: { focus: 92, vitality: 91, serenity: 84, creativity: 99 },
  },
  Pisces: {
    name: "Pisces",
    symbol: "♓",
    element: "Water",
    brewName: "Lavender Moonlight Coconut Steam",
    planetaryGovernor: "Brihaspati (Jupiter)",
    governorPlanet: "♃ Jupiter",
    flavorNotes: ["French Lavender", "Coconut Cream", "Vanilla Orchid"],
    vibe: "Mystical daydreaming, boundless empathy, artistic transcendence.",
    bestHora: "09:30 AM – 11:00 AM (Jupiter Hora)",
    energy: { focus: 75, vitality: 80, serenity: 99, creativity: 98 },
  },
};

const ZODIAC_KEYS = Object.keys(ZODIAC_PROFILES);

export function CosmicHeroBrew() {
  const [selectedSign, setSelectedSign] = useState<string>("Leo");
  const [isBrewing, setIsBrewing] = useState<boolean>(false);

  const currentProfile = ZODIAC_PROFILES[selectedSign];

  const handleSelectSign = (sign: string) => {
    setIsBrewing(true);
    setSelectedSign(sign);
    setTimeout(() => {
      setIsBrewing(false);
    }, 400);
  };

  const handleRandomize = () => {
    setIsBrewing(true);
    const otherSigns = ZODIAC_KEYS.filter((k) => k !== selectedSign);
    const randomSign = otherSigns[Math.floor(Math.random() * otherSigns.length)];
    setSelectedSign(randomSign);
    setTimeout(() => {
      setIsBrewing(false);
    }, 450);
  };

  return (
    <div className="relative w-full max-w-4xl mx-auto">
      {/* Decorative cosmic glow behind the widget */}
      <div className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-r from-primary/20 via-accent/25 to-primary/10 blur-3xl opacity-70" />

      <GlassCard glow className="relative z-10 p-6 sm:p-8">
        {/* Widget Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/60 pb-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-xl text-primary ring-1 ring-primary/30">
              ☕
            </span>
            <div>
              <h3 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight">
                Daily Cosmic Brew Bar
              </h3>
              <p className="text-xs sm:text-sm text-foreground/70">
                Align your morning roast with your planetary transit
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRandomize}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-surface px-3 py-1.5 text-xs font-medium text-foreground/80 shadow-sm transition-all hover:border-primary/50 hover:bg-surface-muted hover:text-foreground"
            >
              <span className="text-accent">✨</span> Lucky Planetary Pour
            </button>
          </div>
        </div>

        {/* Zodiac Sign Carousel / Pills */}
        <div className="mt-5">
          <p className="text-xs font-medium uppercase tracking-wider text-foreground/60">
            Choose Your Celestial Sign
          </p>
          <div className="mt-2.5 flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
            {ZODIAC_KEYS.map((sign) => {
              const item = ZODIAC_PROFILES[sign];
              const isSelected = sign === selectedSign;
              return (
                <button
                  key={sign}
                  type="button"
                  onClick={() => handleSelectSign(sign)}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                    isSelected
                      ? "bg-primary text-primary-foreground shadow-md shadow-primary/25 ring-2 ring-primary"
                      : "bg-surface/80 text-foreground/80 ring-1 ring-border hover:bg-surface-muted hover:text-foreground"
                  }`}
                >
                  <span className="text-sm">{item.symbol}</span>
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Brew Presentation Area */}
        <div className={`mt-6 grid grid-cols-1 md:grid-cols-12 gap-8 items-center transition-all duration-300 ${
          isBrewing ? "opacity-40 scale-[0.99]" : "opacity-100 scale-100"
        }`}>
          {/* Left Column: Animated Cosmic Cup & Planet Governor */}
          <div className="md:col-span-5 flex flex-col items-center justify-center text-center p-4">
            <CoffeeCupArt size="lg" />
            <div className="mt-3 flex items-center gap-2 rounded-full border border-border/80 bg-surface/90 px-3.5 py-1 text-xs font-medium shadow-sm">
              <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
              <span>Governed by {currentProfile.governorPlanet}</span>
            </div>
            <p className="mt-2 text-xs text-foreground/60">
              Element: <span className="font-medium text-foreground">{currentProfile.element}</span> • Auspicious Timing
            </p>
          </div>

          {/* Right Column: Brew Details & Energy Barometers */}
          <div className="md:col-span-7 flex flex-col gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl">{currentProfile.symbol}</span>
                <span className="text-xs font-semibold uppercase tracking-widest text-primary">
                  {currentProfile.name} • Today's Cosmic Blend
                </span>
              </div>
              <h4 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight mt-1 text-foreground">
                {currentProfile.brewName}
              </h4>
              <p className="text-sm text-foreground/80 mt-1.5 leading-relaxed">
                {currentProfile.vibe}
              </p>
            </div>

            {/* Flavor Notes */}
            <div>
              <p className="text-xs font-medium text-foreground/60 mb-1.5">Tasting Notes</p>
              <div className="flex flex-wrap gap-1.5">
                {currentProfile.flavorNotes.map((note) => (
                  <span
                    key={note}
                    className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-surface px-2.5 py-1 text-xs font-medium text-foreground/90 shadow-sm"
                  >
                    <span className="text-accent">◈</span> {note}
                  </span>
                ))}
              </div>
            </div>

            {/* Auspicious Hour Card */}
            <div className="rounded-xl border border-accent/40 bg-accent/5 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-accent">
                  Prime Planetary Window (Hora)
                </p>
                <p className="text-sm font-medium text-foreground mt-0.5">
                  {currentProfile.bestHora}
                </p>
              </div>
              <span className="rounded-full bg-accent/20 px-2.5 py-1 text-xs font-semibold text-accent">
                Peak Flow
              </span>
            </div>

            {/* Energy Barometers */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="rounded-lg border border-border/60 bg-surface/60 p-2 text-center">
                <p className="text-[10px] text-foreground/60 uppercase">Focus</p>
                <p className="font-mono text-sm font-semibold text-primary">{currentProfile.energy.focus}%</p>
                <div className="mt-1 h-1 w-full bg-surface-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${currentProfile.energy.focus}%` }} />
                </div>
              </div>

              <div className="rounded-lg border border-border/60 bg-surface/60 p-2 text-center">
                <p className="text-[10px] text-foreground/60 uppercase">Vitality</p>
                <p className="font-mono text-sm font-semibold text-accent">{currentProfile.energy.vitality}%</p>
                <div className="mt-1 h-1 w-full bg-surface-muted rounded-full overflow-hidden">
                  <div className="h-full bg-accent rounded-full" style={{ width: `${currentProfile.energy.vitality}%` }} />
                </div>
              </div>

              <div className="rounded-lg border border-border/60 bg-surface/60 p-2 text-center">
                <p className="text-[10px] text-foreground/60 uppercase">Serenity</p>
                <p className="font-mono text-sm font-semibold text-success">{currentProfile.energy.serenity}%</p>
                <div className="mt-1 h-1 w-full bg-surface-muted rounded-full overflow-hidden">
                  <div className="h-full bg-success rounded-full" style={{ width: `${currentProfile.energy.serenity}%` }} />
                </div>
              </div>

              <div className="rounded-lg border border-border/60 bg-surface/60 p-2 text-center">
                <p className="text-[10px] text-foreground/60 uppercase">Creativity</p>
                <p className="font-mono text-sm font-semibold text-primary">{currentProfile.energy.creativity}%</p>
                <div className="mt-1 h-1 w-full bg-surface-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${currentProfile.energy.creativity}%` }} />
                </div>
              </div>
            </div>

            {/* Action CTA */}
            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
              <Link
                href="/signin"
                className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
              >
                <span>Brew My Full Chart & Forecast</span>
                <span>→</span>
              </Link>
              <Link
                href="/dashboard"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-border bg-surface px-4 py-3 text-xs font-semibold text-foreground/80 hover:bg-surface-muted hover:text-foreground transition-all"
              >
                Explore Dashboard
              </Link>
            </div>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
