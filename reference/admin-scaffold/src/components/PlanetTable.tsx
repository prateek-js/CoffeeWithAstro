import React from 'react';
import { ChartPlanet, ChalitEntry } from '../types/astro';

interface Props {
  planets: ChartPlanet[];
  chalit?: ChalitEntry[];
  houseSystem: string;
}

export const PlanetTable: React.FC<Props> = ({ planets, chalit, houseSystem }) => {
  const chalitMap = new Map(chalit?.map((c) => [c.planet, c.chalit_house]) || []);

  const formatDeg = (deg: number) => {
    const d = Math.floor(deg);
    const m = Math.floor((deg - d) * 60);
    const s = Math.round(((deg - d) * 60 - m) * 60);
    return `${d}° ${m}' ${s}"`;
  };

  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90 shadow-xl backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-950/60">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <span>🪐</span> Planetary Positions & Coordinates
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Lahiri Sidereal Ayanamsha • System: {houseSystem === 'P' ? 'Placidus' : 'Whole Sign'}
          </p>
        </div>
        <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 font-mono">
          {planets.length} Bodies
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-300">
          <thead className="border-b border-slate-800 bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Planet</th>
              <th className="px-4 py-3 font-medium">Sign</th>
              <th className="px-4 py-3 font-medium">Degree in Sign</th>
              <th className="px-4 py-3 font-medium">Nakshatra (Pada)</th>
              <th className="px-4 py-3 font-medium">Natal Bhava</th>
              <th className="px-4 py-3 font-medium">Chalit Bhava</th>
              <th className="px-4 py-3 font-medium">Motion / State</th>
              <th className="px-4 py-3 font-medium">Dignity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {planets.map((p) => {
              const chalitHouse = chalitMap.get(p.name) ?? p.house_number;
              const hasShift = chalitHouse !== p.house_number;

              return (
                <tr
                  key={p.name}
                  className="hover:bg-slate-800/40 transition-colors duration-150"
                >
                  <td className="px-4 py-3 font-medium text-slate-100 flex items-center gap-2">
                    <span className="font-semibold">{p.name}</span>
                    {p.name === 'Ascendant' && (
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-400 border border-sky-500/30">
                        Lagna
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-200">{p.sign_name}</span>
                    <span className="text-slate-500 text-[11px] ml-1">({p.sign_index + 1})</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">
                    {formatDeg(p.degree_in_sign)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-200">{p.nakshatra_name}</span>
                    <span className="ml-1.5 inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                      Pada {p.pada}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-200">
                    House {p.house_number}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`font-semibold ${hasShift ? 'text-amber-400' : 'text-slate-300'}`}>
                      House {chalitHouse}
                    </span>
                    {hasShift && (
                      <span className="ml-1.5 text-[10px] text-amber-400/80 bg-amber-950/40 px-1 py-0.5 rounded border border-amber-800/40">
                        shifted
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {p.retrograde ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-400 border border-amber-500/20">
                        <span>Ⓡ</span> Retrograde
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px]">Direct ({p.speed > 0 ? `+${p.speed}` : p.speed})</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {p.dignity === 'Exalted' && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 border border-emerald-500/20">
                        ★ Exalted
                      </span>
                    )}
                    {p.dignity === 'Debilitated' && (
                      <span className="inline-flex items-center gap-1 rounded bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-400 border border-rose-500/20">
                        ⚠ Debilitated
                      </span>
                    )}
                    {p.dignity === 'Own Sign' && (
                      <span className="inline-flex items-center gap-1 rounded bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-400 border border-sky-500/20">
                        Own Sign
                      </span>
                    )}
                    {(!p.dignity || p.dignity === 'Neutral') && (
                      <span className="text-slate-500 text-[11px]">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
