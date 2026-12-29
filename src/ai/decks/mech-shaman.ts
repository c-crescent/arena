import { overrun } from '../plans';
import type { DeckPlan } from './plan';

const LEEROY = 'VAN_EX1_116';
const BURN: Record<string, number> = { VAN_EX1_238: 3, GVG_038: 4, VAN_EX1_241: 5 };

// It races from the start: burn is for the hero, and Leeroy Jenkins for the kill. A board being lost comes first.
export const MECH_SHAMAN: DeckPlan = {
  stance: (state, p, _general, usual) => ({
    ...usual, aggressor: usual.aggressor || (!overrun(state, p, usual) && usual.pressure < 0.6), push: 0.6,
  }),
  misplay(state, p, action, stance) {
    if (action.type !== 'PLAY') return undefined;
    const id = state.players[p].hand.find((h) => h.iid === action.iid)?.cardId ?? '';
    const cost = id === LEEROY ? 25 : action.target?.kind === 'minion' ? 1.5 * (BURN[id] ?? 0) : 0;
    return cost ? (overrun(state, p, stance) ? 0 : cost) : undefined;
  },
};
