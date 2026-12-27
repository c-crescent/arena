import { nextRandom, pick } from '../engine/rng';
import type { CardClass } from '../engine/types';
import { DECK_SIZE, offerCards } from './arena';
import { DEFAULT_POOL, type PoolId } from './cardPool';
import { pickValue } from './judge';

type Rng = { rngState: number };

export function choosePick(rng: Rng, offer: string[], deck: readonly string[], skill: number): number {
  if (nextRandom(rng) >= skill) return offer.indexOf(pick(rng, offer));
  const values = offer.map((id) => pickValue(id, deck));
  return values.indexOf(Math.max(...values));
}

export function draftDeck(rng: Rng, cls: CardClass, skill: number, pool: PoolId = DEFAULT_POOL): string[] {
  const deck: string[] = [];
  while (deck.length < DECK_SIZE) {
    const offer = offerCards(rng, cls, deck.length + 1, pool);
    deck.push(offer[choosePick(rng, offer, deck, skill)]);
  }
  return deck;
}
