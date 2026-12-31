import { empowerArrival } from './cthun';
import { isTotemCard, powerUsesAllowed } from './power';
import { refreshAuras } from './aura';
import { cardDef } from './data';
import { applyPrintedKeywords, enrageActive } from './keywords';
import type { CardClass, GameState, Minion, PlayerId, PlayerState, Target } from './types';

export const other = (p: PlayerId): PlayerId => (1 - p) as PlayerId;

export function createPlayer(heroClass: CardClass, heroPowerId: string, life = 30): PlayerState {
  return {
    heroClass, heroPowerId, heroPowerUsed: false,
    hp: life, maxHp: life, armor: 0, weapon: null,
    heroAttack: 0, heroImmune: false, heroAttacksThisTurn: 0, heroFrozen: false,
    deck: [], hand: [], board: [], secrets: [],
    mana: 0, maxMana: 0, tempMana: 0, overloadLocked: 0, overloadPending: 0, fatigue: 0,
    cardsPlayedThisTurn: 0, minionsPlayedThisTurn: 0, spellsCastThisTurn: 0,
    preparationActive: false, nextSpellCostMod: 0, enemySpellsCostZero: false, spellDamageTotal: 0,
    nextSecretCostZero: false,
    mulliganDone: false, headcrackReturn: 0, shoutActive: false,
  };
}

export function createMinion(state: GameState, cardId: string, owner: PlayerId, position?: number): Minion {
  const def = cardDef(cardId);
  const m: Minion = {
    iid: state.nextIid++, cardId, owner,
    baseAttack: def.attack ?? 0, baseHealth: def.health ?? 1,
    buffAttack: 0, buffHealth: 0, auraAttack: 0, auraHealth: 0, tempAttack: 0,
    damage: 0, attack: 0, maxHealth: 0,
    taunt: false, charge: false, divineShield: false, stealth: false, windfury: false,
    frozen: false, silenced: false, pendingDestroy: false, cannotAttack: false, immune: false,
    attacksThisTurn: 0, summonedTurn: state.turn, spellDamage: 0, rushOnly: false,
    soulOfForest: 0, dieAtTurnEnd: false, ancestralSpirit: 0, wisdom: [], corruption: false,
    corruptionBy: -1, tempStealth: false, immuneTurn: false, borrowedFrom: -1,
  };
  applyPrintedKeywords(m, def);
  const board = state.players[owner].board;
  const pos = position === undefined ? board.length : Math.max(0, Math.min(position, board.length));
  board.splice(pos, 0, m);
  empowerArrival(state.players[owner], m);
  if (isTotemCard(cardId)) state.players[owner].totemsSummoned = (state.players[owner].totemsSummoned ?? 0) + 1;
  return m;
}

function refreshStats(state: GameState, m: Minion): void {
  const maxHealth = m.baseHealth + m.buffHealth + m.auraHealth;
  // Losing max Health only lowers current Health that no longer fits.
  if (maxHealth < m.maxHealth) m.damage = Math.max(0, m.damage - (m.maxHealth - maxHealth));
  m.maxHealth = maxHealth;
  let atk = m.baseAttack + m.buffAttack + m.auraAttack + m.tempAttack + (enrageActive(m)?.attack ?? 0);
  if (m.cardId === 'VAN_EX1_335' && !m.silenced) atk = m.maxHealth - m.damage;
  if (m.cardId === 'GVG_013' && !m.silenced && hasMech(state.players[m.owner])) atk += 2;
  if (m.cardId === 'GVG_095' && !m.silenced && state.players[other(m.owner)].hand.length >= 6) atk += 4;
  if (m.cardId === 'VAN_EX1_062' && !m.silenced) {
    for (const p of state.players) for (const x of p.board) {
      if (x !== m && cardDef(x.cardId).race === 'MURLOC') atk += 1;
    }
  }
  m.attack = Math.max(0, atk);
  // Eerie Statue
  if (m.cardId === 'LOE_107' && !m.silenced) m.cannotAttack = state.players[0].board.length + state.players[1].board.length > 1;
}

export function refreshAll(state: GameState): void {
  refreshAuras(state);
  for (const p of state.players) {
    for (const m of p.board) refreshStats(state, m);
    // Garrison Commander or Coldarra Drake arriving or leaving changes whether a used power is ready again.
    if (p.powerUses) p.heroPowerUsed = p.powerUses >= powerUsesAllowed(p);
    p.spellDamageTotal = p.board.reduce((s, m) => s + m.spellDamage, 0);
    // Jungle Moonkin gives the other side its Spell Damage too.
    for (const m of state.players[p === state.players[0] ? 1 : 0].board) if (m.cardId === 'LOE_051' && !m.silenced) p.spellDamageTotal += 2;
  }
}

export function allMinions(state: GameState): Minion[] {
  return [...state.players[0].board, ...state.players[1].board];
}

export function findMinion(state: GameState, iid: number): Minion | undefined {
  return allMinions(state).find((m) => m.iid === iid);
}

export function health(m: Minion): number {
  return m.maxHealth - m.damage;
}

export function neighbours(state: GameState, m: Minion): Minion[] {
  const b = state.players[m.owner].board;
  const i = b.indexOf(m);
  return [b[i - 1], b[i + 1]].filter(Boolean) as Minion[];
}

export function heroImmune(pl: PlayerState): boolean {
  return pl.heroImmune || pl.board.some((m) => m.cardId === 'GVG_021' && !m.silenced);
}

const hasMech = (pl: PlayerState) => pl.board.some((m) => !m.pendingDestroy && cardDef(m.cardId).race === 'MECHANICAL');

export function weaponAttack(state: GameState, p: PlayerId): number {
  const pl = state.players[p];
  if (!pl.weapon) return 0;
  let atk = pl.weapon.attack;
  if (pl.weapon.cardId === 'GVG_024' && hasMech(pl)) atk += 2;
  if (pl.board.some((m) => m.cardId === 'VAN_CS2_221' && !m.silenced && m.damage > 0)) atk += 2;
  return atk;
}

// Copies by shape because structuredClone dominated search time. A new nested field must be added here. `discovery` is shared,
// as nothing ever changes it.
function clonePlayer(pl: PlayerState): PlayerState {
  return {
    ...pl,
    hand: pl.hand.map((c) => ({ ...c })),
    deck: pl.deck.map((c) => ({ ...c })),
    board: pl.board.map((m) => ({ ...m, wisdom: [...m.wisdom], ...(m.glory && { glory: [...m.glory] }), ...(m.deathrattles && { deathrattles: [...m.deathrattles] }) })),
    weapon: pl.weapon && { ...pl.weapon },
    secrets: [...pl.secrets],
    ...(pl.diedThisTurn && { diedThisTurn: [...pl.diedThisTurn] }),
    ...(pl.graveyard && { graveyard: [...pl.graveyard] }),
    ...(pl.ruledOut && { ruledOut: pl.ruledOut.map((r) => [...r]) }),
  };
}

export function cloneState(state: GameState): GameState {
  return { ...state, players: [clonePlayer(state.players[0]), clonePlayer(state.players[1])], log: [...state.log], ...(state.fallen && { fallen: [...state.fallen] }) };
}

export function sameTarget(a: Target, b: Target): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind === 'minion' ? a.iid === (b as { iid: number }).iid : a.player === (b as { player: PlayerId }).player;
}

export function velenMult(state: GameState, p: PlayerId): number {
  const n = state.players[p].board.filter((m) => m.cardId === 'VAN_EX1_350' && !m.silenced).length;
  return 2 ** n;
}

// Friendly minions of a tribe in play, optionally leaving one out (usually the minion asking).
export function countRace(state: GameState, p: PlayerId, race: string, except?: Minion): number {
  return state.players[p].board.filter((m) => m !== except && !m.pendingDestroy && cardDef(m.cardId).race === race).length;
}
