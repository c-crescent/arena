import { nextRandom, shuffle } from '../engine/rng';
import { cloneState } from '../engine/state';
import type { CardInstance, GameState } from '../engine/types';
import { classSecrets, COIN, likelyCard } from './knowledge';

type Rng = { rngState: number };

// One way the unseen cards could lie, built only from what a person in the bot's seat would know: its own
// cards but not their order, the enemy's class and card counts, and what each enemy secret cannot be.
export function imagine(state: GameState, rng: Rng): GameState {
  const s = cloneState({ ...state, log: [] });
  const me = s.players[s.active];
  const foe = s.players[1 - s.active];
  shuffle(rng, me.deck.sort((a, b) => a.iid - b.iid));
  const unseen = (n: number, from: number): CardInstance[] =>
    Array.from({ length: n }, (_, i) => ({ iid: -(from + i), cardId: likelyCard(foe.heroClass, nextRandom(rng), s.pool, !s.openLists), costMod: 0 }));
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
