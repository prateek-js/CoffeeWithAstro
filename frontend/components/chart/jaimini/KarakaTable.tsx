import { jaiminiBodyLabel, karakaBadgeClass } from "@/lib/jaimini";
import type { JaiminiData } from "@/types/chart";

export interface KarakaTableProps {
  jaimini: JaiminiData;
}

export function KarakaTable({ jaimini }: KarakaTableProps) {
  return (
    <div className="flex flex-col gap-4" data-testid="karaka-table">
      <div>
        <h3 className="font-serif text-xl font-medium">Chara Karakas</h3>
        <p className="mt-1 text-sm text-foreground/60">
          Seven movable significators, ranked by degree within the sign (highest first). Aspects are
          Jaimini rashi drishti: sign-based, counted from the karaka&apos;s own sign.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border/60">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-surface-muted/60 text-xs uppercase tracking-wider text-foreground/60">
            <tr>
              <th className="px-4 py-3 font-semibold">Karaka</th>
              <th className="px-4 py-3 font-semibold">Planet</th>
              <th className="px-4 py-3 font-semibold">Placement</th>
              <th className="px-4 py-3 font-semibold">Signifies</th>
              <th className="px-4 py-3 font-semibold">Aspects (rashi drishti)</th>
            </tr>
          </thead>
          <tbody>
            {jaimini.karakas.map((karaka) => (
              <tr
                key={karaka.role}
                className="border-t border-border/50 align-top"
                data-testid={`karaka-row-${karaka.abbr}`}
              >
                <td className="px-4 py-3">
                  <div className="flex flex-col gap-1">
                    <span
                      className={`inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${karakaBadgeClass(karaka.role)}`}
                    >
                      {karaka.abbr}
                    </span>
                    <span className="text-xs text-foreground/60">{karaka.role}</span>
                  </div>
                </td>
                <td className="px-4 py-3 font-serif text-base font-medium text-foreground">
                  {karaka.planet}
                </td>
                <td className="px-4 py-3 text-foreground/80">
                  {karaka.sign_name}
                  <span className="ml-1 text-xs text-foreground/50">
                    {karaka.degree_in_sign.toFixed(2)}°
                  </span>
                </td>
                <td className="px-4 py-3 text-foreground/70">{karaka.signifies}</td>
                <td className="px-4 py-3">
                  {karaka.aspects_planets.length === 0 ? (
                    <span className="text-xs italic text-foreground/40">No planets aspected</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {karaka.aspects_planets.map((name) => (
                        <span
                          key={name}
                          className="rounded-md border border-border/50 bg-surface/50 px-2 py-0.5 text-xs text-foreground/80"
                        >
                          {jaiminiBodyLabel(name)}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
