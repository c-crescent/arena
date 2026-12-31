import data from '../../data/ratings.json';
import { cardDef } from '../engine/data';
import { DECK_SIZE } from './arena';

const RATINGS: Record<string, { rating: number; repeat?: number; with?: string }> = data;

// Sets whose ratings the owner has still to give. Until then every card in them counts as average.
const AWAITING_RATINGS = new Set(['LOE', 'OG']);
export const isRated = (id: string): boolean => id in RATINGS;

const has = (race: string) => (id: string) => cardDef(id).race === race;
const keyword = (type: string, mechanic: string) => (id: string) => cardDef(id).type === type && (cardDef(id).mechanics ?? []).includes(mechanic);
// Spells aimed at one of your own minions to improve it.
const BUFFS = new Set([
  'LOE_105', 'AT_013', 'AT_074', 'GVG_010', 'GVG_041', 'VAN_CS1_129', 'VAN_CS2_004', 'VAN_CS2_009', 'VAN_CS2_038', 'VAN_CS2_039', 'VAN_CS2_041',
  'VAN_CS2_045', 'VAN_CS2_073', 'VAN_CS2_087', 'VAN_CS2_092', 'VAN_CS2_103', 'VAN_CS2_104', 'VAN_CS2_236', 'VAN_EX1_155', 'VAN_EX1_316',
  'VAN_EX1_355', 'VAN_EX1_363', 'VAN_EX1_371', 'VAN_EX1_607',
]);
const WHIRLWINDS = new Set(['VAN_EX1_400', 'FP1_021', 'BRM_015']); // Whirlwind, Death's Bite, Revenge
// What a card's `with` counts in the rest of the deck. Each of the `at` counts reached adds 1, so a count listed twice
// adds 2: the sheet's "much better".
const SYNERGIES: Record<string, { counts: (id: string) => boolean; at: number[] }> = {
  mech: { counts: has('MECHANICAL'), at: [3, 5] },
  beast: { counts: has('BEAST'), at: [3, 5] },
  deathrattle: { counts: (id) => cardDef(id).type === 'MINION' && (cardDef(id).mechanics ?? []).includes('DEATHRATTLE'), at: [3, 5] },
  weapon: { counts: (id) => cardDef(id).type === 'WEAPON', at: [2] },
  murloc: { counts: has('MURLOC'), at: [2, 4] },
  demon: { counts: has('DEMON'), at: [2, 4] },
  pirate: { counts: has('PIRATE'), at: [2, 4] },
  spell: { counts: (id) => cardDef(id).type === 'SPELL', at: [8] },
  'spell-strong': { counts: (id) => cardDef(id).type === 'SPELL', at: [6, 9] },
  dragon: { counts: has('DRAGON'), at: [2, 4] },
  'dragon-strong': { counts: has('DRAGON'), at: [2, 2, 4, 4] },
  expensive: { counts: (id) => cardDef(id).type === 'MINION' && cardDef(id).cost >= 5, at: [7, 9] },
  taunt: { counts: keyword('MINION', 'TAUNT'), at: [3, 5] },
  secret: { counts: keyword('SPELL', 'SECRET'), at: [2, 4] },
  battlecry: { counts: keyword('MINION', 'BATTLECRY'), at: [8, 10] },
  buff: { counts: (id) => BUFFS.has(id), at: [2, 4] },
  'big-spell': { counts: (id) => cardDef(id).type === 'SPELL' && cardDef(id).cost >= 4, at: [3, 5] },
  overload: { counts: (id) => !!cardDef(id).overload, at: [2, 4] },
  'cheap-spell': { counts: (id) => cardDef(id).type === 'SPELL' && cardDef(id).cost <= 2, at: [4, 6] },
  'damage-spell': { counts: (id) => cardDef(id).type === 'SPELL' && /\$\d+/.test(cardDef(id).text ?? ''), at: [4, 6] },
  // Grim Patron: the Warrior cards that do a little damage to everything.
  whirlwind: { counts: (id) => WHIRLWINDS.has(id), at: [1, 1, 2, 3] },
};
const TOP_RATING = 5;

export const CURVE = [
  { to: 1, min: 0, max: 2 }, { to: 2, min: 7, max: 8 }, { to: 3, min: 6, max: 7 }, { to: 4, min: 5, max: 6 },
  { to: 5, min: 3, max: 5 }, { to: 6, min: 2, max: 4 }, { to: Infinity, min: 2, max: 3 },
];
const CURVE_PENALTY = 1;

const slot = (id: string) => CURVE.findIndex((s) => cardDef(id).cost <= s.to);

// `held` decides whether this is a second copy; `others`, the rest of the deck, decides the synergy bonus.
export function cardRating(id: string, held: readonly string[] = [], others: readonly string[] = held): number {
  const r = RATINGS[id] ?? (AWAITING_RATINGS.has(cardDef(id).set ?? '') ? { rating: 3 } : undefined);
  if (!r) throw new Error(`no rating: ${id}`);
  // A second weapon is worth one less, unless the sheet gives its own figure.
  const base = held.includes(id) ? r.repeat ?? r.rating - (cardDef(id).type === 'WEAPON' ? 1 : 0) : r.rating;
  const synergy = r.with ? SYNERGIES[r.with] : undefined;
  if (!synergy) return base;
  const count = others.filter(synergy.counts).length;
  return Math.min(TOP_RATING, base + synergy.at.filter((n) => count >= n).length);
}

function slotCounts(deck: readonly string[]): number[] {
  const counts = CURVE.map(() => 0);
  for (const id of deck) counts[slot(id)]++;
  return counts;
}

export function curveMisses(deck: readonly string[]): number {
  const counts = slotCounts(deck);
  const short = CURVE.reduce((sum, s, i) => sum + Math.max(0, s.min - counts[i]), 0);
  const over = CURVE.reduce((sum, s, i) => sum + Math.max(0, counts[i] - s.max), 0);
  return Math.max(short, over);
}

export function deckScore(deck: readonly string[]): number {
  const ratings = deck.reduce((sum, id, i) => sum + cardRating(id, deck.slice(0, i), deck.filter((_, j) => j !== i)), 0);
  return ratings - CURVE_PENALTY * curveMisses(deck);
}

const PACE_WEIGHT = 0.5;

// What taking this card adds to an unfinished deck: its rating, and whether its cost is ahead of or behind the curve.
export function pickValue(id: string, held: readonly string[]): number {
  const i = slot(id);
  const { min, max } = CURVE[i];
  const count = slotCounts(held)[i];
  const pace = ((min + max) / 2) * (held.length + 1) / DECK_SIZE;
  return cardRating(id, held) + (count >= max ? -CURVE_PENALTY : PACE_WEIGHT * (pace - count));
}
