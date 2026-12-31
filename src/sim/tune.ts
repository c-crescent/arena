import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chooseMulligan } from '../ai/mulligan';
import { createPolicy } from '../ai/planner';
import { parseSwitches, SWITCHES } from '../ai/switches';
import { DEFAULT_POOL, POOLS, type PoolId } from '../draft/cardPool';
import { draftDeck } from '../draft/drafter';
import { eraPool } from '../decks/eras';
import { OPPONENTS } from '../decks/opponents';
import { PLAYABLE_CLASSES, type NewGameOptions } from '../engine/game';
import { pick, seedFromString } from '../engine/rng';
import { formatReport, type VariantResult } from './report';
import { playGame } from './run';

const DRAFT_SKILL = 0.5;

type Format = PoolId | 'CONSTRUCTED';
interface Job { variant: string; base: string; seed: string; from: number; to: number; pool?: Format; }
interface Part { pairs: number[]; turns: number; ms: number; }

function matchFor(seed: string, pool: Format): NewGameOptions {
  const rng = { rngState: seedFromString(`${seed}:decks`) };
  if (pool === 'CONSTRUCTED') {
    const mine = pick(rng, OPPONENTS);
    const theirs = pick(rng, OPPONENTS.filter((d) => d.era === mine.era));
    return { seed, pool: eraPool(mine.era), openLists: true, deckIds: [mine.id, theirs.id], classes: [mine.heroClass, theirs.heroClass], decks: [[...mine.cards], [...theirs.cards]] };
  }
  const classes: NewGameOptions['classes'] = [pick(rng, PLAYABLE_CLASSES), pick(rng, PLAYABLE_CLASSES)];
  return { seed, pool, classes, decks: [draftDeck(rng, classes[0], DRAFT_SKILL, pool), draftDeck(rng, classes[1], DRAFT_SKILL, pool)] };
}

// Each pair plays one match twice with the policies swapped, which cancels out decks, class and coin.
export function playPairs({ variant, base, seed, from, to, pool = DEFAULT_POOL }: Job): Part {
  const candidate = createPolicy(parseSwitches(variant));
  const baseline = createPolicy(parseSwitches(base));
  const started = performance.now();
  const part: Part = { pairs: [], turns: 0, ms: 0 };
  for (let i = from; i < to; i++) {
    const match = matchFor(`${seed}-${i}`, pool);
    const points = ([0, 1] as const).map((seat) => {
      const end = playGame(match, seat === 0 ? [candidate, baseline] : [baseline, candidate], undefined, chooseMulligan);
      part.turns += end.turn;
      return end.winner === null ? 0.5 : end.winner === seat ? 1 : 0;
    });
    part.pairs.push(points[0] + points[1]);
  }
  part.ms = performance.now() - started;
  return part;
}

function runInWorker(job: Job): Promise<Part> {
  return new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), ['--worker']);
    let part: Part | null = null;
    child.on('message', (m) => { part = m as Part; });
    child.on('error', reject);
    child.on('exit', (code) => (part ? resolve(part) : reject(new Error(`worker for ${job.variant} exited with code ${code}`))));
    child.send(job);
  });
}

async function runVariant(variant: string, base: string, pairs: number, seed: string, pool: Format): Promise<VariantResult> {
  const workers = Math.min(pairs, availableParallelism());
  const cut = (i: number) => Math.floor(i * pairs / workers);
  const parts = await Promise.all(Array.from({ length: workers }, (_, i) => runInWorker({ variant, base, seed, pool, from: cut(i), to: cut(i + 1) })));
  return {
    variant, base,
    pairs: parts.flatMap((p) => p.pairs),
    turns: parts.reduce((sum, p) => sum + p.turns, 0),
    msPerGame: parts.reduce((sum, p) => sum + p.ms, 0) / (2 * pairs),
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const at = args.indexOf('--base');
  const base = at >= 0 ? args.splice(at, 2)[1] ?? '' : 'baseline';
  const from = args.indexOf('--pool');
  const pool = (from >= 0 ? args.splice(from, 2)[1] : DEFAULT_POOL) as Format;
  const [count = '200', seed = 'tune', ...named] = args;
  const pairs = Number(count);
  const variants = named.length ? named : Object.keys(SWITCHES);
  if (!base || !Number.isInteger(pairs) || pairs < 2) throw new Error('usage: npm run tune -- [pairs >= 2] [seed] [switch or a+b ...] [--base a+b] [--pool CLASSIC|GVG|TGT|OG|CONSTRUCTED]');
  if (pool !== 'CONSTRUCTED' && !POOLS.some((p) => p.id === pool)) throw new Error(`unknown pool: ${pool}`);
  if (!variants.length) throw new Error('no experiments to run: add one to src/ai/switches.ts');
  [base, ...variants].forEach(parseSwitches);
  const results: VariantResult[] = [];
  for (const variant of variants) {
    results.push(await runVariant(variant, base, pairs, seed, pool));
    console.error(`done ${variant}`);
  }
  console.log(formatReport(results));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--worker') {
    process.once('message', (job) => { process.send!(playPairs(job as Job), () => process.disconnect()); });
  } else await main();
}
