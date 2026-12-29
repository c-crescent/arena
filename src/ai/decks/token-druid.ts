import { overrun } from '../plans';
import type { DeckPlan } from './plan';

const LIVING_ROOTS = 'AT_037', FORCE_OF_NATURE = 'VAN_EX1_571', SAVAGE_ROAR = 'VAN_CS2_011';
// What one more small minion is worth to a deck that makes them all bigger, and how many of them count.
const BODY = 0.7;
const BODIES = 5;

// Fill the board early and keep it full. Force of Nature and Savage Roar wait for the kill only while both are in hand:
// one without the other is used as soon as it clearly pays, since a lost board costs this deck more than a late kill.
export const TOKEN_DRUID: DeckPlan = {
  misplay(state, p, action, stance) {
    if (action.type !== 'PLAY') return undefined;
    const { hand } = state.players[p];
    const id = hand.find((h) => h.iid === action.iid)?.cardId;
    if (id !== FORCE_OF_NATURE && id !== SAVAGE_ROAR) return undefined;
    if (overrun(state, p, stance)) return 0;
    const both = hand.some((h) => h.cardId === FORCE_OF_NATURE) && hand.some((h) => h.cardId === SAVAGE_ROAR);
    if (!both) return 4;
    return id === FORCE_OF_NATURE ? 18 : 12;
  },
  worth(state, p) {
    return BODY * Math.min(BODIES, state.players[p].board.filter((m) => !m.dieAtTurnEnd && !m.cannotAttack).length);
  },
  // Two bodies on turn 1.
  keep: (_state, _p, cardId) => (cardId === LIVING_ROOTS ? true : undefined),
};
