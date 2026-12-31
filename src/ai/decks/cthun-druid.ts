import { cthunHasTen, cthunStats } from '../../engine/cthun';
import type { DeckPlan } from './plan';

const AMBER_WEAVER = 'OG_188', EMPEROR = 'OG_131';
// What each loses while C'Thun is short of 10 Attack: 5 Health, or a second 4/6 with Taunt.
const TOO_EARLY: Readonly<Record<string, number>> = { [AMBER_WEAVER]: 2.5, [EMPEROR]: 8 };
const TEN = 10;
// What a point of C'Thun's Attack is worth on the way to 10, beyond what any deck counts for it.
const STEP = 0.4;

// Feed C'Thun first, then play the cards that ask for 10 Attack.
export const CTHUN_DRUID: DeckPlan = {
  misplay(state, p, action) {
    if (action.type !== 'PLAY') return undefined;
    const me = state.players[p];
    const id = me.hand.find((h) => h.iid === action.iid)?.cardId;
    if (!id || !(id in TOO_EARLY)) return undefined;
    return cthunHasTen(me) ? 0 : TOO_EARLY[id];
  },
  worth: (state, p) => STEP * Math.min(TEN, cthunStats(state.players[p]).attack),
};
