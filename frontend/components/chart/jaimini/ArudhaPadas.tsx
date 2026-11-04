import { useMemo } from "react";

import { arudhaPadasFromChart, type ArudhaException } from "@/lib/arudha";
import type { ChartPlanet, JaiminiData } from "@/types/chart";

export interface ArudhaPadasProps {
  jaimini: JaiminiData;
  planets: ChartPlanet[];
}

const RULE_LABEL: Record<ArudhaException, string> = {
  None: "Direct",
  "Source House Rule": "Fell on the house itself, moved to its 10th",
  "Opposite House Rule": "Fell on its 7th, moved to the 10th from there",
};

/** The twelve arudha padas (A1-A12) of the Jaimini chart; A1 is the Arudha Lagna, A12 the Upapada. */
export function ArudhaPadas({ jaimini, planets }: ArudhaPadasProps) {
  const result = useMemo(() => {
    try {
      return arudhaPadasFromChart(jaimini.lagna_sign_index, planets);
    } catch {
      return null;
    }
  }, [jaimini.lagna_sign_index, planets]);

  if (!result) {
    return (
      <p className="text-sm text-foreground/70" data-testid="arudha-unavailable">
        The arudha padas could not be worked out for this chart.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="arudha-padas">
      <div>
        <h3 className="font-serif text-xl font-medium">Arudha Padas</h3>
        <p className="mt-1 text-sm text-foreground/60">
          For each house, count to its lord and the same distance again. A pada never rests in its own
          house or the 7th from it: it moves to the 10th from there. A1 is the Arudha Lagna (how the
          world sees you); A12 is the Upapada (marriage). Houses are whole-sign from the Lagna.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/60">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-surface-muted/60 text-xs uppercase tracking-wider text-foreground/60">
            <tr>
              <th className="px-4 py-3 font-semibold">Pada</th>
              <th className="px-4 py-3 font-semibold">House lord</th>
              <th className="px-4 py-3 font-semibold">Lord in</th>
              <th className="px-4 py-3 font-semibold">Pada falls in</th>
              <th className="px-4 py-3 font-semibold">How</th>
            </tr>
          </thead>
          <tbody>
            {result.padas.map((pada) => (
              <tr
                key={pada.sourceHouse}
                className="border-t border-border/50 align-top"
                data-testid={`arudha-row-A${pada.sourceHouse}`}
              >
                <td className="px-4 py-3">
                  <span
                    className={`font-serif text-base font-medium ${
                      pada.sourceHouse === 1 || pada.sourceHouse === 12
                        ? "text-warning"
                        : "text-foreground"
                    }`}
                  >
                    {pada.padaName}
                  </span>
                  <span className="block text-xs text-foreground/60">{pada.title}</span>
                </td>
                <td className="px-4 py-3 text-foreground/80">
                  {pada.lord}
                  <span className="ml-1 text-xs text-foreground/50">of house {pada.sourceHouse}</span>
                </td>
                <td className="px-4 py-3 text-foreground/80">House {pada.lordIn}</td>
                <td className="px-4 py-3 text-foreground/80" data-testid={`arudha-lands-A${pada.sourceHouse}`}>
                  House {pada.calculatedHouse}
                  <span className="ml-1 text-xs text-foreground/50">{pada.calculatedSign}</span>
                </td>
                <td className="px-4 py-3 text-xs text-foreground/60">{RULE_LABEL[pada.exceptionApplied]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
