import { cardRating, isRated } from '../draft/judge';
import { cardDef } from '../engine/data';
import type { GameState, PlayerId } from '../engine/types';
import { handValue, pressureOn } from './evaluate';
import { AREA_DAMAGE, BURN, CARD, HARD_REMOVAL } from './knowledge';

const LANTERN = 'LOEA16_3', TIMEPIECE = 'LOEA16_4', MIRROR = 'LOEA16_5';
const BOARD = 7;
const PER_RATING = 0.9;

// What each basic Hero Power adds for a deck that was not built around one, for Sir Finley.
const POWERS: Record<string, number> = {
  VAN_HERO_05bp: 3.5, VAN_HERO_07bp: 3.5, VAN_HERO_08bp: 3, VAN_HERO_04bp: 2.5, VAN_HERO_06bp: 2, VAN_HERO_02bp: 2, VAN_HERO_03bp: 2,
  VAN_HERO_09bp: 1.5, VAN_HERO_01bp: 1.5,
};
const LIFE_TAP = 'VAN_HERO_07bp', STEADY_SHOT = 'VAN_HERO_05bp', HEALING = new Set(['VAN_HERO_09bp', 'VAN_HERO_01bp']);

// What an option of a Discover is worth to the one choosing, beside the other two. Cards go by the owner's ratings, which
// know the deck, and by what the table asks for now.
export function offerWorth(state: GameState, p: PlayerId, id: string): number {
  const me = state.players[p];
  const foe = state.players[1 - p];
  const life = me.hp + me.armor;
  const foeLife = foe.hp + foe.armor;
  const def = cardDef(id);
  if (def.type === 'HERO_POWER') {
    const low = life <= 12;
    return (POWERS[id] ?? 0) + (id === LIFE_TAP && low ? -3 : 0) + (HEALING.has(id) && low ? 2 : 0) + (id === STEADY_SHOT && foeLife <= 12 ? 2 : 0);
  }
  if (id === MIRROR) return 1.2 * (BOARD - me.board.length);
  if (id === LANTERN) return me.board.length ? (foeLife <= 18 ? 6 : 4.5) : 2;
  if (id === TIMEPIECE) return foe.board.length >= 3 || foeLife <= 10 - 3 * foe.board.length ? 7.5 : 3;

  const own = [...me.hand, ...me.deck].map((c) => c.cardId);
  let worth = PER_RATING * ((isRated(id) ? cardRating(id, [], own) : 3) - 3);
  // Mana left this turn, or what the next one brings.
  const soon = Math.min(10, me.maxMana + 1);
  if (def.cost <= me.mana) worth += 0.4;
  else if (def.cost > soon) worth -= 0.35 * (def.cost - soon);
  const pressed = pressureOn(state, p);
  const behind = foe.board.length - me.board.length;
  if (AREA_DAMAGE.has(id)) worth += behind >= 2 ? 1.5 : 0;
  if (HARD_REMOVAL.has(id)) worth += foe.board.some((m) => m.attack >= 5) ? 1.5 : 0;
  if ((def.mechanics ?? []).includes('TAUNT')) worth += pressed;
  if (BURN[id] && foeLife <= 12) worth += 0.35 * BURN[id];
  if (def.type === 'WEAPON' && me.weapon) worth -= 0.8;
  // A card that can do nothing for this side.
  return Math.min(worth, handValue(state, p, { iid: 0, cardId: id, costMod: 0 }) < CARD ? -1 : Infinity);
}
