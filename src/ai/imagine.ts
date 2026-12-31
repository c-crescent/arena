import { nextRandom, shuffle } from '../engine/rng';
import { cloneState } from '../engine/state';
import type { CardInstance, GameState } from '../engine/types';
import { classSecrets, COIN, CURSED, likelyCard } from './knowledge';

type Rng = { rngState: number };

// One way the unseen cards could lie, built only from what a person in the bot's seat would know: its own
// cards but not their order, the enemy's class and card counts, and what each enemy secret cannot be.
export function imagine(state: GameState, rng: Rng): GameState {
  const asked = state.discovery;
  if (!asked) return deal(state, rng);
  // Halfway through a play the answer starts the play over, so it is that start that has to be imagined. The options stay,
  // and cards the play has drawn are known by now, so they lie on top. Other luck before the choice may fall differently.
  const from = deal(asked.from, rng);
  const me = from.players[state.active];
  const left = new Set(state.players[state.active].deck.map((c) => c.iid));
  const drawn = asked.from.players[state.active].deck.filter((c) => !left.has(c.iid)).map((c) => c.iid);
  me.deck = [...drawn.map((iid) => me.deck.find((c) => c.iid === iid)!), ...me.deck.filter((c) => left.has(c.iid))];
  return { ...deal(state, rng), discovery: { ...asked, from, shown: 0 } };
}

function deal(state: GameState, rng: Rng): GameState {
  const s = cloneState({ ...state, log: [] });
  const me = s.players[s.active];
  const foe = s.players[1 - s.active];
  shuffle(rng, me.deck.sort((a, b) => a.iid - b.iid));
  const unseen = (n: number, from: number): CardInstance[] =>
    Array.from({ length: n }, (_, i) => ({ iid: -(from + i), cardId: likelyCard(foe.heroClass, nextRandom(rng), s.pool, !s.openLists), costMod: 0 }));
  // The Coin and a Cursed! are given in plain sight.
  const known = foe.hand.filter((h) => h.cardId === COIN || h.cardId === CURSED).map((h) => h.cardId);
  foe.hand = unseen(foe.hand.length - known.length, 100);
  known.forEach((cardId, i) => foe.hand.push({ iid: i - 99, cardId, costMod: 0 }));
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
