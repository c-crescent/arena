// C'Thun grows wherever he is. Each player's bonuses are kept on the player and given to any C'Thun of theirs that enters
// play. One already on the board gains each new bonus as it comes, and one in hand or deck needs nothing until it is played.
import { cardDef } from './data';
import type { CardInstance, GameState, Minion, PlayerId, PlayerState } from './types';
import { refreshAll } from './state';

export const CTHUN = 'OG_280';
const PRINTED = { attack: 6, health: 6 };

// Called for every minion that enters play. A minion transformed into C'Thun starts at 6/6 instead.
export function empowerArrival(pl: PlayerState, m: Minion): void {
  if (m.cardId !== CTHUN || !pl.cthun) return;
  m.buffAttack += pl.cthun.attack;
  m.buffHealth += pl.cthun.health;
  if (pl.cthun.taunt) m.taunt = true;
}

// "Give your C'Thun +n/+n (wherever it is)". A silenced C'Thun gains nothing.
export function empower(state: GameState, p: PlayerId, attack: number, health: number, taunt = false): void {
  const pl = state.players[p];
  const had = pl.cthun;
  pl.cthun = {
    attack: (had?.attack ?? 0) + attack, health: (had?.health ?? 0) + health,
    ...((taunt || had?.taunt) && { taunt: true }), ...((had?.seen || holdsCthun(pl)) && { seen: true }),
  };
  for (const m of pl.board) {
    if (m.cardId !== CTHUN || m.silenced) continue;
    m.buffAttack += attack;
    m.buffHealth += health;
    if (taunt) m.taunt = true;
  }
  refreshAll(state);
  // Both players saw him grow, but only if this player has had one. `shown` says so.
  state.log.push({ type: 'cthun', player: p, ...cthunStats(pl), shown: !!pl.cthun.seen });
}

const holdsCthun = (pl: PlayerState) =>
  [...pl.deck, ...pl.hand, ...pl.board].some((c) => c.cardId === CTHUN) || !!pl.graveyard?.includes(CTHUN);

export function cthunStats(pl: PlayerState): { attack: number; health: number; taunt: boolean } {
  return { attack: PRINTED.attack + (pl.cthun?.attack ?? 0), health: PRINTED.health + (pl.cthun?.health ?? 0), taunt: !!pl.cthun?.taunt };
}

// What a minion card in hand would be when played, before auras.
export function handStats(pl: PlayerState, card: CardInstance): { attack: number; health: number } {
  const def = cardDef(card.cardId);
  const base = card.oneOne ? { attack: 1, health: 1 } : { attack: def.attack ?? 0, health: def.health ?? 1 };
  const grown = card.cardId === CTHUN ? { attack: (pl.cthun?.attack ?? 0) - (card.cthunFrom?.attack ?? 0), health: (pl.cthun?.health ?? 0) - (card.cthunFrom?.health ?? 0) } : { attack: 0, health: 0 };
  return { attack: base.attack + grown.attack + (card.handAttack ?? 0), health: base.health + grown.health + (card.handHealth ?? 0) };
}

// "If your C'Thun has at least 10 Attack": by his bonuses even without him, or any C'Thun in hand or play that has it.
export function cthunHasTen(pl: PlayerState): boolean {
  return cthunStats(pl).attack >= 10 || pl.board.some((m) => m.cardId === CTHUN && m.attack >= 10)
    || pl.hand.some((h) => h.cardId === CTHUN && handStats(pl, h).attack >= 10);
}

export const cthunDied = (pl: PlayerState): boolean => !!pl.graveyard?.includes(CTHUN);
