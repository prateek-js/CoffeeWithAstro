import { Card } from "@/components/ui/Card";

/**
 * The "Dual Blend" coffee synthesis for the Synastry page (TASK-006):
 * partner A's solar bean profile blended with partner B's lunar roast
 * style into one unified recipe. Rendered alongside GunaBreakdown when
 * the backend includes `dual_blend` (absent only if partner A's chart
 * lacks a Sun position, in which case the card is hidden entirely).
 */

export interface DualBlendData {
  bean_archetype: string;
  bean_flavor_notes: string[];
  roast_style: string;
  combined_note: string;
}

export interface DualBlendProps {
  blend: DualBlendData;
  nameA?: string;
  nameB?: string;
}

export function DualBlend({ blend, nameA, nameB }: DualBlendProps) {
  return (
    <Card>
      <div className="flex flex-col gap-4" data-testid="dual-blend">
        <div className="flex items-baseline justify-between">
          <h3 className="text-lg font-semibold">Dual Blend</h3>
          <p className="text-xs uppercase tracking-wide text-foreground/50">
            your blend
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div
            className="rounded-lg border border-border bg-surface-muted/40 p-3"
            data-testid="dual-blend-bean"
          >
            <p className="text-xs uppercase tracking-wide text-foreground/50">
              {nameA ? `${nameA} · Sun bean` : "Sun bean"}
            </p>
            <p className="mt-1 text-sm font-medium">{blend.bean_archetype}</p>
            <p className="mt-1 text-xs text-foreground/60">
              {blend.bean_flavor_notes.join(" · ")}
            </p>
          </div>

          <div
            className="rounded-lg border border-border bg-surface-muted/40 p-3"
            data-testid="dual-blend-roast"
          >
            <p className="text-xs uppercase tracking-wide text-foreground/50">
              {nameB ? `${nameB} · Moon roast` : "Moon roast"}
            </p>
            <p className="mt-1 text-sm font-medium">{blend.roast_style}</p>
          </div>
        </div>

        <p className="text-sm text-foreground/70" data-testid="dual-blend-note">
          {blend.combined_note}
        </p>
      </div>
    </Card>
  );
}
