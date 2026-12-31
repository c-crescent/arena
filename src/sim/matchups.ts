import { fork, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chooseMulligan } from '../ai/mulligan';
import { defaultPolicy } from '../ai/planner';
import { eraPool, ERAS, type EraId } from '../decks/eras';
import { opponentName, OPPONENTS, type Opponent } from '../decks/opponents';
import type { PlayerId } from '../engine/game';
import { seedFromString } from '../engine/rng';
import { playGame } from './run';

// `key` names the two exact lists and the round, so a changed deck never counts games its old list played.
export interface Fixture { key: string; a: string; b: string; round: number; }
export interface Result extends Fixture { winner: PlayerId | null; }

const print = (deck: Opponent): string => `${deck.id}#${seedFromString([...deck.cards].sort().join()).toString(36)}`;

// Round by round, so that stopping early leaves every matchup with about as many games.
export function fixtures(decks: readonly Opponent[], from: number, to: number): Fixture[] {
  const out: Fixture[] = [];
  for (let round = from; round < to; round++) {
    decks.forEach((a, i) => decks.slice(i + 1).forEach((b) => {
      const [x, y] = [a, b].sort((p, q) => (p.id < q.id ? -1 : 1));
      out.push({ key: `${print(x)}|${print(y)}|${round}`, a: x.id, b: y.id, round });
    }));
  }
  return out;
}

// Each deck goes first in every other round.
export function playFixture(f: Fixture, decks: readonly Opponent[] = OPPONENTS): Result {
  const [a, b] = [f.a, f.b].map((id) => decks.find((d) => d.id === id)!);
  const end = playGame({ seed: `matchup-${f.key}`, pool: eraPool(a.era), openLists: true, deckIds: [a.id, b.id], firstPlayer: (f.round % 2) as PlayerId,
    classes: [a.heroClass, b.heroClass], decks: [[...a.cards], [...b.cards]] }, [defaultPolicy, defaultPolicy], undefined, chooseMulligan);
  return { ...f, winner: end.winner };
}

export interface Standing { id: string; games: number; rate: number; margin: number; against: Record<string, { points: number; games: number }>; }

// A tie is half a win. The margin is for 95%.
export function standings(results: readonly Result[], decks: readonly Opponent[] = OPPONENTS): Standing[] {
  return decks.map(({ id }) => {
    const against: Standing['against'] = {};
    for (const r of results) {
      if (r.a !== id && r.b !== id) continue;
      const seat = r.a === id ? 0 : 1;
      const cell = against[seat === 0 ? r.b : r.a] ??= { points: 0, games: 0 };
      cell.points += r.winner === null ? 0.5 : r.winner === seat ? 1 : 0;
      cell.games++;
    }
    const cells = Object.values(against);
    const games = cells.reduce((sum, c) => sum + c.games, 0);
    // The mean of the matchups, so that an unfinished round does not tilt it.
    const rate = cells.reduce((sum, c) => sum + c.points / c.games, 0) / cells.length;
    return { id, games, rate, margin: 1.96 * Math.sqrt(rate * (1 - rate) / games), against };
  }).sort((x, y) => y.rate - x.rate);
}

export function formatStandings(rows: readonly Standing[]): string {
  const table = [['', 'Overall', ...rows.map((r) => opponentName(r.id))], rows.map(() => '---').concat('---', '---'),
    ...rows.map((r) => [opponentName(r.id), `${(100 * r.rate).toFixed(1)}%`, ...rows.map((c) => {
      const cell = r.against[c.id];
      return cell ? String(Math.round(100 * cell.points / cell.games)) : '·';
    })])];
  return table.map((row) => `| ${row.join(' | ')} |`).join('\n');
}

const read = (file: string): Result[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Result) : []);

async function main(): Promise<void> {
  const [count, file, minutes = 'Infinity', era = 'OG'] = process.argv.slice(2);
  // "50" is rounds 0 to 49, and "10-15" rounds 10 to 14, so that several machines can share a run.
  const [from, to] = (count?.includes('-') ? count : `0-${count}`).split('-').map(Number);
  const limit = Number(minutes);
  if (!Number.isInteger(from) || !Number.isInteger(to) || to <= from || !file || !(limit > 0) || !ERAS.some((e) => e.id === era)) throw new Error('usage: npm run matchups -- [games per matchup, or from-to] [results file] [stop after minutes] [era: TGT or OG]');
  const decks = OPPONENTS.filter((d) => d.era === (era as EraId));
  const all = fixtures(decks, from, to);
  const done = new Set(read(file).map((r) => r.key));
  const queue = all.filter((f) => !done.has(f.key));
  const stopAt = performance.now() + limit * 60_000;
  await Promise.all(Array.from({ length: Math.min(queue.length, availableParallelism()) }, () => new Promise<void>((resolve, reject) => {
    const child: ChildProcess = fork(fileURLToPath(import.meta.url), ['--worker']);
    const next = () => {
      const job = performance.now() < stopAt ? queue.shift() : undefined;
      if (job) child.send(job);
      else child.disconnect();
    };
    child.on('message', (m) => { appendFileSync(file, `${JSON.stringify(m)}\n`); next(); });
    child.on('error', reject);
    child.on('exit', (code) => (code ? reject(new Error(`worker exited with code ${code}`)) : resolve()));
    next();
  })));
  const keys = new Set(all.map((f) => f.key));
  const results = read(file).filter((r) => keys.has(r.key));
  const rows = standings(results, decks);
  console.log(`${results.length} of ${all.length} games\n\n${formatStandings(rows)}\n`);
  for (const r of rows) console.log(`${r.id}: ${(100 * r.rate).toFixed(1)}% ± ${(100 * r.margin).toFixed(1)} over ${r.games} games`);
  const first = results.filter((r) => r.winner === r.round % 2).length;
  console.log(`first player won ${first}, second ${results.filter((r) => r.winner === 1 - r.round % 2).length}, ties ${results.filter((r) => r.winner === null).length}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--worker') process.on('message', (job) => { process.send!(playFixture(job as Fixture)); });
  else await main();
}
