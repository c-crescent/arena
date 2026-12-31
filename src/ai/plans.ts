import { cardDef } from '../engine/data';
import type { Action, GameState, Minion, PlayerId } from '../engine/types';
import { deckPlan } from './decks';
import { boardMana, reach, type Stance } from './evaluate';
import { ANYFIN, MAX_CRYSTALS, WILD_GROWTH } from './knowledge';

// How the owner wants the constructed decks played. Arena drafts are played without any of this.
// A deck's own plan, in decks/, comes before these.
// The rules go by card, so they hold for whichever deck runs it. Wild Growth's is the exception, and holds everywhere.

const FORCE_OF_NATURE = 'VAN_EX1_571', SAVAGE_ROAR = 'VAN_CS2_011', KILL_COMMAND = 'VAN_EX1_539', ALEXSTRASZA = 'VAN_EX1_561',
  GROMMASH = 'VAN_EX1_414', DOOMGUARD = 'VAN_EX1_310', POWER_OVERWHELMING = 'VAN_EX1_316', BIG_GAME_HUNTER = 'VAN_EX1_005', EGG = 'FP1_007';
// The turn from which the Hunter goes for the face.
const HUNT_FROM = 6;
const LOW = 12;

// About to lose the board: well behind on it, and facing enough attack to die within about three turns.
export const overrun = (state: GameState, p: PlayerId, stance: Stance) => stance.pressure > 0.35 && boardMana(state.players[1 - p]) - boardMana(state.players[p]) >= 5;

export function planned(state: GameState, p: PlayerId, stance: Stance): Stance {
  const usual = byClass(state, p, stance);
  const deck = deckPlan(state, p);
  return deck ? { ...(deck.stance?.(state, p, { ...stance, plans: true }, usual) ?? usual), deck } : usual;
}

function byClass(state: GameState, p: PlayerId, stance: Stance): Stance {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const plans = { ...stance, plans: true };
  if (me.heroClass === 'HUNTER') return { ...plans, aggressor: me.maxMana >= HUNT_FROM && !overrun(state, p, stance) && stance.pressure < 0.6, push: 1.2 };
  // The Warrior wins late: it takes the board apart until the enemy is within reach.
  if (me.heroClass === 'WARRIOR') return { ...plans, aggressor: stance.aggressor && foe.hp + foe.armor <= 15 };
  return plans;
}

// What a card loses by being played now instead of in its moment: more than the mana and the trades it would bring, less than a lost game. A sure kill is found before any of this counts.
export function misplay(state: GameState, p: PlayerId, action: Action, stance: Stance): number {
  const own = stance.deck?.misplay?.(state, p, action, stance);
  if (own !== undefined) return own;
  if (action.type !== 'PLAY') return 0;
  const me = state.players[p];
  const foe = state.players[1 - p];
  const id = me.hand.find((h) => h.iid === action.iid)?.cardId;
  // The tenth crystal comes by itself next turn, and from then on the card draws. This holds in Arena too.
  if (id === WILD_GROWTH) return me.maxMana === MAX_CRYSTALS - 1 ? 10 : 0;
  // It waits for enough dead Murlocs to be worth a whole turn.
  if (id === ANYFIN) return [me, foe].flatMap((pl) => pl.graveyard ?? []).filter((c) => cardDef(c).race === 'MURLOC').length >= 3 ? 0 : 10;
  if (!stance.plans) return 0;
  const target = action.target;
  const life = foe.hp + foe.armor;
  switch (id) {
    case FORCE_OF_NATURE: return overrun(state, p, stance) ? 0 : 25;
    case SAVAGE_ROAR: return overrun(state, p, stance) ? 0 : 15;
    case KILL_COMMAND: return overrun(state, p, stance) ? 0 : 15;
    case GROMMASH: return overrun(state, p, stance) ? 0 : 25;
    case BIG_GAME_HUNTER: return target || overrun(state, p, stance) ? 0 : 25;
    case DOOMGUARD: return me.hand.length - 1 <= 2 || reach(me, foe) + 5 >= life / 2 ? 0 : 25;
    case ALEXSTRASZA: {
      const own = target?.kind === 'hero' && target.player === p;
      return own === (me.hp + me.armor <= LOW) ? 0 : 25;
    }
    case POWER_OVERWHELMING: {
      const on = target?.kind === 'minion' ? me.board.find((m) => m.iid === target.iid) : undefined;
      return on && on.cardId === EGG && !on.silenced ? 0 : 10;
    }
    default: return 0;
  }
}

// An Egg is worth its Nerubian only once something can break it, so buffs belong on it.
export const waitingEgg = (m: Minion): number => (m.cardId !== EGG || m.silenced ? 0 : m.attack > 0 ? 1.5 : 3.5);

// Effigy brings back a minion of the same cost, so it waits for one worth bringing back.
export const effigyWorth = (state: GameState, p: PlayerId): number => (state.players[p].board.some((m) => cardDef(m.cardId).cost >= 4) ? 4.5 : 1);
