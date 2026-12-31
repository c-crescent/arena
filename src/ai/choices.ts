import { apply } from '../engine/game';
import type { Action, ApplyResult, GameState } from '../engine/types';
import { offerWorth } from './offers';

// An action as the search sees it, carried out to its end. A Discover on the way takes the option worth most, without
// trying each one, which keeps the search as fast as without Discover. In an imagined world the options are imagined
// too, so this never shows what the real ones will be.
export function act(state: GameState, action: Action): ApplyResult {
  let result = apply(state, action);
  while (result.state.discovery) {
    const { player, options } = result.state.discovery;
    const worth = options.map((id) => offerWorth(result.state, player, id));
    const next = apply(result.state, { type: 'DISCOVER', player, index: worth.indexOf(Math.max(...worth)) });
    result = { state: next.state, events: [...result.events, ...next.events] };
  }
  return result;
}
