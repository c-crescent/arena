import { cthunHasTen, cthunStats } from '../../engine/cthun';
import { cardDef } from '../../engine/data';
import { minionValue } from '../evaluate';
import { overrun } from '../plans';
import type { DeckPlan } from './plan';

const CTHUN = 'OG_280', VEKLOR = 'OG_131', RENO = 'LOE_011', DOOMSAYER = 'VAN_NEW1_021';
// The Attack at which C'Thun is worth his turn, and the damage Reno Jackson waits for.
const GROWN = 12;
const HURT = 14;
const DOOMSAYER_HEALTH = 7;

export const CTHUN_RENOLOCK: DeckPlan = {
  misplay(state, p, action, stance) {
    if (action.type !== 'PLAY') return undefined;
    const me = state.players[p];
    const foe = state.players[1 - p];
    const id = me.hand.find((h) => h.iid === action.iid)?.cardId;
    const calm = overrun(state, p, stance) ? 0.5 : 1;
    // What is played beside a waiting Doomsayer dies with it.
    const waiting = id && cardDef(id).type === 'MINION' && me.board.some((m) => m.cardId === DOOMSAYER && !m.silenced) ? 5 : 0;
    switch (id) {
      case CTHUN: return waiting + calm * Math.max(0, GROWN - cthunStats(me).attack);
      case VEKLOR: return waiting + (cthunHasTen(me) ? 0 : 6 * calm);
      case RENO: return waiting + 0.7 * Math.max(0, HURT - (me.maxHp - me.hp));
      case DOOMSAYER: {
        const total = (board: typeof me.board) => board.reduce((sum, m) => sum + minionValue(m), 0);
        const attack = foe.board.reduce((sum, m) => sum + m.attack, 0) + (foe.weapon?.attack ?? 0);
        // The enemy just kills it when it can, which still spares some life.
        if (attack >= DOOMSAYER_HEALTH) return 4;
        return Math.max(0, 4 + total(me.board) - 0.6 * total(foe.board));
      }
      default: return waiting || undefined;
    }
  },
};
