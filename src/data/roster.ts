export type WeightClass = 'Light' | 'Medium' | 'Heavy';

export type CharacterArchetype =
  | 'racer'
  | 'fox'
  | 'dino'
  | 'android'
  | 'sprite'
  | 'bear'
  | 'royal'
  | 'monkey'
  | 'phantom'
  | 'shark';

export type KartStyle =
  | 'standard'
  | 'f1'
  | 'beetle'
  | 'tank'
  | 'cyber'
  | 'buggy'
  | 'royal'
  | 'bike'
  | 'cloud'
  | 'apex';

export type WheelStyle =
  | 'standard'
  | 'roller'
  | 'monster'
  | 'cyber'
  | 'gold'
  | 'cushion'
  | 'slick'
  | 'spike'
  | 'whitewall'
  | 'wood';

export type GliderStyle =
  | 'wing'
  | 'canopy'
  | 'cloud'
  | 'delta'
  | 'butterfly'
  | 'parasol'
  | 'bat'
  | 'dart'
  | 'solar'
  | 'prism';

export interface Stats {
  speed: number;
  acceleration: number;
  weight: number;
  handling: number;
  traction: number;
  miniTurbo: number;
}

export interface CharacterSkin {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  visorOrEye: string;
  pattern: 'stripe' | 'solid' | 'gradient' | 'neon' | 'check' | 'royal';
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  weightClass: WeightClass;
  archetype: CharacterArchetype;
  stats: Stats;
  skins: [CharacterSkin, CharacterSkin, CharacterSkin];
}

export interface KartDef {
  id: string;
  name: string;
  tagline: string;
  style: KartStyle;
  primary: string;
  secondary: string;
  accent: string;
  stats: Stats;
}

export interface WheelDef {
  id: string;
  name: string;
  tagline: string;
  style: WheelStyle;
  tireColor: string;
  rimColor: string;
  accentColor: string;
  radius: number;
  width: number;
  stats: Stats;
}

export interface GliderDef {
  id: string;
  name: string;
  tagline: string;
  style: GliderStyle;
  primary: string;
  secondary: string;
  accent: string;
  stats: Stats;
}

export interface Loadout {
  characterId: string;
  skinIndex: 0 | 1 | 2;
  kartId: string;
  wheelId: string;
  gliderId: string;
}

export const DEFAULT_LOADOUT: Loadout = {
  characterId: 'blaze',
  skinIndex: 0,
  kartId: 'standard',
  wheelId: 'standard',
  gliderId: 'wing',
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'blaze',
    name: 'Blaze',
    title: 'Turbo Ace',
    weightClass: 'Medium',
    archetype: 'racer',
    stats: { speed: 6, acceleration: 6, weight: 5, handling: 6, traction: 6, miniTurbo: 6 },
    skins: [
      { id: 'blaze_classic', name: 'Classic Crimson', primary: '#e63946', secondary: '#1d3557', accent: '#ffd166', visorOrEye: '#00f5d4', pattern: 'stripe' },
      { id: 'blaze_solar', name: 'Solar Flare', primary: '#ff6b00', secondary: '#2b193d', accent: '#fff275', visorOrEye: '#ffffff', pattern: 'gradient' },
      { id: 'blaze_midnight', name: 'Midnight Racer', primary: '#1e293b', secondary: '#0f172a', accent: '#38bdf8', visorOrEye: '#f43f5e', pattern: 'neon' },
    ],
  },
  {
    id: 'pip',
    name: 'Pip',
    title: 'Drift Fox',
    weightClass: 'Light',
    archetype: 'fox',
    stats: { speed: 4, acceleration: 8, weight: 3, handling: 8, traction: 7, miniTurbo: 8 },
    skins: [
      { id: 'pip_amber', name: 'Amber Fox', primary: '#f47b20', secondary: '#fff3e0', accent: '#2b2d42', visorOrEye: '#10b981', pattern: 'solid' },
      { id: 'pip_arctic', name: 'Arctic Snow', primary: '#e2e8f0', secondary: '#94a3b8', accent: '#38bdf8', visorOrEye: '#0284c7', pattern: 'gradient' },
      { id: 'pip_sakura', name: 'Sakura Spirit', primary: '#ff7aa2', secondary: '#fff0f5', accent: '#8b2635', visorOrEye: '#fbbf24', pattern: 'check' },
    ],
  },
  {
    id: 'crag',
    name: 'Crag',
    title: 'Shell Crusher',
    weightClass: 'Heavy',
    archetype: 'dino',
    stats: { speed: 8, acceleration: 4, weight: 9, handling: 4, traction: 6, miniTurbo: 4 },
    skins: [
      { id: 'crag_emerald', name: 'Emerald Shell', primary: '#2a9d8f', secondary: '#e9c46a', accent: '#e76f51', visorOrEye: '#fef08a', pattern: 'solid' },
      { id: 'crag_magma', name: 'Magma Core', primary: '#3d1e1e', secondary: '#ff4500', accent: '#ffba08', visorOrEye: '#ffea00', pattern: 'neon' },
      { id: 'crag_obsidian', name: 'Obsidian Titan', primary: '#1f242d', secondary: '#4b5563', accent: '#a855f7', visorOrEye: '#22d3ee', pattern: 'stripe' },
    ],
  },
  {
    id: 'vex',
    name: 'Vex',
    title: 'Grid Synth',
    weightClass: 'Medium',
    archetype: 'android',
    stats: { speed: 7, acceleration: 6, weight: 5, handling: 6, traction: 5, miniTurbo: 6 },
    skins: [
      { id: 'vex_cobalt', name: 'Cobalt Circuit', primary: '#2563eb', secondary: '#e2e8f0', accent: '#00f5ff', visorOrEye: '#00f5ff', pattern: 'neon' },
      { id: 'vex_magenta', name: 'Cyber Magenta', primary: '#d946ef', secondary: '#1e1b4b', accent: '#facc15', visorOrEye: '#ff2e93', pattern: 'neon' },
      { id: 'vex_gold', name: 'Gold Protocol', primary: '#d4af37', secondary: '#111827', accent: '#fef08a', visorOrEye: '#10b981', pattern: 'royal' },
    ],
  },
  {
    id: 'lumi',
    name: 'Lumi',
    title: 'Star Sprite',
    weightClass: 'Light',
    archetype: 'sprite',
    stats: { speed: 5, acceleration: 9, weight: 2, handling: 9, traction: 6, miniTurbo: 9 },
    skins: [
      { id: 'lumi_cosmic', name: 'Cosmic Teal', primary: '#06b6d4', secondary: '#fef9c3', accent: '#6366f1', visorOrEye: '#fef08a', pattern: 'gradient' },
      { id: 'lumi_nebula', name: 'Nebula Rose', primary: '#f43f5e', secondary: '#f5d0fe', accent: '#38bdf8', visorOrEye: '#ffffff', pattern: 'gradient' },
      { id: 'lumi_supernova', name: 'Supernova Gold', primary: '#fbbf24', secondary: '#fffbeb', accent: '#ea580c', visorOrEye: '#06b6d4', pattern: 'royal' },
    ],
  },
  {
    id: 'bramble',
    name: 'Bramble',
    title: 'Trail Baron',
    weightClass: 'Heavy',
    archetype: 'bear',
    stats: { speed: 8, acceleration: 5, weight: 8, handling: 4, traction: 8, miniTurbo: 4 },
    skins: [
      { id: 'bramble_grizzly', name: 'Grizzly Leather', primary: '#7c4a2d', secondary: '#d9b38c', accent: '#b91c1c', visorOrEye: '#1e293b', pattern: 'solid' },
      { id: 'bramble_polar', name: 'Polar Frost', primary: '#f1f5f9', secondary: '#cbd5e1', accent: '#0284c7', visorOrEye: '#0f172a', pattern: 'stripe' },
      { id: 'bramble_honey', name: 'Honey Baron', primary: '#d97706', secondary: '#fde68a', accent: '#451a03', visorOrEye: '#fef08a', pattern: 'check' },
    ],
  },
  {
    id: 'zara',
    name: 'Zara',
    title: 'Crown Sovereign',
    weightClass: 'Medium',
    archetype: 'royal',
    stats: { speed: 6, acceleration: 6, weight: 6, handling: 7, traction: 6, miniTurbo: 6 },
    skins: [
      { id: 'zara_amethyst', name: 'Imperial Amethyst', primary: '#7c3aed', secondary: '#fde047', accent: '#f472b6', visorOrEye: '#e0f2fe', pattern: 'royal' },
      { id: 'zara_oasis', name: 'Sunlit Oasis', primary: '#0d9488', secondary: '#fbbf24', accent: '#fff7ed', visorOrEye: '#fef08a', pattern: 'royal' },
      { id: 'zara_emerald', name: 'Emerald Empress', primary: '#059669', secondary: '#facc15', accent: '#ecfdf5', visorOrEye: '#6ee7b7', pattern: 'gradient' },
    ],
  },
  {
    id: 'gears',
    name: 'Gears',
    title: 'Sky Mechanic',
    weightClass: 'Medium',
    archetype: 'monkey',
    stats: { speed: 5, acceleration: 7, weight: 5, handling: 7, traction: 7, miniTurbo: 7 },
    skins: [
      { id: 'gears_brass', name: 'Brass Wrench', primary: '#92400e', secondary: '#fcd34d', accent: '#0ea5e9', visorOrEye: '#e0f2fe', pattern: 'stripe' },
      { id: 'gears_copper', name: 'Copper Coal', primary: '#b45309', secondary: '#44403c', accent: '#fb923c', visorOrEye: '#fef08a', pattern: 'check' },
      { id: 'gears_mint', name: 'Mint Clockwork', primary: '#10b981', secondary: '#fef3c7', accent: '#b45309', visorOrEye: '#38bdf8', pattern: 'solid' },
    ],
  },
  {
    id: 'shade',
    name: 'Shade',
    title: 'Night Phantom',
    weightClass: 'Heavy',
    archetype: 'phantom',
    stats: { speed: 9, acceleration: 4, weight: 7, handling: 5, traction: 4, miniTurbo: 6 },
    skins: [
      { id: 'shade_spectral', name: 'Spectral Violet', primary: '#4c1d95', secondary: '#1e1b4b', accent: '#c084fc', visorOrEye: '#facc15', pattern: 'gradient' },
      { id: 'shade_ecto', name: 'Ectoplasm Lime', primary: '#14532d', secondary: '#052e16', accent: '#4ade80', visorOrEye: '#a3e635', pattern: 'neon' },
      { id: 'shade_crimson', name: 'Crimson Wraith', primary: '#7f1d1d', secondary: '#18181b', accent: '#f87171', visorOrEye: '#fef08a', pattern: 'neon' },
    ],
  },
  {
    id: 'tide',
    name: 'Tide',
    title: 'Apex Fin',
    weightClass: 'Heavy',
    archetype: 'shark',
    stats: { speed: 8, acceleration: 5, weight: 8, handling: 5, traction: 6, miniTurbo: 5 },
    skins: [
      { id: 'tide_reef', name: 'Ocean Reef', primary: '#0284c7', secondary: '#e0f2fe', accent: '#facc15', visorOrEye: '#0f172a', pattern: 'stripe' },
      { id: 'tide_coral', name: 'Coral Sunset', primary: '#f97316', secondary: '#ffedd5', accent: '#06b6d4', visorOrEye: '#1e293b', pattern: 'gradient' },
      { id: 'tide_abyss', name: 'Abyssal Neon', primary: '#0f172a', secondary: '#334155', accent: '#22d3ee', visorOrEye: '#f43f5e', pattern: 'neon' },
    ],
  },
];

export const KARTS: KartDef[] = [
  { id: 'standard', name: 'Standard GP', tagline: 'Balanced arcade legend', style: 'standard', primary: '#ef4444', secondary: '#f8fafc', accent: '#facc15', stats: { speed: 6, acceleration: 6, weight: 5, handling: 6, traction: 6, miniTurbo: 6 } },
  { id: 'mach_wedge', name: 'Mach Wedge', tagline: 'Razor-sharp F1 straight-line speed', style: 'f1', primary: '#0ea5e9', secondary: '#0f172a', accent: '#38bdf8', stats: { speed: 9, acceleration: 4, weight: 6, handling: 5, traction: 5, miniTurbo: 4 } },
  { id: 'bumble_buggy', name: 'Bumble Buggy', tagline: 'Snappy cornering & rapid boosts', style: 'beetle', primary: '#fbbf24', secondary: '#1f2937', accent: '#ffffff', stats: { speed: 4, acceleration: 9, weight: 3, handling: 8, traction: 7, miniTurbo: 9 } },
  { id: 'iron_bruiser', name: 'Iron Bruiser', tagline: 'Heavy armor shrugs off bumps', style: 'tank', primary: '#4b5563', secondary: '#1f2937', accent: '#f97316', stats: { speed: 8, acceleration: 3, weight: 10, handling: 4, traction: 6, miniTurbo: 4 } },
  { id: 'cyber_viper', name: 'Cyber Viper', tagline: 'Neon aero splitter for drift masters', style: 'cyber', primary: '#1e1b4b', secondary: '#ec4899', accent: '#00f5ff', stats: { speed: 8, acceleration: 6, weight: 5, handling: 7, traction: 4, miniTurbo: 7 } },
  { id: 'dune_hopper', name: 'Dune Hopper', tagline: 'All-terrain rally suspension', style: 'buggy', primary: '#ea580c', secondary: '#292524', accent: '#84cc16', stats: { speed: 5, acceleration: 7, weight: 5, handling: 6, traction: 10, miniTurbo: 6 } },
  { id: 'royal_carriage', name: 'Royal Carriage', tagline: 'Gilded speed with effortless glide', style: 'royal', primary: '#7e22ce', secondary: '#facc15', accent: '#fdf4ff', stats: { speed: 7, acceleration: 6, weight: 7, handling: 6, traction: 5, miniTurbo: 6 } },
  { id: 'turbo_bike', name: 'Turbo Bike', tagline: 'Lean, agile twin-pipe sprinter', style: 'bike', primary: '#16a34a', secondary: '#f8fafc', accent: '#f43f5e', stats: { speed: 6, acceleration: 8, weight: 3, handling: 9, traction: 6, miniTurbo: 8 } },
  { id: 'cloud_cruiser', name: 'Cloud Cruiser', tagline: 'Retro tailfins & silky drift arcs', style: 'cloud', primary: '#e0f2fe', secondary: '#38bdf8', accent: '#f59e0b', stats: { speed: 5, acceleration: 8, weight: 4, handling: 8, traction: 7, miniTurbo: 8 } },
  { id: 'apex_prototype', name: 'Apex Prototype', tagline: 'Carbon hyper-kart built to dominate', style: 'apex', primary: '#111827', secondary: '#dc2626', accent: '#f8fafc', stats: { speed: 9, acceleration: 5, weight: 7, handling: 6, traction: 6, miniTurbo: 6 } },
];

export const WHEELS: WheelDef[] = [
  { id: 'standard', name: 'Standard Slicks', tagline: 'Reliable grip anywhere', style: 'standard', tireColor: '#1f2937', rimColor: '#e2e8f0', accentColor: '#ef4444', radius: 0.42, width: 0.34, stats: { speed: 6, acceleration: 6, weight: 5, handling: 6, traction: 6, miniTurbo: 6 } },
  { id: 'roller', name: 'Roller Minis', tagline: 'Tiny rims, huge mini-turbos', style: 'roller', tireColor: '#e11d48', rimColor: '#fde047', accentColor: '#ffffff', radius: 0.34, width: 0.32, stats: { speed: 3, acceleration: 10, weight: 2, handling: 9, traction: 7, miniTurbo: 10 } },
  { id: 'monster', name: 'Monster Treads', tagline: 'Crushes dirt & grass', style: 'monster', tireColor: '#18181b', rimColor: '#f97316', accentColor: '#facc15', radius: 0.54, width: 0.48, stats: { speed: 7, acceleration: 3, weight: 10, handling: 3, traction: 9, miniTurbo: 4 } },
  { id: 'cyber', name: 'Cyber Discs', tagline: 'Glowing gyro-stabilized hubs', style: 'cyber', tireColor: '#0f172a', rimColor: '#06b6d4', accentColor: '#ec4899', radius: 0.43, width: 0.35, stats: { speed: 8, acceleration: 5, weight: 5, handling: 7, traction: 5, miniTurbo: 6 } },
  { id: 'gold', name: 'Gold Alloys', tagline: 'Championship prestige speed', style: 'gold', tireColor: '#171717', rimColor: '#facc15', accentColor: '#fef08a', radius: 0.44, width: 0.36, stats: { speed: 8, acceleration: 6, weight: 7, handling: 5, traction: 5, miniTurbo: 5 } },
  { id: 'cushion', name: 'Cushion Softs', tagline: 'Floaty off-road comfort', style: 'cushion', tireColor: '#e2e8f0', rimColor: '#38bdf8', accentColor: '#0284c7', radius: 0.47, width: 0.44, stats: { speed: 4, acceleration: 8, weight: 5, handling: 8, traction: 10, miniTurbo: 7 } },
  { id: 'slick', name: 'Slick Pro', tagline: 'Pure asphalt top speed', style: 'slick', tireColor: '#0a0a0a', rimColor: '#94a3b8', accentColor: '#f43f5e', radius: 0.41, width: 0.40, stats: { speed: 10, acceleration: 5, weight: 6, handling: 5, traction: 3, miniTurbo: 5 } },
  { id: 'spike', name: 'Crimson Spikes', tagline: 'Aggressive bite & traction', style: 'spike', tireColor: '#7f1d1d', rimColor: '#fca5a5', accentColor: '#fbbf24', radius: 0.45, width: 0.38, stats: { speed: 7, acceleration: 5, weight: 7, handling: 6, traction: 8, miniTurbo: 5 } },
  { id: 'whitewall', name: 'Retro Whitewalls', tagline: 'Smooth vintage cruising', style: 'whitewall', tireColor: '#1f2937', rimColor: '#f8fafc', accentColor: '#0d9488', radius: 0.43, width: 0.34, stats: { speed: 5, acceleration: 7, weight: 5, handling: 7, traction: 7, miniTurbo: 7 } },
  { id: 'wood', name: 'Woodland Spokes', tagline: 'Carved oak & iron bands', style: 'wood', tireColor: '#451a03', rimColor: '#b45309', accentColor: '#fde68a', radius: 0.46, width: 0.32, stats: { speed: 5, acceleration: 7, weight: 6, handling: 6, traction: 9, miniTurbo: 6 } },
];

export const GLIDERS: GliderDef[] = [
  { id: 'wing', name: 'Super Wing', tagline: 'Classic soaring wing', style: 'wing', primary: '#ef4444', secondary: '#ffffff', accent: '#facc15', stats: { speed: 6, acceleration: 6, weight: 6, handling: 6, traction: 6, miniTurbo: 6 } },
  { id: 'canopy', name: 'Para-Canopy', tagline: 'Extra lift for long jumps', style: 'canopy', primary: '#0ea5e9', secondary: '#f8fafc', accent: '#f97316', stats: { speed: 4, acceleration: 8, weight: 4, handling: 8, traction: 6, miniTurbo: 8 } },
  { id: 'cloud', name: 'Cloud Kite', tagline: 'Featherlight air control', style: 'cloud', primary: '#f8fafc', secondary: '#bae6fd', accent: '#fbbf24', stats: { speed: 4, acceleration: 9, weight: 3, handling: 9, traction: 7, miniTurbo: 9 } },
  { id: 'delta', name: 'Jet Delta', tagline: 'High-speed swept wing', style: 'delta', primary: '#1e293b', secondary: '#38bdf8', accent: '#f43f5e', stats: { speed: 9, acceleration: 4, weight: 7, handling: 5, traction: 5, miniTurbo: 5 } },
  { id: 'butterfly', name: 'Butterfly Bloom', tagline: 'Vibrant sculpted sails', style: 'butterfly', primary: '#ec4899', secondary: '#facc15', accent: '#a855f7', stats: { speed: 5, acceleration: 8, weight: 4, handling: 8, traction: 7, miniTurbo: 8 } },
  { id: 'parasol', name: 'Royal Parasol', tagline: 'Regal grace in the sky', style: 'parasol', primary: '#7e22ce', secondary: '#fde047', accent: '#ffffff', stats: { speed: 5, acceleration: 7, weight: 5, handling: 7, traction: 8, miniTurbo: 6 } },
  { id: 'bat', name: 'Bat Shroud', tagline: 'Midnight glider stability', style: 'bat', primary: '#18181b', secondary: '#581c87', accent: '#c084fc', stats: { speed: 8, acceleration: 5, weight: 7, handling: 6, traction: 5, miniTurbo: 6 } },
  { id: 'dart', name: 'Paper Dart', tagline: 'Ultra-crisp razor glides', style: 'dart', primary: '#f1f5f9', secondary: '#e2e8f0', accent: '#ef4444', stats: { speed: 6, acceleration: 8, weight: 2, handling: 9, traction: 6, miniTurbo: 8 } },
  { id: 'solar', name: 'Solar Sail', tagline: 'Golden photon thrust', style: 'solar', primary: '#f59e0b', secondary: '#fef08a', accent: '#06b6d4', stats: { speed: 8, acceleration: 6, weight: 6, handling: 6, traction: 6, miniTurbo: 7 } },
  { id: 'prism', name: 'Holo-Prism', tagline: 'Refracted cosmic energy', style: 'prism', primary: '#06b6d4', secondary: '#a855f7', accent: '#f43f5e', stats: { speed: 7, acceleration: 7, weight: 5, handling: 7, traction: 6, miniTurbo: 8 } },
];

export function getCharacter(id: string): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}
export function getKart(id: string): KartDef {
  return KARTS.find((k) => k.id === id) ?? KARTS[0];
}
export function getWheel(id: string): WheelDef {
  return WHEELS.find((w) => w.id === id) ?? WHEELS[0];
}
export function getGlider(id: string): GliderDef {
  return GLIDERS.find((g) => g.id === id) ?? GLIDERS[0];
}

export function computeComboStats(loadout: Loadout): Stats {
  const c = getCharacter(loadout.characterId).stats;
  const k = getKart(loadout.kartId).stats;
  const w = getWheel(loadout.wheelId).stats;
  const g = getGlider(loadout.gliderId).stats;

  // Weighted average yielding 1..10 range
  const blend = (cv: number, kv: number, wv: number, gv: number) =>
    Math.max(1, Math.min(10, Math.round((cv * 0.34 + kv * 0.32 + wv * 0.22 + gv * 0.12) * 10) / 10));

  return {
    speed: blend(c.speed, k.speed, w.speed, g.speed),
    acceleration: blend(c.acceleration, k.acceleration, w.acceleration, g.acceleration),
    weight: blend(c.weight, k.weight, w.weight, g.weight),
    handling: blend(c.handling, k.handling, w.handling, g.handling),
    traction: blend(c.traction, k.traction, w.traction, g.traction),
    miniTurbo: blend(c.miniTurbo, k.miniTurbo, w.miniTurbo, g.miniTurbo),
  };
}

export function randomLoadout(seed?: number): Loadout {
  const rng = seed !== undefined ? mulberry32(seed) : Math.random;
  return {
    characterId: CHARACTERS[Math.floor(rng() * CHARACTERS.length)].id,
    skinIndex: Math.floor(rng() * 3) as 0 | 1 | 2,
    kartId: KARTS[Math.floor(rng() * KARTS.length)].id,
    wheelId: WHEELS[Math.floor(rng() * WHEELS.length)].id,
    gliderId: GLIDERS[Math.floor(rng() * GLIDERS.length)].id,
  };
}

function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildAIRivalLoadouts(playerLoadout: Loadout, count = 7): Loadout[] {
  const availableChars = CHARACTERS.filter((c) => c.id !== playerLoadout.characterId);
  // Shuffle deterministically-ish with randomness
  const pool = [...availableChars].sort(() => Math.random() - 0.5);
  const rivals: Loadout[] = [];
  for (let i = 0; i < count; i++) {
    const ch = pool[i % pool.length];
    rivals.push({
      characterId: ch.id,
      skinIndex: Math.floor(Math.random() * 3) as 0 | 1 | 2,
      kartId: KARTS[(i * 3 + Math.floor(Math.random() * 3)) % KARTS.length].id,
      wheelId: WHEELS[(i * 2 + Math.floor(Math.random() * 4)) % WHEELS.length].id,
      gliderId: GLIDERS[(i * 4 + Math.floor(Math.random() * 3)) % GLIDERS.length].id,
    });
  }
  return rivals;
}
