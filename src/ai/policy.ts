import { legalActions } from '../engine/game';
import { nextRandom, pick } from '../engine/rng';
import type { Action, GameState } from '../engine/types';

export type Policy = (state: GameState, rng: { rngState: number }) => Action;

export const randomPolicy: Policy = (state, rng) => {
  const actions = legalActions(state, state.active);
  if (actions.length === 0) throw new Error('no legal actions');
  const nonEnd = actions.filter((a) => a.type !== 'END_TURN');
  if (nonEnd.length > 0 && nextRandom(rng) < 0.85) return pick(rng, nonEnd);
  return actions.find((a) => a.type === 'END_TURN') ?? actions[0];
};
