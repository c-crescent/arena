import { cardDef } from '../engine/data';
import { hasWindfury } from '../engine/keywords';
import type { GameState, PlayerId, PlayerState } from '../engine/types';

const WIN = 1e6;

function sideValue(pl: PlayerState): number {
  const board = pl.board.reduce((sum, m) => sum + (m.cannotAttack ? 0 : m.attack * (hasWindfury(m) ? 1.5 : 1))
    + m.maxHealth - m.damage + (m.divineShield ? 2 : 0) + (m.taunt ? 0.5 : 0) - (m.frozen ? 1 : 0) + 1, 0);
  const weapon = pl.weapon ? pl.weapon.attack * pl.weapon.durability / 2 : 0;
  return board + weapon + 1.5 * pl.hand.length + 1.5 * pl.secrets.length + 0.35 * (pl.hp + pl.armor);
}

export function evaluate(state: GameState, p: PlayerId): number {
  if (state.phase === 'ENDED') return state.winner === null ? 0 : state.winner === p ? WIN : -WIN;
  return sideValue(state.players[p]) - sideValue(state.players[1 - p]);
}

export function greedyMulligan(state: GameState, p: PlayerId): number[] {
  return state.players[p].hand.flatMap((h, i) => (cardDef(h.cardId).cost >= 4 ? [i] : []));
}
