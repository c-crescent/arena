import { nextRandom, pick } from '../engine/rng';
import type { CardClass } from '../engine/types';
import { DECK_SIZE, offerCards } from './arena';
import { DEFAULT_POOL, type PoolId } from './cardPool';
import { pickValue } from './judge';

type Rng = { rngState: number };

// Skill 1 always takes the most valuable card, 0 picks at random and -1 always takes the least valuable one.
export function choosePick(rng: Rng, offer: string[], deck: readonly string[], skill: number): number {
  if (nextRandom(rng) >= Math.abs(skill)) return offer.indexOf(pick(rng, offer));
  const values = offer.map((id) => pickValue(id, deck));
  return values.indexOf(skill > 0 ? Math.max(...values) : Math.min(...values));
}

export function draftDeck(rng: Rng, cls: CardClass, skill: number, pool: PoolId = DEFAULT_POOL): string[] {
  const deck: string[] = [];
  while (deck.length < DECK_SIZE) {
    const offer = offerCards(rng, cls, deck.length + 1, pool);
    deck.push(offer[choosePick(rng, offer, deck, skill)]);
  }
  return deck;
}
