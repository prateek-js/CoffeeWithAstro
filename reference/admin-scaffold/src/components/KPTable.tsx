import React, { useState } from 'react';
import { KPCusp, KPPlanetSublord } from '../types/astro';

interface Props {
  cusps: KPCusp[];
  planetSublords: KPPlanetSublord[];
  significators: Record<string, string[]>;
}

export const KPTable: React.FC<Props> = ({ cusps, planetSublords, significators }) => {
  const [activeTab, setActiveTab] = useState<'cusps' | 'planets' | 'significators'>('cusps');

  const formatDeg = (deg: number) => {
    const d = Math.floor(deg);
    const m = Math.floor((deg - d) * 60);
    const s = Math.round(((deg - d) * 60 - m) * 60);
    return `${d}° ${m}' ${s}"`;
  };

  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90 shadow-xl backdrop-blur-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-slate-950/60 gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <span>✨</span> Krishnamurti Paddhati (KP System)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            243 Sub-Division Matrix • Star Lord, Sub Lord, Sub-Sub Lord & House Significators
          </p>
        </div>

        {/* Tab Selector */}
        <div className="flex items-center rounded-lg bg-slate-950 p-1 border border-slate-800 text-xs">
          <button
            onClick={() => setActiveTab('cusps')}
            className={`px-3 py-1 rounded-md font-medium transition-all ${
              activeTab === 'cusps'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            KP Cusps (1-12)
          </button>
          <button
            onClick={() => setActiveTab('planets')}
            className={`px-3 py-1 rounded-md font-medium transition-all ${
              activeTab === 'planets'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Planet Sublords
          </button>
          <button
            onClick={() => setActiveTab('significators')}
            className={`px-3 py-1 rounded-md font-medium transition-all ${
              activeTab === 'significators'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Significators Matrix
          </button>
        </div>
      </div>

      {activeTab === 'cusps' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="border-b border-slate-800 bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Bhava / Cusp</th>
                <th className="px-4 py-3 font-medium">Longitude</th>
                <th className="px-4 py-3 font-medium">Sign</th>
                <th className="px-4 py-3 font-medium text-emerald-400">Star Lord (Nakshatra)</th>
                <th className="px-4 py-3 font-medium text-sky-400 font-bold">Sub Lord (Ruling)</th>
                <th className="px-4 py-3 font-medium text-indigo-400">Sub-Sub Lord</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {cusps.map((c) => (
                <tr key={c.cusp_number} className="hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3 font-sans font-semibold text-slate-100">
                    Cusp {c.cusp_number}
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {formatDeg(c.cusp_longitude)}
                  </td>
                  <td className="px-4 py-3 font-sans text-slate-300">
                    {c.sign_name}
                  </td>
                  <td className="px-4 py-3 font-sans text-emerald-400 font-medium">
                    {c.star_lord}
                  </td>
                  <td className="px-4 py-3 font-sans text-sky-400 font-bold bg-sky-950/20">
                    {c.sub_lord}
                  </td>
                  <td className="px-4 py-3 font-sans text-indigo-400">
                    {c.sub_sub_lord}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'planets' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="border-b border-slate-800 bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Planet Body</th>
                <th className="px-4 py-3 font-medium">Longitude</th>
                <th className="px-4 py-3 font-medium">Sign</th>
                <th className="px-4 py-3 font-medium text-emerald-400">Star Lord</th>
                <th className="px-4 py-3 font-medium text-sky-400 font-bold">Sub Lord</th>
                <th className="px-4 py-3 font-medium text-indigo-400">Sub-Sub Lord</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {planetSublords.map((p) => (
                <tr key={p.planet} className="hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3 font-sans font-semibold text-slate-100">
                    {p.planet}
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {formatDeg(p.longitude)}
                  </td>
                  <td className="px-4 py-3 font-sans text-slate-300">
                    {p.sign_name}
                  </td>
                  <td className="px-4 py-3 font-sans text-emerald-400 font-medium">
                    {p.star_lord}
                  </td>
                  <td className="px-4 py-3 font-sans text-sky-400 font-bold bg-sky-950/20">
                    {p.sub_lord}
                  </td>
                  <td className="px-4 py-3 font-sans text-indigo-400">
                    {p.sub_sub_lord}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'significators' && (
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((houseNum) => {
            const sigs = significators[String(houseNum)] || [];
            return (
              <div
                key={houseNum}
                className="rounded-lg border border-slate-800 bg-slate-950/50 p-3.5 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between border-b border-slate-800/70 pb-2 mb-2.5">
                  <span className="font-semibold text-slate-200 text-xs flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded bg-blue-500/20 text-blue-400 flex items-center justify-center text-[11px] font-bold">
                      {houseNum}
                    </span>
                    House {houseNum} Significators
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {sigs.length} Planets
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sigs.length > 0 ? (
                    sigs.map((sig, idx) => (
                      <span
                        key={sig}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                          idx === 0
                            ? 'bg-emerald-950/40 text-emerald-300 border-emerald-800/60 font-semibold'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {sig}
                        {idx === 0 && <span className="text-[9px] text-emerald-400 ml-1">(Primary)</span>}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500 italic">No direct significators</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
