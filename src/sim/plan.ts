import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chooseMulligan } from '../ai/mulligan';
import { defaultPolicy } from '../ai/planner';
import { eraPool } from '../decks/eras';
import { OPPONENTS } from '../decks/opponents';
import type { PlayerId } from '../engine/game';
import { summarize } from './report';
import { playGame } from './run';

// Whether a deck does better with its plan (src/ai/decks) than by the general rules. Each deal is played both ways,
// from the same seat, against another AI deck of its era that always plays by the general rules.
interface Job { id: string; seed: string; from: number; to: number; }
interface Deal { foe: string; with: number; without: number; }

function playDeals({ id, seed, from, to }: Job): Deal[] {
  const me = OPPONENTS.find((d) => d.id === id)!;
  const foes = OPPONENTS.filter((d) => d.id !== id && d.era === me.era);
  return Array.from({ length: to - from }, (_, k) => {
    const i = from + k;
    const foe = foes[i % foes.length];
    const firstPlayer = (Math.floor(i / foes.length) % 2) as PlayerId;
    const points = (planned: boolean) => {
      const { winner } = playGame({ seed: `${seed}-${i}`, pool: eraPool(me.era), openLists: true, deckIds: [planned ? id : null, null], firstPlayer,
        classes: [me.heroClass, foe.heroClass], decks: [[...me.cards], [...foe.cards]] }, [defaultPolicy, defaultPolicy], undefined, chooseMulligan);
      return winner === null ? 0.5 : winner === 0 ? 1 : 0;
    };
    return { foe: foe.id, with: points(true), without: points(false) };
  });
}

function inWorker(job: Job): Promise<Deal[]> {
  return new Promise((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), ['--worker']);
    let deals: Deal[] | null = null;
    child.on('message', (m) => { deals = m as Deal[]; });
    child.on('error', reject);
    child.on('exit', (code) => (deals ? resolve(deals) : reject(new Error(`worker exited with code ${code}`))));
    child.send(job);
  });
}

async function main(): Promise<void> {
  const [id, count = '170', seed = 'plan'] = process.argv.slice(2);
  const n = Number(count);
  if (!OPPONENTS.some((d) => d.id === id) || !Number.isInteger(n) || n < 2) throw new Error('usage: npm run plan -- <deck id> [deals >= 2] [seed]');
  const workers = Math.min(n, availableParallelism());
  const cut = (i: number) => Math.floor(i * n / workers);
  const deals = (await Promise.all(Array.from({ length: workers }, (_, i) => inWorker({ id, seed, from: cut(i), to: cut(i + 1) })))).flat();
  const percent = (key: 'with' | 'without', of = deals) => (100 * of.reduce((sum, d) => sum + d[key], 0) / of.length).toFixed(1);
  // 1 + the difference is what `summarize` calls the points of a pair, so its rate is off half by half the gain.
  const { rate, margin, verdict } = summarize(deals.map((d) => 1 + d.with - d.without));
  for (const foe of new Set(deals.map((d) => d.foe))) {
    const of = deals.filter((d) => d.foe === foe);
    console.log(`${foe.padEnd(18)} ${percent('without', of).padStart(5)}% -> ${percent('with', of).padStart(5)}%  (${of.length} deals)`);
  }
  console.log(`${id}: ${percent('without')}% -> ${percent('with')}% over ${n} deals, gain ${(200 * rate - 100).toFixed(1)} ± ${(200 * margin).toFixed(1)} points: ${verdict}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--worker') process.once('message', (job) => { process.send!(playDeals(job as Job), () => process.disconnect()); });
  else await main();
}
