import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureEntry } from "@/components/feature-flags/FeatureGate";
import { GlassCard } from "@/components/ui/GlassCard";
import { CoffeeCupArt } from "@/components/ui/CoffeeCupArt";
import { MoonCycleCard } from "@/components/dashboard/MoonCycleCard";
import { prisma } from "@/lib/prisma";
import { getActiveKundliId } from "@/lib/active-kundli";
import { isDashboardTabHref } from "@/lib/dashboard-tabs";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ stay?: string }>;
}) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-011: honor the user's stored default dashboard tab. The
  // preference is validated against DASHBOARD_TABS at write time; the
  // isDashboardTabHref re-check here also degrades gracefully if the
  // stored value names a tab that has since been renamed/removed (no
  // stale redirect to a dead route). `?stay=1` opts out — "Daily Brew"
  // must stay reachable even when another tab is the default (the
  // DashboardNav's "Daily Brew" tab links here with the flag).
  const { stay } = await searchParams;
  if (stay !== "1") {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { defaultDashboardTab: true },
    });
    if (isDashboardTabHref(user?.defaultDashboardTab) && user!.defaultDashboardTab !== "/dashboard") {
      redirect(user!.defaultDashboardTab);
    }
  }

  // Find active Kundli or fallback to user's first Kundli
  let activeId = await getActiveKundliId();
  let kundli = activeId
    ? await prisma.kundli.findUnique({ where: { id: activeId } })
    : null;

  if (!kundli || kundli.userId !== session.user.id) {
    kundli = await prisma.kundli.findFirst({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
    });
  }

  // Real total of the user's saved charts. The old label said "1 Active"/
  // "0 Active" purely from whether a currently-selected chart existed —
  // "active" is a cookie-tracked selection, not a per-chart property, so
  // that ternary could never show anything but 0 or 1.
  const savedKundliCount = await prisma.kundli.count({
    where: { userId: session.user.id },
  });

  const userName = session.user.name ?? session.user.email?.split("@")[0] ?? "Cosmic Seeker";
  const currentDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="flex flex-col gap-8 pb-12">
      {/* Top Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
            <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
            <span>{currentDate} • Planetary Telemetry Live</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-foreground mt-1">
            Welcome, {userName}.
          </h1>
          <p className="text-sm text-foreground/75 mt-1">
            Your celestial coordinates and daily roast are freshly brewed.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {session.user.role === "ADMIN" && (
            <Link
              href="/admin"
              className="rounded-xl bg-danger/10 px-3.5 py-2 text-xs font-semibold text-danger ring-1 ring-danger/30 transition-all hover:bg-danger/20"
            >
              Admin Suite
            </Link>
          )}
          <Link
            href="/dashboard/kundlis"
            className="rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground/80 shadow-sm transition-all hover:border-primary/50 hover:bg-surface-muted hover:text-foreground"
          >
            Manage Charts ({savedKundliCount} saved)
          </Link>
        </div>
      </div>

      {/* Hero Active Kundli Spotlight or Onboarding */}
      {kundli ? (
        <GlassCard glow className="p-6 sm:p-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-8 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-primary/15 px-2.5 py-1 text-xs font-bold text-primary ring-1 ring-primary/30">
                  Active Birth Chart
                </span>
                <span className="text-xs text-foreground/60">
                  Born {new Date(kundli.dateOfBirth).toLocaleDateString()} in {kundli.placeOfBirth}
                </span>
              </div>

              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-foreground">
                {kundli.name}&rsquo;s Daily Coffee Transit
              </h2>

              <p className="text-sm text-foreground/80 leading-relaxed">
                The cosmic weather today favors focused creative execution. Transiting planetary horas indicate high resonance for communication and decisive strategic moves.
              </p>

              {/* Auspicious Hour Snippet */}
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 font-medium text-foreground">
                  <span className="text-accent">⏳</span>
                  <span>Auspicious Window: <strong>08:30 AM – 10:15 AM (Guru Hora)</strong></span>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-foreground/80">
                  <span>☕</span>
                  <span>Roast: <strong>Solar Velvet Espresso</strong></span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <FeatureEntry feature="daily_brew">
                  <Link
                    href={`/dashboard/kundlis/${kundli.id}/daily-brew`}
                    className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/25 transition-all hover:bg-primary/90"
                  >
                    View Full Daily Brew →
                  </Link>
                </FeatureEntry>
                <Link
                  href="/dashboard/chart"
                  className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground/80 hover:bg-surface-muted hover:text-foreground transition-all"
                >
                  Inspect Birth Chart
                </Link>
              </div>
            </div>

            <div className="md:col-span-4 flex items-center justify-center p-2">
              <CoffeeCupArt size="md" />
            </div>
          </div>
        </GlassCard>
      ) : (
        <GlassCard glow className="p-8 text-center sm:p-12">
          <div className="mx-auto max-w-md flex flex-col items-center gap-4">
            <span className="text-5xl">☕ 🪐</span>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-foreground">
              Brew Your First Cosmic Chart
            </h2>
            <p className="text-sm text-foreground/75 leading-relaxed">
              You haven&rsquo;t generated a birth chart yet. Enter your birth date, time, and location to discover your Vedic planetary placements and receive daily roast predictions.
            </p>
            <Link
              href="/dashboard/kundlis/new"
              className="mt-2 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
            >
              <span>Create My Kundli Chart</span>
              <span>→</span>
            </Link>
          </div>
        </GlassCard>
      )}

      {/* Moon Cycle Tracker */}
      <MoonCycleCard />

      {/* 4 Cosmic Launchpad Tiles */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-foreground/60 mb-4">
          Cosmic Café Launchpad
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Tile 1: Birth Chart */}
          <Link
            href="/dashboard/chart"
            className="group rounded-2xl border border-border/70 bg-surface/70 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-1 hover:border-primary/50 hover:bg-surface"
          >
            <span className="text-2xl mb-3 block">🪐</span>
            <h4 className="font-serif text-base font-semibold text-foreground group-hover:text-primary transition-colors">
              Birth Chart (Kundli)
            </h4>
            <p className="text-xs text-foreground/70 mt-1 leading-relaxed">
              Explore your 12 Bhavas (houses), planetary degrees, and Vimshottari Mahadasha timeline.
            </p>
            <span className="mt-3 inline-flex items-center text-xs font-semibold text-primary">
              Open Chart →
            </span>
          </Link>

          {/* Tile 2: Coffee Reader */}
          <FeatureEntry feature="coffee_reader">
            <Link
              href={kundli ? `/dashboard/kundlis/${kundli.id}/coffee-reader` : "/dashboard/kundlis"}
              className="group rounded-2xl border border-border/70 bg-surface/70 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-1 hover:border-accent/50 hover:bg-surface"
            >
              <span className="text-2xl mb-3 block">☕</span>
              <h4 className="font-serif text-base font-semibold text-foreground group-hover:text-accent transition-colors">
                Coffee Reader AI
              </h4>
              <p className="text-xs text-foreground/70 mt-1 leading-relaxed">
                Photograph your finished coffee cup grounds to reveal prophetic tasseography symbols.
              </p>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-accent">
                Upload Grounds →
              </span>
            </Link>
          </FeatureEntry>

          {/* Tile 3: Dream Oracle */}
          <FeatureEntry feature="dream_oracle">
            <Link
              href="/dashboard/dream"
              className="group rounded-2xl border border-border/70 bg-surface/70 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-1 hover:border-primary/50 hover:bg-surface"
            >
              <span className="text-2xl mb-3 block">🌙</span>
              <h4 className="font-serif text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                Dream Oracle
              </h4>
              <p className="text-xs text-foreground/70 mt-1 leading-relaxed">
                Record nighttime dreams to decipher their cosmic message and Nakshatra correlation.
              </p>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-primary">
                Consult Oracle →
              </span>
            </Link>
          </FeatureEntry>

          {/* Tile 4: Synastry */}
          <FeatureEntry feature="synastry">
            <Link
              href={kundli ? `/dashboard/kundlis/${kundli.id}/synastry` : "/dashboard/kundlis"}
              className="group rounded-2xl border border-border/70 bg-surface/70 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-1 hover:border-accent/50 hover:bg-surface"
            >
              <span className="text-2xl mb-3 block">☕🤝</span>
              <h4 className="font-serif text-base font-semibold text-foreground group-hover:text-accent transition-colors">
                Dual Blend Synastry
              </h4>
              <p className="text-xs text-foreground/70 mt-1 leading-relaxed">
                Compare your astrological profile with a partner to measure harmonic compatibility.
              </p>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-accent">
                Compare Charts →
              </span>
            </Link>
          </FeatureEntry>
        </div>
      </div>

      {/* Today's Universal Planetary Weather Radar */}
      <GlassCard className="p-6">
        <div className="flex items-center justify-between border-b border-border/50 pb-4 mb-4">
          <div>
            <h3 className="font-serif text-lg font-semibold text-foreground">
              Today&rsquo;s Planetary Radar & Cosmic Weather
            </h3>
            <p className="text-xs text-foreground/70">
              Live celestial snapshot calculated using Swiss Ephemeris data
            </p>
          </div>
          <span className="rounded-full bg-surface-muted px-3 py-1 text-xs font-mono text-foreground/80">
            Ephemeris: Live
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-border bg-surface/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xl">☉</span>
              <span className="text-[10px] font-mono text-primary font-bold uppercase">Solar Pulse</span>
            </div>
            <p className="text-xs font-semibold text-foreground mt-2">Sun in Leo (Simha)</p>
            <p className="text-[11px] text-foreground/70 mt-1 leading-relaxed">
              High vitality, radiant willpower, optimal for leadership decisions.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xl">☽</span>
              <span className="text-[10px] font-mono text-accent font-bold uppercase">Lunar Flow</span>
            </div>
            <p className="text-xs font-semibold text-foreground mt-2">Moon in Taurus (Vrishabha)</p>
            <p className="text-[11px] text-foreground/70 mt-1 leading-relaxed">
              Exalted lunar position. Deep calmness, grounded senses, artistic bliss.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xl">♃</span>
              <span className="text-[10px] font-mono text-primary font-bold uppercase">Expansion</span>
            </div>
            <p className="text-xs font-semibold text-foreground mt-2">Jupiter in Taurus</p>
            <p className="text-[11px] text-foreground/70 mt-1 leading-relaxed">
              Brings steady financial wisdom, generous alliances, and mindful growth.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xl">♄</span>
              <span className="text-[10px] font-mono text-accent font-bold uppercase">Discipline</span>
            </div>
            <p className="text-xs font-semibold text-foreground mt-2">Saturn in Aquarius</p>
            <p className="text-[11px] text-foreground/70 mt-1 leading-relaxed">
              Moolatrikona strength. Excellent for long-term architecting and deep focus.
            </p>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
