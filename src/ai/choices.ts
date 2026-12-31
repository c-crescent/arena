import { apply } from '../engine/game';
import type { Action, ApplyResult, GameState } from '../engine/types';
import { evaluate } from './evaluate';

// An action as the search sees it, carried out to its end. A Discover on the way takes the option that leaves the best
// position. In an imagined world the options are imagined too, so this never shows what the real ones will be.
export function act(state: GameState, action: Action): ApplyResult {
  let result = apply(state, action);
  while (result.state.discovery) {
    const { player, options } = result.state.discovery;
    const outcomes = options.map((_, index) => apply(result.state, { type: 'DISCOVER', player, index }));
    const worth = outcomes.map((o) => evaluate(o.state, player));
    const best = outcomes[worth.indexOf(Math.max(...worth))];
    result = { state: best.state, events: [...result.events, ...best.events] };
  }
  return result;
}
