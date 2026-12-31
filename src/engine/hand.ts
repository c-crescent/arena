// Cards that change while in hand, and minions put into play with what their card had gained.
import { CTHUN } from './cthun';
import { cardDef, poolCards } from './data';
import * as P from './effects/primitives';
import { arrived, log, react } from './events';
import { pick } from './rng';
import { refreshAll } from './state';
import type { CardInstance, GameState, Minion, PlayerId } from './types';

// Gives a minion that has just entered play what its card had. Silence takes it all away again.
export function dress(state: GameState, m: Minion, card: CardInstance): void {
  if (!card.oneOne && !card.handAttack && !card.handHealth && !card.cthunFrom) return;
  if (card.oneOne) { m.baseAttack = 1; m.baseHealth = 1; }
  P.buff(m, (card.handAttack ?? 0) - (card.cthunFrom?.attack ?? 0), (card.handHealth ?? 0) - (card.cthunFrom?.health ?? 0));
  refreshAll(state);
}

// Puts a minion card from its owner's hand or deck into play, without a Battlecry. The card stays if there is no room.
export function putIntoPlay(state: GameState, p: PlayerId, card: CardInstance): Minion | null {
  const pl = state.players[p];
  if (cardDef(card.cardId).type !== 'MINION' || pl.board.length >= 7) return null;
  for (const zone of [pl.hand, pl.deck]) { const i = zone.indexOf(card); if (i >= 0) zone.splice(i, 1); }
  const m = P.summon(state, p, card.cardId, undefined, undefined, true)!;
  dress(state, m, card);
  react(state, { type: 'minionSummoned', player: p, iid: m.iid, cardId: card.cardId });
  arrived(state, p, m);
  return m;
}

const cthunNow = (state: GameState, p: PlayerId) => {
  const { attack = 0, health = 0 } = state.players[p].cthun ?? {};
  return { attack, health };
};

// Shadowcaster: a 1/1 copy that costs 1. A C'Thun copied this way grows only by what comes after.
export function addOneOneCopy(state: GameState, p: PlayerId, cardId: string): void {
  const { hand } = state.players[p];
  if (hand.length >= 10) return;
  hand.push({ iid: state.nextIid++, cardId, costMod: 1 - cardDef(cardId).cost, oneOne: true, ...(cardId === CTHUN && { cthunFrom: cthunNow(state, p) }) });
}

// Shifter Zerus becomes another random minion and keeps what it had gained, on its cost too.
export function shift(state: GameState, p: PlayerId, card: CardInstance): void {
  const into = pick(state, poolCards(state.pool).filter((d) => d.type === 'MINION')).id;
  const now = cthunNow(state, p);
  if (card.cthunFrom) {
    card.handAttack = (card.handAttack ?? 0) + now.attack - card.cthunFrom.attack;
    card.handHealth = (card.handHealth ?? 0) + now.health - card.cthunFrom.health;
    delete card.cthunFrom;
  }
  log(state, 'handTransform', { player: p, iid: card.iid, cardId: card.cardId, into });
  card.cardId = into;
  card.shifting = true;
  if (into === CTHUN) card.cthunFrom = now;
}

// The ones that have changed before go ahead of everything else at the start of the turn. The first change is a trigger of the card itself.
export function shiftAgain(state: GameState, p: PlayerId): void {
  for (const card of state.players[p].hand) if (card.shifting) shift(state, p, card);
}
