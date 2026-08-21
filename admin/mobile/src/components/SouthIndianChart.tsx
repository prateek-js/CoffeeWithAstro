import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Line, Text as SvgText, Rect } from 'react-native-svg';
import { PlanetPosition } from '../types';

interface Props {
  planets: PlanetPosition[];
  size?: number;
}

// 12 Zodiac signs in South Indian chart (Fixed sign positions clockwise starting Pisces at top row 2nd box):
// [Pisces(11)][Aries(0)][Taurus(1)][Gemini(2)]
// [Aquarius(10)][            ][Cancer(3)]
// [Capricorn(9)][            ][Leo(4)]
// [Sagittarius(8)][Scorpio(7)][Libra(6)][Virgo(5)]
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

export const SouthIndianChart: React.FC<Props> = ({ planets, size = 320 }) => {
  const cellSize = 75; // 300 / 4

  const planetsBySign = new Map<number, PlanetPosition[]>();
  planets.forEach((p) => {
    const list = planetsBySign.get(p.sign_index) || [];
    list.push(p);
    planetsBySign.set(p.sign_index, list);
  });

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg viewBox="0 0 300 300" width={size} height={size}>
        <Rect x="2" y="2" width="296" height="296" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
        
        {/* Grid lines */}
        <Line x1="75" y1="0" x2="75" y2="300" stroke="#64748b" strokeWidth="1" />
        <Line x1="150" y1="0" x2="150" y2="300" stroke="#64748b" strokeWidth="1" />
        <Line x1="225" y1="0" x2="225" y2="300" stroke="#64748b" strokeWidth="1" />
        
        <Line x1="0" y1="75" x2="300" y2="75" stroke="#64748b" strokeWidth="1" />
        <Line x1="0" y1="150" x2="300" y2="150" stroke="#64748b" strokeWidth="1" />
        <Line x1="0" y1="225" x2="300" y2="225" stroke="#64748b" strokeWidth="1" />

        {/* Center cutout */}
        <Rect x="75" y="75" width="150" height="150" fill="#0f172a" stroke="#64748b" strokeWidth="1" />

        {/* Render Boxes */}
        {SIGN_BOXES.map((box) => {
          const cx = box.col * 75 + 37.5;
          const cy = box.row * 75 + 20;
          const boxPlanets = planetsBySign.get(box.signIndex) || [];

          return (
            <React.Fragment key={box.name}>
              <SvgText
                x={cx}
                y={cy}
                fill="#94a3b8"
                fontSize="9"
                fontWeight="bold"
                textAnchor="middle"
              >
                {box.name.slice(0, 3)}
              </SvgText>
              {boxPlanets.map((p, idx) => (
                <SvgText
                  key={p.name}
                  x={cx}
                  y={cy + 14 + idx * 11}
                  fill={p.retrograde ? '#f59e0b' : '#38bdf8'}
                  fontSize="9"
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {p.name.slice(0, 2)}{p.retrograde ? 'Ⓡ' : ''}
                </SvgText>
              ))}
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    overflow: 'hidden',
    alignSelf: 'center',
  },
});
