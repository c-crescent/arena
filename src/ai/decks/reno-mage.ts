import type { Minion, PlayerState } from '../../engine/types';
import { minionValue } from '../evaluate';
import { overrun } from '../plans';
import type { DeckPlan } from './plan';

const DOOMSAYER = 'VAN_NEW1_021', FROST_NOVA = 'VAN_CS2_026', RENO = 'LOE_011', ICE_BLOCK = 'VAN_EX1_295', FORBIDDEN_FLAME = 'OG_086',
  ANTONIDAS = 'VAN_EX1_559', MIND_CONTROL_TECH = 'VAN_EX1_085', KODO = 'VAN_NEW1_041';
// The life Reno Jackson should give back.
const HEAL = 12;
// How much of the clearing to count on, as the enemy may still have an answer.
const DOOM_SURE = 0.8;
const DOOM_HEALTH = 7, DOOM_COST = 2, NOVA_COST = 3;

// Whether what can still attack on the enemy's board is too little to kill a Doomsayer.
const holds = (foe: PlayerState) => foe.board.reduce((sum, m) => sum + (m.frozen || m.cannotAttack || m.attacksThisTurn > 0 ? 0 : m.attack), foe.weapon?.attack ?? 0) < DOOM_HEALTH;
const total = (board: readonly Minion[]) => board.reduce((sum, m) => sum + minionValue(m), 0);

export const RENO_MAGE: DeckPlan = {
  misplay(state, p, action, stance) {
    if (action.type !== 'PLAY') return undefined;
    const me = state.players[p];
    const foe = state.players[1 - p];
    const id = me.hand.find((h) => h.iid === action.iid)?.cardId;
    const pressed = overrun(state, p, stance);
    switch (id) {
      // A poor heal when the enemy can simply kill it.
      case DOOMSAYER: return pressed || holds(foe) ? 0 : 4;
      // Kept for Doomsayer while the deck still has him.
      case FROST_NOVA: {
        if (me.hand.some((h) => h.cardId === DOOMSAYER)) return me.mana >= NOVA_COST + DOOM_COST ? 0 : pressed ? 1 : 5;
        return me.deck.some((h) => h.cardId === DOOMSAYER) && !pressed ? 3 : 0;
      }
      case RENO: return pressed ? 0 : 0.7 * Math.max(0, HEAL - (me.maxHp - me.hp));
      // For no Mana it does nothing, unless it earns a Fireball.
      case FORBIDDEN_FLAME: return me.mana > 0 ? undefined : me.board.some((m) => m.cardId === ANTONIDAS && !m.silenced) ? 0 : 10;
      case MIND_CONTROL_TECH: return foe.board.length >= 4 || pressed ? 0 : 1.5;
      case KODO: return foe.board.some((m) => m.attack <= 2) || pressed ? 0 : 1.5;
      default: return undefined;
    }
  },

  worth(state, p) {
    const me = state.players[p];
    const foe = state.players[1 - p];
    // Ice Block goes up before it is needed.
    const block = me.secrets.includes(ICE_BLOCK) ? (me.hp + me.armor <= 20 ? 3 : 1) : 0;
    // The search stops before Doomsayer goes off, so a board he will clear is counted as cleared.
    const doom = me.board.some((m) => m.cardId === DOOMSAYER && !m.silenced && m.damage === 0) && holds(foe);
    return block + (doom ? DOOM_SURE * (total(foe.board) - total(me.board)) : 0);
  },

  keep(_state, _p, cardId) {
    return cardId === RENO ? true : undefined;
  },
};
