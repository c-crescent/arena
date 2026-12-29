import { effectiveCost } from '../../engine/resolve';
import { MAX_CRYSTALS } from '../knowledge';
import { overrun } from '../plans';
import type { DeckPlan } from './plan';

const MOUNTAIN_GIANT = 'VAN_EX1_105';
// What a Mountain Giant that can be played next turn is worth in hand. Each mana short of that takes off a point.
const GIANT_READY = 3;

// What Sunfury Protector and Defender of Argus lose with no minion beside them, with one, and with two.
const TAUNT_GIVERS: Readonly<Record<string, readonly [number, number, number]>> = { VAN_EX1_058: [5, 1.5, 0], VAN_EX1_093: [8, 3, 0] };

// Tried and left out, since they did not add wins: points for Life Tap itself, Giants and Drakes in the opening hand,
// saving Antique Healbot and Lord Jaraxxus for low Health, more for Taunts under attack, and going for the face when ahead.
export const DEMON_HANDLOCK: DeckPlan = {
  misplay(state, p, action, stance) {
    if (action.type !== 'PLAY') return undefined;
    const me = state.players[p];
    const loss = TAUNT_GIVERS[me.hand.find((h) => h.iid === action.iid)?.cardId ?? ''];
    if (!loss) return undefined;
    const at = action.position ?? me.board.length;
    const beside = (me.board[at - 1] ? 1 : 0) + (me.board[at] ? 1 : 0);
    // Any body helps when the board is being lost.
    return loss[beside] * (overrun(state, p, stance) ? 0.5 : 1);
  },

  // Every card held makes a Mountain Giant cheaper, so a full hand is worth keeping while one is there.
  worth(state, p) {
    const me = state.players[p];
    // Next turn's card takes off one more.
    const costs = me.hand.filter((h) => h.cardId === MOUNTAIN_GIANT).map((h) => effectiveCost(state, p, h) - 1);
    if (!costs.length) return 0;
    const short = Math.max(0, Math.min(...costs) - Math.min(MAX_CRYSTALS, me.maxMana + 1));
    return Math.max(0, GIANT_READY - short);
  },
};
