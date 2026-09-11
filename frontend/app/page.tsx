import Link from "next/link";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { CosmicHeroBrew } from "@/components/home/CosmicHeroBrew";
import { GlassCard } from "@/components/ui/GlassCard";

export default function Home() {
  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 px-6 py-4 backdrop-blur-xl sm:px-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-lg shadow-md shadow-primary/20">
              ☕
            </span>
            <div className="flex flex-col">
              <span className="font-serif text-xl font-bold tracking-tight text-foreground">
                CoffeeWithAstro
              </span>
              <span className="text-[10px] uppercase tracking-widest text-foreground/60">
                Cosmic Café & Vedic Wisdom
              </span>
            </div>
          </Link>

          {/* Desktop Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-foreground/80">
            <a href="#daily-brew" className="transition-colors hover:text-primary">
              Daily Brew
            </a>
            <a href="#philosophy" className="transition-colors hover:text-primary">
              The Philosophy
            </a>
            <a href="#tasseography" className="transition-colors hover:text-primary">
              Coffee Oracle
            </a>
            <a href="#planetary-horas" className="transition-colors hover:text-primary">
              Planetary Horas
            </a>
          </nav>

          {/* Controls: Theme Switcher & Auth */}
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link
              href="/signin"
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative px-6 pt-16 pb-20 sm:px-10 lg:pt-24 lg:pb-28 overflow-hidden">
          <div className="mx-auto max-w-5xl text-center">
            {/* Celestial Eyebrow Badge */}
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-surface/80 px-4 py-1.5 text-xs font-semibold text-foreground shadow-sm backdrop-blur-md mb-6">
              <span className="text-accent animate-pulse">✨</span>
              <span>Where Ancient Planets Meet Your Morning Roast</span>
              <span className="text-primary">◈</span>
            </div>

            {/* Main Headline */}
            <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-semibold tracking-tight text-foreground leading-[1.15]">
              Astrology as Simple as a{" "}
              <span className="bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
                Morning Sip of Coffee.
              </span>
            </h1>

            {/* Subheading */}
            <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg lg:text-xl text-foreground/75 leading-relaxed">
              No dense astrological jargon or intimidating charts. We translate your Vedic birth chart, planetary transits, and daily timing into a warm, delicious morning ritual.
            </p>

            {/* Live Interactive Hero Brew Experience */}
            <div id="daily-brew" className="mt-12">
              <CosmicHeroBrew />
            </div>
          </div>
        </section>

        {/* The 3 Pillars Section */}
        <section id="philosophy" className="relative border-t border-border/40 bg-surface/30 px-6 py-20 sm:px-10 lg:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <span className="text-xs uppercase font-bold tracking-widest text-primary">
                The Cosmic Café Concept
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold mt-2 text-foreground">
                How Coffee Unlocks the Cosmos
              </h2>
              <p className="mt-4 text-sm sm:text-base text-foreground/70">
                Just as roasting unlocks complex aromatics from raw beans, conscious planetary awareness unlocks your soul's latent potential.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Card 1 */}
              <GlassCard interactive glow className="flex flex-col gap-4 p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-2xl text-primary ring-1 ring-primary/30">
                  🪐
                </div>
                <h3 className="font-serif text-xl font-semibold text-foreground">
                  The Planetary Roast
                </h3>
                <p className="text-sm text-foreground/75 leading-relaxed">
                  Your Sun, Moon, and Rising signs map directly to artisanal roast archetypes. Whether you are a fiery Dark Espresso or an intuitive Oat Milk Flat White, know your elemental frequency.
                </p>
                <div className="mt-auto pt-4 border-t border-border/40 text-xs text-primary font-semibold flex items-center gap-1">
                  <span>Explore Your Profile</span>
                  <span>→</span>
                </div>
              </GlassCard>

              {/* Card 2 */}
              <GlassCard interactive glow className="flex flex-col gap-4 p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-2xl text-accent ring-1 ring-accent/30">
                  ⏳
                </div>
                <h3 className="font-serif text-xl font-semibold text-foreground">
                  Planetary Horas & Timing
                </h3>
                <p className="text-sm text-foreground/75 leading-relaxed">
                  Every hour of the day is governed by a specific Graha (Sun, Jupiter, Mercury, Venus...). Timing your coffee and highest-stakes work with the right hour turns effort into serendipity.
                </p>
                <div className="mt-auto pt-4 border-t border-border/40 text-xs text-accent font-semibold flex items-center gap-1">
                  <span>Live Auspicious Clock</span>
                  <span>→</span>
                </div>
              </GlassCard>

              {/* Card 3 */}
              <GlassCard interactive glow className="flex flex-col gap-4 p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-2xl text-primary ring-1 ring-primary/30">
                  🔮
                </div>
                <h3 className="font-serif text-xl font-semibold text-foreground">
                  AI Tasseography (Coffee Reader)
                </h3>
                <p className="text-sm text-foreground/75 leading-relaxed">
                  Savor your brew to the last drop, then upload a photograph of your cup's residual grounds. Our multimodal AI deciphers celestial symbols, animals, and omens left in the crema.
                </p>
                <div className="mt-auto pt-4 border-t border-border/40 text-xs text-primary font-semibold flex items-center gap-1">
                  <span>Try Coffee Grounds Vision</span>
                  <span>→</span>
                </div>
              </GlassCard>
            </div>
          </div>
        </section>

        {/* Feature Teaser: Planetary Horas Table */}
        <section id="planetary-horas" className="relative px-6 py-20 sm:px-10 lg:py-24">
          <div className="mx-auto max-w-5xl">
            <GlassCard className="p-8 sm:p-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5">
                  <span className="text-xs uppercase font-bold tracking-widest text-accent">
                    Cosmic Chronometry
                  </span>
                  <h2 className="font-serif text-2xl sm:text-3xl font-semibold mt-2 text-foreground">
                    Sip with the Stars: The 7 Planetary Horas
                  </h2>
                  <p className="mt-3 text-sm text-foreground/75 leading-relaxed">
                    Vedic astrology divides each day and night into planetary hours. Aligning your beverage and actions with these planetary rulers creates effortless flow.
                  </p>
                  <div className="mt-6">
                    <Link
                      href="/signin"
                      className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-md transition-all hover:bg-primary/90"
                    >
                      <span>Check Today's Horas</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-surface/70 p-3.5 flex items-start gap-3">
                    <span className="text-xl">☉</span>
                    <div>
                      <p className="text-xs font-semibold text-primary">Sun (Surya) Hora</p>
                      <p className="text-xs text-foreground/70 mt-0.5">Bold Americano • High vitality, meeting leaders, self-confidence.</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-surface/70 p-3.5 flex items-start gap-3">
                    <span className="text-xl">♃</span>
                    <div>
                      <p className="text-xs font-semibold text-accent">Jupiter (Guru) Hora</p>
                      <p className="text-xs text-foreground/70 mt-0.5">Spiced Latte • Wisdom, financial decisions, high spiritual alignment.</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-surface/70 p-3.5 flex items-start gap-3">
                    <span className="text-xl">☿</span>
                    <div>
                      <p className="text-xs font-semibold text-primary">Mercury (Budha) Hora</p>
                      <p className="text-xs text-foreground/70 mt-0.5">Pour-Over • Writing, coding, negotiations, quick analytical tasks.</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-surface/70 p-3.5 flex items-start gap-3">
                    <span className="text-xl">♀</span>
                    <div>
                      <p className="text-xs font-semibold text-accent">Venus (Shukra) Hora</p>
                      <p className="text-xs text-foreground/70 mt-0.5">Mocha / Sweet Crema • Creative arts, love, romance, peaceful design.</p>
                    </div>
                  </div>
                </div>
              </div>
            </GlassCard>
          </div>
        </section>

        {/* Tasseography Coffee Reader Showcase */}
        <section id="tasseography" className="relative border-t border-border/40 bg-surface/30 px-6 py-20 sm:px-10 lg:py-24">
          <div className="mx-auto max-w-5xl">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <span className="text-xs uppercase font-bold tracking-widest text-primary">
                Tasseography AI
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold mt-2 text-foreground">
                Read the Omens in Your Coffee Cup
              </h2>
              <p className="mt-3 text-sm text-foreground/70">
                Centuries-old coffee ground reading infused with modern AI vision. Snap your empty cup and uncover the symbols left for you.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-2xl border border-border bg-surface/80 p-6 flex flex-col items-center text-center">
                <span className="text-4xl mb-3">🦅</span>
                <h4 className="font-serif text-lg font-semibold text-foreground">The Eagle in Crema</h4>
                <span className="text-[11px] font-mono text-accent uppercase tracking-wider mt-1">Ambition & Victory</span>
                <p className="text-xs text-foreground/70 mt-2 leading-relaxed">
                  "A strong eagle formation detected at the top rim signifies an upcoming breakthrough in your career and a perspective shift."
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-surface/80 p-6 flex flex-col items-center text-center">
                <span className="text-4xl mb-3">⛵</span>
                <h4 className="font-serif text-lg font-semibold text-foreground">The Ship on Bottom Grounds</h4>
                <span className="text-[11px] font-mono text-primary uppercase tracking-wider mt-1">Voyage & Transition</span>
                <p className="text-xs text-foreground/70 mt-2 leading-relaxed">
                  "Gentle sailing patterns on the base ground layer suggest a long-awaited journey or a positive transition in domestic life."
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-surface/80 p-6 flex flex-col items-center text-center">
                <span className="text-4xl mb-3">💍</span>
                <h4 className="font-serif text-lg font-semibold text-foreground">The Golden Ring</h4>
                <span className="text-[11px] font-mono text-accent uppercase tracking-wider mt-1">Sacred Bond & Honor</span>
                <p className="text-xs text-foreground/70 mt-2 leading-relaxed">
                  "A circular ring on the cup's interior wall points toward a loyal partnership, deep alliance, or an auspicious new contract."
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA Banner */}
        <section className="relative px-6 py-20 sm:px-10 lg:py-24">
          <div className="mx-auto max-w-4xl">
            <GlassCard glow className="relative p-8 sm:p-14 text-center overflow-hidden">
              <div className="pointer-events-none absolute -top-24 -left-24 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-accent/20 blur-3xl" />

              <span className="text-4xl">☕ ✨</span>
              <h2 className="font-serif text-3xl sm:text-5xl font-semibold mt-4 text-foreground">
                Your Cosmic Cup is Waiting.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-sm sm:text-base text-foreground/75 leading-relaxed">
                Unlock your complete Vedic birth chart (Kundli), daily personalized roast predictions, and dream oracle with a single click.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  href="/signin"
                  className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-primary px-8 py-4 font-semibold text-primary-foreground shadow-xl shadow-primary/30 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
                >
                  <span>Start Your Cosmic Journey</span>
                  <span>→</span>
                </Link>
                <Link
                  href="/dashboard"
                  className="w-full sm:w-auto rounded-xl border border-border bg-surface px-6 py-4 font-semibold text-foreground/80 hover:bg-surface-muted hover:text-foreground transition-all"
                >
                  Preview Dashboard
                </Link>
              </div>
            </GlassCard>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-surface/50 px-6 py-12 backdrop-blur-md sm:px-10">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/20 text-sm text-primary">
              ☕
            </span>
            <div>
              <p className="font-serif text-base font-semibold text-foreground">CoffeeWithAstro</p>
              <p className="text-xs text-foreground/60">Astrology brewed with care for everyday life.</p>
            </div>
          </div>

          <div className="flex items-center gap-6 text-xs text-foreground/70">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
              <span>Planetary Telemetry: Active</span>
            </span>
            <span>•</span>
            <span>Ephemeris: Swiss Engine</span>
            <span>•</span>
            <span>© {new Date().getFullYear()} CoffeeWithAstro</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
