import { PLAYABLE_CLASSES } from '../engine/data';
import { nextRandom, shuffle } from '../engine/rng';
import type { CardClass, CardDef } from '../engine/types';
import { cardPool, DEFAULT_POOL, draftRarity, poolInfo, type DraftRarity, type PoolId } from './cardPool';

export const DECK_SIZE = 30;
export const GUARANTEED_PICKS: ReadonlySet<number> = new Set([1, 10, 20, 30]);

// Approximations: exact 2014 values are unpublished; these come from Blizzard's 2019 Arena rules post.
// RARITY_MIX is the average over every card shown in a draft, guaranteed picks included.
export const RARITY_MIX: Record<DraftRarity, number> = { COMMON: 0.79, RARE: 0.15, EPIC: 0.05, LEGENDARY: 0.01 };
export const CLASS_WEIGHT = 1.5;
export const SPELL_WEAPON_WEIGHT = 1.5;
// Blizzard's figure for The League of Explorers in January 2016, the closest known to this era.
export const NEWEST_SET_WEIGHT = 1.5;

type Rng = { rngState: number };

const RARE_PLUS = 1 - RARITY_MIX.COMMON;
const NORMAL_RARE_PLUS = (DECK_SIZE * RARE_PLUS - GUARANTEED_PICKS.size) / (DECK_SIZE - GUARANTEED_PICKS.size);

export function offerClasses(rng: Rng): CardClass[] {
  return shuffle(rng, [...PLAYABLE_CLASSES]).slice(0, 3);
}

export function cardWeight(def: CardDef): number {
  return (def.cardClass === 'NEUTRAL' ? 1 : CLASS_WEIGHT) * (def.type === 'MINION' ? 1 : SPELL_WEAPON_WEIGHT);
}

// The weight in one pool's drafts, where cards of the pool's newest set come up more often. As in the 2019 rules, a
// card gets the spell and weapon bonus or the newest-set one, never both.
export function draftWeight(def: CardDef, pool: PoolId): number {
  const boosted = poolInfo(pool).boosted;
  return cardWeight(def) * (boosted && def.set === boosted && def.type === 'MINION' ? NEWEST_SET_WEIGHT : 1);
}

export function rollRarity(rng: Rng, pickNumber: number): DraftRarity {
  if (!GUARANTEED_PICKS.has(pickNumber) && nextRandom(rng) >= NORMAL_RARE_PLUS) return 'COMMON';
  const roll = nextRandom(rng) * RARE_PLUS;
  if (roll < RARITY_MIX.LEGENDARY) return 'LEGENDARY';
  return roll < RARITY_MIX.LEGENDARY + RARITY_MIX.EPIC ? 'EPIC' : 'RARE';
}

export function offerCards(rng: Rng, cls: CardClass, pickNumber: number, from: PoolId = DEFAULT_POOL): string[] {
  const rarity = rollRarity(rng, pickNumber);
  const pool = cardPool(cls, from).filter((c) => draftRarity(c) === rarity);
  const offer: string[] = [];
  while (offer.length < 3) {
    let roll = nextRandom(rng) * pool.reduce((sum, c) => sum + draftWeight(c, from), 0);
    let i = 0;
    while (i < pool.length - 1 && (roll -= draftWeight(pool[i], from)) >= 0) i++;
    offer.push(pool.splice(i, 1)[0].id);
  }
  return offer;
}
