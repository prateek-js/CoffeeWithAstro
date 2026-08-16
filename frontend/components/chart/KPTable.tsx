import type { KPCusp } from "@/types/chart";

/**
 * Krishnamurti Paddhati (KP) cusp sublord table: one row per house cusp
 * (1-12), with its star lord, sub-lord, and sub-sub-lord columns.
 */
export interface KPTableProps {
  cusps: KPCusp[];
}

export function KPTable({ cusps }: KPTableProps) {
  return (
    <table className="w-full text-left text-sm" data-testid="kp-table">
      <thead>
        <tr className="border-b border-current/20">
          <th className="py-1 pr-2 font-medium">Cusp</th>
          <th className="py-1 pr-2 font-medium">Star Lord</th>
          <th className="py-1 pr-2 font-medium">Sub Lord</th>
          <th className="py-1 pr-2 font-medium">Sub-Sub Lord</th>
        </tr>
      </thead>
      <tbody>
        {cusps.map((cusp) => (
          <tr
            key={cusp.cusp_number}
            className="border-b border-current/10"
            data-testid={`kp-cusp-row-${cusp.cusp_number}`}
          >
            <td className="py-1 pr-2">{cusp.cusp_number}</td>
            <td className="py-1 pr-2">{cusp.star_lord}</td>
            <td className="py-1 pr-2">{cusp.sub_lord}</td>
            <td className="py-1 pr-2">{cusp.sub_sub_lord}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
