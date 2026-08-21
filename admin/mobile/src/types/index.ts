export interface PlanetPosition {
  planet_id: number;
  name: string;
  longitude: number;
  sign_index: number;
  sign_name: string;
  degree_in_sign: number;
  nakshatra_index: number;
  nakshatra_name: string;
  pada: number;
  retrograde: boolean;
  speed: number;
  house_number: number;
}

export interface HouseCusps {
  cusps: number[];
  ascendant: number;
  mc: number;
  house_system: string;
  fallback: boolean;
}

export interface DashaNode {
  lord: string;
  start_date: string;
  end_date: string;
  antardashas?: DashaNode[];
  pratyantars?: DashaNode[];
}

export interface KPCusp {
  cusp_number: number;
  cusp_longitude: number;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string;
}

export interface KPPlanetSublord {
  planet: string;
  longitude: number;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string;
}

export interface ChalitEntry {
  planet: string;
  natal_house: number;
  chalit_house: number;
}

export interface ChartData {
  kundli_id: string;
  house_system: string;
  planets: PlanetPosition[];
  house_cusps: HouseCusps;
  divisional_charts: Record<string, PlanetPosition[]>;
  dashas: { dashas: DashaNode[] };
  kp_cusps: KPCusp[];
  kp_planet_sublords: KPPlanetSublord[];
  kp_significators: Record<string, string[]>;
  chalit: ChalitEntry[];
}

export interface KundliProfile {
  id: string;
  name: string;
  gender: string;
  date_of_birth: string;
  time_of_birth: string;
  place_name: string;
  latitude: number;
  longitude: number;
  timezone: string;
  notes?: string;
  created_at: string;
}

export interface PredictionRule {
  id: string;
  name: string;
  category: string;
  sentiment: 'positive' | 'negative' | 'neutral';
  strength: number;
  summary: string;
  condition_tree: any;
}
