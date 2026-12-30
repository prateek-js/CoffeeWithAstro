import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureEntry } from "@/components/feature-flags/FeatureGate";
import { GlassCard } from "@/components/ui/GlassCard";
import { CoffeeCupArt } from "@/components/ui/CoffeeCupArt";
import { MoonCycleCard } from "@/components/dashboard/MoonCycleCard";
import { CosmicSky } from "@/components/dashboard/CosmicSky";
import { prisma } from "@/lib/prisma";
import { getActiveKundliId } from "@/lib/active-kundli";
import { isDashboardTabHref } from "@/lib/dashboard-tabs";
import { getProfileGateContext } from "@/lib/profile-guard";
import { profileCanAccessPathnameWith } from "@/lib/user-profile";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ stay?: string }>;
}) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: resolve the experience profile and the admin page-audience
  // overrides (one cached read shared with the layout). The home page
  // itself serves both profiles, so there is nothing to gate here — but
  // the stored-tab redirect below must never send a GENERAL-profile user
  // to a page their profile cannot open (registry default or admin
  // override): that page's gate would bounce them straight back here,
  // redirecting forever.
  const { profile, overrides } = await getProfileGateContext(session.user.id);

  // TASK-011: honor the user's stored default dashboard tab. The
  // preference is validated against DASHBOARD_TABS at write time; the
  // isDashboardTabHref re-check here also degrades gracefully if the
  // stored value names a tab that has since been renamed/removed (no
  // stale redirect to a dead route). `?stay=1` opts out — "Daily Brew"
  // must stay reachable even when another tab is the default (the
  // DashboardNav's "Daily Brew" tab links here with the flag).
  // TASK-055 adds the profile check to the same guard: a stored tab the
  // profile may not open is skipped (the admin may have flipped the user
  // after they saved the preference).
  const { stay } = await searchParams;
  if (stay !== "1") {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { defaultDashboardTab: true },
    });
    if (
      isDashboardTabHref(user?.defaultDashboardTab) &&
      user!.defaultDashboardTab !== "/dashboard" &&
      profileCanAccessPathnameWith(profile, user!.defaultDashboardTab, overrides)
    ) {
      redirect(user!.defaultDashboardTab);
    }
  }

  // Find active Kundli or fallback to user's first Kundli
  const activeId = await getActiveKundliId();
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
      <div className="flex flex-col justify-between gap-4 border-b border-border/50 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            {currentDate} · Daily Transit &amp; Roast
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Welcome, {userName}.
          </h1>
          <p className="mt-1 text-sm text-foreground/75">
            Your celestial coordinates and morning ritual are ready.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {session.user.role === "ADMIN" && (
            <Link
              href="/admin"
              className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2 text-xs font-semibold text-danger transition-colors hover:bg-danger/20"
            >
              Admin Suite
            </Link>
          )}
          <Link
            href="/dashboard/kundlis"
            className="rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground/85 shadow-sm transition-all hover:border-primary/50 hover:bg-surface-muted hover:text-foreground"
          >
            Manage Charts ({savedKundliCount} saved)
          </Link>
        </div>
      </div>

      {/* Hero Active Kundli Spotlight or Onboarding */}
      {kundli ? (
        <GlassCard glow className="p-6 sm:p-8">
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
            <div className="flex flex-col gap-3 md:col-span-8">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Active Birth Chart
                </span>
                <span className="font-mono text-xs text-foreground/60">
                  Born {new Date(kundli.dateOfBirth).toLocaleDateString()} · {kundli.placeOfBirth}
                </span>
              </div>

              <h2 className="font-serif text-2xl font-semibold text-foreground sm:text-3xl">
                {kundli.name}&rsquo;s Daily Coffee Transit
              </h2>

              <p className="text-sm leading-relaxed text-foreground/80">
                Open today&rsquo;s personalized Vedic panchang, planetary hora windows, and annual chart lenses tailored to this natal horoscope.
              </p>

              {/* Action Buttons */}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <FeatureEntry feature="daily_brew">
                  <Link
                    href={`/dashboard/kundlis/${kundli.id}/daily-brew`}
                    className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90"
                  >
                    View Full Daily Brew →
                  </Link>
                </FeatureEntry>
                <FeatureEntry feature="yearly_report">
                  <Link
                    href={`/dashboard/kundlis/${kundli.id}/yearly-report`}
                    className="rounded-lg border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm font-medium text-foreground transition-all hover:bg-primary/20"
                  >
                    Yearly Report
                  </Link>
                </FeatureEntry>
                <Link
                  href="/dashboard/chart"
                  className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground/85 transition-all hover:bg-surface-muted hover:text-foreground"
                >
                  Inspect Birth Chart
                </Link>
              </div>
            </div>

            <div className="flex items-center justify-center p-2 md:col-span-4">
              <CoffeeCupArt size="md" />
            </div>
          </div>
        </GlassCard>
      ) : (
        <GlassCard glow className="p-8 text-center sm:p-12">
          <div className="mx-auto flex max-w-md flex-col items-center gap-4">
            <CoffeeCupArt size="sm" />
            <h2 className="font-serif text-2xl font-semibold text-foreground sm:text-3xl">
              Brew Your First Cosmic Chart
            </h2>
            <p className="text-sm leading-relaxed text-foreground/75">
              You haven&rsquo;t generated a birth chart yet. Enter your birth date, time, and location to discover your Vedic planetary placements and receive daily roast predictions.
            </p>
            <Link
              href="/dashboard/kundlis/new"
              className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:bg-primary/90"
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
        <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-foreground/60">
          Cosmic Café Launchpad
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/dashboard/chart"
            className="group rounded-2xl border border-border/75 bg-surface/75 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-surface"
          >
            <span className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-surface-muted text-lg">
              🪐
            </span>
            <h4 className="font-serif text-base font-semibold text-foreground transition-colors group-hover:text-primary">
              Birth Chart (Kundli)
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-foreground/70">
              Explore your 12 Bhavas, planetary degrees, and Vimshottari Mahadasha timeline.
            </p>
            <span className="mt-3 inline-flex items-center text-xs font-semibold text-primary">
              Open Chart →
            </span>
          </Link>

          <FeatureEntry feature="coffee_reader">
            <Link
              href={kundli ? `/dashboard/kundlis/${kundli.id}/coffee-reader` : "/dashboard/kundlis"}
              className="group rounded-2xl border border-border/75 bg-surface/75 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-accent/50 hover:bg-surface"
            >
              <span className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-surface-muted text-lg">
                ☕
              </span>
              <h4 className="font-serif text-base font-semibold text-foreground transition-colors group-hover:text-accent">
                Coffee Reader AI
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-foreground/70">
                Photograph your finished coffee cup grounds to reveal prophetic tasseography symbols.
              </p>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-accent">
                Upload Grounds →
              </span>
            </Link>
          </FeatureEntry>

          <FeatureEntry feature="dream_oracle">
            <Link
              href="/dashboard/dream"
              className="group rounded-2xl border border-border/75 bg-surface/75 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-surface"
            >
              <span className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-surface-muted text-lg">
                🌙
              </span>
              <h4 className="font-serif text-base font-semibold text-foreground transition-colors group-hover:text-primary">
                Dream Oracle
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-foreground/70">
                Record nighttime dreams to decipher their cosmic message and Nakshatra correlation.
              </p>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-primary">
                Consult Oracle →
              </span>
            </Link>
          </FeatureEntry>

          <FeatureEntry feature="synastry">
            <Link
              href={kundli ? `/dashboard/kundlis/${kundli.id}/synastry` : "/dashboard/kundlis"}
              className="group rounded-2xl border border-border/75 bg-surface/75 p-5 shadow-sm backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-accent/50 hover:bg-surface"
            >
              <span className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-surface-muted text-lg">
                ✨
              </span>
              <h4 className="font-serif text-base font-semibold text-foreground transition-colors group-hover:text-accent">
                Dual Blend Synastry
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-foreground/70">
                Compare your astrological profile with a partner to measure harmonic compatibility.
              </p>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-accent">
                Compare Charts →
              </span>
            </Link>
          </FeatureEntry>
        </div>
      </div>

      {/* Today's Planetary Radar & personalised cosmic alerts */}
      <CosmicSky kundliId={kundli?.id ?? null} kundliName={kundli?.name ?? null} />
    </div>
  );
}
