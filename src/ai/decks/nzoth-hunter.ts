import type { DeckPlan } from './plan';

const DOOMSAYER = 'VAN_NEW1_021';
const IN_REACH = 15;

// Wins late, so it takes the board apart where other Hunters go for the face from turn 6, until the enemy is within reach.
export const NZOTH_HUNTER: DeckPlan = {
  stance: (state, p, general) => {
    const foe = state.players[1 - p];
    return { ...general, aggressor: general.aggressor && foe.hp + foe.armor <= IN_REACH };
  },
  // On turn 2 it clears the first minions or costs the enemy a turn.
  keep: (_state, _p, cardId) => (cardId === DOOMSAYER ? true : undefined),
};
