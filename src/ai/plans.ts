import { cardDef } from '../engine/data';
import { hasMechanic } from '../engine/keywords';
import { isTotemCard } from '../engine/power';
import { health } from '../engine/state';
import type { Action, GameState, Minion, PlayerId, Target } from '../engine/types';
import { deckPlan } from './decks';
import { boardMana, reach, type Stance } from './evaluate';
import { ANYFIN, classSecrets, FILLS, MAX_CRYSTALS, WHOLE_TURN, WILD_GROWTH } from './knowledge';

// How the owner wants the constructed decks played. Arena drafts are played without any of this.
// A deck's own plan, in decks/, comes before these.
// The rules go by card, so they hold for whichever deck runs it. Wild Growth's, Anyfin Can Happen's and `oldGods` are the exceptions, and hold everywhere.

const FORCE_OF_NATURE = 'VAN_EX1_571', SAVAGE_ROAR = 'VAN_CS2_011', KILL_COMMAND = 'VAN_EX1_539', ALEXSTRASZA = 'VAN_EX1_561',
  GROMMASH = 'VAN_EX1_414', DOOMGUARD = 'VAN_EX1_310', POWER_OVERWHELMING = 'VAN_EX1_316', BIG_GAME_HUNTER = 'VAN_EX1_005', EGG = 'FP1_007';
// The turn from which the Hunter goes for the face.
const HUNT_FROM = 6;
const LOW = 12;
// More than the Mana saved by a card that does nothing.
const NOTHING = 10;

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

// Old Gods cards that wait for their moment, or would be cast for little just to use up the Mana.
function oldGods(state: GameState, p: PlayerId, id: string, target: Target | undefined, choice: number | undefined): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const { mana } = me;
  const room = 7 - me.board.length;
  const bodies = FILLS[id] ?? (id === 'OG_114' ? mana : id === 'OG_195' && choice === 0 ? 7 : 0);
  const early = 1.5 * Math.max(0, (WHOLE_TURN[id] ?? 0) - mana);
  if (bodies) return early + (room ? 1.5 * Math.max(0, bodies - room) : NOTHING);
  const aim = target?.kind === 'minion' ? [...me.board, ...foe.board].find((m) => m.iid === target.iid) : undefined;
  switch (id) {
    case 'OG_051': case 'OG_101': return early;
    // Mana beyond what kills or heals is lost.
    case 'OG_086': return aim ? Math.max(0, mana - health(aim)) : 0;
    case 'OG_198': return Math.max(0, mana - (aim ? aim.damage : target?.kind === 'hero' ? state.players[target.player].maxHp - state.players[target.player].hp : 0) / 2);
    case 'OG_104': return 2.5; // Embrace the Shadow
    case 'OG_023': return me.board.some((m) => isTotemCard(m.cardId)) ? 0 : NOTHING; // Primal Fusion
    case 'OG_027': return me.board.length ? 0 : NOTHING; // Evolve
    case 'OG_045': return me.board.length ? 2 * Math.max(0, 3 - me.board.length) : NOTHING; // Infest
    case 'OG_276': return [NOTHING, 2][me.board.filter((m) => m.damage > 0).length] ?? 0; // Blood Warriors
    case 'OG_133': return 3 * Math.max(0, 3 - (me.graveyard ?? []).filter((c) => hasMechanic(cardDef(c), 'DEATHRATTLE')).length); // N'Zoth
    case 'OG_254': return !foe.secrets.length && classSecrets(foe.heroClass, state.pool).length ? 2 : 0; // Eater of Secrets
    default: return 0;
  }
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
  if (id?.startsWith('OG_')) return oldGods(state, p, id, action.target, action.choice);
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
