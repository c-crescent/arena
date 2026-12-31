import { createMinion, health, other, refreshAll } from './state';
import type { CardInstance, GameEvent, GameState, Minion, PlayerId } from './types';

export type TriggerFn = (state: GameState, ev: GameEvent, owner: PlayerId, src?: Minion) => void;
export type DeathrattleFn = (state: GameState, src: Minion) => void;
export type SecretFn = (state: GameState, owner: PlayerId, ev: GameEvent) => boolean;
export type HeroDamageHook = (state: GameState, p: PlayerId, amount: number) => number;

let lookup: (cardId: string, event: string) => TriggerFn | null = () => null;
let deathrattleLookup: (cardId: string) => DeathrattleFn | null = () => null;
let weaponDeathrattleLookup: (cardId: string) => ((state: GameState, owner: PlayerId) => void) | null = () => null;
export type HandTriggerFn = (state: GameState, ev: GameEvent, owner: PlayerId, card: CardInstance) => void;
let handLookup: (cardId: string, event: string) => HandTriggerFn | null = () => null;
let secretLookup: (secretId: string, event: string) => SecretFn | null = () => null;
const heroDamageHooks: HeroDamageHook[] = [];
let afterDeathHook: (state: GameState, owner: PlayerId) => void = () => {};
let emitDepth = 0;

export function registerTriggerLookup(fn: (cardId: string, event: string) => TriggerFn | null): void {
  lookup = fn;
}

// Cards that react while in a hand (grow, change cost, act when drawn).
export function registerHandTriggerLookup(fn: (cardId: string, event: string) => HandTriggerFn | null): void {
  handLookup = fn;
}

export function registerDeathrattleLookup(fn: (cardId: string) => DeathrattleFn | null): void {
  deathrattleLookup = fn;
}

export function registerWeaponDeathrattleLookup(fn: (cardId: string) => ((state: GameState, owner: PlayerId) => void) | null): void {
  weaponDeathrattleLookup = fn;
}

// Every way a weapon leaves play goes through here, so its Deathrattle runs.
export function destroyWeapon(state: GameState, p: PlayerId): void {
  const w = state.players[p].weapon;
  if (!w) return;
  state.players[p].weapon = null;
  emit(state, { type: 'weaponDestroyed', player: p, cardId: w.cardId });
  weaponDeathrattleLookup(w.cardId)?.(state, p);
}

export function registerSecretLookup(fn: (secretId: string, event: string) => SecretFn | null): void {
  secretLookup = fn;
}

export function registerAfterDeathHook(fn: (state: GameState, owner: PlayerId) => void): void {
  afterDeathHook = fn;
}

// `first` hooks run ahead of the rest, so damage moved elsewhere never reaches them.
export function registerHeroDamageHook(fn: HeroDamageHook, first = false): void {
  if (first) heroDamageHooks.unshift(fn);
  else heroDamageHooks.push(fn);
}

export function runHeroDamageHooks(state: GameState, p: PlayerId, amount: number): number {
  for (const hook of heroDamageHooks) amount = hook(state, p, amount);
  return amount;
}

let held: GameEvent[] | null = null;

// Whether a spell is taking effect, so that the damage it deals is marked as its own. What answers it is not the spell.
let casting = false;
function during<T>(spell: boolean, run: () => T): T {
  const was = casting;
  casting = spell;
  try { return run(); } finally { casting = was; }
}
export const asSpell = (run: () => void): void => during(true, run);
export const bySpell = (): boolean => casting;

// A card hears of its own discard after it has left the hand.
export function discarded(state: GameState, p: PlayerId, card: CardInstance): void {
  handLookup(card.cardId, 'discard')?.(state, { type: 'discard', player: p, iid: card.iid }, p, card);
}

export function emit(state: GameState, ev: GameEvent): void {
  state.log.push(ev);
  if (held && (ev.type === 'damage' || ev.type === 'heal')) held.push(ev);
  else react(state, ev);
}

// Area effects and both sides of an attack: everything is hurt or healed before anything answers, and then the answers
// go by the order the hurt characters entered play, heroes first.
export function together(state: GameState, run: () => void): void {
  if (held) { run(); return; }
  const queue: GameEvent[] = (held = []);
  try { run(); } finally { held = null; }
  const age = (e: GameEvent) => (e.kind === 'hero' ? -1 : (e.iid as number));
  for (const ev of queue.sort((a, b) => age(a) - age(b))) react(state, ev);
}

// The game shows which minion or weapon a trigger belongs to. The search for the opponent's move does not need to know, so
// only an action applied with `report` notes it.
let reporting = false;
export function report(on: boolean, run: () => void): void {
  const was = reporting;
  reporting = on;
  try { run(); } finally { reporting = was; }
}

// Runs a trigger. If it did anything, `triggered` goes into the log ahead of what it did. Nothing reacts to that event.
export function trigger(state: GameState, player: PlayerId, cardId: string, iid: number | undefined, run: () => void): void {
  if (!reporting) { run(); return; }
  const at = state.log.length;
  const before = JSON.stringify(state.players);
  // Logged even if a Discover stops the trigger halfway, so the play has the same events when it goes on.
  try { run(); } finally {
    if (state.log.length > at || JSON.stringify(state.players) !== before) state.log.splice(at, 0, { type: 'triggered', player, cardId, iid });
  }
}

// Everything that answers an event, for one already in the log.
// Minions answer in order of play, oldest first, whoever owns them. `own` is something that takes its turn among them,
// where the minion with that iid stood: a dying minion's Deathrattle.
export function react(state: GameState, ev: GameEvent, own?: { iid: number; run: () => void }): void {
  if (emitDepth >= 12) { own?.run(); return; }
  emitDepth++;
  const was = casting;
  casting = false;
  try {
    const order = [...state.players[0].board, ...state.players[1].board].sort((a, b) => a.iid - b.iid);
    let waiting = own;
    for (const m of order) {
      if (waiting && m.iid > waiting.iid) { waiting.run(); waiting = undefined; }
      if (m.silenced || (m.pendingDestroy && ev.type !== 'damage')) continue; // both sides of a fight are hit at once, so the dying still react
      if (!state.players[m.owner].board.includes(m)) continue;
      const fn = lookup(m.cardId, ev.type);
      if (fn) trigger(state, m.owner, m.cardId, m.iid, () => fn(state, ev, m.owner, m));
    }
    waiting?.run();
    for (const p of [state.active, other(state.active)]) {
      const weapon = state.players[p].weapon;
      const fn = weapon && lookup(weapon.cardId, ev.type);
      if (fn) trigger(state, p, weapon.cardId, undefined, () => fn(state, ev, p));
    }
    for (const p of [state.active, other(state.active)]) {
      for (const card of [...state.players[p].hand]) {
        if (!state.players[p].hand.includes(card)) continue;
        handLookup(card.cardId, ev.type)?.(state, ev, p, card);
      }
    }
    dispatchSecrets(state, ev);
  } finally {
    casting = was;
    emitDepth--;
  }
}

function dispatchSecrets(state: GameState, ev: GameEvent): void {
  if (state.phase === 'ENDED') return;
  const order: PlayerId[] = [state.active, other(state.active)];
  for (const p of order) {
    for (const id of [...state.players[p].secrets]) {
      const fn = secretLookup(id, ev.type);
      if (!fn) continue;
      if (fn(state, p, ev)) revealSecret(state, p, id);
    }
  }
}

export function revealSecret(state: GameState, p: PlayerId, id: string): void {
  const s = state.players[p].secrets;
  const i = s.indexOf(id);
  if (i >= 0) { s.splice(i, 1); state.players[p].ruledOut?.splice(i, 1); }
  emit(state, { type: 'secretRevealed', player: p, cardId: id });
}

// A chance to trigger that passed shows every secret still set is not one of these.
export function noteUntriggered(state: GameState, p: PlayerId, ids: string[]): void {
  const pl = state.players[p];
  if (!pl.secrets.length) return;
  const known = pl.ruledOut ??= [];
  pl.secrets.forEach((_, i) => { known[i] = [...new Set([...(known[i] ?? []), ...ids])]; });
}

export function log(state: GameState, type: string, data: Record<string, unknown> = {}): void {
  state.log.push({ type, ...data });
}

// "After you summon": Knife Juggler and Sword of Justice, once every "whenever" has had its turn. Not logged, as the
// summon already is.
export function arrived(state: GameState, p: PlayerId, m: Minion): void {
  react(state, { type: 'afterSummon', player: p, iid: m.iid, cardId: m.cardId });
}

function summonAt(state: GameState, p: PlayerId, cardId: string, position: number): Minion | null {
  const pl = state.players[p];
  if (pl.board.length >= 7) return null;
  const m = createMinion(state, cardId, p, position);
  refreshAll(state);
  emit(state, { type: 'minionSummoned', player: p, iid: m.iid, cardId });
  arrived(state, p, m);
  return m;
}

export function runDeathrattles(state: GameState, m: Minion, pos: number): void {
  // Baron Rivendare must still be in play: one dying alongside doubles nothing.
  const times = state.players[m.owner].board.some((x) => x.cardId === 'FP1_031' && !x.silenced && !x.pendingDestroy) ? 2 : 1;
  for (let t = 0; t < times; t++) {
    const dr = deathrattleLookup(m.cardId);
    during(false, () => {
      if (dr) dr(state, m);
      for (const id of [...(m.deathrattles ?? [])]) deathrattleLookup(id)?.(state, m);
    });
    for (let i = 0; i < m.soulOfForest; i++) summonAt(state, m.owner, 'VAN_EX1_tk9', pos);
    for (let i = 0; i < m.ancestralSpirit; i++) summonAt(state, m.owner, m.cardId, pos);
  }
}

const THADDIUS_PARTS = ['FP1_014', 'FP1_015'];

export function processDeaths(state: GameState): void {
  for (let iter = 0; iter < 30; iter++) {
    refreshAll(state);
    const dying = [...state.players[0].board, ...state.players[1].board]
      .filter((m) => m.pendingDestroy || health(m) <= 0)
      .sort((a, b) => a.iid - b.iid);
    if (dying.length === 0) break;
    const positions = new Map<number, number>();
    for (const m of dying) {
      const b = state.players[m.owner].board;
      const i = b.indexOf(m);
      positions.set(m.iid, i);
      if (i >= 0) b.splice(i, 1);
      m.pendingDestroy = true;
    }
    refreshAll(state);
    for (const m of dying) {
      const pos = positions.get(m.iid) ?? 0;
      (state.players[m.owner].diedThisTurn ??= []).push(m.cardId);
      (state.players[m.owner].graveyard ??= []).push(m.cardId);
      if (THADDIUS_PARTS.includes(m.cardId) && !state.fallen?.includes(m.cardId)) (state.fallen ??= []).push(m.cardId);
      // Secrets answer after the minions and the Deathrattle, so Redemption's minion is out of the Deathrattle's reach.
      const death = { type: 'minionDies', player: m.owner, iid: m.iid, cardId: m.cardId, position: pos };
      state.log.push(death);
      react(state, death, { iid: m.iid, run: () => { if (!m.silenced) runDeathrattles(state, m, pos); } });
      afterDeathHook(state, m.owner);
    }
  }
  checkGameOver(state);
}

export function checkGameOver(state: GameState): void {
  if (state.phase !== 'PLAY') return;
  const dead0 = state.players[0].hp <= 0;
  const dead1 = state.players[1].hp <= 0;
  if (!dead0 && !dead1) return;
  state.phase = 'ENDED';
  state.winner = dead0 && dead1 ? null : dead0 ? 1 : 0;
  log(state, 'gameOver', { winner: state.winner });
}
