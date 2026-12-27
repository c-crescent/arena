import { allCards } from '../engine/data';
import type { CardClass, CardDef, Rarity } from '../engine/types';

export type DraftRarity = Exclude<Rarity, 'FREE'>;

export type PoolId = 'CLASSIC' | 'NAXX';

export interface PoolInfo {
  id: PoolId;
  name: string;
  about: string;
  sets: readonly string[];
  ready: boolean;
}

// Each pool builds on the last. A pool that is not ready is shown but cannot be chosen.
export const POOLS: readonly PoolInfo[] = [
  { id: 'CLASSIC', name: 'Classic', about: 'The 380 cards of June 2014.', sets: ['VANILLA'], ready: true },
  { id: 'NAXX', name: 'Classic + Naxxramas', about: 'Adds the 30 cards of July 2014. Coming in 0.5.', sets: ['VANILLA', 'NAXX'], ready: false },
];

export const DEFAULT_POOL: PoolId = 'CLASSIC';

export function poolInfo(id: PoolId): PoolInfo {
  return POOLS.find((p) => p.id === id) ?? POOLS[0];
}

// Promo set: the only cards excluded from Arena before 2016 (hearthstone.wiki.gg/wiki/Arena).
export const ARENA_EXCLUDED = new Set(['VAN_PRO_001', 'VAN_EX1_112']);

export function draftRarity(def: CardDef): DraftRarity {
  return !def.rarity || def.rarity === 'FREE' ? 'COMMON' : def.rarity;
}

export function cardPool(cls: CardClass, pool: PoolId = DEFAULT_POOL): CardDef[] {
  const sets = poolInfo(pool).sets;
  return allCards().filter((c) => c.collectible && !ARENA_EXCLUDED.has(c.id) && sets.includes(c.set ?? '') && (c.cardClass === cls || c.cardClass === 'NEUTRAL'));
}
