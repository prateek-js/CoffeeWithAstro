import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { NorthIndianChart } from '../components/NorthIndianChart';
import { SouthIndianChart } from '../components/SouthIndianChart';

export const HomeScreen: React.FC = () => {
  const [chartStyle, setChartStyle] = useState<'north' | 'south'>('north');

  // Sample quick preview positions
  const samplePlanets = [
    { planet_id: 0, name: 'Sun', longitude: 125.4, sign_index: 4, sign_name: 'Leo', degree_in_sign: 5.4, nakshatra_index: 9, nakshatra_name: 'Magha', pada: 2, retrograde: false, speed: 1.0, house_number: 1 },
    { planet_id: 1, name: 'Moon', longitude: 45.2, sign_index: 1, sign_name: 'Taurus', degree_in_sign: 15.2, nakshatra_index: 3, nakshatra_name: 'Rohini', pada: 2, retrograde: false, speed: 13.2, house_number: 10 },
    { planet_id: 4, name: 'Mars', longitude: 280.1, sign_index: 9, sign_name: 'Capricorn', degree_in_sign: 10.1, nakshatra_index: 21, nakshatra_name: 'Shravana', pada: 1, retrograde: false, speed: 0.7, house_number: 6 },
    { planet_id: 5, name: 'Jupiter', longitude: 92.8, sign_index: 3, sign_name: 'Cancer', degree_in_sign: 2.8, nakshatra_index: 7, nakshatra_name: 'Pushya', pada: 1, retrograde: true, speed: -0.1, house_number: 12 },
    { planet_id: 6, name: 'Saturn', longitude: 315.6, sign_index: 10, sign_name: 'Aquarius', degree_in_sign: 15.6, nakshatra_index: 23, nakshatra_name: 'Shatabhisha', pada: 3, retrograde: false, speed: 0.05, house_number: 7 },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>☕ CoffeeWithAstro</Text>
        <Text style={styles.subtitle}>High-Precision Vedic & KP Astrology Engine</Text>
      </View>

      <View style={styles.chartCard}>
        <View style={styles.chartToggleRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, chartStyle === 'north' && styles.toggleBtnActive]}
            onPress={() => setChartStyle('north')}
          >
            <Text style={[styles.toggleText, chartStyle === 'north' && styles.toggleTextActive]}>North Indian</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, chartStyle === 'south' && styles.toggleBtnActive]}
            onPress={() => setChartStyle('south')}
          >
            <Text style={[styles.toggleText, chartStyle === 'south' && styles.toggleTextActive]}>South Indian</Text>
          </TouchableOpacity>
        </View>

        {chartStyle === 'north' ? (
          <NorthIndianChart planets={samplePlanets} />
        ) : (
          <SouthIndianChart planets={samplePlanets} />
        )}
      </View>

      <View style={styles.infoBox}>
        <Text style={styles.infoHeading}>Mobile App Features</Text>
        <Text style={styles.infoItem}>• Instant Vedic Kundli (D1 to D60 Varga charts)</Text>
        <Text style={styles.infoItem}>• Krishnamurti Paddhati (KP) 243-Subdivision Table</Text>
        <Text style={styles.infoItem}>• 5-Level Vimshottari Dasha Timelines</Text>
        <Text style={styles.infoItem}>• 11-Condition Rule Evaluation & Prediction Engine</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#090d16' },
  content: { padding: 16, alignItems: 'center' },
  header: { marginBottom: 20, alignItems: 'center' },
  title: { fontSize: 24, fontWeight: 'bold', color: '#f8fafc', marginBottom: 4 },
  subtitle: { fontSize: 13, color: '#94a3b8', textAlign: 'center' },
  chartCard: { backgroundColor: '#1e293b', borderRadius: 16, padding: 16, width: '100%', alignItems: 'center', marginBottom: 20 },
  chartToggleRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  toggleBtn: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 20, backgroundColor: '#334155' },
  toggleBtnActive: { backgroundColor: '#3b82f6' },
  toggleText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  toggleTextActive: { color: '#ffffff' },
  infoBox: { backgroundColor: '#1e293b', borderRadius: 14, padding: 18, width: '100%' },
  infoHeading: { fontSize: 16, fontWeight: 'bold', color: '#e2e8f0', marginBottom: 10 },
  infoItem: { fontSize: 13, color: '#cbd5e1', marginBottom: 6 },
});
