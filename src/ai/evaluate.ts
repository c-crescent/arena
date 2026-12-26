import { cardDef } from '../engine/data';
import { hasWindfury } from '../engine/keywords';
import { health } from '../engine/state';
import type { CardInstance, GameState, Minion, PlayerId, PlayerState } from '../engine/types';
import {
  AREA_DAMAGE, best, BURN, CLASS_BURST, CLASS_SWEEPS, COIN, ENGINES, HARD_REMOVAL, isSecretCard, POWER_DAMAGE, WEAPON_CLASSES,
} from './knowledge';

export const WIN = 1e6;
const CARD = 1.5;

export function minionValue(m: Minion): number {
  const engine = m.silenced ? 0 : ENGINES[m.cardId] ?? 0;
  return (m.cannotAttack ? 0 : m.attack * (hasWindfury(m) ? 1.5 : 1)) + health(m) + engine
    + (m.divineShield ? 2 : 0) + (m.taunt ? 0.5 : 0) - (m.frozen ? 1 : 0) + 1;
}

const boardValue = (pl: PlayerState) => pl.board.reduce((sum, m) => sum + minionValue(m), 0);
const attackOf = (m: Minion) => (m.cannotAttack || m.frozen ? 0 : m.attack * (hasWindfury(m) ? 2 : 1));

// What the attacker's board and weapon can put on the defending hero next turn, past any Taunts.
export function reach(attacker: PlayerState, defender: PlayerState): number {
  const taunts = defender.board.filter((m) => m.taunt && !m.stealth).reduce((sum, m) => sum + health(m), 0);
  const minions = attacker.board.reduce((sum, m) => sum + attackOf(m), 0);
  return Math.max(0, minions - taunts) + (taunts ? 0 : attacker.weapon?.attack ?? 0);
}

const lifeValue = (life: number) => 0.3 * life - 0.06 * Math.max(0, 15 - life) ** 2;

export interface Stance {
  // The aggressor pushes damage; otherwise the bot controls the board.
  aggressor: boolean;
}

export const CONTROL: Stance = { aggressor: false };

export function stanceOf(state: GameState, p: PlayerId): Stance {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const cards = [...me.hand, ...me.deck];
  const late = cards.filter((c) => cardDef(c.cardId).cost >= 5).length / Math.max(1, cards.length);
  const lead = boardValue(me) - boardValue(foe);
  return { aggressor: lead > 2 && me.hand.length + 10 * late < foe.hand.length + 2 };
}

// The plain position, the same for both sides. It never reads which cards a hand holds.
export function basic(state: GameState, p: PlayerId): number {
  if (state.phase === 'ENDED') return state.winner === null ? 0 : state.winner === p ? WIN : -WIN;
  const side = (pl: PlayerState, foe: PlayerState) =>
    boardValue(pl) + (pl.weapon ? pl.weapon.attack * pl.weapon.durability * 0.6 : 0) + CARD * (pl.hand.length + pl.secrets.length)
    + lifeValue(pl.hp + pl.armor) - (reach(foe, pl) >= pl.hp + pl.armor ? 8 : 0);
  const [me, foe] = [state.players[p], state.players[1 - p]];
  return side(me, foe) - side(foe, me);
}

// What holding a card is worth: more when its moment is likely still to come, little when it can no longer do anything.
export function handValue(state: GameState, p: PlayerId, card: CardInstance): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const id = card.cardId;
  if (id === COIN) return 2.8;
  const cramped = me.hand.length >= 8 || me.hp + me.armor <= 10 ? 0.4 : 1;
  if (HARD_REMOVAL.has(id)) return CARD + 4.5 * cramped;
  if (AREA_DAMAGE.has(id)) return CARD + 3.5 * cramped;
  if (BURN[id] && cardDef(id).type === 'SPELL') {
    const burn = me.hand.reduce((sum, h) => sum + (cardDef(h.cardId).type === 'SPELL' ? BURN[h.cardId] ?? 0 : 0), 0);
    const inReach = foe.hp + foe.armor <= 2 * burn + me.board.reduce((sum, m) => sum + attackOf(m), 0);
    return CARD + (inReach ? 0.7 * BURN[id] : 2 * cramped);
  }
  if (isSecretCard(id)) return 3;
  if ((id === 'VAN_EX1_066' || id === 'VAN_EX1_558') && WEAPON_CLASSES.has(foe.heroClass) && !foe.weapon) return CARD + 1.5 * cramped;
  if (id === 'VAN_NEW1_003' && foe.heroClass !== 'WARLOCK' && !me.board.some((m) => cardDef(m.cardId).race === 'DEMON')) return 0.3;
  if (id === 'VAN_EX1_244' && me.heroClass !== 'SHAMAN') return 0.3;
  return CARD;
}

// A secret is worth most when the enemy cannot cheaply find out what it is.
export function secretWorth(state: GameState, p: PlayerId, id: string): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const probes = foe.board.filter((m) => m.attack > 0 && minionValue(m) <= 5).length;
  const big = foe.board.some((m) => m.attack >= 4);
  switch (id) {
    case 'VAN_EX1_594': case 'VAN_EX1_611': return probes ? 0.3 : big ? 4.5 : 2;
    case 'VAN_EX1_294': case 'VAN_EX1_609': case 'VAN_EX1_379': return foe.maxMana >= 4 && foe.hand.length ? 3 : 1.5;
    case 'VAN_EX1_554': return me.board.length >= 2 ? 3 : 1.5;
    default: return 2;
  }
}

function danger(state: GameState, p: PlayerId): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const life = me.hp + me.armor;
  if (me.secrets.includes('VAN_EX1_295')) return 0;
  const board = reach(foe, me);
  const mana = Math.min(10, foe.maxMana + 1);
  const hand = foe.hand.length ? best(CLASS_BURST[foe.heroClass], mana) : 0;
  const power = mana >= 2 ? POWER_DAMAGE[foe.heroPowerId] ?? 0 : 0;
  if (board + power >= life) return -60;
  return board + power + hand >= life ? -14 : 0;
}

// Extra minions on an already winning board only feed the enemy's area damage.
export function exposure(state: GameState, p: PlayerId): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const sweep = best(CLASS_SWEEPS[foe.heroClass], Math.min(10, foe.maxMana + 1));
  if (!sweep || foe.hand.length < 2 || me.board.length < 4 || boardValue(me) < 1.5 * boardValue(foe) + 6) return 0;
  return [...me.board].sort((a, b) => minionValue(b) - minionValue(a)).slice(3)
    .filter((m) => health(m) <= sweep && !m.divineShield)
    .reduce((sum, m) => sum + minionValue(m) - 1 + 0.8 * cardDef(m.cardId).cost, 0);
}

// The position as the bot judges it: the plain value plus what it knows about its own side and the matchup.
export function evaluate(state: GameState, p: PlayerId, stance: Stance = CONTROL): number {
  if (state.phase === 'ENDED') return basic(state, p);
  const me = state.players[p];
  const foe = state.players[1 - p];
  let v = basic(state, p);
  if (stance.aggressor) v += -0.3 * (foe.hp + foe.armor);
  else v -= 0.15 * boardValue(foe);
  for (const card of me.hand) v += handValue(state, p, card) - CARD;
  for (const id of me.secrets) v += secretWorth(state, p, id) - CARD;
  // A secret still face down keeps limiting what the bot can safely do, so springing it is worth something.
  v -= 2 * foe.secrets.length;
  if (me.hand.length >= 10) v -= 2;
  if (me.deck.length < 4) v -= (4 - me.deck.length) * (1 + 0.5 * me.fatigue);
  v += danger(state, p) - exposure(state, p);
  const burn = me.hand.reduce((sum, h) => sum + (cardDef(h.cardId).type === 'SPELL' && cardDef(h.cardId).cost <= me.maxMana + 1 ? BURN[h.cardId] ?? 0 : 0), 0);
  if (!foe.board.some((m) => m.taunt) && reach(me, foe) + burn >= foe.hp + foe.armor) v += 8;
  return v;
}

// The most mana the hand and hero power could use out of what next turn will offer.
function bestSpend(costs: number[], mana: number): number {
  let sums = 1;
  for (const c of costs) sums |= (sums << c) & ((1 << (mana + 1)) - 1);
  return 31 - Math.clz32(sums);
}

// How well this turn used its mana and sets up the next one. Judged as the turn ends, before the enemy moves.
export function tempo(state: GameState, p: PlayerId): number {
  if (state.phase !== 'PLAY') return 0;
  const me = state.players[p];
  const unused = Math.max(0, me.mana - me.tempMana);
  const next = Math.max(0, Math.min(10, me.maxMana + 1) - me.overloadPending);
  const costs = [...me.hand.filter((h) => h.cardId !== COIN).map((h) => Math.max(0, cardDef(h.cardId).cost + h.costMod)), 2].filter((c) => c > 0 && c <= next);
  return -(me.maxMana <= 6 ? 0.8 : 0.4) * unused - 0.8 * me.overloadPending - 0.25 * (next - bestSpend(costs, next));
}
