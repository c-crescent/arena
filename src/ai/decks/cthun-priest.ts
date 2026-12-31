import { cthunHasTen, cthunStats } from '../../engine/cthun';
import { effectiveCost } from '../../engine/resolve';
import { overrun } from '../plans';
import type { DeckPlan } from './plan';

const CTHUN = 'OG_280', VEKLOR = 'OG_131', DARKMENDER = 'OG_096', BRANN = 'LOE_077';
const BATTLECRIES = new Set([CTHUN, VEKLOR, DARKMENDER, 'OG_281', 'OG_162', 'OG_283', 'VAN_EX1_091']);
// C'Thun's Attack that is worth a whole turn.
const GROWN = 14;

export const CTHUN_PRIEST: DeckPlan = {
  misplay(state, p, action, stance) {
    if (action.type !== 'PLAY') return undefined;
    const me = state.players[p];
    const id = me.hand.find((h) => h.iid === action.iid)?.cardId;
    const haste = overrun(state, p, stance) ? 0.4 : 1;
    switch (id) {
      case CTHUN: return 1.5 * haste * Math.max(0, GROWN - cthunStats(me).attack);
      case VEKLOR: return cthunHasTen(me) ? 0 : 6 * haste;
      case DARKMENDER: return haste * (cthunHasTen(me) ? 0.25 * Math.max(0, 10 - (me.maxHp - me.hp)) : 1.5);
      case BRANN: return me.hand.some((h) => BATTLECRIES.has(h.cardId) && effectiveCost(state, p, h) <= me.mana - 3) ? 0 : 2.5 * haste;
      default: return undefined;
    }
  },
};
