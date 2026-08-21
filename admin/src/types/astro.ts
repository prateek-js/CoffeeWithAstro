export interface RawChartPlanet {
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
}

export interface ChartPlanet extends RawChartPlanet {
  house_number: number; // 1-12
  dignity?: 'Exalted' | 'Debilitated' | 'Own Sign' | 'Moolatrikona' | 'Friendly' | 'Neutral' | 'Enemy';
}

export interface HouseCusps {
  cusps: number[]; // 12 cusp longitudes, house 1 = index 0
  ascendant: number;
  mc: number;
  house_system: string;
  fallback: boolean;
}

export interface DashaNode {
  lord: string;
  start_date: string;
  end_date: string;
  duration_years?: number;
  antardashas?: DashaNode[];
  pratyantars?: DashaNode[];
  suksmas?: DashaNode[];
  pranas?: DashaNode[];
}

export interface DashaTree {
  dashas: DashaNode[];
}

export interface KPCusp {
  cusp_number: number; // 1-12
  cusp_longitude: number;
  sign_name: string;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string;
}

export interface KPPlanetSublord {
  planet: string;
  longitude: number;
  sign_name: string;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string;
}

export interface ChalitEntry {
  planet: string;
  natal_house: number;
  chalit_house: number;
}

export type HouseSystem = 'P' | 'W';

export interface ChartData {
  kundli_id: string;
  house_system: string;
  planets: ChartPlanet[];
  house_cusps: HouseCusps;
  divisional_charts: Record<string, ChartPlanet[]>;
  dashas: DashaTree;
  kp_cusps: KPCusp[];
  kp_planet_sublords: KPPlanetSublord[];
  kp_significators: Record<string, string[]>;
  chalit: ChalitEntry[];
  transit_planets?: RawChartPlanet[] | null;
  warning?: string | null;
}

export interface KundliProfile {
  id: string;
  name: string;
  gender: 'male' | 'female' | 'other';
  date_of_birth: string; // YYYY-MM-DD
  time_of_birth: string; // HH:mm
  place_name: string;
  latitude: number;
  longitude: number;
  timezone: number; // UTC offset in hours e.g. +5.5 for IST
  notes?: string;
  created_at: string;
}

export type ConditionType =
  | 'planet_in_house'
  | 'planet_in_sign'
  | 'planet_in_nakshatra'
  | 'planet_in_pada'
  | 'planet_state'
  | 'retrograde'
  | 'aspect'
  | 'house_lord'
  | 'kp_sublord'
  | 'kp_significator'
  | 'yoga';

export interface LeafConditionNode {
  type: 'LEAF';
  id?: string;
  conditionType: ConditionType;
  params: Record<string, any>;
  varga?: string; // e.g. "D1", "D9", "D10"
}

export interface BooleanConditionNode {
  type: 'AND' | 'OR';
  id?: string;
  children: (BooleanConditionNode | LeafConditionNode)[];
}

export type ConditionTreeNode = BooleanConditionNode | LeafConditionNode;

export interface RuleMeta {
  id: string;
  name: string;
  category: 'Career & Wealth' | 'Marriage & Relationships' | 'Health & Longevity' | 'Spirituality & Mind' | 'Education & Intellect' | 'General Life';
  sentiment: 'positive' | 'negative' | 'neutral';
  strength: number; // 1-100
  summary: string;
  condition_tree: ConditionTreeNode;
  is_admin?: boolean;
}

export interface EvaluatedRule extends RuleMeta {
  matched: boolean;
  matchedReason?: string;
}
