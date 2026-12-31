import { HERO_POWER_BY_CLASS } from './data';
import { checkGameOver, emit, log, processDeaths, trigger } from './events';
import { shiftAgain } from './hand';
import { randInt, seedFromString, shuffle } from './rng';
import { allMinions, createPlayer, other, refreshAll } from './state';
import type { CardClass, GameState, PlayerId, PoolId } from './types';
import * as P from './effects/primitives';

export interface NewGameOptions {
  seed: string;
  classes: [CardClass, CardClass];
  decks: [string[], string[]];
  firstPlayer?: PlayerId;
  pool?: PoolId;
  openLists?: true;
  deckIds?: GameState['deckIds'];
  life?: number; // what both heroes start with and heal up to, 30 unless given
}

export function createGame(opts: NewGameOptions): GameState {
  const state: GameState = {
    rngState: seedFromString(opts.seed),
    turn: 0,
    active: 0,
    players: [
      createPlayer(opts.classes[0], HERO_POWER_BY_CLASS[opts.classes[0]], opts.life),
      createPlayer(opts.classes[1], HERO_POWER_BY_CLASS[opts.classes[1]], opts.life),
    ],
    nextIid: 1,
    phase: 'MULLIGAN',
    winner: null,
    log: [],
    spellMult: 1,
    ...(opts.pool && { pool: opts.pool }),
    ...(opts.openLists && { openLists: opts.openLists }),
    ...(opts.deckIds && { deckIds: opts.deckIds }),
  };
  for (const p of [0, 1] as PlayerId[]) {
    state.players[p].deck = shuffle(
      state,
      opts.decks[p].map((cardId) => ({ iid: state.nextIid++, cardId, costMod: 0 })),
    );
  }
  state.active = opts.firstPlayer ?? (randInt(state, 2) as PlayerId);
  P.drawCards(state, state.active, 3);
  P.drawCards(state, other(state.active), 4);
  P.addCardToHand(state, other(state.active), 'VAN_GAME_002');
  log(state, 'gameStart', { first: state.active });
  return state;
}

export function applyMulligan(state: GameState, player: PlayerId, replace: number[]): void {
  if (state.phase !== 'MULLIGAN') throw new Error('not in mulligan phase');
  const pl = state.players[player];
  if (pl.mulliganDone) throw new Error('mulligan already done');
  const idxs = [...new Set(replace)].filter((i) => i >= 0 && i < pl.hand.length).sort((a, b) => b - a);
  const returned = idxs.map((i) => pl.hand.splice(i, 1)[0]);
  P.drawCards(state, player, returned.length);
  pl.deck.push(...returned);
  shuffle(state, pl.deck);
  pl.mulliganDone = true;
  log(state, 'mulligan', { player, count: returned.length });
  if (state.players[0].mulliganDone && state.players[1].mulliganDone) {
    state.phase = 'PLAY';
    startTurn(state, state.active);
  }
}

function startTurn(state: GameState, p: PlayerId): void {
  state.active = p;
  state.turn += 1;
  // A game that reaches its 90th turn is a tie, before anything happens in it.
  if (state.turn >= 90) {
    state.phase = 'ENDED';
    state.winner = null;
    log(state, 'gameOver', { winner: null });
    return;
  }
  const pl = state.players[p];
  pl.maxMana = Math.min(10, pl.maxMana + 1);
  pl.overloadLocked = pl.overloadPending;
  pl.overloadPending = 0;
  pl.mana = Math.max(0, pl.maxMana - pl.overloadLocked);
  pl.tempMana = 0;
  pl.heroPowerUsed = false;
  pl.powerUses = 0;
  pl.heroAttacksThisTurn = 0;
  pl.cardsPlayedThisTurn = 0;
  pl.minionsPlayedThisTurn = 0;
  pl.spellsCastThisTurn = 0;
  state.players[0].diedThisTurn = [];
  state.players[1].diedThisTurn = [];
  for (const m of pl.board) {
    m.attacksThisTurn = 0;
    if (m.tempStealth) { m.stealth = false; m.tempStealth = false; }
  }
  for (const m of allMinions(state)) {
    if (m.corruption && m.corruptionBy === p) P.destroy(m);
  }
  for (; pl.headcrackReturn > 0; pl.headcrackReturn--) P.addCardToHand(state, p, 'VAN_EX1_137');
  log(state, 'turnStart', { player: p, turn: state.turn });
  // Start-of-turn effects, and the deaths they cause, come before the card for the turn.
  refreshAll(state);
  shiftAgain(state, p);
  emit(state, { type: 'turnStart', player: p });
  processDeaths(state);
  if (state.phase !== 'PLAY') return;
  P.drawCards(state, p, 1);
  refreshAll(state);
  processDeaths(state);
}

export function endTurn(state: GameState, p: PlayerId): void {
  const pl = state.players[p];
  emit(state, { type: 'turnEnd', player: p });
  for (const m of allMinions(state)) {
    if (!m.echo) continue;
    m.echo = false;
    if (m.pendingDestroy) continue;
    P.summon(state, m.owner, m.cardId, state.players[m.owner].board.indexOf(m) + 1, m);
  }
  for (const m of pl.board) if (m.dieAtTurnEnd) trigger(state, p, m.cardId, m.iid, () => P.destroy(m));
  for (const m of [...pl.board]) {
    if (m.borrowedFrom < 0) continue;
    const to = m.borrowedFrom as PlayerId;
    m.borrowedFrom = -1;
    if (state.players[to].board.length < 7) {
      pl.board.splice(pl.board.indexOf(m), 1);
      m.owner = to;
      m.attacksThisTurn = 0;
      m.summonedTurn = state.turn;
      state.players[to].board.push(m);
    } else {
      P.destroy(m);
    }
  }
  for (const m of allMinions(state)) m.tempAttack = 0;
  pl.heroAttack = 0;
  pl.shoutActive = false;
  delete pl.lockAndLoad;
  delete pl.powerTax;
  delete pl.nextSpellCostsHealth;
  delete pl.healingHurts;
  for (const m of pl.board) {
    if (m.tempWindfury) { m.windfury = false; delete m.tempWindfury; }
    if (m.cardId === 'AT_109' && !m.silenced) m.cannotAttack = true; // Argent Watchman
  }
  pl.preparationActive = false;
  pl.nextSecretCostZero = false;
  pl.nextSpellCostMod = 0;
  pl.enemySpellsCostZero = false;
  pl.spellsCostMore = 0;
  if (pl.heroFrozen && pl.heroAttacksThisTurn === 0) pl.heroFrozen = false;
  for (const m of pl.board) if (m.frozen && m.attacksThisTurn === 0) m.frozen = false;
  state.players[0].heroImmune = false;
  state.players[1].heroImmune = false;
  for (const m of allMinions(state)) if (m.immuneTurn) { m.immune = false; m.immuneTurn = false; }
  refreshAll(state);
  processDeaths(state);
  checkGameOver(state);
  if (state.phase === 'PLAY') startTurn(state, other(p));
}
