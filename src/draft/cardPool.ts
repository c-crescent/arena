import { allCards } from '../engine/data';
import type { CardClass, CardDef, Rarity } from '../engine/types';

export type DraftRarity = Exclude<Rarity, 'FREE'>;

// Promo set: the only cards excluded from Arena before 2016 (hearthstone.wiki.gg/wiki/Arena).
export const ARENA_EXCLUDED = new Set(['VAN_PRO_001', 'VAN_EX1_112']);

export function draftRarity(def: CardDef): DraftRarity {
  return !def.rarity || def.rarity === 'FREE' ? 'COMMON' : def.rarity;
}

export function cardPool(cls: CardClass): CardDef[] {
  // Naxxramas cards stay out until runs can choose their pool.
  return allCards().filter((c) => c.collectible && c.set === 'VANILLA' && !ARENA_EXCLUDED.has(c.id) && (c.cardClass === cls || c.cardClass === 'NEUTRAL'));
}
