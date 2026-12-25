import { MAX_LOSSES, MAX_WINS } from '../draft/run';

// Points the candidate took from one pair of games: win 1, tie 0.5, so 0 to 2.
export interface VariantResult { variant: string; base: string; pairs: number[]; turns: number; msPerGame: number; }

export interface Summary { rate: number; margin: number; verdict: 'better' | 'worse' | 'unclear'; }

// The two games of a pair share decks and seed, so the pair is the independent sample.
export function summarize(pairs: number[]): Summary {
  const n = pairs.length;
  const rates = pairs.map((x) => x / 2);
  const rate = rates.reduce((a, b) => a + b, 0) / n;
  const variance = n > 1 ? rates.reduce((sum, r) => sum + (r - rate) ** 2, 0) / (n - 1) : Infinity;
  const margin = 1.96 * Math.sqrt(variance / n);
  return { rate, margin, verdict: rate - margin > 0.5 ? 'better' : rate + margin < 0.5 ? 'worse' : 'unclear' };
}

// Average arena wins for a player who wins each game with probability p.
export function expectedWins(p: number): number {
  let sum = 0;
  let reach = [1, ...Array<number>(MAX_LOSSES - 1).fill(0)];
  for (let win = 1; win <= MAX_WINS; win++) {
    let carried = 0;
    reach = reach.map((r) => {
      const here = r + carried;
      carried = here * (1 - p);
      return here * p;
    });
    sum += reach.reduce((a, b) => a + b, 0);
  }
  return sum;
}

export function formatReport(results: VariantResult[]): string {
  const rows = results.map((r) => {
    const { rate, margin, verdict } = summarize(r.pairs);
    return [r.variant, r.base, String(2 * r.pairs.length), `${(100 * rate).toFixed(1)}% ± ${(100 * margin).toFixed(1)}`,
      expectedWins(rate).toFixed(1), (r.turns / r.pairs.length / 2).toFixed(1), r.msPerGame.toFixed(0), verdict];
  });
  const table = [['variant', 'against', 'games', 'win rate (95%)', 'arena wins', 'turns', 'ms/game', 'verdict'], ...rows];
  const widths = table[0].map((_, c) => Math.max(...table.map((row) => row[c].length)));
  return table.map((row) => row.map((cell, c) => cell.padEnd(widths[c])).join('  ').trimEnd()).join('\n');
}
