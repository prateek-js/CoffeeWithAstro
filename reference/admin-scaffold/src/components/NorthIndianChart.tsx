import React, { useState } from 'react';
import { ChartPlanet } from '../types/astro';
import { SIGN_NAMES, SIGN_LORDS } from '../lib/astroEngine';

interface Props {
  planets: ChartPlanet[];
  ascendantSignIndex?: number;
  onSelectHouse?: (houseNumber: number) => void;
  selectedHouse?: number | null;
}

interface HouseMeta {
  num: number;
  labelX: number;
  labelY: number;
  signNumberX: number;
  signNumberY: number;
}

const HOUSE_COORDS: HouseMeta[] = [
  { num: 1, labelX: 150, labelY: 90, signNumberX: 150, signNumberY: 55 },
  { num: 2, labelX: 235, labelY: 45, signNumberX: 250, signNumberY: 30 },
  { num: 3, labelX: 265, labelY: 75, signNumberX: 280, signNumberY: 60 },
  { num: 4, labelX: 215, labelY: 150, signNumberX: 250, signNumberY: 150 },
  { num: 5, labelX: 265, labelY: 225, signNumberX: 280, signNumberY: 240 },
  { num: 6, labelX: 235, labelY: 255, signNumberX: 250, signNumberY: 270 },
  { num: 7, labelX: 150, labelY: 215, signNumberX: 150, signNumberY: 250 },
  { num: 8, labelX: 65, labelY: 255, signNumberX: 50, signNumberY: 270 },
  { num: 9, labelX: 35, labelY: 225, signNumberX: 20, signNumberY: 240 },
  { num: 10, labelX: 85, labelY: 150, signNumberX: 50, signNumberY: 150 },
  { num: 11, labelX: 35, labelY: 75, signNumberX: 20, signNumberY: 60 },
  { num: 12, labelX: 65, labelY: 45, signNumberX: 50, signNumberY: 30 },
];

const PLANET_COLORS: Record<string, string> = {
  Sun: '#f59e0b',
  Moon: '#e2e8f0',
  Mars: '#ef4444',
  Mercury: '#10b981',
  Jupiter: '#eab308',
  Venus: '#ec4899',
  Saturn: '#8b5cf6',
  Rahu: '#06b6d4',
  Ketu: '#a855f7',
  Ascendant: '#38bdf8',
  Uranus: '#6366f1',
  Neptune: '#3b82f6',
  Pluto: '#64748b',
};

export const NorthIndianChart: React.FC<Props> = ({
  planets,
  ascendantSignIndex = 0,
  onSelectHouse,
  selectedHouse = null,
}) => {
  const [hoveredHouse, setHoveredHouse] = useState<number | null>(null);

  // Group planets by house (1-12)
  const planetsByHouse = new Map<number, ChartPlanet[]>();
  planets.forEach((p) => {
    const list = planetsByHouse.get(p.house_number) || [];
    list.push(p);
    planetsByHouse.set(p.house_number, list);
  });

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[420px] aspect-square rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-2 select-none">
        <svg viewBox="0 0 300 300" className="w-full h-full">
          <defs>
            <radialGradient id="kendraGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
            </radialGradient>
          </defs>

          {/* Outer Box */}
          <rect x="2" y="2" width="296" height="296" rx="4" fill="#0b1120" stroke="#334155" strokeWidth="2" />

          {/* Kendra Diamond */}
          <polygon
            points="150,2 298,150 150,298 2,150"
            fill="url(#kendraGlow)"
            stroke="#475569"
            strokeWidth="1.5"
          />

          {/* Main Diagonal Crossing Lines */}
          <line x1="2" y1="2" x2="298" y2="298" stroke="#475569" strokeWidth="1.5" />
          <line x1="298" y1="2" x2="2" y2="298" stroke="#475569" strokeWidth="1.5" />

          {/* House Hitboxes & Visuals */}
          {HOUSE_COORDS.map((h) => {
            const isHovered = hoveredHouse === h.num;
            const isSelected = selectedHouse === h.num;
            const signIdx = (ascendantSignIndex + h.num - 1) % 12;
            const signNum = signIdx + 1; // 1-12 for Aries-Pisces
            const housePlanets = planetsByHouse.get(h.num) || [];

            return (
              <g
                key={h.num}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setHoveredHouse(h.num)}
                onMouseLeave={() => setHoveredHouse(null)}
                onClick={() => onSelectHouse?.(h.num)}
              >
                {/* House Sign Number (Traditional Vedic style) */}
                <text
                  x={h.signNumberX}
                  y={h.signNumberY}
                  fill={isSelected ? '#38bdf8' : '#64748b'}
                  fontSize="9"
                  fontWeight="bold"
                  textAnchor="middle"
                  className="font-mono"
                >
                  {signNum}
                </text>

                {/* House Indicator Pill */}
                <circle
                  cx={h.labelX}
                  cy={h.labelY - (housePlanets.length > 0 ? 14 : 0)}
                  r={isHovered || isSelected ? 8 : 7}
                  fill={isSelected ? '#3b82f6' : isHovered ? '#1e293b' : '#0f172a'}
                  stroke={isSelected ? '#60a5fa' : '#475569'}
                  strokeWidth="1"
                />
                <text
                  x={h.labelX}
                  y={h.labelY - (housePlanets.length > 0 ? 11 : -3)}
                  fill={isSelected ? '#ffffff' : '#94a3b8'}
                  fontSize="7.5"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {h.num}
                </text>

                {/* Planets rendered in House */}
                {housePlanets.map((p, pIdx) => {
                  const yOffset = h.labelY + (pIdx - (housePlanets.length - 1) / 2) * 11 + 4;
                  const color = PLANET_COLORS[p.name] || '#38bdf8';

                  return (
                    <g key={p.name}>
                      <text
                        x={h.labelX}
                        y={yOffset}
                        fill={color}
                        fontSize="8.5"
                        fontWeight="600"
                        textAnchor="middle"
                        className="transition-all"
                      >
                        {p.name.slice(0, 2)}
                        {p.retrograde ? 'Ⓡ' : ''}
                        {p.dignity === 'Exalted' ? '↑' : p.dignity === 'Debilitated' ? '↓' : ''}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>

      {/* House Inspector Helper */}
      <div className="mt-3 text-xs text-slate-400 flex items-center gap-4">
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-400"></span> Ⓡ Retrograde
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-emerald-400 font-bold">↑</span> Exalted
        </span>
        <span className="flex items-center gap-1.5">
          <span className="text-rose-400 font-bold">↓</span> Debilitated
        </span>
      </div>
    </div>
  );
};
