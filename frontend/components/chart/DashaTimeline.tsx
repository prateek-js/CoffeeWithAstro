import { Fragment } from "react";

import { Card } from "@/components/ui/Card";
import type { DashaTree } from "@/types/chart";

/**
 * Vimshottari Dasha timeline: one row per Mahadasha (top-level `dashas`
 * entry), with its Antardashas listed as indented sub-rows immediately
 * below. Deeper levels (Pratyantar/Sukshma/Prana) are computed by the
 * backend but not surfaced here — the plan's acceptance criteria only call
 * for "Mahadasha + Antardasha rows."
 */
export interface DashaTimelineProps {
  dashas: DashaTree;
}

export function DashaTimeline({ dashas }: DashaTimelineProps) {
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-left text-sm" data-testid="dasha-timeline">
        <thead>
          <tr className="border-b border-border">
            <th className="px-4 py-2 font-medium">Lord</th>
            <th className="px-4 py-2 font-medium">Start</th>
            <th className="px-4 py-2 font-medium">End</th>
          </tr>
        </thead>
        <tbody>
          {dashas.dashas.map((mahadasha) => (
            <Fragment key={`maha-${mahadasha.lord}-${mahadasha.start_date}`}>
              <tr
                className="border-b border-border/60 font-semibold"
                data-testid={`mahadasha-row-${mahadasha.lord}`}
              >
                <td className="px-4 py-2">{mahadasha.lord}</td>
                <td className="px-4 py-2">{mahadasha.start_date}</td>
                <td className="px-4 py-2">{mahadasha.end_date}</td>
              </tr>
              {mahadasha.antardashas?.map((antardasha) => (
                <tr
                  key={`antar-${mahadasha.lord}-${antardasha.lord}-${antardasha.start_date}`}
                  className="border-b border-border/60"
                  data-testid={`antardasha-row-${mahadasha.lord}-${antardasha.lord}`}
                >
                  <td className="px-4 py-2 pl-8">{antardasha.lord}</td>
                  <td className="px-4 py-2">{antardasha.start_date}</td>
                  <td className="px-4 py-2">{antardasha.end_date}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
