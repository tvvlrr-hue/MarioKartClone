export type ItemId =
  | 'mushroom'
  | 'triple_mushroom'
  | 'green_shell'
  | 'red_shell'
  | 'banana'
  | 'blue_shell'
  | 'star'
  | 'lightning'
  | 'ink'
  | 'bomb';

export interface ItemDef {
  id: ItemId;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  charges: number;
  description: string;
  canTrail: boolean;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  mushroom: {
    id: 'mushroom',
    name: 'Turbo Mushroom',
    shortName: 'Shroom',
    icon: '🍄',
    color: '#ef4444',
    charges: 1,
    description: 'Instant speed burst + off-road immunity.',
    canTrail: false,
  },
  triple_mushroom: {
    id: 'triple_mushroom',
    name: 'Triple Mushrooms',
    shortName: '3x Shroom',
    icon: '🍄',
    color: '#f97316',
    charges: 3,
    description: 'Three powerful speed bursts on demand.',
    canTrail: false,
  },
  green_shell: {
    id: 'green_shell',
    name: 'Green Shell',
    shortName: 'Green Shell',
    icon: '🟢',
    color: '#22c55e',
    charges: 1,
    description: 'High-speed ricocheting shell.',
    canTrail: true,
  },
  red_shell: {
    id: 'red_shell',
    name: 'Red Shell',
    shortName: 'Red Shell',
    icon: '🔴',
    color: '#dc2626',
    charges: 1,
    description: 'Homing shell locks onto the racer ahead.',
    canTrail: true,
  },
  banana: {
    id: 'banana',
    name: 'Banana Peel',
    shortName: 'Banana',
    icon: '🍌',
    color: '#facc15',
    charges: 1,
    description: 'Drop behind (or toss ahead) to spin out pursuers.',
    canTrail: true,
  },
  blue_shell: {
    id: 'blue_shell',
    name: 'Spiny Crown Shell',
    shortName: 'Blue Shell',
    icon: '💠',
    color: '#0ea5e9',
    charges: 1,
    description: 'Hunts down 1st place and blasts everyone nearby!',
    canTrail: false,
  },
  star: {
    id: 'star',
    name: 'Hyper Star',
    shortName: 'Hyper Star',
    icon: '⭐',
    color: '#fbbf24',
    charges: 1,
    description: 'Invincible speed, rainbow aura, knocks racers aside.',
    canTrail: false,
  },
  lightning: {
    id: 'lightning',
    name: 'Thunderbolt',
    shortName: 'Lightning',
    icon: '⚡',
    color: '#fde047',
    charges: 1,
    description: 'Shrinks and slows every opponent on track!',
    canTrail: false,
  },
  ink: {
    id: 'ink',
    name: 'Bloop Ink',
    shortName: 'Bloop Ink',
    icon: '🦑',
    color: '#1e1b4b',
    charges: 1,
    description: 'Splats ink across opponents ahead.',
    canTrail: false,
  },
  bomb: {
    id: 'bomb',
    name: 'Blast Bob-omb',
    shortName: 'Bomb',
    icon: '💣',
    color: '#334155',
    charges: 1,
    description: 'Timed explosive with a huge blast radius.',
    canTrail: false,
  },
};

export const ALL_ITEM_IDS = Object.keys(ITEMS) as ItemId[];

interface WeightedItem {
  id: ItemId;
  weight: number;
}

// Position-weighted Mario Kart item probability table
export function rollItemForRank(rank: number, totalRacers: number): ItemId {
  const pct = totalRacers <= 1 ? 0 : (rank - 1) / (totalRacers - 1);
  let table: WeightedItem[];

  if (rank === 1) {
    table = [
      { id: 'banana', weight: 38 },
      { id: 'green_shell', weight: 34 },
      { id: 'mushroom', weight: 16 },
      { id: 'bomb', weight: 8 },
      { id: 'red_shell', weight: 4 },
    ];
  } else if (pct <= 0.35) {
    table = [
      { id: 'red_shell', weight: 28 },
      { id: 'green_shell', weight: 22 },
      { id: 'banana', weight: 16 },
      { id: 'mushroom', weight: 16 },
      { id: 'bomb', weight: 10 },
      { id: 'ink', weight: 8 },
    ];
  } else if (pct <= 0.68) {
    table = [
      { id: 'triple_mushroom', weight: 22 },
      { id: 'red_shell', weight: 20 },
      { id: 'mushroom', weight: 14 },
      { id: 'bomb', weight: 14 },
      { id: 'ink', weight: 12 },
      { id: 'star', weight: 10 },
      { id: 'blue_shell', weight: 8 },
    ];
  } else {
    table = [
      { id: 'star', weight: 28 },
      { id: 'triple_mushroom', weight: 26 },
      { id: 'blue_shell', weight: 18 },
      { id: 'lightning', weight: 16 },
      { id: 'red_shell', weight: 12 },
    ];
  }

  const total = table.reduce((sum, entry) => sum + entry.weight, 0);
  let r = Math.random() * total;
  for (const entry of table) {
    r -= entry.weight;
    if (r <= 0) return entry.id;
  }
  return table[0].id;
}
