import type { Action, GameState, PlayerId } from '../../engine/types';
import type { Stance } from '../evaluate';

// How the opponent plays one AI deck, where the general rules and the plans by card or class (../plans.ts) do not fit it.
// Every part is optional, and the bot does as it otherwise would where one is left out. Points are those of
// `evaluate`: a card in hand is worth about 1.5, a point of Attack or Health on the board 1.
// `state` may be an imagined one: never read what the enemy holds or either deck's order from it.
export interface DeckPlan {
  // The stance for the turn. `general` is what any deck would get, `usual` what this class gets in Constructed.
  stance?(state: GameState, p: PlayerId, general: Stance, usual: Stance): Stance;
  // What an action loses by being done now rather than in its moment, before it is applied to `state`. Below zero, its moment
  // has come. undefined leaves it to the rule for the card.
  misplay?(state: GameState, p: PlayerId, action: Action, stance: Stance): number | undefined;
  // Points to add to a position, for what this deck makes of it.
  worth?(state: GameState, p: PlayerId, stance: Stance): number;
  // Whether a card stays in the opening hand. undefined leaves it to the general rule.
  keep?(state: GameState, p: PlayerId, cardId: string): boolean | undefined;
}
