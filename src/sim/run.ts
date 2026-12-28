import { fileURLToPath } from 'node:url';
import { defaultPolicy } from '../ai/planner';
import { randomPolicy, type Policy } from '../ai/policy';
import { choosePick } from '../draft/drafter';
import { chooseClass, MAX_WINS, newRun, nextMatch, pickCard, recordResult, type RunState } from '../draft/run';
import { apply, newGame, type GameState, type NewGameOptions, type PlayerId } from '../engine/game';
import { pick, seedFromString } from '../engine/rng';

const MAX_STEPS = 2000;

export type Mulligan = (state: GameState, player: PlayerId) => number[];
const keepAll: Mulligan = () => [];

export function playGame(opts: NewGameOptions, policies: [Policy, Policy], onStep?: (s: GameState) => void, mulligan = keepAll): GameState {
  let s = newGame(opts);
  for (const player of [0, 1] as PlayerId[]) s = apply(s, { type: 'MULLIGAN', player, replace: mulligan(s, player) }).state;
  const rng = { rngState: seedFromString(`${opts.seed}:policy`) };
  for (let steps = 0; s.phase !== 'ENDED'; steps++) {
    if (steps >= MAX_STEPS) throw new Error(`game did not finish: ${opts.seed} turn ${s.turn}`);
    s = apply(s, policies[s.active](s, rng)).state;
    onStep?.(s);
  }
  return s;
}

export interface SimRunOptions { draftSkill?: number; policies?: [Policy, Policy]; }

export function simulateRun(seed: string, { draftSkill = 0.5, policies = [randomPolicy, randomPolicy] }: SimRunOptions = {}): RunState {
  const rng = { rngState: seedFromString(`${seed}:drafter`) };
  let run = newRun(seed);
  run = chooseClass(run, pick(rng, run.classOffer));
  while (run.phase === 'DRAFT') run = pickCard(run, choosePick(rng, run.cardOffer, run.deck, draftSkill));
  while (run.phase === 'PLAY') run = recordResult(run, playGame(nextMatch(run), policies).winner);
  return run;
}

export function winDistribution(runs: RunState[]): number[] {
  const counts = Array<number>(MAX_WINS + 1).fill(0);
  for (const r of runs) counts[r.wins]++;
  return counts;
}

function main(): void {
  const [count = '100', skill = '0.5', prefix = 'sim', policyName = 'random'] = process.argv.slice(2);
  const policy = { random: randomPolicy, default: defaultPolicy }[policyName];
  const n = Number(count);
  const draftSkill = Number(skill);
  if (!policy || !Number.isInteger(n) || n < 1 || !(draftSkill >= -1 && draftSkill <= 1)) {
    throw new Error('usage: npm run sim -- [runs >= 1] [draftSkill -1..1] [seedPrefix] [random|default]');
  }
  const runs = Array.from({ length: n }, (_, i) => simulateRun(`${prefix}-${i}`, { draftSkill, policies: [policy, policy] }));
  const dist = winDistribution(runs);
  const total = (key: 'wins' | 'losses' | 'ties') => runs.reduce((sum, r) => sum + r[key], 0);
  console.log(`${n} runs, draft skill ${draftSkill}: avg ${(total('wins') / n).toFixed(2)} wins, ` +
    `game win rate ${(100 * total('wins') / (total('wins') + total('losses'))).toFixed(1)}%, ties ${total('ties')}`);
  dist.forEach((c, wins) => console.log(`${String(wins).padStart(2)} wins ${String(c).padStart(5)} ${(100 * c / n).toFixed(1).padStart(5)}% ${'#'.repeat(Math.round(50 * c / n))}`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
