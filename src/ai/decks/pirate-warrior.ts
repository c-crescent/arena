import { overrun } from '../plans';
import type { DeckPlan } from './plan';

const LEEROY = 'VAN_EX1_116', MORTAL_STRIKE = 'VAN_EX1_408', HEROIC_STRIKE = 'VAN_CS2_105', CULTIST = 'OG_315', UPGRADE = 'VAN_EX1_409';

// It races from the start, where other Warriors take the board apart first. Weapons and burn are for the hero, and
// Leeroy Jenkins for the kill, unless the board is being lost.
// Turning to the board when behind, a harder push and an opening hand of only the cheapest cards were tried too, and won no more games.
export const PIRATE_WARRIOR: DeckPlan = {
  stance: (_state, _p, _general, usual) => ({ ...usual, aggressor: true, push: 0.6 }),
  misplay(state, p, action, stance) {
    if (action.type !== 'PLAY') return undefined;
    const me = state.players[p];
    const id = me.hand.find((h) => h.iid === action.iid)?.cardId;
    const lost = overrun(state, p, stance);
    switch (id) {
      case LEEROY: return lost ? 0 : 25;
      case MORTAL_STRIKE: return action.target?.kind === 'minion' && !lost ? 6 : 0;
      case HEROIC_STRIKE: return lost ? 0 : 2;
      // Their bonus needs a weapon already in hand.
      case UPGRADE: return me.weapon ? 0 : 2;
      case CULTIST: return me.weapon ? 0 : 1.5;
      default: return undefined;
    }
  },
};
