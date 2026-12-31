// Discover: a choice in the middle of a play. The engine cannot wait, so the play stops at the choice and is played again
// from its start with the answer. The same start always gives the same play, so everything before the choice repeats.
import { PLAYABLE_CLASSES, poolCards } from './data';
import { nextRandom, pick } from './rng';
import type { CardDef, GameState, PlayerId } from './types';

const OFFERED = 3;
const CLASS_BONUS = 4; // class cards came up four times as often until 2019

// Thrown through the card's script to stop the play. Only `apply` catches it.
class Asked { constructor(readonly options: string[]) {} }

let answers: { picks: readonly string[]; next: number } | null = null;

// Runs a play with the choices made so far. Returns the options of the next one if it needs another.
export function withAnswers(picks: readonly string[], run: () => void): string[] | null {
  const before = answers;
  answers = { picks, next: 0 };
  try { run(); } catch (e) {
    if (e instanceof Asked) return e.options;
    throw e;
  } finally { answers = before; }
  return null;
}

// For a spell nobody aims, such as one cast by Yogg-Saron: every choice inside is made at random.
export function choosingAtRandom(run: () => void): void {
  const before = answers;
  answers = null;
  try { run(); } finally { answers = before; }
}

// Asks the player to choose one of these ids. Undefined if there is nothing to choose from. Only the player whose turn it
// is can be asked; for the other the choice is random.
export function discover(state: GameState, p: PlayerId, options: string[]): string | undefined {
  if (!options.length || state.phase !== 'PLAY') return undefined;
  if (!answers || p !== state.active) return pick(state, options);
  const { picks } = answers;
  if (answers.next < picks.length) return picks[answers.next++];
  throw new Asked(options);
}

// Three different cards from the match's pool: the hero's class and neutral ones, never the card that asks.
export function discoverable(state: GameState, p: PlayerId, asking: CardDef, filter: (d: CardDef) => boolean): string[] {
  const cls = discoverClass(state, p, asking);
  const from = poolCards(state.pool).filter((d) => d.id !== asking.id && (d.cardClass === cls || d.cardClass === 'NEUTRAL') && filter(d));
  const weight = (d: CardDef) => (d.cardClass === 'NEUTRAL' ? 1 : CLASS_BONUS);
  const options: string[] = [];
  while (options.length < OFFERED && from.length) {
    let roll = nextRandom(state) * from.reduce((sum, d) => sum + weight(d), 0);
    let i = 0;
    while (i < from.length - 1 && (roll -= weight(from[i])) >= 0) i++;
    options.push(from.splice(i, 1)[0].id);
  }
  return options;
}

// Lord Jaraxxus is a Warlock. Ragnaros has no class: the card's own counts, or a random one if it is neutral.
function discoverClass(state: GameState, p: PlayerId, asking: CardDef) {
  const { heroClass, heroPowerId } = state.players[p];
  if (heroPowerId === 'VAN_EX1_tk33') return 'WARLOCK';
  if (heroPowerId !== 'BRM_027p') return heroClass;
  return asking.cardClass === 'NEUTRAL' ? pick(state, PLAYABLE_CLASSES) : asking.cardClass;
}
