import { PLAYABLE_CLASSES } from '../engine/data';
import { pick, seedFromString } from '../engine/rng';
import type { NewGameOptions } from '../engine/rules';
import type { CardClass, GameState, PlayerId } from '../engine/types';
import { DECK_SIZE, offerCards, offerClasses } from './arena';
import { DEFAULT_POOL, poolInfo, upgradePool, type PoolId } from './cardPool';
import { draftDeck } from './drafter';

export const MAX_WINS = 12;
export const MAX_LOSSES = 3;
export const HUMAN: PlayerId = 0;

export interface RunState {
  seed: string;
  pool: PoolId;
  rngState: number;
  phase: 'CLASS' | 'DRAFT' | 'PLAY' | 'DONE';
  classOffer: CardClass[];
  heroClass: CardClass | null;
  cardOffer: string[];
  deck: string[];
  wins: number;
  losses: number;
  ties: number;
}

export function newRun(seed: string, pool: PoolId = DEFAULT_POOL): RunState {
  if (!poolInfo(pool).ready) throw new Error(`pool not ready: ${pool}`);
  const rng = { rngState: seedFromString(`${seed}:run`) };
  const classOffer = offerClasses(rng);
  return {
    seed, pool, rngState: rng.rngState, phase: 'CLASS', classOffer, heroClass: null, cardOffer: [], deck: [],
    wins: 0, losses: 0, ties: 0,
  };
}

export function chooseClass(run: RunState, cls: CardClass): RunState {
  if (run.phase !== 'CLASS') throw new Error('class already chosen');
  if (!run.classOffer.includes(cls)) throw new Error(`class not offered: ${cls}`);
  const next: RunState = { ...run, phase: 'DRAFT', heroClass: cls };
  next.cardOffer = offerCards(next, cls, 1, run.pool);
  return next;
}

export function pickCard(run: RunState, index: number): RunState {
  if (run.phase !== 'DRAFT') throw new Error('not drafting');
  const cardId = run.cardOffer[index];
  if (!cardId) throw new Error(`invalid pick: ${index}`);
  const next: RunState = { ...run, deck: [...run.deck, cardId], cardOffer: [] };
  if (next.deck.length === DECK_SIZE) next.phase = 'PLAY';
  else next.cardOffer = offerCards(next, run.heroClass!, next.deck.length + 1, run.pool);
  return next;
}

// How well the opponents at 0-2 and at 11-0 draft. Below zero they take bad cards on purpose (see choosePick).
const WORST_SKILL = -0.5;
const BEST_SKILL = 0.85;

// Approximates record-based matchmaking. The score is wins minus losses, from 0-2 to 11-0.
export function opponentSkill(wins: number, losses: number): number {
  const worst = 1 - MAX_LOSSES;
  return WORST_SKILL + (BEST_SKILL - WORST_SKILL) * (wins - losses - worst) / (MAX_WINS - 1 - worst);
}

export function nextMatch(run: RunState): NewGameOptions {
  if (run.phase !== 'PLAY') throw new Error('run is not in play');
  const seed = `${run.seed}:match${run.wins + run.losses + run.ties}`;
  const rng = { rngState: seedFromString(`${seed}:opponent`) };
  const cls = pick(rng, PLAYABLE_CLASSES);
  return { seed, classes: [run.heroClass!, cls], decks: [[...run.deck], draftDeck(rng, cls, opponentSkill(run.wins, run.losses), run.pool)], pool: run.pool };
}

export function recordResult(run: RunState, winner: PlayerId | null): RunState {
  if (run.phase !== 'PLAY') throw new Error('run is not in play');
  const next: RunState = { ...run };
  if (winner === null) next.ties++;
  else if (winner === HUMAN) next.wins++;
  else next.losses++;
  if (next.wins === MAX_WINS || next.losses === MAX_LOSSES) next.phase = 'DONE';
  return next;
}

// Runs saved before pools existed are Classic runs.
export function upgradeRun(run: RunState | null): RunState | null {
  return run && { ...run, pool: upgradePool(run.pool ?? DEFAULT_POOL) };
}

// A match under way keeps its own pool, for random cards and the bot's guesses.
export function upgradeMatch(game: GameState | null): GameState | null {
  return game?.pool ? { ...game, pool: upgradePool(game.pool) } : game;
}
