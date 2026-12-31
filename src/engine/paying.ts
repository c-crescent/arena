// Paying for cards in other ways than their Mana cost.
import { damageHero } from './effects/primitives';
import type { CardDef, GameState, PlayerId, PlayerState } from './types';

// "Spend all your Mana": returns how much there was.
export function spendAllMana(state: GameState, p: PlayerId): number {
  const pl = state.players[p];
  const spent = pl.mana;
  pl.mana = 0;
  return spent;
}

// Cho'gall: the next spell this turn costs Health, and Armor first.
export const costsHealth = (pl: PlayerState, def: CardDef): boolean => !!pl.nextSpellCostsHealth && def.type === 'SPELL';

// Health and Armor together have to be more than the cost, even for an Immune hero.
export function canPay(pl: PlayerState, def: CardDef, cost: number): boolean {
  return costsHealth(pl, def) ? pl.hp + pl.armor > cost : pl.mana >= cost;
}

export function pay(state: GameState, p: PlayerId, def: CardDef, cost: number): void {
  const pl = state.players[p];
  if (!costsHealth(pl, def)) { pl.mana -= cost; return; }
  delete pl.nextSpellCostsHealth;
  damageHero(state, p, cost, { player: p }, true);
}

// Old Gods cards in `costAuraDelta`: Thing from Below, and weapons with Blackwater Pirate.
// `since` and `own` are as there.
export function oldGodsCost(pl: PlayerState, def: CardDef, since = -Infinity, own = true): number {
  if (def.id === 'OG_028' && own) return -(pl.totemsSummoned ?? 0);
  if (def.type === 'WEAPON') return -2 * pl.board.filter((m) => m.cardId === 'OG_322' && !m.silenced && m.iid > since).length;
  return 0;
}
