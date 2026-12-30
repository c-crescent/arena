// Small helpers shared by the tests of single cards and rules.
import { apply, effectiveCost, health, HERO_ATTACKER, legalActions } from '../src/engine/game';
import { damageMinion } from '../src/engine/effects/primitives';
import { processDeaths } from '../src/engine/events';
import type { CardClass, GameState, Minion, PlayerId, Target } from '../src/engine/types';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

export { HERO_ATTACKER, putMinion, giveCard };

export const YETI = 'VAN_CS2_182'; // 4/5
export const WISP = 'VAN_CS2_231'; // 1/1
export const RAPTOR = 'VAN_CS2_172'; // 3/2
export const OGRE = 'VAN_CS2_200'; // Boulderfist Ogre 6/7
export const BOAR = 'VAN_CS2_171'; // Stonetusk Boar 1/1 Beast with Charge
export const MURLOC = 'VAN_CS2_168'; // Murloc Raider 2/1
export const FIREBALL = 'VAN_CS2_029';
export const MOONFIRE = 'VAN_CS2_008';
export const COIN = 'VAN_GAME_002';
export const AXE = 'VAN_CS2_106'; // Fiery War Axe

/** A game on player 0's turn with empty hands, 10 mana, and 30 Yetis in each deck. */
export function ready(cls: CardClass = 'MAGE', foe: CardClass = 'WARRIOR'): GameState {
  const s = startGame('cards', [cls, foe]);
  clearHand(s, 0);
  clearHand(s, 1);
  setMana(s, 0, 10);
  return s;
}

export const at = (m: Minion): Target => ({ kind: 'minion', iid: m.iid });
export const face = (player: PlayerId): Target => ({ kind: 'hero', player });

/** Gives the active player the card and plays it with 10 mana. */
export function play(s: GameState, id: string, target?: Target, choice?: number, position?: number): GameState {
  const p = s.active;
  setMana(s, p, 10);
  return apply(s, { type: 'PLAY', player: p, iid: giveCard(s, p, id), target, choice, position }).state;
}

export const end = (s: GameState) => apply(s, { type: 'END_TURN', player: s.active }).state;
export const attack = (s: GameState, attacker: Minion | number, target: Target) =>
  apply(s, { type: 'ATTACK', player: s.active, attacker: typeof attacker === 'number' ? attacker : attacker.iid, target }).state;
export const get = (s: GameState, m: Minion) => [...s.players[0].board, ...s.players[1].board].find((x) => x.iid === m.iid);
export const stats = (m: Minion | undefined) => (m ? [m.attack, health(m)] : undefined);
export const ids = (s: GameState, p: PlayerId) => s.players[p].board.map((m) => m.cardId);
export const handIds = (s: GameState, p: PlayerId) => s.players[p].hand.map((h) => h.cardId);

/** Damages a minion outside any card, and clears the dead. */
export function hit(s: GameState, iid: number, n: number): void {
  damageMinion(s, s.players.flatMap((p) => p.board).find((m) => m.iid === iid)!, n);
  processDeaths(s);
}

export function equip(s: GameState, p: PlayerId, cardId: string, attackValue: number, durability: number): void {
  s.players[p].weapon = { cardId, attack: attackValue, durability };
}

/** Whether player 0 may play the card now, with 10 mana. */
export function canPlay(s: GameState, id: string): boolean {
  setMana(s, 0, 10);
  const iid = giveCard(s, 0, id);
  const ok = legalActions(s, 0).some((a) => a.type === 'PLAY' && a.iid === iid);
  s.players[0].hand = s.players[0].hand.filter((h) => h.iid !== iid);
  return ok;
}

/** The targets player 0 may choose for the card. */
export function targetsOf(s: GameState, id: string, choice?: number): Target[] {
  setMana(s, 0, 10);
  const iid = giveCard(s, 0, id);
  const out = legalActions(s, 0).flatMap((a) =>
    a.type === 'PLAY' && a.iid === iid && a.target && (choice === undefined || a.choice === choice) ? [a.target] : []);
  s.players[0].hand = s.players[0].hand.filter((h) => h.iid !== iid);
  return out;
}

export function costIn(s: GameState, p: PlayerId, id: string): number {
  const iid = giveCard(s, p, id);
  const c = effectiveCost(s, p, s.players[p].hand.find((h) => h.iid === iid)!);
  s.players[p].hand = s.players[p].hand.filter((h) => h.iid !== iid);
  return c;
}

export function canAttack(s: GameState, m: Minion | number): boolean {
  const iid = typeof m === 'number' ? m : m.iid;
  return legalActions(s, s.active).some((a) => a.type === 'ATTACK' && a.attacker === iid);
}

/** Runs a check over many seeds so random effects show every outcome. */
export function seeds(n: number, fn: (seed: number) => void): void {
  for (let i = 0; i < n; i++) fn(i);
}
