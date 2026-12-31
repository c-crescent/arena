// Replacing cards and minions by random ones.
import { cardDef, HERO_POWER_BY_CLASS, PLAYABLE_CLASSES, poolCards } from './data';
import * as P from './effects/primitives';
import { log } from './events';
import { setPower } from './power';
import { pick } from './rng';
import type { CardClass, CardInstance, GameState, Minion, PlayerId, PlayerState } from './types';

// Evolve: a random minion whose printed cost is `more` higher. Unchanged if there is none.
export function evolve(state: GameState, m: Minion, more = 1): void {
  const cost = cardDef(m.cardId).cost + more;
  const id = P.randomPoolCard(state, (d) => d.type === 'MINION' && d.cost === cost);
  if (id) P.transform(state, m, id);
}

// Renounce Darkness: one other class for the Hero Power and every Warlock card in hand and deck. The hero's class stays.
export function renounce(state: GameState, p: PlayerId): void {
  const pl = state.players[p];
  const cls: CardClass = pick(state, PLAYABLE_CLASSES.filter((c) => c !== 'WARLOCK'));
  const cards = poolCards(state.pool).filter((d) => d.cardClass === cls);
  setPower(pl, HERO_POWER_BY_CLASS[cls]);
  const swap = (card: CardInstance, costMod: number): CardInstance =>
    (cardDef(card.cardId).cardClass === 'WARLOCK' ? { iid: card.iid, cardId: pick(state, cards).id, costMod } : card);
  for (const card of pl.hand) {
    const now = swap(card, -1);
    if (now !== card) log(state, 'handTransform', { player: p, iid: card.iid, cardId: card.cardId, into: now.cardId });
    pl.hand[pl.hand.indexOf(card)] = now;
  }
  pl.deck = pl.deck.map((card) => swap(card, 0));
  pl.renounced = [...(pl.renounced ?? []), cls];
}

// From then on each card of that class costs 1 less when drawn, whoever put it into the deck.
export const drawnDiscount = (pl: PlayerState, cardId: string): number =>
  (pl.renounced ? pl.renounced.filter((cls) => cls === cardDef(cardId).cardClass).length : 0);
