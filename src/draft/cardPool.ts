import { ARENA_EXCLUDED, POOL_SETS, poolCards, undraftable } from '../engine/data';
import type { CardClass, CardDef, PoolId, Rarity } from '../engine/types';

export type { PoolId };

export type DraftRarity = Exclude<Rarity, 'FREE'>;

export interface PoolInfo {
  id: PoolId;
  name: string;
  about: string;
  sets: readonly string[];
  // The newest set, whose minions the draft offers more often (NEWEST_SET_WEIGHT).
  boosted?: string;
  ready: boolean;
}

// Each pool builds on the last. A pool that is not ready stays out of sight; `npm run tune` can still play it. Before one is
// made ready, its cards need the owner's ratings (`isRated` in `judge.ts`).
export const POOLS: readonly PoolInfo[] = [
  { id: 'CLASSIC', name: 'Classic', about: 'The 380 cards of June 2014.', sets: POOL_SETS.CLASSIC, ready: true },
  { id: 'GVG', name: 'Classic to Goblins vs Gnomes', about: 'Adds Naxxramas and Goblins vs Gnomes, with Mechs and Spare Parts.', sets: POOL_SETS.GVG, boosted: 'GVG', ready: true },
  { id: 'TGT', name: 'Classic to The Grand Tournament', about: 'Everything to August 2015, with Dragons, Inspire and Joust.', sets: POOL_SETS.TGT, boosted: 'TGT', ready: true },
  { id: 'LOE', name: 'Classic to The League of Explorers', about: 'Everything to November 2015, with Discover.', sets: POOL_SETS.LOE, boosted: 'LOE', ready: false },
  { id: 'OG', name: 'Classic to Whispers of the Old Gods', about: 'Everything to April 2016.', sets: POOL_SETS.OG, boosted: 'OG', ready: false },
];

// Saves from when Naxxramas and Blackrock Mountain had formats of their own move to the next one up.
const RETIRED: Record<string, PoolId> = { NAXX: 'GVG', BRM: 'TGT' };
export const upgradePool = (id: string): PoolId => RETIRED[id] ?? (id as PoolId);

export const DEFAULT_POOL: PoolId = 'CLASSIC';

export function poolInfo(id: PoolId): PoolInfo {
  return POOLS.find((p) => p.id === id) ?? POOLS[0];
}

export { ARENA_EXCLUDED };

export function draftRarity(def: CardDef): DraftRarity {
  return !def.rarity || def.rarity === 'FREE' ? 'COMMON' : def.rarity;
}

export function cardPool(cls: CardClass, pool: PoolId = DEFAULT_POOL): CardDef[] {
  return poolCards(poolInfo(pool).id).filter((c) => (c.cardClass === cls || c.cardClass === 'NEUTRAL') && !undraftable(c));
}
