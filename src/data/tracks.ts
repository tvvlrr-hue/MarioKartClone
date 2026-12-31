export type TrackTheme = 'sunburst' | 'neon' | 'magma' | 'rainbow';
export type CCClass = 50 | 100 | 150 | 200;

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  width?: number;
  bank?: number; // degrees
  noRail?: boolean; // true = open void edge
}

export interface FeatureRange {
  s: number; // normalized [0, 1)
  lateral?: number; // offset from center in world units (0 = center)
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
  itemRows: number[]; // normalized s positions
  coinLines: { sStart: number; count: number; lateral: number }[];
  staffRecords: TrackRecordSeed[];
}

export const CC_MULTIPLIERS: Record<CCClass, number> = {
  50: 0.78,
  100: 0.90,
  150: 1.0,
  200: 1.18,
};

export const TRACKS: TrackDef[] = [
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
      { s: 0.12, lateral: -5, width: 5, length: 12 },
      { s: 0.34, lateral: 5, width: 5, length: 12 },
      { s: 0.56, lateral: 0, width: 6, length: 13 },
      { s: 0.78, lateral: -6, width: 5, length: 12 },
      { s: 0.90, lateral: 4, width: 5, length: 12 },
    ],
    gliderRamps: [
      { s: 0.45, lateral: 0, width: 14, length: 12 },
    ],
    itemRows: [0.16, 0.40, 0.68, 0.86],
    coinLines: [
      { sStart: 0.05, count: 4, lateral: 5 },
      { sStart: 0.25, count: 5, lateral: -4 },
      { sStart: 0.62, count: 4, lateral: 6 },
      { sStart: 0.82, count: 4, lateral: 0 },
    ],
    staffRecords: [
      { playerName: 'SHELL_ACE', timeMs: 68400, bestLapMs: 21900, characterId: 'blaze', kartId: 'apex_prototype', cc: 150, badge: 'STAFF' },
      { playerName: 'GOLD_CUP', timeMs: 74500, bestLapMs: 24100, characterId: 'zara', kartId: 'royal_carriage', cc: 150, badge: 'GOLD' },
      { playerName: 'SILVER_LINE', timeMs: 82000, bestLapMs: 26500, characterId: 'pip', kartId: 'bumble_buggy', cc: 150, badge: 'SILVER' },
      { playerName: 'BRONZE_LAP', timeMs: 92000, bestLapMs: 29800, characterId: 'bramble', kartId: 'standard', cc: 150, badge: 'BRONZE' },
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
      { s: 0.09, lateral: -6, width: 5, length: 13 },
      { s: 0.09, lateral: 6, width: 5, length: 13 },
      { s: 0.28, lateral: 0, width: 6, length: 14 },
      { s: 0.49, lateral: -5, width: 5, length: 13 },
      { s: 0.66, lateral: 5, width: 5, length: 13 },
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
      { playerName: 'CYBER_VEX', timeMs: 73200, bestLapMs: 23500, characterId: 'vex', kartId: 'cyber_viper', cc: 150, badge: 'STAFF' },
      { playerName: 'NEON_GHOST', timeMs: 79800, bestLapMs: 25800, characterId: 'shade', kartId: 'mach_wedge', cc: 150, badge: 'GOLD' },
      { playerName: 'SYNTH_RUN', timeMs: 88000, bestLapMs: 28500, characterId: 'lumi', kartId: 'cloud_cruiser', cc: 150, badge: 'SILVER' },
      { playerName: 'GRID_ROOK', timeMs: 99000, bestLapMs: 32000, characterId: 'gears', kartId: 'turbo_bike', cc: 150, badge: 'BRONZE' },
    ],
  },
  {
    id: 'magma',
    name: 'Magma Caldera',
    subtitle: 'Volcanic Fortress Gauntlet',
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
      { s: 0.10, lateral: 0, width: 6, length: 12 },
      { s: 0.30, lateral: -5, width: 5, length: 11 },
      { s: 0.54, lateral: 4, width: 5, length: 12 },
      { s: 0.72, lateral: -4, width: 5, length: 11 },
      { s: 0.89, lateral: 0, width: 6, length: 13 },
    ],
    gliderRamps: [
      { s: 0.58, lateral: 0, width: 14, length: 12 },
    ],
    itemRows: [0.14, 0.38, 0.65, 0.84],
    coinLines: [
      { sStart: 0.05, count: 4, lateral: -5 },
      { sStart: 0.24, count: 5, lateral: 5 },
      { sStart: 0.46, count: 4, lateral: 0 },
      { sStart: 0.79, count: 4, lateral: 5 },
    ],
    staffRecords: [
      { playerName: 'MAGMA_CRAG', timeMs: 76500, bestLapMs: 24600, characterId: 'crag', kartId: 'iron_bruiser', cc: 150, badge: 'STAFF' },
      { playerName: 'ASH_KING', timeMs: 83000, bestLapMs: 26900, characterId: 'tide', kartId: 'apex_prototype', cc: 150, badge: 'GOLD' },
      { playerName: 'EMBER_FOX', timeMs: 92000, bestLapMs: 29800, characterId: 'blaze', kartId: 'standard', cc: 150, badge: 'SILVER' },
      { playerName: 'LAVA_SCOUT', timeMs: 103000, bestLapMs: 33400, characterId: 'bramble', kartId: 'dune_hopper', cc: 150, badge: 'BRONZE' },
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
      { s: 0.23, lateral: -5, width: 5, length: 12 },
      { s: 0.42, lateral: 4, width: 5, length: 12 },
      { s: 0.60, lateral: 0, width: 7, length: 14 },
      { s: 0.77, lateral: -4, width: 5, length: 12 },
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
      { sStart: 0.50, count: 5, lateral: -4 },
      { sStart: 0.82, count: 5, lateral: 0 },
    ],
    staffRecords: [
      { playerName: 'STAR_LUMI', timeMs: 79200, bestLapMs: 25500, characterId: 'lumi', kartId: 'apex_prototype', cc: 150, badge: 'STAFF' },
      { playerName: 'COSMIC_PRO', timeMs: 86500, bestLapMs: 27900, characterId: 'zara', kartId: 'cyber_viper', cc: 150, badge: 'GOLD' },
      { playerName: 'ORBIT_ACE', timeMs: 95000, bestLapMs: 30800, characterId: 'vex', kartId: 'mach_wedge', cc: 150, badge: 'SILVER' },
      { playerName: 'NOVA_KID', timeMs: 108000, bestLapMs: 35000, characterId: 'pip', kartId: 'cloud_cruiser', cc: 150, badge: 'BRONZE' },
    ],
  },
];

export function getTrack(id: string): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}
