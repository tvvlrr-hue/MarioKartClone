export type ItemId =
  | 'mushroom'
  | 'triple_mushroom'
  | 'green_shell'
  | 'red_shell'
  | 'triple_shells'
  | 'banana'
  | 'triple_mines'
  | 'blue_shell'
  | 'bullet_bill'
  | 'star'
  | 'lightning'
  | 'ink'
  | 'bomb'
  | 'predator';

export interface ItemDef {
  id: ItemId;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  charges: number;
  description: string;
  canTrail: boolean;
  isOrbit?: boolean;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  mushroom: {
    id: 'mushroom',
    name: 'Nitro Overdrive',
    shortName: 'Nitro',
    icon: '🔥',
    color: '#ef4444',
    charges: 1,
    description: 'Instant nitro boost + off-road immunity.',
    canTrail: false,
  },
  triple_mushroom: {
    id: 'triple_mushroom',
    name: 'Triple Nitro',
    shortName: '3x Nitro',
    icon: '🔥',
    color: '#f97316',
    charges: 3,
    description: 'Three blazing nitro bursts on demand.',
    canTrail: false,
  },
  green_shell: {
    id: 'green_shell',
    name: 'Dumb-Fire Rocket',
    shortName: 'Rocket',
    icon: '🚀',
    color: '#22c55e',
    charges: 1,
    description: 'High-speed ricocheting combat rocket.',
    canTrail: true,
  },
  red_shell: {
    id: 'red_shell',
    name: 'Homing Missile',
    shortName: 'Homing',
    icon: '🎯',
    color: '#dc2626',
    charges: 1,
    description: 'Heat-seeking missile locks onto the rival ahead!',
    canTrail: true,
  },
  triple_shells: {
    id: 'triple_shells',
    name: 'Triple Rockets',
    shortName: '3x Rockets',
    icon: '🚀',
    color: '#16a34a',
    charges: 3,
    description: 'Three rockets orbit your kart — blocks and blasts rivals on contact!',
    canTrail: false,
    isOrbit: true,
  },
  banana: {
    id: 'banana',
    name: 'Proximity Mine',
    shortName: 'Mine',
    icon: '💥',
    color: '#facc15',
    charges: 1,
    description: 'Armed steel land mine — hold E to trail behind your bumper as a shield!',
    canTrail: true,
  },
  triple_mines: {
    id: 'triple_mines',
    name: 'Triple Mines',
    shortName: '3x Mines',
    icon: '🛡️',
    color: '#eab308',
    charges: 3,
    description: 'Three proximity mines orbit your kart and spin out attackers!',
    canTrail: false,
    isOrbit: true,
  },
  bullet_bill: {
    id: 'bullet_bill',
    name: 'Bullet Bill',
    shortName: 'Bullet Bill',
    icon: '🔥',
    color: '#0f172a',
    charges: 1,
    description: 'Transform into a supersonic rocket at 1.8x speed on track autopilot for 7s!',
    canTrail: false,
  },
  blue_shell: {
    id: 'blue_shell',
    name: 'Orbital Strike Missile',
    shortName: 'Orbital',
    icon: '☄️',
    color: '#0ea5e9',
    charges: 1,
    description: 'Hunts down 1st place and blasts everyone nearby!',
    canTrail: false,
  },
  predator: {
    id: 'predator',
    name: 'Predator Missile',
    shortName: 'Predator',
    icon: '🛰️',
    color: '#10b981',
    charges: 1,
    description: 'MW2-style aerial guided missile! Your car auto-drives while you strike!',
    canTrail: false,
  },
  star: {
    id: 'star',
    name: 'Juggernaut Overdrive',
    shortName: 'Juggernaut',
    icon: '⭐',
    color: '#fbbf24',
    charges: 1,
    description: 'Invincible rainbow speed — smash rivals aside!',
    canTrail: false,
  },
  lightning: {
    id: 'lightning',
    name: 'EMP Storm',
    shortName: 'EMP',
    icon: '⚡',
    color: '#fde047',
    charges: 1,
    description: 'Shrinks and disables every opponent on the track!',
    canTrail: false,
  },
  ink: {
    id: 'ink',
    name: 'Oil Slick Blind',
    shortName: 'Oil Slick',
    icon: '🛢️',
    color: '#1e1b4b',
    charges: 1,
    description: 'Sprays dark motor oil across rivals ahead.',
    canTrail: false,
  },
  bomb: {
    id: 'bomb',
    name: 'Frag Grenade',
    shortName: 'Grenade',
    icon: '💣',
    color: '#334155',
    charges: 1,
    description: 'Tosses far up the track and explodes in a huge blast!',
    canTrail: false,
  },
};

export const ALL_ITEM_IDS = Object.keys(ITEMS) as ItemId[];

interface WeightedItem {
  id: ItemId;
  weight: number;
}

export function rollItemForRank(rank: number, totalRacers: number): ItemId {
  const pct = totalRacers <= 1 ? 0 : (rank - 1) / (totalRacers - 1);
  let table: WeightedItem[];

  if (rank === 1) {
    table = [
      { id: 'banana', weight: 30 },
      { id: 'green_shell', weight: 28 },
      { id: 'triple_mines', weight: 12 },
      { id: 'mushroom', weight: 14 },
      { id: 'bomb', weight: 12 },
      { id: 'red_shell', weight: 4 },
    ];
  } else if (pct <= 0.35) {
    table = [
      { id: 'red_shell', weight: 26 },
      { id: 'green_shell', weight: 16 },
      { id: 'triple_shells', weight: 12 },
      { id: 'triple_mines', weight: 8 },
      { id: 'bomb', weight: 14 },
      { id: 'banana', weight: 10 },
      { id: 'mushroom', weight: 10 },
      { id: 'ink', weight: 4 },
    ];
  } else if (pct <= 0.68) {
    table = [
      { id: 'red_shell', weight: 18 },
      { id: 'triple_shells', weight: 14 },
      { id: 'triple_mushroom', weight: 16 },
      { id: 'predator', weight: 14 },
      { id: 'bomb', weight: 12 },
      { id: 'star', weight: 10 },
      { id: 'blue_shell', weight: 10 },
      { id: 'ink', weight: 6 },
    ];
  } else {
    table = [
      { id: 'bullet_bill', weight: 26 },
      { id: 'predator', weight: 20 },
      { id: 'star', weight: 18 },
      { id: 'triple_mushroom', weight: 16 },
      { id: 'blue_shell', weight: 12 },
      { id: 'lightning', weight: 8 },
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
