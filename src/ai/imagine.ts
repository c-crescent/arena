import { nextRandom, shuffle } from '../engine/rng';
import { cloneState } from '../engine/state';
import type { CardInstance, GameState } from '../engine/types';
import { classSecrets, COIN, isSecretCard, likelyCard } from './knowledge';

type Rng = { rngState: number };

// One way the unseen cards could lie, built only from what a person in the bot's seat would know: its own
// cards but not their order, the enemy's class and card counts, and what each enemy secret cannot be.
export function imagine(state: GameState, rng: Rng, knownCards = false): GameState {
  const s = cloneState({ ...state, log: [] });
  const me = s.players[s.active];
  const foe = s.players[1 - s.active];
  shuffle(rng, me.deck.sort((a, b) => a.iid - b.iid));
  const unseen = (n: number, from: number): CardInstance[] =>
    Array.from({ length: n }, (_, i) => ({ iid: -(from + i), cardId: likelyCard(foe.heroClass, nextRandom(rng), s.pool), costMod: 0 }));
  if (knownCards && s.openLists) {
    dealKnown(s, rng);
    s.rngState = Math.floor(nextRandom(rng) * 2 ** 32);
    return s;
  }
  const coin = foe.hand.some((h) => h.cardId === COIN);
  foe.hand = unseen(foe.hand.length - (coin ? 1 : 0), 100);
  if (coin) foe.hand.push({ iid: -99, cardId: COIN, costMod: 0 });
  foe.deck = unseen(foe.deck.length, 200);
  const set: string[] = [];
  foe.secrets.forEach((_, i) => {
    const pool = classSecrets(foe.heroClass, s.pool);
    const open = pool.filter((id) => !set.includes(id) && !foe.ruledOut?.[i]?.includes(id));
    const from = open.length ? open : pool.filter((id) => !set.includes(id));
    if (from.length) set.push(from[Math.floor(nextRandom(rng) * from.length)]);
  });
  foe.secrets = set;
  s.rngState = Math.floor(nextRandom(rng) * 2 ** 32);
  return s;
}

// Both decks of 30 come first, so a card with a later number was made during the match.
const LAST_DEALT = 60;

// With open lists the enemy's unseen cards are its list without what has left its hand and deck. Hand, deck and set
// secrets go into one pile first, so which of them holds what stays unknown. A card made during the match is a guess,
// unless it went back to the hand from the board.
function dealKnown(s: GameState, rng: Rng): void {
  const foe = s.players[1 - s.active];
  const dealt = (c: CardInstance) => c.iid <= LAST_DEALT;
  const pile = shuffle(rng, [...foe.hand.filter(dealt), ...foe.deck].map((c) => c.cardId).concat(foe.secrets).sort());
  const guess = () => likelyCard(foe.heroClass, nextRandom(rng), s.pool);
  const set: string[] = [];
  foe.secrets.forEach((_, i) => {
    const open = (id: string) => !set.includes(id) && !foe.ruledOut?.[i]?.includes(id);
    const at = pile.findIndex((id) => isSecretCard(id) && open(id));
    if (at >= 0) { set.push(...pile.splice(at, 1)); return; }
    const other = classSecrets(foe.heroClass, s.pool).filter(open);
    if (other.length) set.push(other[Math.floor(nextRandom(rng) * other.length)]);
  });
  foe.secrets = set;
  foe.hand = foe.hand.map((c, i) => (c.shown || c.cardId === COIN ? c : { iid: -(100 + i), cardId: (dealt(c) && pile.pop()) || guess(), costMod: 0 }));
  foe.deck = foe.deck.map((_, i) => ({ iid: -(200 + i), cardId: pile.pop() ?? guess(), costMod: 0 }));
}
