"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/Button";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { NorthIndianChart } from "@/components/chart/NorthIndianChart";
import { ThreeDExpiryBanner } from "@/components/chart/ThreeDExpiryBanner";
import { ChartExpandModal } from "@/components/chart/ChartExpandModal";
import { decryptChartPayload } from "@/lib/chart-crypto";
import { isPlanetRetrograde } from "@/lib/planet-status";
import {
  transitChartPlanets,
  type ChartData,
  type RawChartData,
} from "@/types/chart";

/**
 * Premium timeline-based transit chart (TASK-035).
 *
 * Dual-gated exactly like the 3D chart: Premium tier gets free access, and
 * free users can buy a time-boxed standalone grant via the
 * `transit_timeline` payment kind (the locked gate mirrors
 * `ThreeDChartViewer`'s two-tier upsell).
 *
 * The timeline itself is a discrete date scrubber over TASK-034's data
 * path — each selected date is fetched as its own transit chart (the
 * backend caches per (kundli, house_system, cache_date), so scrubbed dates
 * accumulate cache hits rather than recomputing), with per-date positions
 * rendered as the transit overlay on the natal North Indian chart. A range
 * of ±15 days around today is precomputed once per access grant, and the
 * scrubber steps through it; stepping back re-reads already-fetched dates
 * from local state, so the interaction is instant after the first pass.
 */

const RANGE_DAYS_EACH_SIDE = 15;

interface AccessStatus {
  loading: boolean;
  hasAccess: boolean;
  expiresAt: string | null;
  priceInRupees: number;
  durationDays: number;
  isPremium: boolean;
  error: string | null;
}

interface TransitTimelineProps {
  kundliId: string;
  /** The natal chart already held by `ChartTabs` — anchor for the overlay. */
  chart: ChartData;
}

function todayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isoDatePlusDays(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d + deltaDays);
  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, "0");
  const nd = String(date.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

// The dates-array builder is deliberately tiny; this alias keeps the
// useState initializer self-documenting without a second formatting path.
function isoDatePlusYesterdaySafe(today: string, deltaDays: number): string {
  return isoDatePlusDays(today, deltaDays);
}

export function TransitTimeline({ kundliId, chart }: TransitTimelineProps) {
  const router = useRouter();

  const [access, setAccess] = useState<AccessStatus>({
    loading: true,
    hasAccess: false,
    expiresAt: null,
    priceInRupees: 299,
    durationDays: 180,
    isPremium: false,
    error: null,
  });

  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  // Date range around today; the selected index is stable (today starts in
  // the middle) even as the today anchor moves at midnight.
  const [dates] = useState<string[]>(() => {
    const today = todayIsoDate();
    return Array.from({ length: RANGE_DAYS_EACH_SIDE * 2 + 1 }, (_, i) =>
      isoDatePlusYesterdaySafe(today, i - RANGE_DAYS_EACH_SIDE),
    );
  });
  const todayIndex = useMemo(() => {
    const today = todayIsoDate();
    const idx = dates.indexOf(today);
    return idx >= 0 ? idx : RANGE_DAYS_EACH_SIDE;
  }, [dates]);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [dateCharts, setDateCharts] = useState<Map<string, ChartData>>(new Map());
  const [timelineError, setTimelineError] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  // Fetch access verification — clone of ThreeDChartViewer's access check
  // against the transit-timeline proxy.
  useEffect(() => {
    let cancelled = false;

    async function checkAccess() {
      try {
        const res = await fetch(`/api/transit-timeline/access/${kundliId}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          if (!cancelled) {
            setAccess((prev) => ({
              ...prev,
              loading: false,
              error: errData?.error ?? "Failed to verify transit timeline access.",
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
            priceInRupees: data.priceInRupees ?? 299,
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
            error: "Network error checking transit timeline access.",
          }));
        }
      }
    }

    void checkAccess();

    return () => {
      cancelled = true;
    };
  }, [kundliId]);

  // Handle purchase: POST the purchase proxy (fixed kind=transit_timeline)
  // then hand off to the generic checkout page's polling flow.
  async function handlePurchase() {
    if (purchasing) return;
    setPurchasing(true);
    setPurchaseError(null);

    try {
      const res = await fetch(`/api/transit-timeline/purchase/${kundliId}`, {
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

  // Lazily fetch the selected date's transit chart via the existing
  // /api/chart/[id] proxy (transit_date param → backend POST /chart).

  const selectedDate = dates[selectedIndex ?? todayIndex];
  const selectedChartData = dateCharts.get(selectedDate) ?? null;
  const natalPlanets = chart.planets;
  const transitOverlay = selectedChartData
    ? transitChartPlanets(selectedChartData)
    : null;

  // Fetch the selected date when it has no cached chart yet. Keeps a
  // cancelled flag per effect run so rapid scrubbing can't stack stale
  // setState calls after unmount.
  useEffect(() => {
    if (!access.hasAccess) return;
    if (dateCharts.has(selectedDate)) return;

    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(
          `/api/chart/${kundliId}?house_system=P&transit_date=${selectedDate}`,
        );
        if (!response.ok) {
          if (!cancelled) {
            setTimelineError("Failed to load transit positions for that date.");
          }
          return;
        }
        const buf = await response.arrayBuffer();
        const raw = await decryptChartPayload<RawChartData>(buf, kundliId);
        const { toChartData } = await import("@/types/chart");
        const decoded = toChartData(raw);
        if (!cancelled) {
          setDateCharts((prev) => new Map(prev).set(selectedDate, decoded));
          setTimelineError(null);
        }
      } catch {
        if (!cancelled) {
          setTimelineError("Failed to load transit positions for that date.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [access.hasAccess, selectedDate, dateCharts, kundliId]);

  // Loading state
  if (access.loading) {
    return (
      <GlassCard className="p-12 my-4 flex items-center justify-center">
        <CosmicBrewLoader
          title="Verifying Transit Timeline Access..."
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

  // Locked Gate / Upsell Screen — two-tier pattern from the 3D chart gate
  if (!access.hasAccess) {
    return (
      <div className="flex flex-col gap-6" data-testid="transit-timeline-locked-gate">
        <GlassCard className="relative overflow-hidden p-8 sm:p-12 text-center bg-surface/30 backdrop-blur-2xl border-primary/20">
          <div className="relative z-10 max-w-xl mx-auto flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center mb-6">
              <span className="text-2xl" aria-hidden="true">
                🔒
              </span>
            </div>

            <span className="text-xs uppercase tracking-widest text-primary font-bold mb-2">
              Premium Transit Timeline
            </span>
            <h2 className="text-3xl sm:text-4xl font-serif font-semibold text-foreground mb-4">
              Travel Through Time
            </h2>
            <p className="text-sm sm:text-base text-foreground/75 leading-relaxed mb-8">
              Scrub across a ±{RANGE_DAYS_EACH_SIDE}-day window around today and watch
              the planets move through your natal houses — day by day, or jump
              straight to any date.
            </p>

            {purchaseError && (
              <div className="w-full mb-6 p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-sm">
                {purchaseError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4 w-full text-left">
              {/* Option 1: Pay-Per-Timeline Unlock */}
              <div className="flex flex-col justify-between p-6 rounded-xl border border-primary/30 bg-surface/50 backdrop-blur-md shadow-md">
                <div>
                  <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary mb-2">
                    Pay-Per-Timeline
                  </span>
                  <h3 className="font-serif text-lg font-medium text-foreground">
                    Unlock This Chart
                  </h3>
                  <p className="text-xs text-foreground/60 mt-1">
                    Timeline access for this specific Kundli.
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
                  data-testid="transit-timeline-unlock-button"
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
                    Unlimited timelines for all profiles, unlimited AI questions, and synastry reports.
                  </p>
                  <div className="mt-4 mb-4">
                    <span className="text-2xl font-bold text-accent">Unlimited</span>
                    <span className="text-xs text-foreground/60 ml-1">
                      Lifetime / Subscription
                    </span>
                  </div>
                </div>

                <Link
                  href="/pricing"
                  data-testid="transit-timeline-premium-upsell-link"
                  className="w-full text-center py-2.5 px-4 rounded-lg bg-accent text-accent-foreground font-medium text-sm hover:opacity-95 transition-all"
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

  // Unlocked State: date scrubber + transit overlay chart
  return (
    <div className="flex flex-col gap-6" data-testid="transit-timeline-viewer">
      {/* Expiry Warning Banner — reused from the 3D chart (TASK-018 pattern) */}
      <ThreeDExpiryBanner
        expiresAt={access.expiresAt}
        isPremium={access.isPremium}
        priceInRupees={access.priceInRupees}
        durationDays={access.durationDays}
        onRenew={handlePurchase}
        renewing={purchasing}
      />

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] items-start">
        <GlassCard className="flex flex-col items-center justify-center p-6 md:p-8 bg-background/40 min-h-[580px] lg:min-h-[620px] max-h-[620px] relative group">
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-xl border border-border/80 bg-surface/90 px-3 py-1.5 text-xs font-semibold text-foreground/80 backdrop-blur-md transition-all hover:bg-surface hover:text-foreground hover:border-primary/60 shadow-sm"
            title="Expand Chart (Fullscreen)"
            aria-label="Expand Timeline Chart"
            data-testid="expand-timeline-chart-button"
          >
            <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
            </svg>
            <span>Expand</span>
          </button>

          <div className="w-full max-w-[540px] aspect-square flex items-center justify-center">
            {selectedChartData ? (
              <NorthIndianChart
                planets={natalPlanets}
                transitPlanets={transitOverlay ?? undefined}
              />
            ) : (
              <div className="h-full w-full flex items-center justify-center">
                <CosmicBrewLoader
                  title="Computing Transits..."
                  subtitle={selectedDate}
                />
              </div>
            )}
          </div>
        </GlassCard>

        <GlassCard className="flex flex-col gap-4 p-6 bg-surface/40 min-h-[580px] lg:min-h-[620px] max-h-[620px] overflow-y-auto">
          <div>
            <p className="text-xs uppercase tracking-widest text-primary font-bold">
              Gochara Timeline
            </p>
            <h3 className="text-2xl font-serif font-medium mt-1">{selectedDate}</h3>
            <p className="text-sm text-foreground/70 mt-2 leading-relaxed">
              Transit positions for the selected date against your natal
              houses. Dashed accent rings mark transits.
            </p>
          </div>

          {/* Date scrubber */}
          <div className="flex items-center gap-2" data-testid="transit-timeline-scrubber">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIndex(Math.max(0, (selectedIndex ?? todayIndex) - 1))}
              disabled={(selectedIndex ?? todayIndex) === 0}
              data-testid="transit-timeline-prev"
              aria-label="Previous day"
            >
              ← Prev
            </Button>
            <input
              type="range"
              min={0}
              max={dates.length - 1}
              value={selectedIndex ?? todayIndex}
              onChange={(event) => setSelectedIndex(Number(event.target.value))}
              className="flex-1 accent-[var(--accent)]"
              data-testid="transit-timeline-range"
              aria-label="Timeline date"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setSelectedIndex(Math.min(dates.length - 1, (selectedIndex ?? todayIndex) + 1))
              }
              disabled={(selectedIndex ?? todayIndex) === dates.length - 1}
              data-testid="transit-timeline-next"
              aria-label="Next day"
            >
              Next →
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSelectedIndex(todayIndex)}
            disabled={(selectedIndex ?? todayIndex) === todayIndex}
            data-testid="transit-timeline-today"
            className="self-start"
          >
            Jump to Today
          </Button>

          {timelineError && (
            <p className="text-sm text-danger" data-testid="transit-timeline-error">
              {timelineError}
            </p>
          )}

          <div className="text-sm border-t border-border/50 pt-4">
            <p className="text-xs uppercase tracking-wider text-foreground/50 mb-3">
              Transit Positions
            </p>
            {transitOverlay && transitOverlay.length > 0 ? (
              <div className="flex flex-col gap-3">
                {transitOverlay.map((p) => (
                  <div
                    key={p.name}
                    className="flex justify-between items-center bg-surface/30 p-3 rounded-lg border border-border/30"
                    data-testid={`transit-planet-${p.name}`}
                  >
                    <div className="flex flex-col">
                      <span className="font-serif font-medium text-base text-accent">
                        {p.name}
                        {isPlanetRetrograde(p) && (
                          <span className="ml-1 text-[10px] uppercase tracking-wider text-foreground/60">
                            Retrograde
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-foreground/60">
                        House {p.house_number} · {p.sign_name} ({p.degree_in_sign.toFixed(2)}°)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-foreground/40 italic text-sm">
                {selectedChartData
                  ? "Transit positions unavailable."
                  : "Scrub the timeline or wait for the selected date to load."}
              </p>
            )}
          </div>
        </GlassCard>
      </div>

      <ChartExpandModal
        isOpen={isExpanded}
        onClose={() => setIsExpanded(false)}
        title="Gochara Timeline Transit Chart"
        subtitle={`Simulated for ${selectedDate} • Dashed rings mark transit placements against your natal houses`}
      >
        {selectedChartData ? (
          <NorthIndianChart
            planets={natalPlanets}
            transitPlanets={transitOverlay ?? undefined}
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center">
            <CosmicBrewLoader title="Computing Transits..." subtitle={selectedDate} />
          </div>
        )}
      </ChartExpandModal>
    </div>
  );
}
