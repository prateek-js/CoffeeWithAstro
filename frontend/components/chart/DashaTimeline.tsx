import { Fragment } from "react";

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
    <table className="w-full text-left text-sm" data-testid="dasha-timeline">
      <thead>
        <tr className="border-b border-current/20">
          <th className="py-1 pr-2 font-medium">Lord</th>
          <th className="py-1 pr-2 font-medium">Start</th>
          <th className="py-1 pr-2 font-medium">End</th>
        </tr>
      </thead>
      <tbody>
        {dashas.dashas.map((mahadasha) => (
          <Fragment key={`maha-${mahadasha.lord}-${mahadasha.start_date}`}>
            <tr
              className="border-b border-current/10 font-semibold"
              data-testid={`mahadasha-row-${mahadasha.lord}`}
            >
              <td className="py-1 pr-2">{mahadasha.lord}</td>
              <td className="py-1 pr-2">{mahadasha.start_date}</td>
              <td className="py-1 pr-2">{mahadasha.end_date}</td>
            </tr>
            {mahadasha.antardashas?.map((antardasha) => (
              <tr
                key={`antar-${mahadasha.lord}-${antardasha.lord}-${antardasha.start_date}`}
                className="border-b border-current/10"
                data-testid={`antardasha-row-${mahadasha.lord}-${antardasha.lord}`}
              >
                <td className="py-1 pr-2 pl-4">{antardasha.lord}</td>
                <td className="py-1 pr-2">{antardasha.start_date}</td>
                <td className="py-1 pr-2">{antardasha.end_date}</td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
