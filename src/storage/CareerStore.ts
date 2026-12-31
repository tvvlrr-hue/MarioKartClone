import { CCClass } from '../data/tracks';
import { loadVerifiedJson, saveVerifiedJson } from './SafeStorage';

export type TrophyTier = 'GOLD' | 'SILVER' | 'BRONZE';

export interface CareerData {
  totalCoins: number;
  xp: number;
  racesFinished: number;
  raceWins: number;
  podiums: number;
  soccerMatches: number;
  soccerWins: number;
  soccerGoals: number;
  soccerShots: number;
  cupTrophies: Record<string, TrophyTier>;
}

export interface RankInfo {
  title: string;
  badge: string;
  minXp: number;
  nextXp: number;
  progress01: number;
}

const CAREER_KEY = 'shellshock_career_v1';
const CAREER_SCHEMA = 1;

const RANK_TIERS: ReadonlyArray<{ minXp: number; title: string; badge: string }> = [
  { minXp: 0, title: 'ROOKIE', badge: '🥉' },
  { minXp: 250, title: 'CONTENDER', badge: '🥈' },
  { minXp: 750, title: 'PRO', badge: '🥇' },
  { minXp: 1600, title: 'ACE', badge: '💠' },
  { minXp: 3000, title: 'GRANDMASTER', badge: '👑' },
  { minXp: 5000, title: 'LEGEND', badge: '🏆' },
];

const DEFAULT_CAREER: CareerData = {
  totalCoins: 0,
  xp: 0,
  racesFinished: 0,
  raceWins: 0,
  podiums: 0,
  soccerMatches: 0,
  soccerWins: 0,
  soccerGoals: 0,
  soccerShots: 0,
  cupTrophies: {},
};

const TROPHY_WEIGHT: Record<TrophyTier, number> = {
  BRONZE: 1,
  SILVER: 2,
  GOLD: 3,
};

export function getRankInfo(xp: number): RankInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  let idx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (safeXp >= RANK_TIERS[i].minXp) idx = i;
  }
  const cur = RANK_TIERS[idx];
  const next = RANK_TIERS[idx + 1];
  if (!next) {
    return { title: cur.title, badge: cur.badge, minXp: cur.minXp, nextXp: cur.minXp, progress01: 1 };
  }
  const span = Math.max(1, next.minXp - cur.minXp);
  return {
    title: cur.title,
    badge: cur.badge,
    minXp: cur.minXp,
    nextXp: next.minXp,
    progress01: Math.max(0, Math.min(1, (safeXp - cur.minXp) / span)),
  };
}

export class CareerStore {
  private data: CareerData;

  constructor() {
    this.data = this.load();
  }

  private load(): CareerData {
    const { data } = loadVerifiedJson<Partial<CareerData>>(CAREER_KEY, CAREER_SCHEMA);
    if (!data) return { ...DEFAULT_CAREER, cupTrophies: {} };
    return {
      ...DEFAULT_CAREER,
      ...data,
      cupTrophies: { ...(data.cupTrophies ?? {}) },
    };
  }

  private save(): void {
    saveVerifiedJson(CAREER_KEY, CAREER_SCHEMA, this.data);
  }

  public get(): CareerData {
    return this.data;
  }

  public getTrophyCount(): number {
    return Object.keys(this.data.cupTrophies).length;
  }

  public reload(): void {
    this.data = this.load();
  }

  public recordRaceFinish(params: { rank: number; coins: number; cc: CCClass; mode: string }): { xpEarned: number; rankUp: boolean } {
    const prevTitle = getRankInfo(this.data.xp).title;
    const ccBonus = params.cc === 200 ? 1.5 : params.cc === 150 ? 1.2 : params.cc === 100 ? 1.0 : 0.8;
    const placementXp = params.mode === 'TT' ? 45 : Math.max(20, (9 - Math.min(8, Math.max(1, params.rank))) * 15);
    const xpEarned = Math.round((placementXp + Math.max(0, params.coins) * 3) * ccBonus);

    this.data.totalCoins += Math.max(0, Math.round(params.coins));
    this.data.xp += xpEarned;
    this.data.racesFinished += 1;
    if (params.mode !== 'TT') {
      if (params.rank === 1) this.data.raceWins += 1;
      if (params.rank <= 3) this.data.podiums += 1;
    }
    this.save();

    return { xpEarned, rankUp: getRankInfo(this.data.xp).title !== prevTitle };
  }

  public recordCupFinish(params: { cupId: string; cc: CCClass; rank: number }): TrophyTier | null {
    const tier: TrophyTier | null =
      params.rank === 1 ? 'GOLD' : params.rank === 2 ? 'SILVER' : params.rank === 3 ? 'BRONZE' : null;
    if (!tier) return null;
    const key = `${params.cupId}_${params.cc}`;
    const existing = this.data.cupTrophies[key];
    if (!existing || TROPHY_WEIGHT[tier] > TROPHY_WEIGHT[existing]) {
      this.data.cupTrophies[key] = tier;
    }
    this.data.xp += tier === 'GOLD' ? 180 : tier === 'SILVER' ? 110 : 70;
    this.save();
    return tier;
  }

  public recordSoccerMatch(params: { won: boolean; goals: number; shots: number }): { xpEarned: number; rankUp: boolean } {
    const prevTitle = getRankInfo(this.data.xp).title;
    const xpEarned = (params.won ? 100 : 40) + Math.max(0, params.goals) * 25 + Math.max(0, params.shots) * 5;
    this.data.soccerMatches += 1;
    if (params.won) this.data.soccerWins += 1;
    this.data.soccerGoals += Math.max(0, Math.round(params.goals));
    this.data.soccerShots += Math.max(0, Math.round(params.shots));
    this.data.totalCoins += Math.max(0, params.goals) * 2 + (params.won ? 10 : 3);
    this.data.xp += xpEarned;
    this.save();
    return { xpEarned, rankUp: getRankInfo(this.data.xp).title !== prevTitle };
  }

  public reset(): void {
    this.data = { ...DEFAULT_CAREER, cupTrophies: {} };
    this.save();
  }
}
