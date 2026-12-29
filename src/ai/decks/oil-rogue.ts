import { cardDef } from '../../engine/data';
import type { DeckPlan } from './plan';

const PREPARATION = 'VAN_EX1_145';
// The most mana Preparation can save.
const SAVING = 3;
// What playing Preparation loses, and how much of it a spell that uses the whole saving wins back.
const UNUSED = 4;
const USED = 2.5;

export const OIL_ROGUE: DeckPlan = {
  // Preparation is for a spell in the same turn, best one of 3 mana or more. The general rules see the cheaper spells
  // still in hand and take the saving for next turn's, though it ends with this one.
  misplay(state, p, action) {
    if (action.type !== 'PLAY') return undefined;
    const me = state.players[p];
    const id = me.hand.find((h) => h.iid === action.iid)?.cardId;
    if (!id) return undefined;
    if (id === PREPARATION) return UNUSED;
    const { type, cost } = cardDef(id);
    return me.preparationActive && type === 'SPELL' ? -USED * Math.min(SAVING, cost) / SAVING : undefined;
  },
};
