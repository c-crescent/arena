import { ARENA_EXCLUDED, POOL_SETS, poolCards } from '../engine/data';
import type { CardClass, CardDef, PoolId, Rarity } from '../engine/types';

export type { PoolId };

export type DraftRarity = Exclude<Rarity, 'FREE'>;

export interface PoolInfo {
  id: PoolId;
  name: string;
  about: string;
  sets: readonly string[];
  ready: boolean;
}

// Each pool builds on the last. A pool that is not ready is shown but cannot be chosen.
export const POOLS: readonly PoolInfo[] = [
  { id: 'CLASSIC', name: 'Classic', about: 'The 380 cards of June 2014.', sets: POOL_SETS.CLASSIC, ready: true },
  { id: 'NAXX', name: 'Classic + Naxxramas', about: 'Adds the 30 cards of July 2014.', sets: POOL_SETS.NAXX, ready: true },
  { id: 'GVG', name: 'Classic to Goblins vs Gnomes', about: 'Adds the 123 cards of December 2014, with Mechs and Spare Parts.', sets: POOL_SETS.GVG, ready: true },
  { id: 'BRM', name: 'Classic to Blackrock Mountain', about: 'Adds the 31 cards of April 2015, many of them Dragons.', sets: POOL_SETS.BRM, ready: false },
];

export const DEFAULT_POOL: PoolId = 'CLASSIC';

export function poolInfo(id: PoolId): PoolInfo {
  return POOLS.find((p) => p.id === id) ?? POOLS[0];
}

export { ARENA_EXCLUDED };

export function draftRarity(def: CardDef): DraftRarity {
  return !def.rarity || def.rarity === 'FREE' ? 'COMMON' : def.rarity;
}

export function cardPool(cls: CardClass, pool: PoolId = DEFAULT_POOL): CardDef[] {
  return poolCards(poolInfo(pool).id).filter((c) => c.cardClass === cls || c.cardClass === 'NEUTRAL');
}
