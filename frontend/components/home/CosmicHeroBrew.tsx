"use client";

import { useState, type JSX } from "react";

import { BrandMark } from "@/components/chrome/BrandMark";
import { ClockIcon, CompassIcon, SparkleIcon } from "@/components/chrome/HomeIcons";
import { QuickGoogleSignInButton } from "@/components/home/HomeAuthButton";

interface SignBrew {
  id: string;
  name: string;
  vedicName: string;
  symbol: string;
  element: "Fire" | "Earth" | "Air" | "Water";
  ruler: string;
  brewTitle: string;
  roastProfile: string;
  tastingNotes: readonly string[];
  ritualWindow: string;
  toneSummary: string;
  mindfulCue: string;
}

const SIGN_BREWS: readonly SignBrew[] = [
  {
    id: "aries",
    name: "Aries",
    vedicName: "Mesha",
    symbol: "♈",
    element: "Fire",
    ruler: "Mars",
    brewTitle: "Spiced Cardamom Pour-Over",
    roastProfile: "Bright Light Roast",
    tastingNotes: ["Green Cardamom", "Blood Orange", "Raw Jaggery"],
    ritualWindow: "Mars Hora · 06:00–07:00 AM",
    toneSummary: "Direct momentum favors starting one bold task early before distractions build.",
    mindfulCue: "Take three unhurried sips before checking messages so your drive stays deliberate.",
  },
  {
    id: "taurus",
    name: "Taurus",
    vedicName: "Vrishabha",
    symbol: "♉",
    element: "Earth",
    ruler: "Venus",
    brewTitle: "Velvet Hazelnut Cortado",
    roastProfile: "Medium Honey Process",
    tastingNotes: ["Toasted Hazelnut", "Cacao Nib", "Wildflower Honey"],
    ritualWindow: "Venus Hora · 07:00–08:00 AM",
    toneSummary: "Steady focus rewards patient craft, financial clarity, and unhurried conversations.",
    mindfulCue: "Warm the cup in both hands and choose one thing to finish well today.",
  },
  {
    id: "gemini",
    name: "Gemini",
    vedicName: "Mithuna",
    symbol: "♊",
    element: "Air",
    ruler: "Mercury",
    brewTitle: "Citrus Yuzu Espresso Tonic",
    roastProfile: "Washed Ethiopian",
    tastingNotes: ["Yuzu Zest", "Jasmine Blossom", "Crisp Bergamot"],
    ritualWindow: "Mercury Hora · 08:00–09:00 AM",
    toneSummary: "Sharp communication makes this an ideal window for writing, calls, and decisions.",
    mindfulCue: "Jot down your top two priorities on paper while the brew blooms.",
  },
  {
    id: "cancer",
    name: "Cancer",
    vedicName: "Karka",
    symbol: "♋",
    element: "Water",
    ruler: "Moon",
    brewTitle: "Saffron Vanilla Oat Latte",
    roastProfile: "Smooth Malabar Medium",
    tastingNotes: ["Kashmiri Saffron", "Madagascar Vanilla", "Warm Oat"],
    ritualWindow: "Moon Hora · 06:30–07:30 AM",
    toneSummary: "Intuition runs clear today — trust quiet first impressions over noisy urgency.",
    mindfulCue: "Sit by natural daylight for five minutes and let the day set its own pace.",
  },
  {
    id: "leo",
    name: "Leo",
    vedicName: "Simha",
    symbol: "♌",
    element: "Fire",
    ruler: "Sun",
    brewTitle: "Cinnamon Gold French Press",
    roastProfile: "Single-Origin Full Body",
    tastingNotes: ["Ceylon Cinnamon", "Caramelized Fig", "Dark Cocoa"],
    ritualWindow: "Sun Hora · 06:00–07:00 AM",
    toneSummary: "Visible leadership and creative decisions land cleanly when backed by calm conviction.",
    mindfulCue: "Name the single outcome that would make today feel genuinely meaningful.",
  },
  {
    id: "virgo",
    name: "Virgo",
    vedicName: "Kanya",
    symbol: "♍",
    element: "Earth",
    ruler: "Mercury",
    brewTitle: "Crisp Chikmagalur Filter",
    roastProfile: "Clean Medium-Light",
    tastingNotes: ["Roasted Almond", "Lemongrass", "Clean Finish"],
    ritualWindow: "Mercury Hora · 08:00–09:00 AM",
    toneSummary: "Systems, editing, and organizing complex details come effortlessly in the morning.",
    mindfulCue: "Clear your desk before the first sip — outer order unlocks quiet focus.",
  },
  {
    id: "libra",
    name: "Libra",
    vedicName: "Tula",
    symbol: "♎",
    element: "Air",
    ruler: "Venus",
    brewTitle: "Rosewater Cappuccino",
    roastProfile: "Balanced Colombian",
    tastingNotes: ["Damask Rose", "Milk Chocolate", "Sweet Cream"],
    ritualWindow: "Venus Hora · 07:30–08:30 AM",
    toneSummary: "Partnerships, design choices, and delicate negotiations benefit from gentle diplomacy.",
    mindfulCue: "Pair your cup with a moment of stillness before stepping into meetings.",
  },
  {
    id: "scorpio",
    name: "Scorpio",
    vedicName: "Vrishchika",
    symbol: "♏",
    element: "Water",
    ruler: "Mars",
    brewTitle: "Dark Cocoa Double Ristretto",
    roastProfile: "Deep Estate Espresso",
    tastingNotes: ["70% Dark Cacao", "Black Cherry", "Smoked Clove"],
    ritualWindow: "Mars Hora · 06:00–07:00 AM",
    toneSummary: "Deep research and high-focus problem solving thrive when you guard uninterrupted time.",
    mindfulCue: "Silence notifications for your first hour and go deep on one real problem.",
  },
  {
    id: "sagittarius",
    name: "Sagittarius",
    vedicName: "Dhanu",
    symbol: "♐",
    element: "Fire",
    ruler: "Jupiter",
    brewTitle: "Nutmeg & Ginger Chemex",
    roastProfile: "High-Altitude Kenyan",
    tastingNotes: ["Fresh Ginger", "Grated Nutmeg", "Spiced Plum"],
    ritualWindow: "Jupiter Hora · 07:00–08:00 AM",
    toneSummary: "Big-picture planning, study, and long-horizon decisions carry clear perspective today.",
    mindfulCue: "Zoom out for two minutes and ask what will still matter six months from now.",
  },
  {
    id: "capricorn",
    name: "Capricorn",
    vedicName: "Makara",
    symbol: "♑",
    element: "Earth",
    ruler: "Saturn",
    brewTitle: "Traditional South Indian Decoction",
    roastProfile: "Classic Peaberry Blend",
    tastingNotes: ["Chicory Depth", "Molasses", "Roasted Walnut"],
    ritualWindow: "Saturn Hora · 06:30–07:30 AM",
    toneSummary: "Disciplined execution compounds quietly — steady blocks beat rushed sprints today.",
    mindfulCue: "Commit to one non-negotiable milestone before noon and protect it.",
  },
  {
    id: "aquarius",
    name: "Aquarius",
    vedicName: "Kumbha",
    symbol: "♒",
    element: "Air",
    ruler: "Saturn",
    brewTitle: "Cold-Steeped Cascara Brew",
    roastProfile: "Natural Process Anaerobic",
    tastingNotes: ["Dried Hibiscus", "Tamarind", "Crisp Apricot"],
    ritualWindow: "Saturn Hora · 08:00–09:00 AM",
    toneSummary: "Unconventional ideas and community projects spark when you break routine slightly.",
    mindfulCue: "Change your morning seat or route to invite a fresh angle on an old question.",
  },
  {
    id: "pisces",
    name: "Pisces",
    vedicName: "Meena",
    symbol: "♓",
    element: "Water",
    ruler: "Jupiter",
    brewTitle: "Star Anise Honey Pour-Over",
    roastProfile: "Soft Washed Coorg",
    tastingNotes: ["Star Anise", "Clover Honey", "Orange Blossom"],
    ritualWindow: "Jupiter Hora · 07:00–08:00 AM",
    toneSummary: "Creative imagination and compassionate listening are your quiet superpowers today.",
    mindfulCue: "Capture any morning ideas in a quick note before the noise of the day arrives.",
  },
];

function PourOverIllustration({ sign }: { sign: SignBrew }): JSX.Element {
  return (
    <div className="relative flex flex-col items-center justify-center rounded-2xl border border-border/70 bg-background/60 px-6 py-7 backdrop-blur-xs">
      <svg
        viewBox="0 0 240 225"
        fill="none"
        aria-hidden="true"
        className="h-48 w-48 text-foreground sm:h-52 sm:w-52"
      >
        <defs>
          {/* Warm ambient brew glow behind and above the hot mug */}
          <radialGradient id="brew-warm-aura" cx="50%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#D97706" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#D97706" stopOpacity="0" />
          </radialGradient>

          {/* Realistic 3D-shaded artisanal ceramic mug body */}
          <linearGradient id="brew-ceramic-body" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2B1D14" />
            <stop offset="18%" stopColor="#4A3325" />
            <stop offset="34%" stopColor="#6B4C38" />
            <stop offset="55%" stopColor="#3B271B" />
            <stop offset="85%" stopColor="#241710" />
            <stop offset="100%" stopColor="#170E09" />
          </linearGradient>

          {/* Glossy vertical glaze reflection on left curve of mug */}
          <linearGradient id="brew-glaze-highlight" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF7ED" stopOpacity="0.34" />
            <stop offset="50%" stopColor="#FED7AA" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#FFF7ED" stopOpacity="0" />
          </linearGradient>

          {/* Ceramic rim interior shadow */}
          <linearGradient id="brew-rim-inner" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1F130C" />
            <stop offset="100%" stopColor="#4A3122" />
          </linearGradient>

          {/* Rich hot espresso + golden caramel crema surface */}
          <radialGradient id="brew-hot-coffee" cx="46%" cy="44%" r="54%">
            <stop offset="0%" stopColor="#3A1D0E" />
            <stop offset="48%" stopColor="#5C2D14" />
            <stop offset="76%" stopColor="#B45309" />
            <stop offset="92%" stopColor="#E6A146" />
            <stop offset="100%" stopColor="#F5C97B" />
          </radialGradient>

          {/* Saucer metallic/ceramic shading */}
          <linearGradient id="brew-saucer-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#23160F" />
            <stop offset="30%" stopColor="#543A2A" />
            <stop offset="62%" stopColor="#352318" />
            <stop offset="100%" stopColor="#180F0A" />
          </linearGradient>

          {/* Translucent soft hot steam gradient */}
          <linearGradient id="brew-steam-grad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.05" />
            <stop offset="28%" stopColor="#FFFBEB" stopOpacity="0.55" />
            <stop offset="68%" stopColor="#FDE68A" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          {/* Soft gaussian blur for lifelike vaporous steam */}
          <filter id="brew-steam-blur" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.6" />
          </filter>

          <filter id="brew-soft-shadow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="4" />
          </filter>

          <clipPath id="brew-liquid-clip">
            <ellipse cx="116" cy="100" rx="44" ry="11.5" />
          </clipPath>
        </defs>

        {/* Breathing warm ambient halo */}
        <circle cx="118" cy="112" r="94" fill="url(#brew-warm-aura)" className="hot-warmth-breathe" />

        {/* Subtle celestial orbit ring framing the brewing cup */}
        <circle
          cx="118"
          cy="112"
          r="88"
          stroke="currentColor"
          strokeOpacity="0.14"
          strokeWidth="1"
          strokeDasharray="2 5"
        />
        <path
          d="M 48 68 A 86 86 0 0 1 188 68"
          stroke="var(--accent)"
          strokeOpacity="0.45"
          strokeWidth="1.1"
          strokeLinecap="round"
        />

        {/* Selected zodiac glyph perched quietly on the celestial arc */}
        <text
          x="184"
          y="55"
          textAnchor="middle"
          fill="var(--accent)"
          fontSize="16"
          opacity="0.88"
        >
          {sign.symbol}
        </text>

        {/* Layered, realistic curling hot steam plumes rising from the mug */}
        <g filter="url(#brew-steam-blur)">
          <path
            d="M 96 94 C 88 78, 104 66, 94 48 C 88 38, 98 28, 94 18"
            stroke="url(#brew-steam-grad)"
            strokeWidth="7"
            strokeLinecap="round"
            className="hot-steam-1"
          />
          <path
            d="M 114 92 C 106 74, 126 60, 114 42 C 108 30, 120 20, 116 10"
            stroke="url(#brew-steam-grad)"
            strokeWidth="9"
            strokeLinecap="round"
            className="hot-steam-2"
          />
          <path
            d="M 134 94 C 126 78, 144 64, 134 46 C 128 36, 138 26, 132 16"
            stroke="url(#brew-steam-grad)"
            strokeWidth="6.5"
            strokeLinecap="round"
            className="hot-steam-3"
          />
          <path
            d="M 105 90 C 115 74, 98 58, 108 40 C 114 30, 103 20, 109 12"
            stroke="url(#brew-steam-grad)"
            strokeWidth="5"
            strokeLinecap="round"
            className="hot-steam-4"
          />
          <path
            d="M 124 90 C 116 74, 132 58, 123 40"
            stroke="url(#brew-steam-grad)"
            strokeWidth="5.5"
            strokeLinecap="round"
            className="hot-steam-5"
          />
        </g>

        {/* Delicate crisp inner steam wisps for close-up clarity */}
        <g opacity="0.55">
          <path
            d="M 108 88 C 103 74, 115 62, 109 48"
            stroke="#FEF3C7"
            strokeWidth="1.2"
            strokeLinecap="round"
            className="hot-steam-5"
          />
          <path
            d="M 124 89 C 129 74, 118 62, 124 46"
            stroke="#FDE68A"
            strokeWidth="1.1"
            strokeLinecap="round"
            className="hot-steam-2"
          />
        </g>

        {/* Soft table shadow beneath saucer */}
        <ellipse
          cx="118"
          cy="196"
          rx="68"
          ry="11"
          fill="#000000"
          fillOpacity="0.34"
          filter="url(#brew-soft-shadow)"
        />

        {/* Ceramic saucer */}
        <ellipse
          cx="118"
          cy="184"
          rx="66"
          ry="13"
          fill="url(#brew-saucer-grad)"
          stroke="#926A4E"
          strokeOpacity="0.45"
          strokeWidth="1.1"
        />
        <ellipse
          cx="118"
          cy="182"
          rx="42"
          ry="7"
          fill="#1B110B"
          fillOpacity="0.65"
          stroke="#C28E62"
          strokeOpacity="0.22"
          strokeWidth="0.8"
        />

        {/* Mug handle (3D double-stroke for depth + rim highlight) */}
        <path
          d="M 160 112 H 176 C 190 112 198 122 198 136 C 198 150 189 161 174 161 H 155"
          stroke="#2A1C13"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M 160 112 H 176 C 190 112 198 122 198 136 C 198 150 189 161 174 161 H 155"
          stroke="#6A4A35"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M 163 110.5 H 176 C 187 110.5 194 118 195 129"
          stroke="#E7C29F"
          strokeOpacity="0.35"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Mug outer ceramic body */}
        <path
          d="M 68 98 H 164 L 156 160 C 154 176 140 186 123 186 H 109 C 92 186 78 176 76 160 L 68 98 Z"
          fill="url(#brew-ceramic-body)"
          stroke="#9C7152"
          strokeOpacity="0.5"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Glossy ceramic specular reflection on left wall */}
        <path
          d="M 80 110 L 86 162 C 88 171 95 177 104 179 L 97 110 Z"
          fill="url(#brew-glaze-highlight)"
        />

        {/* Subtle golden ceramic band emblem on mug front */}
        <path
          d="M 111 139 L 116 129 L 121 139 L 116 149 Z"
          fill="var(--accent)"
          fillOpacity="0.28"
          stroke="var(--accent)"
          strokeOpacity="0.55"
          strokeWidth="0.9"
        />

        {/* Ceramic mug outer rim lip */}
        <ellipse
          cx="116"
          cy="98"
          rx="48"
          ry="13.5"
          fill="url(#brew-rim-inner)"
          stroke="#B58763"
          strokeOpacity="0.65"
          strokeWidth="1.8"
        />

        {/* Hot brewing coffee & living crema clipped inside the mug opening */}
        <g clipPath="url(#brew-liquid-clip)">
          <ellipse
            cx="116"
            cy="101"
            rx="44.5"
            ry="11.5"
            fill="url(#brew-hot-coffee)"
            className="hot-crema-swirl"
          />

          {/* Subtle golden crema swirl highlight */}
          <path
            d="M 84 102 C 95 95, 118 94, 138 99 C 145 101, 149 104, 144 106"
            stroke="#FDE68A"
            strokeOpacity="0.38"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="hot-crema-swirl"
          />

          {/* Expanding concentric brewing ripples from the center */}
          <ellipse
            cx="116"
            cy="101"
            rx="24"
            ry="6.5"
            stroke="#FDE68A"
            strokeOpacity="0.7"
            strokeWidth="1.2"
            className="hot-crema-ripple-1"
          />
          <ellipse
            cx="116"
            cy="101"
            rx="24"
            ry="6.5"
            stroke="#F59E0B"
            strokeOpacity="0.6"
            strokeWidth="1"
            className="hot-crema-ripple-2"
          />

          {/* Micro-crema foam bubbles along the hot rim */}
          <circle cx="88" cy="100" r="1.4" fill="#FDE68A" fillOpacity="0.65" />
          <circle cx="93" cy="103" r="1" fill="#FDE68A" fillOpacity="0.5" />
          <circle cx="141" cy="99" r="1.3" fill="#FDE68A" fillOpacity="0.6" />
          <circle cx="136" cy="104" r="0.9" fill="#FED7AA" fillOpacity="0.55" />
          <circle cx="122" cy="96" r="1.1" fill="#FEF3C7" fillOpacity="0.5" />
        </g>

        {/* Falling hot pour-over amber coffee droplet landing into the crema */}
        <path
          d="M 116 82 C 116 82, 119.5 87.5, 119.5 89.8 C 119.5 91.8, 117.9 93.3, 116 93.3 C 114.1 93.3, 112.5 91.8, 112.5 89.8 C 112.5 87.5, 116 82, 116 82 Z"
          fill="#D97706"
          stroke="#FDE68A"
          strokeOpacity="0.6"
          strokeWidth="0.7"
          className="hot-coffee-drip"
        />

        {/* Crisp front specular rim shine */}
        <path
          d="M 74 103 A 46 12.5 0 0 0 112 111"
          stroke="#FFF7ED"
          strokeOpacity="0.4"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>

      <div className="mt-1 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
          {sign.name} · {sign.vedicName}
        </p>
        <p className="mt-1 text-xs text-foreground/60">
          {sign.roastProfile} · Ruled by {sign.ruler}
        </p>
      </div>
    </div>
  );
}

interface CosmicHeroBrewProps {
  isSignedIn?: boolean;
}

export function CosmicHeroBrew({ isSignedIn = false }: CosmicHeroBrewProps): JSX.Element {
  const [selectedId, setSelectedId] = useState<string>("aries");
  const activeSign = SIGN_BREWS.find((s) => s.id === selectedId) ?? SIGN_BREWS[0];

  return (
    <div className="overflow-hidden rounded-3xl border border-border/80 bg-surface/85 shadow-xl backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
            <BrandMark className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-serif text-lg font-semibold tracking-tight text-foreground">
              Daily Cosmic Brew Bar
            </h2>
            <p className="text-xs text-foreground/65">
              Pick your Moon or Sun sign for today&apos;s Vedic brew &amp; mindful hour
            </p>
          </div>
        </div>
        <span className="text-xs font-medium text-foreground/60">
          {activeSign.element} Element · {activeSign.ruler}
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Choose a zodiac sign"
        className="flex items-center gap-1 overflow-x-auto border-b border-border/60 bg-background/40 px-4 py-2.5 sm:px-6"
      >
        {SIGN_BREWS.map((sign) => {
          const isActive = sign.id === activeSign.id;
          return (
            <button
              key={sign.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedId(sign.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-foreground/70 hover:bg-surface-muted hover:text-foreground"
              }`}
            >
              <span aria-hidden="true" className="text-sm leading-none">
                {sign.symbol}
              </span>
              <span>{sign.name}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-12 lg:items-center lg:gap-8">
        <div className="lg:col-span-5">
          <PourOverIllustration sign={activeSign} />
        </div>

        <div className="flex flex-col justify-between gap-5 lg:col-span-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Today&apos;s Suggested Pour
            </p>
            <h3 className="mt-1.5 font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {activeSign.brewTitle}
            </h3>
            <p className="mt-2 text-sm text-foreground/70">
              {activeSign.tastingNotes.join(" · ")}
            </p>
          </div>

          <dl className="divide-y divide-border/60 border-y border-border/60 text-sm">
            <div className="flex items-start gap-3 py-3">
              <CompassIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
                  Today&apos;s Focus
                </dt>
                <dd className="mt-0.5 leading-relaxed text-foreground/90">
                  {activeSign.toneSummary}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3">
              <SparkleIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
                  Morning Ritual
                </dt>
                <dd className="mt-0.5 leading-relaxed text-foreground/90">
                  {activeSign.mindfulCue}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3">
              <ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
                  Peak Planetary Window
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {activeSign.ritualWindow}
                </dd>
              </div>
            </div>
          </dl>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-sm text-xs leading-relaxed text-foreground/65">
              Want this tailored to your exact birth date, time &amp; city instead of a general sign?
            </p>
            <QuickGoogleSignInButton
              isSignedIn={isSignedIn}
              label="Brew My Personal Chart"
              signedInLabel="Open My Chart"
              className="shrink-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
