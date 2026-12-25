import { apply, legalActions } from '../engine/game';
import { nextRandom, shuffle } from '../engine/rng';
import { cloneState } from '../engine/state';
import type { Action, GameState } from '../engine/types';
import { evaluate } from './evaluate';
import type { Policy } from './policy';

// Hides what a player could not know: enemy secrets, upcoming draws and future random rolls.
function imagine(state: GameState, rng: { rngState: number }): GameState {
  const s = cloneState({ ...state, log: [] });
  const me = s.players[s.active];
  const foe = s.players[1 - s.active];
  foe.secrets = [];
  shuffle(rng, me.deck);
  const unseen = shuffle(rng, [...foe.hand, ...foe.deck]);
  foe.hand = unseen.slice(0, foe.hand.length);
  foe.deck = unseen.slice(foe.hand.length);
  s.rngState = Math.floor(nextRandom(rng) * 2 ** 32);
  return s;
}

export const greedyPolicy: Policy = (state, rng) => {
  const p = state.active;
  const known = imagine(state, rng);
  let best: Action = { type: 'END_TURN', player: p };
  let bestValue = evaluate(known, p);
  for (const action of legalActions(state, p)) {
    if (action.type === 'END_TURN') continue;
    const value = evaluate(apply(known, action).state, p);
    if (value > bestValue) { bestValue = value; best = action; }
  }
  return best;
};
