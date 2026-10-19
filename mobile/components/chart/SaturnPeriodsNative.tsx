import { Text, View } from "react-native";

import { Badge, type BadgeVariant } from "@/components/ui";
import { withAlpha } from "@/components/ui/color";
import { formatDashaDate } from "@/lib/dasha";
import {
  dhaiyaTitle,
  formatSpan,
  periodState,
  summarizeSaturn,
  todayIso,
  type PeriodState,
} from "@/lib/saturn-periods";
import { fonts, useTheme } from "@/lib/theme";
import type { SaturnPeriods, SaturnPhase } from "@/types/chart";

/**
 * Sade Sati and Dhaiya, native port of
 * `frontend/components/chart/SaturnPeriods.tsx`: today's status, then every
 * Sade Sati cycle (with its phases) and Dhaiya window across the lifetime.
 */
export interface SaturnPeriodsNativeProps {
  periods: SaturnPeriods | null | undefined;
  /** Injectable for tests; defaults to the device's local date. */
  today?: string;
}

const SEVERITY_VARIANT: Record<number, BadgeVariant> = { 3: "danger", 2: "warning", 1: "accent" };
const STATE_LABEL: Record<PeriodState, string> = { past: "Past", current: "Active", upcoming: "Upcoming" };

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function StateBadge({ state }: { state: PeriodState }) {
  return (
    <Badge variant={state === "current" ? "primary" : "neutral"} style={state === "past" ? { opacity: 0.6 } : undefined}>
      {STATE_LABEL[state]}
    </Badge>
  );
}

export function SaturnPeriodsNative({ periods, today = todayIso() }: SaturnPeriodsNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const muted = withAlpha(c.foreground, 0.6);
  const text = { color: c.foreground, fontFamily: fonts.sans } as const;

  if (!periods) {
    return (
      <View
        testID="saturn-unavailable"
        style={{
          padding: 24,
          borderWidth: 1,
          borderStyle: "dashed",
          borderColor: withAlpha(c.border, 0.8),
          borderRadius: theme.radii.md,
        }}
      >
        <Text style={{ ...text, textAlign: "center", fontSize: 13, color: muted }}>
          Sade Sati and Dhaiya need a fresh chart calculation. Reload the chart to see them.
        </Text>
      </View>
    );
  }

  const summary = summarizeSaturn(periods, today);
  const { status, phase, cycle } = summary;

  const heroTitle =
    status === "sade_sati"
      ? "You are in Sade Sati"
      : status === "dhaiya"
        ? phase
          ? dhaiyaTitle(phase)
          : "Shani Dhaiya"
        : "Saturn is not afflicting your Moon";
  const badge: { label: string; variant: BadgeVariant } =
    status === "neutral"
      ? { label: "Clear", variant: "success" }
      : {
          label: status === "sade_sati" ? "Sade Sati" : "Dhaiya",
          variant: SEVERITY_VARIANT[phase?.severity ?? 1] ?? "accent",
        };

  const rowStyle = (state: PeriodState) => ({
    gap: 4,
    padding: 12,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: state === "current" ? withAlpha(c.primary, 0.6) : withAlpha(c.border, 0.6),
    backgroundColor: state === "current" ? withAlpha(c.primary, 0.08) : withAlpha(c.surface, 0.4),
    opacity: state === "past" ? 0.7 : 1,
  });

  const renderPhase = (p: SaturnPhase) => {
    const state = periodState(p.start_date, p.end_date, today);
    return (
      <View key={`${p.phase_key}-${p.start_date}`} style={rowStyle(state)} testID={`saturn-phase-${p.phase_key}-${p.start_date}`}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text style={{ ...text, fontSize: 14, fontWeight: "500", flex: 1 }}>{p.phase}</Text>
          <StateBadge state={state} />
        </View>
        <Text style={{ ...text, fontSize: 12, color: muted }}>
          Saturn in {p.saturn_sign} · {formatDashaDate(p.start_date)} – {formatDashaDate(p.end_date)} ·{" "}
          {formatSpan(dayNumber(p.end_date) - dayNumber(p.start_date))}
        </Text>
      </View>
    );
  };

  return (
    <View testID="saturn-periods" style={{ gap: 20 }}>
      <View
        testID="saturn-hero"
        accessibilityLabel={`saturn-status-${status}`}
        style={{
          gap: 12,
          padding: 16,
          borderRadius: theme.radii.md,
          borderWidth: 1,
          borderColor: withAlpha(c.border, 0.7),
          backgroundColor: withAlpha(c.surface, 0.5),
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <Badge variant={badge.variant}>{badge.label}</Badge>
          <Text style={{ ...text, fontSize: 12, color: muted }}>
            Measured from your natal Moon in {periods.moon_sign}
          </Text>
        </View>

        <Text style={{ ...text, fontFamily: fonts.serif, fontSize: 20, fontWeight: "500" }}>{heroTitle}</Text>

        {phase && status !== "neutral" ? (
          <>
            <Text testID="saturn-phase-label" style={{ ...text, fontSize: 14, color: withAlpha(c.foreground, 0.8) }}>
              {phase.phase}
            </Text>
            <Text style={{ ...text, fontSize: 14, color: withAlpha(c.foreground, 0.7) }}>{phase.narrative}</Text>
            <Text style={{ ...text, fontSize: 12, color: muted }}>
              Saturn in {phase.saturn_sign}: {formatDashaDate(phase.start_date)} – {formatDashaDate(phase.end_date)}
              {summary.daysRemaining !== null ? ` · this stretch ends in ${formatSpan(summary.daysRemaining)}` : ""}
            </Text>

            {status === "sade_sati" && cycle && summary.cycleProgress !== null && (
              <View testID="saturn-cycle-progress" style={{ gap: 6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ ...text, fontSize: 12, color: muted }}>
                    Cycle {cycle.cycle_number}: {formatDashaDate(cycle.start_date)}
                  </Text>
                  <Text style={{ ...text, fontSize: 12, color: muted }}>{formatDashaDate(cycle.end_date)}</Text>
                </View>
                <View style={{ height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: c.surfaceMuted }}>
                  <View style={{ height: 8, borderRadius: 4, width: `${summary.cycleProgress}%`, backgroundColor: c.primary }} />
                </View>
                <Text style={{ ...text, fontSize: 12, color: muted }}>{summary.cycleProgress}% through this Sade Sati</Text>
              </View>
            )}

            {phase.remedy && (
              <View
                testID="saturn-remedy"
                style={{
                  gap: 2,
                  padding: 12,
                  borderRadius: theme.radii.md,
                  borderWidth: 1,
                  borderColor: withAlpha(c.border, 0.6),
                  backgroundColor: withAlpha(c.surfaceMuted, 0.6),
                }}
              >
                <Text style={{ ...text, fontSize: 14, fontWeight: "600" }}>Artisanal coffee remedy</Text>
                <Text style={{ ...text, fontSize: 13, color: withAlpha(c.foreground, 0.7) }}>
                  Brew: {phase.remedy.brew_method}
                </Text>
                <Text style={{ ...text, fontSize: 13, color: withAlpha(c.foreground, 0.7) }}>
                  Beans: {phase.remedy.bean_origin}
                </Text>
                <Text style={{ ...text, fontSize: 13, color: withAlpha(c.foreground, 0.7) }}>
                  Note: {phase.remedy.mineral_note}
                </Text>
              </View>
            )}
          </>
        ) : (
          <Text style={{ ...text, fontSize: 14, color: withAlpha(c.foreground, 0.7) }}>
            Saturn is not in the 12th, 1st, 2nd, 4th or 8th sign from your Moon right now, so neither Sade Sati
            nor Dhaiya is running.
          </Text>
        )}

        {summary.next && (
          <Text testID="saturn-next" style={{ ...text, fontSize: 12, color: muted }}>
            Next: {summary.next.label} begins {formatDashaDate(summary.next.start)}
          </Text>
        )}
      </View>

      <View style={{ gap: 12 }}>
        <Text style={{ ...text, fontFamily: fonts.serif, fontSize: 16, fontWeight: "500" }}>
          Sade Sati cycles (7½ years each)
        </Text>
        {periods.sade_sati.length === 0 ? (
          <Text style={{ ...text, fontSize: 13, color: muted }}>No Sade Sati within the first 100 years.</Text>
        ) : (
          periods.sade_sati.map((cy) => (
            <View
              key={cy.cycle_number}
              testID={`saturn-cycle-${cy.cycle_number}`}
              style={{
                gap: 8,
                padding: 12,
                borderRadius: theme.radii.md,
                borderWidth: 1,
                borderColor: withAlpha(c.border, 0.7),
                backgroundColor: withAlpha(c.surface, 0.4),
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <Text style={{ ...text, fontSize: 14, fontWeight: "500", flex: 1 }}>
                  Cycle {cy.cycle_number} · {formatDashaDate(cy.start_date)} – {formatDashaDate(cy.end_date)}
                </Text>
                <StateBadge state={periodState(cy.start_date, cy.end_date, today)} />
              </View>
              {cy.phases.map(renderPhase)}
            </View>
          ))
        )}
      </View>

      <View style={{ gap: 12 }}>
        <Text style={{ ...text, fontFamily: fonts.serif, fontSize: 16, fontWeight: "500" }}>
          Shani Dhaiya windows (2½ years each)
        </Text>
        {periods.dhaiya.length === 0 ? (
          <Text style={{ ...text, fontSize: 13, color: muted }}>No Dhaiya within the first 100 years.</Text>
        ) : (
          periods.dhaiya.map((d) => {
            const state = periodState(d.start_date, d.end_date, today);
            return (
              <View key={`${d.phase_key}-${d.start_date}`} style={rowStyle(state)} testID={`saturn-dhaiya-${d.start_date}`}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text style={{ ...text, fontSize: 14, fontWeight: "500", flex: 1 }}>{dhaiyaTitle(d)}</Text>
                  <StateBadge state={state} />
                </View>
                <Text style={{ ...text, fontSize: 12, color: muted }}>
                  Saturn in {d.saturn_sign} · {formatDashaDate(d.start_date)} – {formatDashaDate(d.end_date)}
                </Text>
                {d.segments.length > 1 && (
                  <Text style={{ ...text, fontSize: 12, color: withAlpha(c.foreground, 0.5) }}>
                    Saturn briefly leaves and re-enters while retrograde (
                    {d.segments.map(([s, e]) => `${formatDashaDate(s)} – ${formatDashaDate(e)}`).join("; ")}).
                  </Text>
                )}
              </View>
            );
          })
        )}
      </View>

      <Text style={{ ...text, fontSize: 12, color: withAlpha(c.foreground, 0.5) }}>
        Computed with the Lahiri sidereal zodiac from Saturn's position at 00:00 UT each day. Where Saturn turns
        retrograde across a sign boundary, the phase repeats and is listed as its own row.
      </Text>
    </View>
  );
}
