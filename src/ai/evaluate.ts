import { cardDef } from '../engine/data';
import { hasWindfury } from '../engine/keywords';
import type { GameState, Minion, PlayerId, PlayerState } from '../engine/types';

export const WIN = 1e6;

function minionValue(m: Minion): number {
  return (m.cannotAttack ? 0 : m.attack * (hasWindfury(m) ? 1.5 : 1)) + m.maxHealth - m.damage
    + (m.divineShield ? 2 : 0) + (m.taunt ? 0.5 : 0) - (m.frozen ? 1 : 0) + 1;
}

// Health matters more as it runs low, most of all when the enemy board could finish the hero.
function heroValue(pl: PlayerState, foe: PlayerState): number {
  const life = pl.hp + pl.armor;
  const taunted = pl.board.some((m) => m.taunt && !m.stealth);
  const reach = taunted ? 0 : foe.board.reduce((sum, m) => sum + (m.cannotAttack ? 0 : m.attack), 0) + (foe.weapon?.attack ?? 0);
  return 0.3 * life - 0.06 * Math.max(0, 15 - life) ** 2 - (reach >= life ? 8 : 0);
}

function sideValue(pl: PlayerState, foe: PlayerState): number {
  const board = pl.board.reduce((sum, m) => sum + minionValue(m), 0);
  const weapon = pl.weapon ? pl.weapon.attack * pl.weapon.durability / 2 : 0;
  return board + weapon + 1.5 * pl.hand.length + 1.5 * pl.secrets.length + heroValue(pl, foe);
}

export function evaluate(state: GameState, p: PlayerId): number {
  if (state.phase === 'ENDED') return state.winner === null ? 0 : state.winner === p ? WIN : -WIN;
  const [me, foe] = [state.players[p], state.players[1 - p]];
  return sideValue(me, foe) - sideValue(foe, me);
}

export function chooseMulligan(state: GameState, p: PlayerId): number[] {
  return state.players[p].hand.flatMap((h, i) => (cardDef(h.cardId).cost >= 4 ? [i] : []));
}
