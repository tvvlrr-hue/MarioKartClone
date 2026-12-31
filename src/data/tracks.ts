export type TrackTheme =
  | 'sunburst'
  | 'farm'
  | 'underwater'
  | 'snow'
  | 'haunted'
  | 'neon'
  | 'magma'
  | 'rainbow';

export type CCClass = 50 | 100 | 150 | 200;

export interface CupDef {
  id: string;
  name: string;
  icon: string;
  tracks: [string, string, string, string];
}

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  width?: number;
  bank?: number;
  noRail?: boolean;
}

export interface FeatureRange {
  s: number;
  lateral?: number;
  width?: number;
  length?: number;
}

export interface TrackRecordSeed {
  playerName: string;
  timeMs: number;
  bestLapMs: number;
  characterId: string;
  kartId: string;
  cc: CCClass;
  badge: 'STAFF' | 'GOLD' | 'SILVER' | 'BRONZE';
}

export interface TrackDef {
  id: string;
  name: string;
  subtitle: string;
  theme: TrackTheme;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  laps: number;
  defaultWidth: number;
  offRoadWidth: number;
  musicThemeId: TrackTheme;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  accentColor: string;
  roadBaseColor: string;
  roadStripeColor: string;
  curbColorA: string;
  curbColorB: string;
  points: TrackPoint[];
  boostPads: FeatureRange[];
  gliderRamps: FeatureRange[];
  itemRows: number[];
  coinLines: { sStart: number; count: number; lateral: number }[];
  staffRecords: TrackRecordSeed[];
}

export const CC_MULTIPLIERS: Record<CCClass, number> = {
  50: 0.78,
  100: 0.9,
  150: 1.0,
  200: 1.18,
};

export const CUPS: CupDef[] = [
  { id: 'world_tour', name: 'World Tour Cup', icon: '🌍', tracks: ['sunburst', 'farm', 'underwater', 'snow'] },
  { id: 'chaos_legends', name: 'Chaos Legends Cup', icon: '🔥', tracks: ['haunted', 'neon', 'magma', 'rainbow'] },
];

export const TRACKS: TrackDef[] = [
  // ===== CUP 1: WORLD TOUR CUP =====
  {
    id: 'sunburst',
    name: 'Sunburst Circuit',
    subtitle: 'Emerald Valley Grand Prix',
    theme: 'sunburst',
    difficulty: 'Easy',
    laps: 3,
    defaultWidth: 24,
    offRoadWidth: 9,
    musicThemeId: 'sunburst',
    skyTop: '#0284c7',
    skyBottom: '#bae6fd',
    fogColor: '#bfe6ff',
    fogDensity: 0.00065,
    accentColor: '#f59e0b',
    roadBaseColor: '#4b5563',
    roadStripeColor: '#fbbf24',
    curbColorA: '#ef4444',
    curbColorB: '#f8fafc',
    points: [
      { x: 0, y: 0, z: -130, width: 26 },
      { x: 0, y: 0, z: 0, width: 26 },
      { x: 0, y: 1, z: 120, width: 25 },
      { x: 35, y: 4, z: 210, width: 24, bank: 5 },
      { x: 125, y: 8, z: 235, width: 24, bank: 8 },
      { x: 215, y: 6, z: 195, width: 24, bank: 5 },
      { x: 245, y: 10, z: 105, width: 23 },
      { x: 205, y: 16, z: 15, width: 23 },
      { x: 170, y: 18, z: -65, width: 24 },
      { x: 215, y: 12, z: -165, width: 24, bank: -6 },
      { x: 175, y: 4, z: -245, width: 24, bank: -8 },
      { x: 75, y: 0, z: -255, width: 25, bank: -4 },
    ],
    boostPads: [
      { s: 0.12, lateral: -5, width: 5.5, length: 13 },
      { s: 0.34, lateral: 5, width: 5.5, length: 13 },
      { s: 0.56, lateral: 0, width: 6.5, length: 14 },
      { s: 0.78, lateral: -6, width: 5.5, length: 13 },
      { s: 0.9, lateral: 4, width: 5.5, length: 13 },
    ],
    gliderRamps: [{ s: 0.45, lateral: 0, width: 14, length: 12 }],
    itemRows: [0.16, 0.4, 0.68, 0.86],
    coinLines: [
      { sStart: 0.05, count: 4, lateral: 5 },
      { sStart: 0.25, count: 5, lateral: -4 },
      { sStart: 0.62, count: 4, lateral: 6 },
      { sStart: 0.82, count: 4, lateral: 0 },
    ],
    staffRecords: [
      { playerName: 'CAESAR_GP', timeMs: 68400, bestLapMs: 21900, characterId: 'caesar', kartId: 'apex_gt', cc: 150, badge: 'STAFF' },
      { playerName: 'GOLD_CUP', timeMs: 74500, bestLapMs: 24100, characterId: 'victoria', kartId: 'roadster', cc: 150, badge: 'GOLD' },
      { playerName: 'SILVER_LINE', timeMs: 82000, bestLapMs: 26500, characterId: 'napoleon', kartId: 'rally_wrc', cc: 150, badge: 'SILVER' },
      { playerName: 'BRONZE_LAP', timeMs: 92000, bestLapMs: 29800, characterId: 'lincoln', kartId: 'trophy_truck', cc: 150, badge: 'BRONZE' },
    ],
  },
  {
    id: 'farm',
    name: 'Moo Meadow Farm',
    subtitle: 'Golden Barns & Windmill Hills',
    theme: 'farm',
    difficulty: 'Easy',
    laps: 3,
    defaultWidth: 25,
    offRoadWidth: 10,
    musicThemeId: 'farm',
    skyTop: '#0ea5e9',
    skyBottom: '#fef3c7',
    fogColor: '#fde68a',
    fogDensity: 0.00075,
    accentColor: '#dc2626',
    roadBaseColor: '#a16207',
    roadStripeColor: '#fef08a',
    curbColorA: '#b45309',
    curbColorB: '#fef3c7',
    points: [
      { x: 0, y: 0, z: -135, width: 26 },
      { x: 0, y: 2, z: 0, width: 26 },
      { x: 10, y: 6, z: 125, width: 25 },
      { x: 90, y: 10, z: 200, width: 25, bank: 5 },
      { x: 195, y: 4, z: 185, width: 25, bank: 4 },
      { x: 240, y: 2, z: 85, width: 24 },
      { x: 185, y: 8, z: -10, width: 24 },
      { x: 235, y: 12, z: -115, width: 24, bank: 6 },
      { x: 175, y: 6, z: -225, width: 25, bank: -5 },
      { x: 65, y: 0, z: -235, width: 26 },
    ],
    boostPads: [
      { s: 0.14, lateral: 0, width: 6, length: 13 },
      { s: 0.36, lateral: -6, width: 5.5, length: 13 },
      { s: 0.6, lateral: 5, width: 5.5, length: 13 },
      { s: 0.84, lateral: 0, width: 6.5, length: 14 },
    ],
    gliderRamps: [{ s: 0.48, lateral: 0, width: 14, length: 12 }],
    itemRows: [0.18, 0.42, 0.68, 0.88],
    coinLines: [
      { sStart: 0.06, count: 5, lateral: 4 },
      { sStart: 0.28, count: 4, lateral: -5 },
      { sStart: 0.72, count: 5, lateral: 0 },
    ],
    staffRecords: [
      { playerName: 'ABE_FARM', timeMs: 69900, bestLapMs: 22400, characterId: 'lincoln', kartId: 'trophy_truck', cc: 150, badge: 'STAFF' },
      { playerName: 'HARVEST_PRO', timeMs: 76200, bestLapMs: 24600, characterId: 'washington', kartId: 'rally_wrc', cc: 150, badge: 'GOLD' },
      { playerName: 'HAY_BALE', timeMs: 84000, bestLapMs: 27200, characterId: 'marie', kartId: 'roadster', cc: 150, badge: 'SILVER' },
      { playerName: 'BARN_CAT', timeMs: 93500, bestLapMs: 30400, characterId: 'cleopatra', kartId: 'superbike', cc: 150, badge: 'BRONZE' },
    ],
  },
  {
    id: 'underwater',
    name: 'Abyssal Reef',
    subtitle: 'Sunken Coral & Ocean Caustics',
    theme: 'underwater',
    difficulty: 'Medium',
    laps: 3,
    defaultWidth: 24,
    offRoadWidth: 6,
    musicThemeId: 'underwater',
    skyTop: '#0369a1',
    skyBottom: '#0891b2',
    fogColor: '#0e7490',
    fogDensity: 0.0016,
    accentColor: '#22d3ee',
    roadBaseColor: '#0e7490',
    roadStripeColor: '#a5f3fc',
    curbColorA: '#f43f5e',
    curbColorB: '#fef08a',
    points: [
      { x: 0, y: 0, z: -140, width: 25 },
      { x: 0, y: -4, z: 0, width: 25 },
      { x: 20, y: 2, z: 135, width: 24 },
      { x: 105, y: 12, z: 215, width: 23, bank: 7 },
      { x: 215, y: 6, z: 180, width: 23, bank: 6 },
      { x: 255, y: -6, z: 70, width: 22 },
      { x: 190, y: -12, z: -30, width: 23 },
      { x: 240, y: 4, z: -145, width: 23, bank: -7 },
      { x: 150, y: 10, z: -245, width: 24, bank: -6 },
      { x: 45, y: 2, z: -240, width: 25 },
    ],
    boostPads: [
      { s: 0.1, lateral: 0, width: 6, length: 13 },
      { s: 0.3, lateral: -5, width: 5.5, length: 13 },
      { s: 0.52, lateral: 4, width: 5.5, length: 13 },
      { s: 0.74, lateral: 0, width: 6, length: 14 },
      { s: 0.9, lateral: -4, width: 5.5, length: 13 },
    ],
    gliderRamps: [
      { s: 0.38, lateral: 0, width: 14, length: 12 },
      { s: 0.8, lateral: 0, width: 14, length: 12 },
    ],
    itemRows: [0.15, 0.44, 0.66, 0.86],
    coinLines: [
      { sStart: 0.05, count: 5, lateral: 0 },
      { sStart: 0.24, count: 4, lateral: 5 },
      { sStart: 0.58, count: 5, lateral: -4 },
    ],
    staffRecords: [
      { playerName: 'CLEO_REEF', timeMs: 72100, bestLapMs: 23200, characterId: 'cleopatra', kartId: 'lmp_jet', cc: 150, badge: 'STAFF' },
      { playerName: 'CORAL_KING', timeMs: 78500, bestLapMs: 25400, characterId: 'caesar', kartId: 'apex_gt', cc: 150, badge: 'GOLD' },
      { playerName: 'TIDE_RUN', timeMs: 86000, bestLapMs: 28000, characterId: 'joan', kartId: 'superbike', cc: 150, badge: 'SILVER' },
      { playerName: 'PEARL_LAP', timeMs: 96000, bestLapMs: 31200, characterId: 'victoria', kartId: 'roadster', cc: 150, badge: 'BRONZE' },
    ],
  },
  {
    id: 'snow',
    name: 'Alpine Frost Peak',
    subtitle: 'Snowy Chalets & Glacier Jump',
    theme: 'snow',
    difficulty: 'Medium',
    laps: 3,
    defaultWidth: 23,
    offRoadWidth: 8,
    musicThemeId: 'snow',
    skyTop: '#1e3a8a',
    skyBottom: '#e0f2fe',
    fogColor: '#e0f2fe',
    fogDensity: 0.001,
    accentColor: '#38bdf8',
    roadBaseColor: '#94a3b8',
    roadStripeColor: '#e0f2fe',
    curbColorA: '#0284c7',
    curbColorB: '#ffffff',
    points: [
      { x: 0, y: 12, z: -135, width: 25 },
      { x: 0, y: 14, z: 0, width: 24 },
      { x: 25, y: 24, z: 125, width: 23, bank: 5 },
      { x: 115, y: 32, z: 205, width: 22, bank: 9 },
      { x: 215, y: 20, z: 165, width: 22, bank: 7 },
      { x: 250, y: 8, z: 60, width: 22 },
      { x: 180, y: 2, z: -25, width: 23 },
      { x: 235, y: 14, z: -135, width: 22, bank: -8 },
      { x: 160, y: 22, z: -235, width: 23, bank: -6 },
      { x: 55, y: 14, z: -235, width: 24 },
    ],
    boostPads: [
      { s: 0.11, lateral: -5, width: 5.5, length: 13 },
      { s: 0.32, lateral: 4, width: 5.5, length: 13 },
      { s: 0.54, lateral: 0, width: 6, length: 14 },
      { s: 0.78, lateral: -4, width: 5.5, length: 13 },
    ],
    gliderRamps: [{ s: 0.41, lateral: 0, width: 15, length: 13 }],
    itemRows: [0.16, 0.47, 0.7, 0.87],
    coinLines: [
      { sStart: 0.04, count: 4, lateral: -5 },
      { sStart: 0.25, count: 5, lateral: 5 },
      { sStart: 0.62, count: 4, lateral: 0 },
    ],
    staffRecords: [
      { playerName: 'NAPO_ICE', timeMs: 73600, bestLapMs: 23800, characterId: 'napoleon', kartId: 'rally_wrc', cc: 150, badge: 'STAFF' },
      { playerName: 'GLACIER_ACE', timeMs: 80100, bestLapMs: 26000, characterId: 'joan', kartId: 'formula_gp', cc: 150, badge: 'GOLD' },
      { playerName: 'FROST_BYTE', timeMs: 88500, bestLapMs: 28800, characterId: 'washington', kartId: 'superbike', cc: 150, badge: 'SILVER' },
      { playerName: 'SKI_ROOK', timeMs: 99000, bestLapMs: 32000, characterId: 'marie', kartId: 'roadster', cc: 150, badge: 'BRONZE' },
    ],
  },

  // ===== CUP 2: CHAOS LEGENDS CUP =====
  {
    id: 'haunted',
    name: 'Phantom Manor',
    subtitle: 'Haunted Mansion & Moonlit Cobbles',
    theme: 'haunted',
    difficulty: 'Hard',
    laps: 3,
    defaultWidth: 22,
    offRoadWidth: 5,
    musicThemeId: 'haunted',
    skyTop: '#090418',
    skyBottom: '#2e1065',
    fogColor: '#1e1042',
    fogDensity: 0.0022,
    accentColor: '#a855f7',
    roadBaseColor: '#334155',
    roadStripeColor: '#c084fc',
    curbColorA: '#f97316',
    curbColorB: '#1e1b4b',
    points: [
      { x: 0, y: 2, z: -135, width: 24 },
      { x: 0, y: 4, z: -5, width: 23 },
      { x: 20, y: 10, z: 115, width: 22, bank: 5 },
      { x: 105, y: 16, z: 185, width: 21, bank: 9 },
      { x: 195, y: 10, z: 210, width: 21, bank: -7 },
      { x: 255, y: 4, z: 115, width: 21, bank: 8 },
      { x: 205, y: 2, z: 25, width: 21 },
      { x: 145, y: 8, z: -25, width: 21, noRail: true },
      { x: 220, y: 14, z: -125, width: 22, bank: -8 },
      { x: 175, y: 10, z: -235, width: 22, bank: 6 },
      { x: 65, y: 4, z: -235, width: 23 },
    ],
    boostPads: [
      { s: 0.12, lateral: 0, width: 6, length: 13 },
      { s: 0.35, lateral: -5, width: 5.5, length: 13 },
      { s: 0.6, lateral: 4, width: 5.5, length: 13 },
      { s: 0.86, lateral: 0, width: 6, length: 14 },
    ],
    gliderRamps: [{ s: 0.52, lateral: 0, width: 14, length: 12 }],
    itemRows: [0.15, 0.39, 0.66, 0.85],
    coinLines: [
      { sStart: 0.05, count: 4, lateral: -4 },
      { sStart: 0.26, count: 5, lateral: 4 },
      { sStart: 0.74, count: 4, lateral: 0 },
    ],
    staffRecords: [
      { playerName: 'ODA_PHANTOM', timeMs: 75400, bestLapMs: 24200, characterId: 'nobunaga', kartId: 'cyber_coupe', cc: 150, badge: 'STAFF' },
      { playerName: 'SPOOK_KING', timeMs: 82000, bestLapMs: 26600, characterId: 'marie', kartId: 'roadster', cc: 150, badge: 'GOLD' },
      { playerName: 'GHOST_DRIFT', timeMs: 90500, bestLapMs: 29400, characterId: 'victoria', kartId: 'muscle_v8', cc: 150, badge: 'SILVER' },
      { playerName: 'CRYPT_LAP', timeMs: 101000, bestLapMs: 33000, characterId: 'lincoln', kartId: 'war_rig', cc: 150, badge: 'BRONZE' },
    ],
  },
  {
    id: 'neon',
    name: 'Neon Skyline',
    subtitle: 'Midnight Cyber Expressway',
    theme: 'neon',
    difficulty: 'Medium',
    laps: 3,
    defaultWidth: 23,
    offRoadWidth: 4,
    musicThemeId: 'neon',
    skyTop: '#04030e',
    skyBottom: '#1e1042',
    fogColor: '#120b2e',
    fogDensity: 0.0018,
    accentColor: '#00f5ff',
    roadBaseColor: '#111827',
    roadStripeColor: '#00f5ff',
    curbColorA: '#ec4899',
    curbColorB: '#00f5ff',
    points: [
      { x: 0, y: 8, z: -150, width: 25 },
      { x: 0, y: 8, z: 0, width: 25 },
      { x: 0, y: 14, z: 140, width: 23 },
      { x: 55, y: 24, z: 240, width: 22, bank: 8 },
      { x: 165, y: 26, z: 245, width: 22, bank: 10 },
      { x: 245, y: 18, z: 165, width: 22, bank: 6 },
      { x: 205, y: 10, z: 65, width: 21, bank: -6 },
      { x: 265, y: 16, z: -30, width: 22, bank: 6 },
      { x: 250, y: 28, z: -155, width: 22, bank: 9 },
      { x: 155, y: 22, z: -255, width: 23, bank: 7 },
      { x: 55, y: 12, z: -245, width: 24, bank: 4 },
    ],
    boostPads: [
      { s: 0.09, lateral: -6, width: 5.5, length: 14 },
      { s: 0.09, lateral: 6, width: 5.5, length: 14 },
      { s: 0.28, lateral: 0, width: 6.5, length: 14 },
      { s: 0.49, lateral: -5, width: 5.5, length: 14 },
      { s: 0.66, lateral: 5, width: 5.5, length: 14 },
      { s: 0.85, lateral: 0, width: 7, length: 14 },
    ],
    gliderRamps: [
      { s: 0.36, lateral: 0, width: 15, length: 12 },
      { s: 0.74, lateral: 0, width: 14, length: 11 },
    ],
    itemRows: [0.15, 0.43, 0.62, 0.88],
    coinLines: [
      { sStart: 0.04, count: 5, lateral: 0 },
      { sStart: 0.22, count: 4, lateral: -6 },
      { sStart: 0.56, count: 5, lateral: 5 },
      { sStart: 0.92, count: 4, lateral: -5 },
    ],
    staffRecords: [
      { playerName: 'CYBER_SHOGUN', timeMs: 73200, bestLapMs: 23500, characterId: 'nobunaga', kartId: 'cyber_coupe', cc: 150, badge: 'STAFF' },
      { playerName: 'NEON_GHOST', timeMs: 79800, bestLapMs: 25800, characterId: 'joan', kartId: 'superbike', cc: 150, badge: 'GOLD' },
      { playerName: 'SYNTH_RUN', timeMs: 88000, bestLapMs: 28500, characterId: 'cleopatra', kartId: 'apex_gt', cc: 150, badge: 'SILVER' },
      { playerName: 'GRID_ROOK', timeMs: 99000, bestLapMs: 32000, characterId: 'napoleon', kartId: 'formula_gp', cc: 150, badge: 'BRONZE' },
    ],
  },
  {
    id: 'magma',
    name: 'Magma Citadel',
    subtitle: 'Obsidian Castle & Lava Moat',
    theme: 'magma',
    difficulty: 'Hard',
    laps: 3,
    defaultWidth: 22,
    offRoadWidth: 5,
    musicThemeId: 'magma',
    skyTop: '#1c0a06',
    skyBottom: '#7c2d12',
    fogColor: '#451a03',
    fogDensity: 0.0021,
    accentColor: '#ff5500',
    roadBaseColor: '#292524',
    roadStripeColor: '#fb923c',
    curbColorA: '#f97316',
    curbColorB: '#1c1917',
    points: [
      { x: 0, y: 12, z: -135, width: 24 },
      { x: 0, y: 12, z: -10, width: 24 },
      { x: 18, y: 18, z: 105, width: 22, bank: 4 },
      { x: 95, y: 26, z: 175, width: 21, bank: 10 },
      { x: 185, y: 22, z: 220, width: 21, bank: -6 },
      { x: 265, y: 14, z: 145, width: 21, bank: 11 },
      { x: 240, y: 10, z: 45, width: 20, bank: 8 },
      { x: 145, y: 14, z: 15, width: 20, noRail: true },
      { x: 195, y: 20, z: -85, width: 21, bank: -9 },
      { x: 245, y: 26, z: -195, width: 21, bank: 10 },
      { x: 150, y: 20, z: -265, width: 22, bank: 6 },
      { x: 55, y: 14, z: -245, width: 23, bank: 4 },
    ],
    boostPads: [
      { s: 0.1, lateral: 0, width: 6, length: 13 },
      { s: 0.3, lateral: -5, width: 5.5, length: 12 },
      { s: 0.54, lateral: 4, width: 5.5, length: 13 },
      { s: 0.72, lateral: -4, width: 5.5, length: 12 },
      { s: 0.89, lateral: 0, width: 6.5, length: 14 },
    ],
    gliderRamps: [{ s: 0.58, lateral: 0, width: 14, length: 12 }],
    itemRows: [0.14, 0.38, 0.65, 0.84],
    coinLines: [
      { sStart: 0.05, count: 4, lateral: -5 },
      { sStart: 0.24, count: 5, lateral: 5 },
      { sStart: 0.46, count: 4, lateral: 0 },
      { sStart: 0.79, count: 4, lateral: 5 },
    ],
    staffRecords: [
      { playerName: 'KHAN_LAVA', timeMs: 76500, bestLapMs: 24600, characterId: 'genghis', kartId: 'war_rig', cc: 150, badge: 'STAFF' },
      { playerName: 'ASH_KING', timeMs: 83000, bestLapMs: 26900, characterId: 'nobunaga', kartId: 'muscle_v8', cc: 150, badge: 'GOLD' },
      { playerName: 'EMBER_ACE', timeMs: 92000, bestLapMs: 29800, characterId: 'caesar', kartId: 'apex_gt', cc: 150, badge: 'SILVER' },
      { playerName: 'LAVA_SCOUT', timeMs: 103000, bestLapMs: 33400, characterId: 'washington', kartId: 'trophy_truck', cc: 150, badge: 'BRONZE' },
    ],
  },
  {
    id: 'rainbow',
    name: 'Starlight Rainbow',
    subtitle: 'Cosmic Stratosphere Sprint',
    theme: 'rainbow',
    difficulty: 'Expert',
    laps: 3,
    defaultWidth: 21,
    offRoadWidth: 0,
    musicThemeId: 'rainbow',
    skyTop: '#030014',
    skyBottom: '#1e0b4b',
    fogColor: '#090320',
    fogDensity: 0.0009,
    accentColor: '#f472b6',
    roadBaseColor: '#a855f7',
    roadStripeColor: '#fef08a',
    curbColorA: '#fde047',
    curbColorB: '#38bdf8',
    points: [
      { x: 0, y: 20, z: -155, width: 24, noRail: false },
      { x: 0, y: 22, z: 0, width: 23, noRail: false },
      { x: 15, y: 34, z: 145, width: 21, bank: 8, noRail: true },
      { x: 100, y: 48, z: 240, width: 20, bank: 14, noRail: true },
      { x: 215, y: 40, z: 225, width: 20, bank: 10, noRail: false },
      { x: 280, y: 22, z: 120, width: 21, bank: -8, noRail: true },
      { x: 210, y: 8, z: 20, width: 20, bank: 6, noRail: true },
      { x: 255, y: 28, z: -90, width: 21, bank: 12, noRail: false },
      { x: 215, y: 50, z: -215, width: 20, bank: 14, noRail: true },
      { x: 110, y: 42, z: -270, width: 21, bank: 8, noRail: true },
      { x: 25, y: 26, z: -235, width: 23, bank: 4, noRail: false },
    ],
    boostPads: [
      { s: 0.08, lateral: 0, width: 6, length: 13 },
      { s: 0.23, lateral: -5, width: 5.5, length: 13 },
      { s: 0.42, lateral: 4, width: 5.5, length: 13 },
      { s: 0.6, lateral: 0, width: 7, length: 14 },
      { s: 0.77, lateral: -4, width: 5.5, length: 13 },
      { s: 0.91, lateral: 4, width: 6, length: 13 },
    ],
    gliderRamps: [
      { s: 0.31, lateral: 0, width: 15, length: 13 },
      { s: 0.68, lateral: 0, width: 15, length: 13 },
    ],
    itemRows: [0.13, 0.39, 0.64, 0.87],
    coinLines: [
      { sStart: 0.03, count: 5, lateral: 0 },
      { sStart: 0.18, count: 4, lateral: 5 },
      { sStart: 0.5, count: 5, lateral: -4 },
      { sStart: 0.82, count: 5, lateral: 0 },
    ],
    staffRecords: [
      { playerName: 'STAR_MARIE', timeMs: 79200, bestLapMs: 25500, characterId: 'marie', kartId: 'lmp_jet', cc: 150, badge: 'STAFF' },
      { playerName: 'COSMIC_PRO', timeMs: 86500, bestLapMs: 27900, characterId: 'victoria', kartId: 'cyber_coupe', cc: 150, badge: 'GOLD' },
      { playerName: 'ORBIT_ACE', timeMs: 95000, bestLapMs: 30800, characterId: 'caesar', kartId: 'formula_gp', cc: 150, badge: 'SILVER' },
      { playerName: 'NOVA_KID', timeMs: 108000, bestLapMs: 35000, characterId: 'joan', kartId: 'superbike', cc: 150, badge: 'BRONZE' },
    ],
  },
];

export function getTrack(id: string): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

export function getCup(id: string): CupDef {
  return CUPS.find((c) => c.id === id) ?? CUPS[0];
}
