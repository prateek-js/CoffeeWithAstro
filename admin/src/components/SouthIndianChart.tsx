import React, { useState } from 'react';
import { ChartPlanet } from '../types/astro';
import { SIGN_NAMES, SIGN_LORDS } from '../lib/astroEngine';

interface Props {
  planets: ChartPlanet[];
  ascendantSignIndex?: number;
  onSelectSign?: (signIndex: number) => void;
  selectedSign?: number | null;
}

const SIGN_BOXES: { signIndex: number; name: string; col: number; row: number }[] = [
  { signIndex: 11, name: 'Pisces', col: 0, row: 0 },
  { signIndex: 0, name: 'Aries', col: 1, row: 0 },
  { signIndex: 1, name: 'Taurus', col: 2, row: 0 },
  { signIndex: 2, name: 'Gemini', col: 3, row: 0 },
  { signIndex: 3, name: 'Cancer', col: 3, row: 1 },
  { signIndex: 4, name: 'Leo', col: 3, row: 2 },
  { signIndex: 5, name: 'Virgo', col: 3, row: 3 },
  { signIndex: 6, name: 'Libra', col: 2, row: 3 },
  { signIndex: 7, name: 'Scorpio', col: 1, row: 3 },
  { signIndex: 8, name: 'Sagittarius', col: 0, row: 3 },
  { signIndex: 9, name: 'Capricorn', col: 0, row: 2 },
  { signIndex: 10, name: 'Aquarius', col: 0, row: 1 },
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

export const SouthIndianChart: React.FC<Props> = ({
  planets,
  ascendantSignIndex = 0,
  onSelectSign,
  selectedSign = null,
}) => {
  const [hoveredSign, setHoveredSign] = useState<number | null>(null);

  const planetsBySign = new Map<number, ChartPlanet[]>();
  planets.forEach((p) => {
    const list = planetsBySign.get(p.sign_index) || [];
    list.push(p);
    planetsBySign.set(p.sign_index, list);
  });

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[420px] aspect-square rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl p-2 select-none">
        <svg viewBox="0 0 300 300" className="w-full h-full">
          {/* Outer Border */}
          <rect x="2" y="2" width="296" height="296" rx="4" fill="#0b1120" stroke="#334155" strokeWidth="2" />

          {/* Grid lines */}
          <line x1="75" y1="2" x2="75" y2="298" stroke="#334155" strokeWidth="1.5" />
          <line x1="150" y1="2" x2="150" y2="298" stroke="#334155" strokeWidth="1.5" />
          <line x1="225" y1="2" x2="225" y2="298" stroke="#334155" strokeWidth="1.5" />

          <line x1="2" y1="75" x2="298" y2="75" stroke="#334155" strokeWidth="1.5" />
          <line x1="2" y1="150" x2="298" y2="150" stroke="#334155" strokeWidth="1.5" />
          <line x1="2" y1="225" x2="298" y2="225" stroke="#334155" strokeWidth="1.5" />

          {/* Center Box Cutout with Branding */}
          <rect x="75" y="75" width="150" height="150" fill="#020617" stroke="#334155" strokeWidth="1" />
          <text
            x="150"
            y="145"
            fill="#38bdf8"
            fontSize="11"
            fontWeight="bold"
            textAnchor="middle"
            className="tracking-wider uppercase"
          >
            South Indian
          </text>
          <text
            x="150"
            y="162"
            fill="#64748b"
            fontSize="8.5"
            textAnchor="middle"
          >
            Fixed Sign Matrix
          </text>

          {/* 12 Sign Boxes */}
          {SIGN_BOXES.map((box) => {
            const isHovered = hoveredSign === box.signIndex;
            const isSelected = selectedSign === box.signIndex;
            const isLagna = box.signIndex === ascendantSignIndex;
            const boxPlanets = planetsBySign.get(box.signIndex) || [];
            const bx = box.col * 75;
            const by = box.row * 75;

            return (
              <g
                key={box.name}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setHoveredSign(box.signIndex)}
                onMouseLeave={() => setHoveredSign(null)}
                onClick={() => onSelectSign?.(box.signIndex)}
              >
                {/* Background Highlight */}
                {(isHovered || isSelected || isLagna) && (
                  <rect
                    x={bx + 2}
                    y={by + 2}
                    width="71"
                    height="71"
                    fill={isSelected ? '#1e3a8a' : isLagna ? '#1e293b' : '#0f172a'}
                    opacity={isSelected ? 0.6 : 0.4}
                  />
                )}

                {/* Lagna (Ascendant) Indicator Slash in top left of sign */}
                {isLagna && (
                  <line
                    x1={bx + 3}
                    y1={by + 3}
                    x2={bx + 18}
                    y2={by + 18}
                    stroke="#38bdf8"
                    strokeWidth="2"
                  />
                )}

                {/* Sign Name / Index */}
                <text
                  x={bx + 37.5}
                  y={by + 16}
                  fill={isLagna ? '#38bdf8' : '#94a3b8'}
                  fontSize="8.5"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {box.name.slice(0, 3)} {isLagna ? '(Asc)' : ''}
                </text>

                {/* Planets inside Sign */}
                {boxPlanets.map((p, idx) => {
                  const py = by + 28 + idx * 11;
                  const color = PLANET_COLORS[p.name] || '#38bdf8';

                  return (
                    <text
                      key={p.name}
                      x={bx + 37.5}
                      y={py}
                      fill={color}
                      fontSize="8.5"
                      fontWeight="600"
                      textAnchor="middle"
                    >
                      {p.name.slice(0, 2)}
                      {p.retrograde ? 'Ⓡ' : ''}
                      {p.dignity === 'Exalted' ? '↑' : p.dignity === 'Debilitated' ? '↓' : ''}
                    </text>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-3 text-xs text-slate-400">
        <span className="text-sky-400 font-semibold">Asc</span> = Lagna (Ascendant Sign marked with blue accent)
      </div>
    </div>
  );
};
