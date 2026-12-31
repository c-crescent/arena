import { canHeroAttack, heroAttackValue } from '../engine/combat';
import { cardDef } from '../engine/data';
import { hasWindfury } from '../engine/keywords';
import { effectiveCost } from '../engine/resolve';
import { health } from '../engine/state';
import type { CardInstance, GameState, Minion, PlayerId, PlayerState, Weapon } from '../engine/types';
import {
  ANIMATED_ARMOR, AREA_DAMAGE, best, BURN, CARD, CLASS_BURST, CLASS_SWEEPS, COIN, CTHUN, CURSED, CURSED_BLADE, DEATHRATTLES, DOOMSAYER, DRAGONLORD, EERIE_STATUE, ENGINES, FACE_ONLY, HARD_REMOVAL, hasInspire, HELD, IN_DECK, isSecretCard, MAX_CRYSTALS, NIGHTMARE, POWER_DAMAGE, POWER_VALUE, RENO, SWARMER, TEAM_BUFFS, WEAPON_CLASSES, WEAPON_LEAVES, WHOLE_TURN, WILD_GROWTH,
} from './knowledge';
import type { DeckPlan } from './decks/plan';
import { effigyWorth, waitingEgg } from './plans';

export const WIN = 1e6;
// How badly `danger` rates a position the enemy can certainly kill from.
export const DOOMED = 60;
const statue = (m: Minion) => m.cardId === EERIE_STATUE && !m.silenced;
const swarmer = (m: Minion) => m.cardId === SWARMER && !m.silenced;
// Attack with what the start of its owner's next turn makes of it: Validated Doomsayer goes to 7, Scaled Nightmare doubles.
const coming = (m: Minion) => (m.silenced ? m.attack : m.cardId === DOOMSAYER ? 7 : m.cardId === NIGHTMARE ? 2 * m.attack : m.attack);

export function minionValue(m: Minion): number {
  if (m.corruption || m.dieAtTurnEnd) return 0;
  const own = cardDef(m.cardId);
  // Soul of the Forest leaves a 2/2 Treant, and Ancestral Spirit brings the minion back.
  const granted = (m.deathrattles ?? []).reduce((sum, id) => sum + (DEATHRATTLES[id] ?? 0), 0) + 3 * m.soulOfForest + m.ancestralSpirit * ((own.attack ?? 0) + (own.health ?? 0));
  const engine = m.silenced ? 0 : (ENGINES[m.cardId] ?? 0) + (DEATHRATTLES[m.cardId] ?? 0) + granted;
  return (statue(m) ? 0.35 * m.attack : m.cannotAttack ? 0 : swarmer(m) ? 0.5 * m.attack : (m.attack + 0.8 * (coming(m) - m.attack)) * (hasWindfury(m) ? 1.5 : 1)) + health(m) + engine
    + (m.divineShield ? 2 : 0) + (m.taunt ? 0.5 : 0) - (m.frozen ? 1 : 0) + 1;
}

const boardValue = (pl: PlayerState) => pl.board.reduce((sum, m) => sum + minionValue(m), 0);
// A charge is worth less than the hit it makes, or weapons would be saved forever. A Wicked Knife is free to replace.
const weaponValue = (w: Weapon) => (w.cardId === CURSED_BLADE ? -1.2 : WEAPON_LEAVES[w.cardId] ?? 0) + w.attack * w.durability * (w.cardId === 'VAN_CS2_082' || w.cardId === 'AT_132_ROGUEt' ? 0.2 : 0.45);
// A better Hero Power pays off over the turns still to come, so it is worth less to a side close to dying.
const powerValue = (pl: PlayerState) => (POWER_VALUE[pl.heroPowerId] ?? 0) * Math.min(1, (pl.hp + pl.armor) / 15);
// Mana crystals pay off every turn that is left, so early ones are worth the most.
const crystals = (n: number) => 4 * n - 0.17 * n * n;
const attackOf = (m: Minion) => (m.cannotAttack || m.frozen ? 0 : coming(m) * (hasWindfury(m) ? 2 : 1));
// Silithid Swarmer attacks only beside its hero.
const swings = (pl: PlayerState) => !!pl.weapon || pl.heroClass === 'ROGUE' || pl.heroClass === 'DRUID';
const hitsOf = (pl: PlayerState) => pl.board.map((m) => (swarmer(m) && !swings(pl) ? 0 : attackOf(m)));

// What the attacker's board and weapon can put on the defending hero next turn, past any Taunts.
export function reach(attacker: PlayerState, defender: PlayerState): number {
  const taunts = defender.board.filter((m) => m.taunt && !m.stealth).reduce((sum, m) => sum + health(m), 0);
  const hits = hitsOf(attacker);
  const minions = hits.reduce((sum, n) => sum + n, 0);
  const armor = defender.board.find((m) => m.cardId === ANIMATED_ARMOR && !m.silenced);
  // Every hit takes 1 until Animated Armor is dead, so the attack that kills it is lost to the hero.
  if (armor) return Math.max(Math.min(minions, hits.filter((n) => n > 0).length), minions - taunts - (armor.taunt ? 0 : health(armor)));
  const total = Math.max(0, minions - taunts) + (taunts ? 0 : attacker.weapon?.attack ?? 0);
  return defender.weapon?.cardId === CURSED_BLADE ? 2 * total : total;
}

const lifeValue = (life: number) => 0.3 * life - 0.06 * Math.max(0, 15 - life) ** 2;

// The plan for the turn, set once from the real position before searching: who pushes damage, whether to play for
// the board or for cards, and how much a drawn card is worth right now.
export interface Stance {
  // The aggressor pushes damage; otherwise the bot controls the board.
  aggressor: boolean;
  // Behind on the board while under attack: develop and take the board back rather than trade removal for minions.
  contest: boolean;
  // 0 when calm, 1 when the enemy board threatens to kill soon. Cards in hand do not block attacks.
  pressure: number;
  // The hand size the turn started from, to count what card draw gains.
  hand: number;
  // The turn being planned.
  turn: number;
  // A constructed deck, played the way the owner wants it (plans.ts).
  plans?: boolean;
  // What this AI deck does its own way (decks/).
  deck?: DeckPlan;
  // What the aggressor pays for a point of the enemy's life, if not the usual 0.3.
  push?: number;
}

export const CONTROL: Stance = { aggressor: false, contest: false, pressure: 0, hand: 0, turn: -1 };

// Mana sunk into the minions played from hand: the tempo a side has banked, in the units the game is played in.
// Tokens cost nothing to count here; their mana went into the card or hero power that made them.
// Druid of the Claw's forms are tokens too, but are the card itself.
const CLAW_FORMS = new Set(['VAN_EX1_165t1', 'VAN_EX1_165t2', 'OG_044a', 'OG_044b', 'OG_044c']);
export const boardMana = (pl: PlayerState) => pl.board.reduce((sum, m) => {
  const def = cardDef(m.cardId);
  return sum + (m.corruption || m.dieAtTurnEnd || !(def.collectible || CLAW_FORMS.has(m.cardId)) ? 0 : def.cost);
}, 0);

export function pressureOn(state: GameState, p: PlayerId): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const attack = hitsOf(foe).reduce((sum, n) => sum + n, 0) + (foe.weapon?.attack ?? 0);
  return Math.max(0, Math.min(1, 2.5 * attack / (me.hp + me.armor) - 0.25));
}

export function stanceOf(state: GameState, p: PlayerId): Stance {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const cards = [...me.hand, ...me.deck];
  const late = cards.filter((c) => cardDef(c.cardId).cost >= 5).length / Math.max(1, cards.length);
  const lead = boardValue(me) - boardValue(foe);
  const pressure = pressureOn(state, p);
  return {
    aggressor: lead > 2 && me.hand.length + 10 * late < foe.hand.length + 2,
    contest: boardMana(foe) - boardMana(me) >= 2 && pressure > 0.2,
    pressure,
    hand: me.hand.length,
    turn: state.turn,
  };
}

const cursed = (pl: PlayerState) => pl.hand.reduce((n, h) => n + (h.cardId === CURSED ? 1 : 0), 0);
// It takes the place of a card, and costs life or 2 mana. More when that life is short.
const curseCost = (pl: PlayerState) => { const n = cursed(pl); return n && n * (CARD + (pl.hp + pl.armor <= 10 ? 4 : 1.5)); };

// The plain position, the same for both sides. It never reads which cards a hand holds, except a Cursed!, which both
// players know of.
export function basic(state: GameState, p: PlayerId): number {
  if (state.phase === 'ENDED') return state.winner === null ? 0 : state.winner === p ? WIN : -WIN;
  const side = (pl: PlayerState, foe: PlayerState) =>
    boardValue(pl) + powerValue(pl) + (pl.weapon ? weaponValue(pl.weapon) : 0) + crystals(pl.maxMana) + CARD * (pl.hand.length + pl.secrets.length) - curseCost(pl)
    + lifeValue(pl.hp + pl.armor) - (reach(foe, pl) >= pl.hp + pl.armor ? 8 : 0);
  const [me, foe] = [state.players[p], state.players[1 - p]];
  return side(me, foe) - side(foe, me);
}

// What holding a card is worth: more when its moment is likely still to come, little when it can no longer do anything.
export function handValue(state: GameState, p: PlayerId, card: CardInstance): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const id = card.cardId;
  if (id === COIN) return me.maxMana <= 4 ? 4.7 : 2.5;
  const cramped = me.hand.length >= 8 || me.hp + me.armor <= 10 ? 0.4 : 1;
  if (HELD[id]) return CARD + HELD[id] * cramped;
  // The heal waits for something to heal.
  if (id === RENO) return CARD + (new Set(me.deck.map((c) => c.cardId)).size === me.deck.length ? 3 : 0);
  if (HARD_REMOVAL.has(id)) return CARD + 4.5 * cramped;
  if (TEAM_BUFFS.has(id)) return CARD + 3 * cramped;
  if (AREA_DAMAGE.has(id)) return CARD + 4.5 * cramped;
  if (FACE_ONLY.has(id)) return CARD + (me.heroClass === 'ROGUE' && me.maxMana <= 4 ? 0.6 : 0);
  if (BURN[id] && cardDef(id).type === 'SPELL') {
    const burn = me.hand.reduce((sum, h) => sum + (cardDef(h.cardId).type === 'SPELL' ? BURN[h.cardId] ?? 0 : 0), 0);
    const inReach = foe.hp + foe.armor <= 2 * burn + me.board.reduce((sum, m) => sum + attackOf(m), 0);
    // Priced by the damage it carries, so a big spell is not spent on a small minion.
    return CARD + (inReach ? 0.7 : 0.5 * cramped) * BURN[id];
  }
  if (isSecretCard(id)) return 2.7;
  // Only a card draw still to be paid for, so the card it draws is worth more than holding it.
  if (id === WILD_GROWTH && me.maxMana >= MAX_CRYSTALS) return CARD - 1;
  if ((id === 'VAN_EX1_066' || id === 'VAN_EX1_558') && WEAPON_CLASSES.has(foe.heroClass) && !foe.weapon) return CARD + 0.5 * cramped;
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
    case 'VAN_EX1_294': case 'VAN_EX1_609': case 'VAN_EX1_379': return foe.maxMana >= 2 && foe.hand.length ? 3 : 1.5;
    case 'VAN_EX1_554': return me.board.length >= 2 ? 3 : 1.5;
    case 'LOE_021': return 2.5;
    case 'LOE_027': return foe.board.length >= 3 ? 4 : foe.board.length === 2 ? 2.5 : 1.5;
    default: return 2;
  }
}

// What the enemy could kill with on its next turn. With that turn already played out, the bot moves first and can still
// answer, so the threat counts for much less.
export function danger(state: GameState, p: PlayerId): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const life = Math.max(1, me.hp + me.armor - 2 * cursed(me));
  if (me.secrets.includes('VAN_EX1_295')) return 0;
  const board = reach(foe, me);
  const mana = Math.min(10, foe.maxMana + 1);
  const hand = foe.hand.length ? best(CLASS_BURST[foe.heroClass], mana) * (me.weapon?.cardId === CURSED_BLADE ? 2 : 1) : 0;
  const power = mana >= 2 ? POWER_DAMAGE[foe.heroPowerId] ?? 0 : 0;
  if (state.active !== p) return -8 * Math.max(0, Math.min(1, (board + power) / life * 1.6 - 0.6));
  if (board + power >= life) return -DOOMED;
  return board + power + hand >= life ? -9 : 0;
}

// Extra minions on an already winning board only feed the enemy's area damage.
export function exposure(state: GameState, p: PlayerId): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const sweep = best(CLASS_SWEEPS[foe.heroClass], Math.min(10, foe.maxMana + 1));
  if (!sweep || foe.hand.length < 2 || me.board.length < 5 || boardValue(me) < 1.5 * boardValue(foe) + 6) return 0;
  return [...me.board].sort((a, b) => minionValue(b) - minionValue(a)).slice(4)
    .filter((m) => health(m) <= sweep && !m.divineShield)
    .reduce((sum, m) => sum + minionValue(m) - 1 + 1.6 * cardDef(m.cardId).cost, 0);
}

// The position as the bot judges it: the plain value plus what it knows about its own side and the matchup.
export function evaluate(state: GameState, p: PlayerId, stance: Stance = CONTROL): number {
  if (state.phase === 'ENDED') return basic(state, p);
  const me = state.players[p];
  const foe = state.players[1 - p];
  let v = basic(state, p);
  if (stance.aggressor) v -= (stance.push ?? 0.3) * (foe.hp + foe.armor);
  else v -= 0.15 * boardValue(foe);
  for (const card of me.hand) v += handValue(state, p, card) - CARD;
  // An Inspire minion played this turn counts for its stats and what it has already done, not for what it may do later.
  for (const m of me.board) if (m.summonedTurn === stance.turn && !m.silenced && hasInspire(m.cardId)) v -= ENGINES[m.cardId] ?? 0;
  // The Coin saved for a better turn is a luxury when the board has to be taken back now.
  if (stance.contest && me.hand.some((h) => h.cardId === COIN)) v -= 2;
  // Card advantage: a drawn card refuels a short hand, but does nothing for a board under attack.
  const drawn = me.hand.length - stance.hand;
  if (drawn > 0 && stance.hand) v += drawn * ((stance.hand <= 2 ? 0.8 : 0.2) - 1.2 * stance.pressure);
  // Tempo: mana on the board asks questions the other side must answer. When behind and under attack, taking
  // the board back comes first.
  v += (stance.contest ? 0.35 : 0.12) * (boardMana(me) - boardMana(foe));
  for (const id of me.secrets) v += (stance.plans && id === 'AT_002' ? effigyWorth(state, p) : secretWorth(state, p, id)) - CARD;
  if (stance.plans) for (const m of me.board) v -= waitingEgg(m);
  // A secret still face down keeps limiting what the bot can safely do, so springing it is worth something.
  v -= 2 * foe.secrets.length;
  if (me.hand.length >= 10) v -= 2;
  if (me.deck.length < 4) v -= (4 - me.deck.length) * (1 + 0.5 * me.fatigue);
  for (const c of me.deck) v += IN_DECK[c.cardId] ?? 0;
  // What C'Thun has gained counts once he can still come.
  if (me.cthun && (me.hand.some((h) => h.cardId === CTHUN) || me.deck.some((c) => c.cardId === CTHUN))) v += 0.35 * (me.cthun.attack + me.cthun.health);
  // Deathwing, Dragonlord brings the Dragons still in hand.
  if (me.board.some((m) => m.cardId === DRAGONLORD && !m.silenced)) v += 3 * me.hand.filter((h) => cardDef(h.cardId).race === 'DRAGON').length;
  v += danger(state, p) - exposure(state, p);
  if (stance.deck?.worth) v += stance.deck.worth(state, p, stance);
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

// Whether an Inspire minion is waiting for the Hero Power.
const inspired = (pl: PlayerState) => pl.board.some((m) => !m.silenced && hasInspire(m.cardId));

// How well this turn used its mana and attacks and sets up the next one. Judged as the turn ends, before the enemy moves.
export function tempo(state: GameState, p: PlayerId): number {
  if (state.phase !== 'PLAY') return 0;
  const me = state.players[p];
  const unused = Math.max(0, me.mana - me.tempMana);
  const next = Math.max(0, Math.min(10, me.maxMana + 1) - me.overloadPending);
  const hand = me.hand.filter((h) => h.cardId !== COIN).map((h) => ({ cost: effectiveCost(state, p, h), printed: Math.max(0, cardDef(h.cardId).cost + h.costMod) }));
  const costs = [...hand.map((h) => h.cost), 2].filter((c) => c > 0 && c <= next);
  const taxed = hand.reduce((sum, h) => sum + Math.max(-3, Math.min(3, h.cost - h.printed)), 0);
  // Early on a minion that stays beats a hero power.
  const early = !inspired(me) && me.maxMana <= 4 && me.heroPowerUsed && me.board.length < 7
    && me.hand.some((h) => cardDef(h.cardId).type === 'MINION' && effectiveCost(state, p, h) <= me.mana + 2);
  const idleSwing = canHeroAttack(state, p) ? heroAttackValue(state, p) : 0;
  return -(me.maxMana <= 6 ? 1 : 0.6) * unused - 0.8 * me.overloadPending - 0.35 * (me.hand.some((h) => WHOLE_TURN[h.cardId]) ? 0 : next - bestSpend(costs, next)) - 0.2 * taxed - 0.25 * idleSwing - (early ? 1.5 : 0);
}
