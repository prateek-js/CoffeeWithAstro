import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Polygon, Line, Text as SvgText, Rect } from 'react-native-svg';
import { PlanetPosition } from '../types';

interface Props {
  planets: PlanetPosition[];
  size?: number;
}

export const NorthIndianChart: React.FC<Props> = ({ planets, size = 320 }) => {
  // 12 houses centroids in standard 300x300 viewBox
  const housePoints = [
    { num: 1, x: 150, y: 70 },
    { num: 2, x: 230, y: 35 },
    { num: 3, x: 265, y: 70 },
    { num: 4, x: 230, y: 150 },
    { num: 5, x: 265, y: 230 },
    { num: 6, x: 230, y: 265 },
    { num: 7, x: 150, y: 230 },
    { num: 8, x: 70, y: 265 },
    { num: 9, x: 35, y: 230 },
    { num: 10, x: 70, y: 150 },
    { num: 11, x: 35, y: 70 },
    { num: 12, x: 70, y: 35 },
  ];

  const planetsByHouse = new Map<number, PlanetPosition[]>();
  planets.forEach((p) => {
    const list = planetsByHouse.get(p.house_number) || [];
    list.push(p);
    planetsByHouse.set(p.house_number, list);
  });

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg viewBox="0 0 300 300" width={size} height={size}>
        {/* Outer square */}
        <Rect x="2" y="2" width="296" height="296" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
        
        {/* Main Diagonals */}
        <Line x1="0" y1="0" x2="300" y2="300" stroke="#64748b" strokeWidth="1.5" />
        <Line x1="300" y1="0" x2="0" y2="300" stroke="#64748b" strokeWidth="1.5" />

        {/* Central Diamond (Kendra) */}
        <Polygon points="150,0 300,150 150,300 0,150" fill="none" stroke="#64748b" strokeWidth="1.5" />

        {/* Render House Content */}
        {housePoints.map((h) => {
          const housePlanets = planetsByHouse.get(h.num) || [];
          return (
            <React.Fragment key={h.num}>
              {/* House Number */}
              <SvgText
                x={h.x}
                y={h.y - 12}
                fill="#94a3b8"
                fontSize="10"
                fontWeight="bold"
                textAnchor="middle"
              >
                H{h.num}
              </SvgText>
              
              {/* Planets */}
              {housePlanets.map((p, idx) => (
                <SvgText
                  key={p.name}
                  x={h.x}
                  y={h.y + 4 + idx * 11}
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
