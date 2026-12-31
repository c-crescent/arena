import type { Minion } from '../../engine/types';
import { minionValue } from '../evaluate';
import { DEATHRATTLES } from '../knowledge';
import type { DeckPlan } from './plan';

const DOOMSAYER = 'VAN_NEW1_021', FORBIDDEN_HEALING = 'OG_198';
// What a cleared board at the start of the turn is worth by itself: the first move on it.
const FIRST_MOVE = 5;
// How likely Doomsayer lives to clear the board, when the enemy minions can kill it by attacking and when they cannot.
const EXPOSED = 0.3, SAFE = 0.8;
// What healing a minion wastes: the hero of a slow deck will need it.
const ON_MINION = 6;

// What a side loses with a minion: all it is worth but what its Deathrattle leaves.
const lost = (m: Minion) => minionValue(m) - (m.silenced ? 0 : DEATHRATTLES[m.cardId] ?? 0);
const total = (board: readonly Minion[], of: (m: Minion) => number) => board.reduce((sum, m) => sum + of(m), 0);

export const NZOTH_PALADIN: DeckPlan = {
  // Doomsayer counts for the board it clears, on both sides, and not as a body.
  worth(state, p) {
    const mine = state.players[p].board, theirs = state.players[1 - p].board;
    const doom = mine.find((m) => m.cardId === DOOMSAYER && !m.silenced);
    if (!doom) return 0;
    const lives = total(theirs, (m) => (m.frozen ? 0 : m.attack)) >= doom.maxHealth - doom.damage ? EXPOSED : SAFE;
    return lives * (total(theirs, lost) - total(mine, lost) + FIRST_MOVE);
  },
  misplay(state, p, action) {
    if (action.type !== 'PLAY' || state.players[p].hand.find((h) => h.iid === action.iid)?.cardId !== FORBIDDEN_HEALING) return undefined;
    return action.target?.kind === 'minion' ? ON_MINION : undefined;
  },
  // On turn 2 it takes the enemy's turn 2 away, or clears what came before.
  keep: (_state, _p, cardId) => (cardId === DOOMSAYER ? true : undefined),
};
