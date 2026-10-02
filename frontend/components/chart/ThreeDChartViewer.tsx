"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/Button";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { ThreeDExpiryBanner } from "@/components/chart/ThreeDExpiryBanner";
import { PLANET_STYLING } from "@/lib/celestial-coordinates";
import { isPlanetRetrograde } from "@/lib/planet-status";
import type { ChartData, ChartPlanet } from "@/types/chart";

// Dynamically import the WebGL Canvas scene to prevent SSR issues in Next.js App Router
const CelestialAstrolabeScene = dynamic(
  () => import("@/components/chart/CelestialAstrolabeScene"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex flex-col items-center justify-center bg-background/50 backdrop-blur-sm p-12">
        <CosmicBrewLoader
          title="Aligning Celestial Sphere..."
          subtitle="Initializing 3D orbital planes & coordinate geometry"
        />
      </div>
    ),
  },
);

export interface ThreeDChartViewerProps {
  chart: ChartData;
  kundliId: string;
}

interface AccessStatus {
  loading: boolean;
  hasAccess: boolean;
  expiresAt: string | null;
  priceInRupees: number;
  durationDays: number;
  isPremium: boolean;
  error: string | null;
}

export function ThreeDChartViewer({ chart, kundliId }: ThreeDChartViewerProps) {
  const router = useRouter();

  const [access, setAccess] = useState<AccessStatus>({
    loading: true,
    hasAccess: false,
    expiresAt: null,
    priceInRupees: 499,
    durationDays: 180,
    isPremium: false,
    error: null,
  });

  const [selectedPlanet, setSelectedPlanet] = useState<ChartPlanet | null>(null);
  const [showHouseRays, setShowHouseRays] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  // Fetch access verification from TASK-014 route
  useEffect(() => {
    let cancelled = false;

    async function checkAccess() {
      try {
        const res = await fetch(`/api/three-d-chart/access/${kundliId}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          if (!cancelled) {
            setAccess((prev) => ({
              ...prev,
              loading: false,
              error: errData?.error ?? "Failed to verify 3D chart access.",
            }));
          }
          return;
        }

        const data = await res.json();
        if (!cancelled) {
          setAccess({
            loading: false,
            hasAccess: Boolean(data.hasAccess),
            expiresAt: data.expiresAt ?? null,
            priceInRupees: data.priceInRupees ?? 499,
            durationDays: data.durationDays ?? 180,
            isPremium: Boolean(data.isPremium),
            error: null,
          });
        }
      } catch {
        if (!cancelled) {
          setAccess((prev) => ({
            ...prev,
            loading: false,
            error: "Network error checking 3D chart access.",
          }));
        }
      }
    }

    void checkAccess();

    return () => {
      cancelled = true;
    };
  }, [kundliId]);

  // Handle Pay-Per-Chart purchase flow (TASK-014 purchase proxy -> checkout)
  async function handlePurchase() {
    setPurchasing(true);
    setPurchaseError(null);

    try {
      const res = await fetch(`/api/three-d-chart/purchase/${kundliId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setPurchaseError(errData?.error ?? "Unable to initiate payment. Please try again.");
        setPurchasing(false);
        return;
      }

      const data = await res.json();
      const redirectUrl = data.redirect_url ?? `/checkout/${data.id}`;
      router.push(redirectUrl);
    } catch {
      setPurchaseError("Network error initiating payment. Please try again.");
      setPurchasing(false);
    }
  }

  // Loading state
  if (access.loading) {
    return (
      <GlassCard className="p-12 my-4 flex items-center justify-center">
        <CosmicBrewLoader
          title="Verifying Celestial Astrolabe Access..."
          subtitle="Querying licensing database and ephemeris coordinates"
        />
      </GlassCard>
    );
  }

  // Error state
  if (access.error) {
    return (
      <GlassCard className="border-danger/20 bg-danger/5 p-6 text-center">
        <p className="text-danger font-medium">{access.error}</p>
        <button
          type="button"
          onClick={() => {
            setAccess((prev) => ({ ...prev, loading: true, error: null }));
          }}
          className="mt-4 text-xs font-semibold uppercase tracking-wider text-primary hover:underline"
        >
          Retry Access Check
        </button>
      </GlassCard>
    );
  }

  // Locked Gate / Upsell Screen (TASK-016)
  if (!access.hasAccess) {
    return (
      <div className="flex flex-col gap-6" data-testid="three-d-locked-gate">
        <GlassCard className="relative overflow-hidden p-8 sm:p-12 text-center bg-surface/30 backdrop-blur-2xl border-primary/20 shadow-[0_0_50px_rgba(245,158,11,0.08)]">
          {/* Decorative spinning celestial rings background */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-10 overflow-hidden">
            <div className="w-[500px] h-[500px] rounded-full border border-dashed border-primary animate-spin-slow" />
            <div className="absolute w-[360px] h-[360px] rounded-full border border-primary/60 animate-spin-slow [animation-direction:reverse]" />
            <div className="absolute w-[220px] h-[220px] rounded-full border border-dashed border-accent" />
          </div>

          <div className="relative z-10 max-w-xl mx-auto flex flex-col items-center">
            {/* Lock Icon */}
            <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center mb-6 shadow-[0_0_25px_rgba(245,158,11,0.2)]">
              <span className="text-2xl" aria-hidden="true">
                🔒
              </span>
            </div>

            <span className="text-xs uppercase tracking-widest text-primary font-bold mb-2">
              Exclusive 3D Celestial Astrolabe
            </span>
            <h2 className="text-3xl sm:text-4xl font-serif font-semibold text-foreground mb-4">
              Explore Your Birth Chart in 3D
            </h2>
            <p className="text-sm sm:text-base text-foreground/75 leading-relaxed mb-8">
              Step into an immersive spatial view of the heavens at the moment of your birth.
              Orbit the 12 zodiac constellations, observe planetary degrees on inclined celestial planes,
              and trace glowing Vedic house rays from your birth coordinate.
            </p>

            {purchaseError && (
              <div className="w-full mb-6 p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-sm">
                {purchaseError}
              </div>
            )}

            {/* Two Distinct Purchase Options */}
            <div className="grid sm:grid-cols-2 gap-4 w-full text-left">
              {/* Option 1: Pay-Per-Chart Unlock */}
              <div className="flex flex-col justify-between p-6 rounded-xl border border-primary/30 bg-surface/50 backdrop-blur-md shadow-md">
                <div>
                  <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary mb-2">
                    Pay-Per-Chart
                  </span>
                  <h3 className="font-serif text-lg font-medium text-foreground">
                    Unlock This Chart
                  </h3>
                  <p className="text-xs text-foreground/60 mt-1">
                    Full interactive 3D access for this specific Kundli.
                  </p>
                  <div className="mt-4 mb-4">
                    <span className="text-2xl font-bold text-foreground">
                      ₹{access.priceInRupees}
                    </span>
                    <span className="text-xs text-foreground/60 ml-1">
                      / {access.durationDays} days
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  onClick={handlePurchase}
                  disabled={purchasing}
                  data-testid="three-d-unlock-button"
                  className="w-full justify-center"
                >
                  {purchasing ? "Preparing Checkout…" : `Unlock (₹${access.priceInRupees})`}
                </Button>
              </div>

              {/* Option 2: Upgrade to Premium Tier */}
              <div className="flex flex-col justify-between p-6 rounded-xl border border-accent/40 bg-gradient-to-b from-accent/10 to-surface/40 backdrop-blur-md shadow-md">
                <div>
                  <span className="inline-flex rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-semibold text-accent mb-2">
                    Best Value
                  </span>
                  <h3 className="font-serif text-lg font-medium text-foreground">
                    Upgrade to Premium
                  </h3>
                  <p className="text-xs text-foreground/60 mt-1">
                    Unlimited 3D charts for all profiles, unlimited AI questions, and synastry reports.
                  </p>
                  <div className="mt-4 mb-4">
                    <span className="text-2xl font-bold text-accent">
                      Unlimited
                    </span>
                    <span className="text-xs text-foreground/60 ml-1">
                      Lifetime / Subscription
                    </span>
                  </div>
                </div>

                <Link
                  href="/pricing"
                  data-testid="three-d-premium-upsell-link"
                  className="w-full text-center py-2.5 px-4 rounded-lg bg-accent text-accent-foreground font-medium text-sm hover:opacity-95 transition-all shadow-[0_0_20px_rgba(245,158,11,0.2)]"
                >
                  View Premium Plans →
                </Link>
              </div>
            </div>
          </div>
        </GlassCard>
      </div>
    );
  }

  // Unlocked State: Active 3D Scene + Inspector
  return (
    <div className="flex flex-col gap-6" data-testid="three-d-unlocked-viewer">
      {/* Expiry Warning Banner (TASK-018) */}
      <ThreeDExpiryBanner
        expiresAt={access.expiresAt}
        isPremium={access.isPremium}
        priceInRupees={access.priceInRupees}
        durationDays={access.durationDays}
        onRenew={handlePurchase}
        renewing={purchasing}
      />

      {/* Main 3D Canvas + Controls Container */}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px] items-start">
        {/* 3D Viewport Card */}
        <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-background/80 h-[640px] max-h-[640px] shadow-2xl flex flex-col">
          {/* Subtle top glare/highlight inside the card */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent z-20" />
          {/* Faint corner warmth */}
          <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-primary/5 blur-2xl z-10" />

          {/* Floating Canvas Action Controls */}
          <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHouseRays((prev) => !prev)}
              className={`px-3 py-1 text-xs font-semibold rounded-full border backdrop-blur-md transition-all ${
                showHouseRays
                  ? "bg-primary/20 border-primary/40 text-primary"
                  : "bg-surface/60 border-border text-foreground/60 hover:text-foreground"
              }`}
              data-testid="toggle-house-rays"
            >
              {showHouseRays ? "✓ House Rays" : "House Rays"}
            </button>
            <button
              type="button"
              onClick={() => setShowOrbits((prev) => !prev)}
              className={`px-3 py-1 text-xs font-semibold rounded-full border backdrop-blur-md transition-all ${
                showOrbits
                  ? "bg-primary/20 border-primary/40 text-primary"
                  : "bg-surface/60 border-border text-foreground/60 hover:text-foreground"
              }`}
              data-testid="toggle-orbits"
            >
              {showOrbits ? "✓ Orbits" : "Orbits"}
            </button>
          </div>

          <div className="absolute bottom-4 left-4 z-20 pointer-events-none text-[11px] text-foreground/50 backdrop-blur-sm px-2.5 py-1 rounded bg-black/40 border border-white/5">
            Drag to rotate · Scroll to zoom · Click planet to inspect
          </div>

          {/* WebGL Canvas */}
          <div className="relative w-full h-full flex-1 min-h-0">
            <CelestialAstrolabeScene
              chart={chart}
              selectedPlanet={selectedPlanet}
              onSelectPlanet={setSelectedPlanet}
              showHouseRays={showHouseRays}
              showOrbits={showOrbits}
            />
          </div>
        </div>

        {/* Planet Inspector Panel */}
        <GlassCard className="flex flex-col gap-5 bg-surface/40 backdrop-blur-xl border-accent/20 h-[640px] max-h-[640px] overflow-y-auto p-6">
          <div className="flex justify-between items-start border-b border-border/50 pb-3">
            <div>
              <span className="text-[10px] uppercase tracking-widest text-primary font-bold">
                Graha Inspector
              </span>
              <h3 className="text-xl font-serif font-medium mt-0.5">
                {selectedPlanet ? selectedPlanet.name : "Select a Planet"}
              </h3>
              {selectedPlanet && (
                <p className="text-xs text-foreground/60">
                  {PLANET_STYLING[selectedPlanet.name]?.sanskrit ?? "Vedic Graha"}
                </p>
              )}
            </div>
            {selectedPlanet && (
              <button
                type="button"
                onClick={() => setSelectedPlanet(null)}
                className="text-xs text-foreground/50 hover:text-foreground px-2 py-1 rounded bg-surface-muted transition-colors"
                data-testid="deselect-planet"
              >
                Close
              </button>
            )}
          </div>

          {selectedPlanet ? (
            <div className="flex flex-col gap-4 text-sm" data-testid="planet-details-panel">
              <div className="flex items-center justify-between bg-surface/50 p-3 rounded-lg border border-border/40">
                <div className="flex flex-col">
                  <span className="text-xs text-foreground/60 uppercase tracking-wider">Zodiac Sign</span>
                  <span className="font-serif font-semibold text-base text-foreground">
                    {selectedPlanet.sign_name}
                  </span>
                </div>
                <span className="text-sm font-mono text-primary font-bold">
                  {selectedPlanet.degree_in_sign.toFixed(2)}°
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface/30 p-3 rounded-lg border border-border/30">
                  <span className="text-[10px] text-foreground/60 uppercase tracking-wider block mb-0.5">
                    Natal House
                  </span>
                  <span className="font-medium text-base text-foreground">
                    House {selectedPlanet.house_number}
                  </span>
                </div>

                <div className="bg-surface/30 p-3 rounded-lg border border-border/30">
                  <span className="text-[10px] text-foreground/60 uppercase tracking-wider block mb-0.5">
                    Motion
                  </span>
                  <span className="font-medium text-base text-foreground">
                    {isPlanetRetrograde(selectedPlanet) ? (
                      <span className="text-danger font-semibold">Retrograde (R)</span>
                    ) : (
                      "Direct"
                    )}
                  </span>
                </div>
              </div>

              <div className="bg-surface/30 p-3 rounded-lg border border-border/30">
                <span className="text-[10px] text-foreground/60 uppercase tracking-wider block mb-1">
                  Nakshatra & Pada
                </span>
                <p className="font-serif font-medium text-foreground">
                  {selectedPlanet.nakshatra_name}
                </p>
                <p className="text-xs text-foreground/60 mt-0.5">
                  Pada {selectedPlanet.pada} · Speed: {selectedPlanet.speed.toFixed(3)}°/day
                </p>
              </div>

              {selectedPlanet.dignity && selectedPlanet.dignity !== "neutral" && (
                <div className="bg-surface/30 p-3 rounded-lg border border-border/30">
                  <span className="text-[10px] text-foreground/60 uppercase tracking-wider block mb-1">
                    Dignity
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                      selectedPlanet.dignity === "exalted"
                        ? "bg-success/20 text-success border-success/30"
                        : selectedPlanet.dignity === "debilitated"
                          ? "bg-danger/20 text-danger border-danger/30"
                          : selectedPlanet.dignity === "own"
                            ? "bg-accent/20 text-accent border-accent/30"
                            : "bg-primary/20 text-primary border-primary/30"
                    }`}
                  >
                    {selectedPlanet.dignity}
                  </span>
                </div>
              )}

              {selectedPlanet.chara_karaka && (
                <div className="bg-surface/30 p-3 rounded-lg border border-border/30">
                  <span className="text-[10px] text-foreground/60 uppercase tracking-wider block mb-1">
                    Chara Karaka
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                      selectedPlanet.chara_karaka === "Atmakaraka"
                        ? "bg-warning/20 text-warning border-warning/30"
                        : "bg-accent/20 text-accent border-accent/30"
                    }`}
                  >
                    {selectedPlanet.chara_karaka}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center p-8 h-[360px] text-foreground/60">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                <span className="text-xl" aria-hidden="true">
                  ✨
                </span>
              </div>
              <p className="font-medium text-foreground mb-1">Interactive 3D Astrolabe</p>
              <p className="text-xs leading-relaxed max-w-xs">
                Click any shining planet sphere in the 3D celestial sphere to inspect its Vedic placement, Nakshatra, and house cusp alignment.
              </p>
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
export default ThreeDChartViewer;
