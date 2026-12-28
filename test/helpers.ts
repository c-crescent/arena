import { apply, newGame } from '../src/engine/game';
import { createMinion, refreshAll } from '../src/engine/state';
import type { CardClass, GameState, Minion, PlayerId } from '../src/engine/types';

export const FILLER = 'VAN_CS2_182';

export function deck30(cardId = FILLER): string[] {
  return Array.from({ length: 30 }, () => cardId);
}

export function startGame(
  seed = 'test',
  classes: [CardClass, CardClass] = ['MAGE', 'WARRIOR'],
  decks: [string[], string[]] = [deck30(), deck30()],
): GameState {
  let s = newGame({ seed, classes, decks, firstPlayer: 0 });
  s = apply(s, { type: 'MULLIGAN', player: 0, replace: [] }).state;
  s = apply(s, { type: 'MULLIGAN', player: 1, replace: [] }).state;
  return s;
}

export function giveCard(s: GameState, p: PlayerId, cardId: string, costMod = 0): number {
  const iid = s.nextIid++;
  s.players[p].hand.push({ iid, cardId, costMod });
  return iid;
}

export function putMinion(s: GameState, p: PlayerId, cardId: string, ready = true): Minion {
  const m = createMinion(s, cardId, p);
  if (ready) m.summonedTurn = 0;
  refreshAll(s);
  return m;
}

export function setMana(s: GameState, p: PlayerId, n: number): void {
  s.players[p].mana = n;
  s.players[p].maxMana = Math.max(s.players[p].maxMana, Math.min(10, n));
}

export function clearHand(s: GameState, p: PlayerId): void {
  s.players[p].hand = [];
}

// Whole games run without yielding, and Vitest gives up on a worker that cannot answer for 60 seconds, so the
// files with long tests let it answer between them.
export const breathe = () => new Promise<void>((done) => setImmediate(done));
