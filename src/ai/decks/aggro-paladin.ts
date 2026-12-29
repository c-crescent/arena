import type { DeckPlan } from './plan';

const GOLEM = 'VAN_EX1_089', OWL = 'VAN_CS2_203';
// Where the game is late enough for the Owl to be a body as well.
const LATE = 6;

// Out of cards by the middle of the game, so it goes for the hero from turn 1.
// Holding Arcane Golem for the kill was tried too, and won no more games.
export const AGGRO_PALADIN: DeckPlan = {
  stance: (_state, _p, _general, usual) => ({ ...usual, aggressor: true, push: 0.6 }),
  // The Owl waits for a Taunt, a Divine Shield or a big minion to silence.
  misplay(state, p, action) {
    const me = state.players[p];
    if (action.type !== 'PLAY' || me.hand.find((h) => h.iid === action.iid)?.cardId !== OWL) return undefined;
    const { target } = action;
    const foes = state.players[1 - p].board;
    const on = target?.kind === 'minion' ? foes.find((m) => m.iid === target.iid) : undefined;
    if (on && (on.taunt || on.divineShield || on.attack >= 4)) return 0;
    return foes.length && me.maxMana >= LATE ? 1 : 4;
  },
  // The opening hand looks for cheap minions that stay.
  keep: (_state, _p, cardId) => (cardId === OWL || cardId === GOLEM ? false : undefined),
};
