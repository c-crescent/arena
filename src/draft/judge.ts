import data from '../../data/ratings.json';
import { cardDef } from '../engine/data';
import { DECK_SIZE } from './arena';

const RATINGS: Record<string, { rating: number; repeat?: number }> = data;

export const CURVE = [
  { to: 1, min: 0, max: 2 }, { to: 2, min: 7, max: 8 }, { to: 3, min: 6, max: 7 }, { to: 4, min: 5, max: 6 },
  { to: 5, min: 3, max: 5 }, { to: 6, min: 2, max: 4 }, { to: Infinity, min: 2, max: 3 },
];
export const CURVE_PENALTY = 1;

const slot = (id: string) => CURVE.findIndex((s) => cardDef(id).cost <= s.to);

export function cardRating(id: string, held: readonly string[] = []): number {
  const r = RATINGS[id];
  if (!r) throw new Error(`no rating: ${id}`);
  return held.includes(id) ? r.repeat ?? r.rating : r.rating;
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
  const ratings = deck.reduce((sum, id, i) => sum + cardRating(id, deck.slice(0, i)), 0);
  return ratings - CURVE_PENALTY * curveMisses(deck);
}

export const PACE_WEIGHT = 0.5;

// What taking this card adds to an unfinished deck: its rating, and whether its cost is ahead of or behind the curve.
export function pickValue(id: string, held: readonly string[]): number {
  const i = slot(id);
  const { min, max } = CURVE[i];
  const count = slotCounts(held)[i];
  const pace = ((min + max) / 2) * (held.length + 1) / DECK_SIZE;
  return cardRating(id, held) + (count >= max ? -CURVE_PENALTY : PACE_WEIGHT * (pace - count));
}
