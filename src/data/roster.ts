export type WeightClass = 'Light' | 'Medium' | 'Heavy';

export type CharacterArchetype =
  | 'caesar'
  | 'cleopatra'
  | 'napoleon'
  | 'lincoln'
  | 'victoria'
  | 'nobunaga'
  | 'genghis'
  | 'washington'
  | 'joan'
  | 'marie';

export type KartStyle =
  | 'supercar'
  | 'muscle'
  | 'f1'
  | 'rally'
  | 'moto'
  | 'cyber'
  | 'truck'
  | 'roadster'
  | 'warrig'
  | 'lmp';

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
  characterId: 'caesar',
  skinIndex: 0,
  kartId: 'apex_gt',
  wheelId: 'slick',
  gliderId: 'delta',
};

// 10 Chibi Historical World Leaders (Civilization-inspired miniature legends!)
export const CHARACTERS: CharacterDef[] = [
  {
    id: 'caesar',
    name: 'Julius Caesar',
    title: 'Roman Emperor',
    weightClass: 'Medium',
    archetype: 'caesar',
    stats: { speed: 6, acceleration: 6, weight: 6, handling: 6, traction: 6, miniTurbo: 6 },
    skins: [
      { id: 'caesar_purple', name: 'Imperial Purple', primary: '#7e22ce', secondary: '#fef9c3', accent: '#facc15', visorOrEye: '#1e293b', pattern: 'royal' },
      { id: 'caesar_ivory', name: 'Senate Ivory', primary: '#f8fafc', secondary: '#dc2626', accent: '#f59e0b', visorOrEye: '#1e293b', pattern: 'stripe' },
      { id: 'caesar_gold', name: 'Golden Triumph', primary: '#d97706', secondary: '#7f1d1d', accent: '#fef08a', visorOrEye: '#0f172a', pattern: 'royal' },
    ],
  },
  {
    id: 'cleopatra',
    name: 'Cleopatra',
    title: 'Queen of the Nile',
    weightClass: 'Light',
    archetype: 'cleopatra',
    stats: { speed: 5, acceleration: 8, weight: 3, handling: 8, traction: 7, miniTurbo: 8 },
    skins: [
      { id: 'cleo_gold', name: 'Nile Gold', primary: '#f59e0b', secondary: '#1d4ed8', accent: '#fef08a', visorOrEye: '#0f172a', pattern: 'royal' },
      { id: 'cleo_lapis', name: 'Lapis Queen', primary: '#0284c7', secondary: '#f8fafc', accent: '#facc15', visorOrEye: '#0f172a', pattern: 'stripe' },
      { id: 'cleo_emerald', name: 'Emerald Pharaoh', primary: '#059669', secondary: '#1e293b', accent: '#fde047', visorOrEye: '#fef08a', pattern: 'gradient' },
    ],
  },
  {
    id: 'napoleon',
    name: 'Napoleon',
    title: 'Petit Général',
    weightClass: 'Light',
    archetype: 'napoleon',
    stats: { speed: 5, acceleration: 9, weight: 3, handling: 9, traction: 6, miniTurbo: 9 },
    skins: [
      { id: 'nap_blue', name: 'Grand Armée Blue', primary: '#1e3a8a', secondary: '#f8fafc', accent: '#ef4444', visorOrEye: '#0f172a', pattern: 'stripe' },
      { id: 'nap_crimson', name: 'Imperial Crimson', primary: '#b91c1c', secondary: '#1e293b', accent: '#facc15', visorOrEye: '#0f172a', pattern: 'royal' },
      { id: 'nap_gold', name: 'Corsican Gold', primary: '#d4af37', secondary: '#172554', accent: '#fef9c3', visorOrEye: '#0f172a', pattern: 'check' },
    ],
  },
  {
    id: 'lincoln',
    name: 'Abe Lincoln',
    title: 'Rail-Splitter',
    weightClass: 'Heavy',
    archetype: 'lincoln',
    stats: { speed: 8, acceleration: 5, weight: 8, handling: 5, traction: 8, miniTurbo: 5 },
    skins: [
      { id: 'abe_charcoal', name: 'Union Charcoal', primary: '#1e293b', secondary: '#f8fafc', accent: '#94a3b8', visorOrEye: '#0f172a', pattern: 'solid' },
      { id: 'abe_copper', name: 'Copper Penny', primary: '#b45309', secondary: '#fef3c7', accent: '#451a03', visorOrEye: '#1c1917', pattern: 'gradient' },
      { id: 'abe_tux', name: 'Midnight Tux', primary: '#0f172a', secondary: '#38bdf8', accent: '#facc15', visorOrEye: '#e0f2fe', pattern: 'neon' },
    ],
  },
  {
    id: 'victoria',
    name: 'Queen Victoria',
    title: 'Royal Sovereign',
    weightClass: 'Medium',
    archetype: 'victoria',
    stats: { speed: 6, acceleration: 7, weight: 5, handling: 7, traction: 6, miniTurbo: 6 },
    skins: [
      { id: 'vic_crimson', name: 'Crown Crimson', primary: '#9f1239', secondary: '#f8fafc', accent: '#facc15', visorOrEye: '#1e293b', pattern: 'royal' },
      { id: 'vic_sapphire', name: 'Royal Sapphire', primary: '#1d4ed8', secondary: '#e0f2fe', accent: '#fde047', visorOrEye: '#0f172a', pattern: 'royal' },
      { id: 'vic_jubilee', name: 'Jubilee Gold', primary: '#ca8a04', secondary: '#f8fafc', accent: '#be123c', visorOrEye: '#1e293b', pattern: 'check' },
    ],
  },
  {
    id: 'nobunaga',
    name: 'Oda Nobunaga',
    title: 'Demon Shogun',
    weightClass: 'Medium',
    archetype: 'nobunaga',
    stats: { speed: 8, acceleration: 6, weight: 6, handling: 6, traction: 5, miniTurbo: 7 },
    skins: [
      { id: 'oda_crimson', name: 'Crimson Shogun', primary: '#dc2626', secondary: '#18181b', accent: '#facc15', visorOrEye: '#fef08a', pattern: 'stripe' },
      { id: 'oda_ronin', name: 'Obsidian Ronin', primary: '#18181b', secondary: '#7f1d1d', accent: '#e2e8f0', visorOrEye: '#f87171', pattern: 'neon' },
      { id: 'oda_jade', name: 'Jade Daimyo', primary: '#047857', secondary: '#0f172a', accent: '#fbbf24', visorOrEye: '#fde047', pattern: 'royal' },
    ],
  },
  {
    id: 'genghis',
    name: 'Genghis Khan',
    title: 'Steppe Warlord',
    weightClass: 'Heavy',
    archetype: 'genghis',
    stats: { speed: 9, acceleration: 4, weight: 9, handling: 4, traction: 7, miniTurbo: 5 },
    skins: [
      { id: 'gk_bronze', name: 'Steppe Bronze', primary: '#92400e', secondary: '#fef3c7', accent: '#dc2626', visorOrEye: '#1c1917', pattern: 'solid' },
      { id: 'gk_storm', name: 'Storm Silver', primary: '#475569', secondary: '#e2e8f0', accent: '#38bdf8', visorOrEye: '#0f172a', pattern: 'stripe' },
      { id: 'gk_horde', name: 'Golden Horde', primary: '#eab308', secondary: '#451a03', accent: '#ef4444', visorOrEye: '#1c1917', pattern: 'royal' },
    ],
  },
  {
    id: 'washington',
    name: 'G. Washington',
    title: 'Founding Commander',
    weightClass: 'Medium',
    archetype: 'washington',
    stats: { speed: 6, acceleration: 6, weight: 6, handling: 7, traction: 7, miniTurbo: 6 },
    skins: [
      { id: 'gw_navy', name: 'Continental Navy', primary: '#1e3a8a', secondary: '#fef3c7', accent: '#f59e0b', visorOrEye: '#0f172a', pattern: 'stripe' },
      { id: 'gw_frost', name: 'Valley Frost', primary: '#334155', secondary: '#e2e8f0', accent: '#38bdf8', visorOrEye: '#0f172a', pattern: 'gradient' },
      { id: 'gw_gold', name: 'Mt. Vernon Gold', primary: '#b45309', secondary: '#172554', accent: '#fef08a', visorOrEye: '#0f172a', pattern: 'royal' },
    ],
  },
  {
    id: 'joan',
    name: 'Joan of Arc',
    title: 'Maid of Orléans',
    weightClass: 'Light',
    archetype: 'joan',
    stats: { speed: 6, acceleration: 8, weight: 4, handling: 8, traction: 6, miniTurbo: 8 },
    skins: [
      { id: 'joan_silver', name: 'Orléans Silver', primary: '#cbd5e1', secondary: '#1d4ed8', accent: '#facc15', visorOrEye: '#38bdf8', pattern: 'stripe' },
      { id: 'joan_gold', name: 'Radiant Gold', primary: '#f59e0b', secondary: '#f8fafc', accent: '#ef4444', visorOrEye: '#fef08a', pattern: 'royal' },
      { id: 'joan_azure', name: 'Azure Banner', primary: '#0284c7', secondary: '#f8fafc', accent: '#fde047', visorOrEye: '#e0f2fe', pattern: 'gradient' },
    ],
  },
  {
    id: 'marie',
    name: 'Marie Antoinette',
    title: 'Versailles Icon',
    weightClass: 'Light',
    archetype: 'marie',
    stats: { speed: 4, acceleration: 9, weight: 2, handling: 9, traction: 7, miniTurbo: 9 },
    skins: [
      { id: 'marie_rose', name: 'Versailles Rose', primary: '#ec4899', secondary: '#fff0f5', accent: '#facc15', visorOrEye: '#1e293b', pattern: 'check' },
      { id: 'marie_blue', name: 'Powder Blue', primary: '#38bdf8', secondary: '#f8fafc', accent: '#f472b6', visorOrEye: '#0f172a', pattern: 'gradient' },
      { id: 'marie_ivory', name: 'Gilded Ivory', primary: '#fef3c7', secondary: '#eab308', accent: '#be185d', visorOrEye: '#1e293b', pattern: 'royal' },
    ],
  },
];

// 10 Realistic Sculpted Cars, Trucks, Formula Racers & Superbike!
export const KARTS: KartDef[] = [
  { id: 'apex_gt', name: 'Apex GT Supercar', tagline: 'Low-slung Italian hypercar', style: 'supercar', primary: '#ef4444', secondary: '#111827', accent: '#facc15', stats: { speed: 9, acceleration: 6, weight: 6, handling: 7, traction: 5, miniTurbo: 6 } },
  { id: 'muscle_v8', name: 'V8 Muscle Charger', tagline: 'Blower scoop & brute torque', style: 'muscle', primary: '#ea580c', secondary: '#18181b', accent: '#e2e8f0', stats: { speed: 8, acceleration: 7, weight: 8, handling: 5, traction: 5, miniTurbo: 6 } },
  { id: 'formula_gp', name: 'Formula GP Racer', tagline: 'Pure downforce & apex speed', style: 'f1', primary: '#0ea5e9', secondary: '#0f172a', accent: '#38bdf8', stats: { speed: 10, acceleration: 5, weight: 5, handling: 7, traction: 5, miniTurbo: 5 } },
  { id: 'rally_wrc', name: 'Rally Turbo WRC', tagline: 'Widebody dirt-ripping beast', style: 'rally', primary: '#1d4ed8', secondary: '#f8fafc', accent: '#facc15', stats: { speed: 6, acceleration: 8, weight: 5, handling: 8, traction: 10, miniTurbo: 7 } },
  { id: 'superbike', name: 'Superbike Moto-X', tagline: 'Leaning 2-wheel street rocket', style: 'moto', primary: '#16a34a', secondary: '#0f172a', accent: '#4ade80', stats: { speed: 8, acceleration: 9, weight: 2, handling: 10, traction: 5, miniTurbo: 9 } },
  { id: 'cyber_coupe', name: 'Cyber Interceptor', tagline: 'Neon wedge hyper-coupe', style: 'cyber', primary: '#1e1b4b', secondary: '#ec4899', accent: '#00f5ff', stats: { speed: 9, acceleration: 6, weight: 5, handling: 7, traction: 5, miniTurbo: 7 } },
  { id: 'trophy_truck', name: 'Baja Trophy Truck', tagline: 'Off-road suspension monster', style: 'truck', primary: '#f59e0b', secondary: '#1c1917', accent: '#fef08a', stats: { speed: 6, acceleration: 6, weight: 9, handling: 5, traction: 10, miniTurbo: 5 } },
  { id: 'roadster', name: 'Classic 60s Roadster', tagline: 'Open-top chrome grand tourer', style: 'roadster', primary: '#be123c', secondary: '#f8fafc', accent: '#e2e8f0', stats: { speed: 7, acceleration: 7, weight: 5, handling: 8, traction: 6, miniTurbo: 8 } },
  { id: 'war_rig', name: 'Twisted War-Rig', tagline: 'Armored plow & rocket racks', style: 'warrig', primary: '#374151', secondary: '#111827', accent: '#ff5500', stats: { speed: 8, acceleration: 4, weight: 10, handling: 4, traction: 7, miniTurbo: 4 } },
  { id: 'lmp_jet', name: 'Le Mans Hyper-Jet', tagline: 'Endurance canopy prototype', style: 'lmp', primary: '#f8fafc', secondary: '#dc2626', accent: '#0f172a', stats: { speed: 10, acceleration: 6, weight: 6, handling: 6, traction: 6, miniTurbo: 6 } },
];

export const WHEELS: WheelDef[] = [
  { id: 'slick', name: 'Slick Pro', tagline: 'Pure asphalt top speed', style: 'slick', tireColor: '#0a0a0a', rimColor: '#cbd5e1', accentColor: '#ef4444', radius: 0.44, width: 0.38, stats: { speed: 10, acceleration: 5, weight: 6, handling: 6, traction: 4, miniTurbo: 5 } },
  { id: 'standard', name: 'Standard GP', tagline: 'Balanced multi-spoke grip', style: 'standard', tireColor: '#1f2937', rimColor: '#e2e8f0', accentColor: '#ef4444', radius: 0.44, width: 0.34, stats: { speed: 6, acceleration: 6, weight: 5, handling: 6, traction: 6, miniTurbo: 6 } },
  { id: 'roller', name: 'Street Low-Pro', tagline: 'Rapid acceleration & boosts', style: 'roller', tireColor: '#111827', rimColor: '#fde047', accentColor: '#ef4444', radius: 0.37, width: 0.34, stats: { speed: 4, acceleration: 10, weight: 3, handling: 9, traction: 7, miniTurbo: 10 } },
  { id: 'monster', name: 'Baja Off-Road', tagline: 'Huge treads crush dirt & snow', style: 'monster', tireColor: '#18181b', rimColor: '#f97316', accentColor: '#facc15', radius: 0.54, width: 0.46, stats: { speed: 7, acceleration: 4, weight: 10, handling: 4, traction: 10, miniTurbo: 4 } },
  { id: 'cyber', name: 'Neon Aero Discs', tagline: 'Glowing gyro hubs', style: 'cyber', tireColor: '#0f172a', rimColor: '#06b6d4', accentColor: '#ec4899', radius: 0.45, width: 0.36, stats: { speed: 8, acceleration: 6, weight: 5, handling: 7, traction: 5, miniTurbo: 7 } },
  { id: 'gold', name: 'Imperial Gold', tagline: 'Forged championship alloys', style: 'gold', tireColor: '#171717', rimColor: '#facc15', accentColor: '#fef08a', radius: 0.45, width: 0.36, stats: { speed: 8, acceleration: 6, weight: 7, handling: 6, traction: 5, miniTurbo: 6 } },
  { id: 'cushion', name: 'Alpine Grip', tagline: 'Plush snow & mud traction', style: 'cushion', tireColor: '#1e293b', rimColor: '#38bdf8', accentColor: '#f8fafc', radius: 0.47, width: 0.42, stats: { speed: 5, acceleration: 8, weight: 5, handling: 8, traction: 10, miniTurbo: 7 } },
  { id: 'spike', name: 'Combat Spikes', tagline: 'Twisted Metal steel studs', style: 'spike', tireColor: '#292524', rimColor: '#fca5a5', accentColor: '#f97316', radius: 0.47, width: 0.38, stats: { speed: 7, acceleration: 5, weight: 8, handling: 6, traction: 8, miniTurbo: 5 } },
  { id: 'whitewall', name: 'Retro Whitewalls', tagline: 'Vintage roadster style', style: 'whitewall', tireColor: '#1f2937', rimColor: '#f8fafc', accentColor: '#0d9488', radius: 0.44, width: 0.34, stats: { speed: 6, acceleration: 7, weight: 5, handling: 7, traction: 7, miniTurbo: 7 } },
  { id: 'wood', name: 'Royal Spokes', tagline: 'Classic wire & brass hubs', style: 'wood', tireColor: '#1c1917', rimColor: '#d97706', accentColor: '#fde68a', radius: 0.46, width: 0.32, stats: { speed: 6, acceleration: 7, weight: 6, handling: 6, traction: 8, miniTurbo: 6 } },
];

export const GLIDERS: GliderDef[] = [
  { id: 'delta', name: 'Stealth Delta', tagline: 'High-speed fighter wing', style: 'delta', primary: '#1e293b', secondary: '#38bdf8', accent: '#f43f5e', stats: { speed: 9, acceleration: 5, weight: 7, handling: 6, traction: 5, miniTurbo: 6 } },
  { id: 'wing', name: 'Aero Wing', tagline: 'Balanced soaring wing', style: 'wing', primary: '#ef4444', secondary: '#ffffff', accent: '#facc15', stats: { speed: 6, acceleration: 6, weight: 6, handling: 6, traction: 6, miniTurbo: 6 } },
  { id: 'canopy', name: 'Para-Canopy', tagline: 'Extra lift for long jumps', style: 'canopy', primary: '#0ea5e9', secondary: '#f8fafc', accent: '#f97316', stats: { speed: 5, acceleration: 8, weight: 4, handling: 8, traction: 6, miniTurbo: 8 } },
  { id: 'cloud', name: 'Cloud Kite', tagline: 'Featherlight air control', style: 'cloud', primary: '#f8fafc', secondary: '#bae6fd', accent: '#fbbf24', stats: { speed: 4, acceleration: 9, weight: 3, handling: 9, traction: 7, miniTurbo: 9 } },
  { id: 'butterfly', name: 'Imperial Silk', tagline: 'Sculpted pageant wings', style: 'butterfly', primary: '#ec4899', secondary: '#facc15', accent: '#a855f7', stats: { speed: 5, acceleration: 8, weight: 4, handling: 8, traction: 7, miniTurbo: 8 } },
  { id: 'parasol', name: 'Royal Parasol', tagline: 'Regal grace in the sky', style: 'parasol', primary: '#7e22ce', secondary: '#fde047', accent: '#ffffff', stats: { speed: 5, acceleration: 7, weight: 5, handling: 7, traction: 8, miniTurbo: 6 } },
  { id: 'bat', name: 'Phantom Shroud', tagline: 'Midnight glider stability', style: 'bat', primary: '#18181b', secondary: '#581c87', accent: '#c084fc', stats: { speed: 8, acceleration: 5, weight: 7, handling: 6, traction: 5, miniTurbo: 6 } },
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

export function randomLoadout(): Loadout {
  return {
    characterId: CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)].id,
    skinIndex: Math.floor(Math.random() * 3) as 0 | 1 | 2,
    kartId: KARTS[Math.floor(Math.random() * KARTS.length)].id,
    wheelId: WHEELS[Math.floor(Math.random() * WHEELS.length)].id,
    gliderId: GLIDERS[Math.floor(Math.random() * GLIDERS.length)].id,
  };
}

export function buildAIRivalLoadouts(playerLoadout: Loadout, count = 7): Loadout[] {
  const availableChars = CHARACTERS.filter((c) => c.id !== playerLoadout.characterId);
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
