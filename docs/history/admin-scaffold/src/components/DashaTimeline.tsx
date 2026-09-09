import React, { useState } from 'react';
import { DashaNode, DashaTree } from '../types/astro';

interface Props {
  dashas: DashaTree;
}

const LORD_COLORS: Record<string, string> = {
  Sun: 'border-amber-500/50 bg-amber-950/20 text-amber-300',
  Moon: 'border-slate-300/50 bg-slate-800/40 text-slate-200',
  Mars: 'border-rose-500/50 bg-rose-950/20 text-rose-300',
  Mercury: 'border-emerald-500/50 bg-emerald-950/20 text-emerald-300',
  Jupiter: 'border-yellow-500/50 bg-yellow-950/20 text-yellow-300',
  Venus: 'border-pink-500/50 bg-pink-950/20 text-pink-300',
  Saturn: 'border-indigo-500/50 bg-indigo-950/20 text-indigo-300',
  Rahu: 'border-cyan-500/50 bg-cyan-950/20 text-cyan-300',
  Ketu: 'border-purple-500/50 bg-purple-950/20 text-purple-300',
};

export const DashaTimeline: React.FC<Props> = ({ dashas }) => {
  const [expandedMahadasha, setExpandedMahadasha] = useState<string | null>(null);
  const [expandedAntardasha, setExpandedAntardasha] = useState<string | null>(null);

  const today = new Date().toISOString().split('T')[0];

  const isCurrent = (start: string, end: string) => {
    return today >= start && today <= end;
  };

  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90 shadow-xl backdrop-blur-sm p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-4 mb-5 gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <span>⏳</span> Vimshottari Dasha Hierarchy (120-Year Cycle)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Planetary Operating Periods • Mahadasha → Antardasha → Pratyantardasha
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-medium">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
            Today: {today}
          </span>
        </div>
      </div>

      {/* Mahadasha Horizontal Bar Overview */}
      <div className="mb-6">
        <span className="text-xs text-slate-400 font-medium mb-2 block">120-Year Lifespan Timeline</span>
        <div className="flex w-full h-8 rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
          {dashas.dashas.map((d) => {
            const active = isCurrent(d.start_date, d.end_date);
            const isSelected = expandedMahadasha === d.lord;

            return (
              <button
                key={d.lord}
                onClick={() => setExpandedMahadasha(expandedMahadasha === d.lord ? null : d.lord)}
                style={{ flex: d.duration_years || 10 }}
                className={`relative group h-full flex items-center justify-center border-r border-slate-800/80 transition-all text-xs font-semibold ${
                  active
                    ? 'bg-blue-600 text-white ring-2 ring-blue-400 z-10'
                    : isSelected
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800'
                }`}
                title={`${d.lord} Mahadasha (${d.start_date} to ${d.end_date})`}
              >
                <span className="truncate px-1 text-[11px]">{d.lord.slice(0, 3)}</span>
                {active && (
                  <span className="absolute -top-1 right-1 w-2 h-2 bg-emerald-400 rounded-full"></span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Detailed Mahadasha Cards Accordion */}
      <div className="space-y-3">
        {dashas.dashas.map((d) => {
          const active = isCurrent(d.start_date, d.end_date);
          const isExpanded = expandedMahadasha === d.lord || (expandedMahadasha === null && active);
          const colorClass = LORD_COLORS[d.lord] || 'border-slate-700 bg-slate-800 text-slate-200';

          return (
            <div
              key={d.lord}
              className={`rounded-xl border transition-all ${
                active
                  ? 'border-blue-500/60 bg-slate-950/80 shadow-md ring-1 ring-blue-500/20'
                  : 'border-slate-800/80 bg-slate-950/40 hover:border-slate-700'
              }`}
            >
              {/* Header */}
              <div
                onClick={() => setExpandedMahadasha(isExpanded ? '__none' : d.lord)}
                className="flex items-center justify-between px-4 py-3 cursor-pointer select-none"
              >
                <div className="flex items-center gap-3">
                  <div className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${colorClass}`}>
                    {d.lord}
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-100 mr-2">
                      {d.lord} Mahadasha
                    </span>
                    {active && (
                      <span className="rounded bg-blue-500/20 text-blue-400 px-2 py-0.5 text-[10px] font-bold border border-blue-500/30">
                        ACTIVE PERIOD
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
                  <span>
                    {d.start_date} <span className="text-slate-600">→</span> {d.end_date}
                  </span>
                  <span className="text-slate-500 font-sans">
                    ({d.duration_years} yrs)
                  </span>
                  <span className="text-slate-400 font-sans text-sm">
                    {isExpanded ? '▾' : '▸'}
                  </span>
                </div>
              </div>

              {/* Antardashas Sub-tree */}
              {isExpanded && d.antardashas && (
                <div className="border-t border-slate-800/80 p-4 bg-slate-900/40 space-y-2.5">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                    Antardasha (Bhukti) Sub-Periods
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {d.antardashas.map((ad) => {
                      const adActive = isCurrent(ad.start_date, ad.end_date);
                      const isAdExpanded = expandedAntardasha === `${d.lord}-${ad.lord}`;

                      return (
                        <div
                          key={ad.lord}
                          className={`rounded-lg border p-2.5 transition-all ${
                            adActive
                              ? 'border-emerald-500/60 bg-emerald-950/20 text-emerald-200'
                              : 'border-slate-800 bg-slate-950/40 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-semibold text-slate-100">
                              {d.lord}-{ad.lord}
                            </span>
                            {adActive && (
                              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-bold px-1.5 py-0.2 rounded border border-emerald-500/30">
                                Current
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {ad.start_date} to {ad.end_date}
                          </div>

                          {/* Quick Pratyantardasha dropdown toggle */}
                          {ad.pratyantars && (
                            <div className="mt-2 pt-2 border-t border-slate-800/60">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedAntardasha(isAdExpanded ? null : `${d.lord}-${ad.lord}`);
                                }}
                                className="text-[10px] text-sky-400 hover:text-sky-300 font-medium flex items-center gap-1"
                              >
                                {isAdExpanded ? '▲ Hide' : '▼ View'} 9 Pratyantardashas
                              </button>

                              {isAdExpanded && (
                                <div className="mt-2 space-y-1 bg-slate-950 p-2 rounded border border-slate-800 text-[10px] font-mono">
                                  {ad.pratyantars.map((pd) => (
                                    <div
                                      key={pd.lord}
                                      className={`flex justify-between ${
                                        isCurrent(pd.start_date, pd.end_date)
                                          ? 'text-emerald-400 font-bold'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      <span>{d.lord}-{ad.lord}-{pd.lord}</span>
                                      <span>{pd.start_date}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
