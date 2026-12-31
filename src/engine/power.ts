// What the Hero Power costs, how often it can be used, and replacing it.
import { cardDef } from './data';
import type { PlayerState } from './types';

const has = (pl: PlayerState, id: string) => pl.board.some((m) => m.cardId === id && !m.silenced);

export function powerCost(pl: PlayerState): number {
  const base = has(pl, 'AT_085') ? 1 : 2;
  return Math.max(0, base - (pl.powerDiscount ?? 0) + (pl.powerTax ?? 0));
}

export function powerUsesAllowed(pl: PlayerState): number {
  if (has(pl, 'AT_008')) return Infinity;
  return has(pl, 'AT_080') ? 2 : 1;
}

// A new power is ready at once, whatever the old one had done.
export function setPower(pl: PlayerState, heroPowerId: string): void {
  Object.assign(pl, { heroPowerId, heroPowerUsed: false, powerUses: 0 });
}

export const TOTEM_CHOICES = ['AT_132_SHAMANa', 'AT_132_SHAMANb', 'AT_132_SHAMANc', 'AT_132_SHAMANd'];
// The data gives the upgraded power's Totems no tribe.
export const isTotemCard = (id: string): boolean => cardDef(id).race === 'TOTEM' || TOTEM_CHOICES.includes(id);
