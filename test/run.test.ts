import { describe, expect, it } from 'vitest';
import { REWARD_TIERS, rollRewards } from '../src/draft/rewards';
import { chooseClass, HUMAN, newRun, nextMatch, opponentSkill, pickCard, recordResult, type RunState } from '../src/draft/run';
import { cardDef } from '../src/engine/data';
import { simulateRun, winDistribution } from '../src/sim/run';
import { PLAYABLE_CLASSES } from '../src/engine/data';

function drafted(seed = 'run'): RunState {
  let run = newRun(seed);
  run = chooseClass(run, run.classOffer[0]);
  while (run.phase === 'DRAFT') run = pickCard(run, 0);
  return run;
}

const play = (run: RunState, results: (0 | 1 | null)[]) => results.reduce(recordResult, run);

describe('draft phase', () => {
  it('goes class, 30 picks, play', () => {
    const run = drafted();
    expect(run.phase).toBe('PLAY');
    expect(run.deck).toHaveLength(30);
    expect(run.cardOffer).toEqual([]);
  });

  it('rejects unoffered classes and out-of-phase calls', () => {
    const run = newRun('reject');
    const missing = PLAYABLE_CLASSES.find((c) => !run.classOffer.includes(c))!;
    expect(() => chooseClass(run, missing)).toThrow();
    expect(() => pickCard(run, 0)).toThrow();
    expect(() => nextMatch(run)).toThrow();
    expect(() => pickCard(chooseClass(run, run.classOffer[0]), 3)).toThrow();
  });

  it('never mutates the previous state', () => {
    const run = newRun('pure');
    const before = JSON.stringify(run);
    const next = chooseClass(run, run.classOffer[0]);
    expect(JSON.stringify(run)).toBe(before);
    const mid = JSON.stringify(next);
    pickCard(next, 1);
    expect(JSON.stringify(next)).toBe(mid);
  });
});

describe('run record', () => {
  it('ends at 12 wins with top rewards', () => {
    const run = play(drafted(), Array(11).fill(HUMAN));
    expect(run.phase).toBe('PLAY');
    const done = recordResult(run, HUMAN);
    expect(done.phase).toBe('DONE');
    expect(done.rewards).toHaveLength(5);
    expect(() => recordResult(done, HUMAN)).toThrow();
  });

  it('ends at 3 losses and ignores ties', () => {
    const run = play(drafted(), [1, null, 1, null, null]);
    expect(run).toMatchObject({ phase: 'PLAY', wins: 0, losses: 2, ties: 3 });
    expect(recordResult(run, 1)).toMatchObject({ phase: 'DONE', losses: 3 });
  });

  it('gives a stable match per record and a new one after every game, ties included', () => {
    const run = drafted();
    expect(nextMatch(run)).toEqual(nextMatch(run));
    expect(nextMatch(recordResult(run, null)).seed).not.toBe(nextMatch(run).seed);
    expect(nextMatch(run).decks[1]).toHaveLength(30);
  });

  it('scales opponents from unskilled at 0 wins to full skill at 11', () => {
    expect(opponentSkill(0)).toBe(0);
    expect(opponentSkill(11)).toBe(1);
  });
});

describe('rewards', () => {
  it('always includes a pack and the published number of rewards', () => {
    const sizes = [2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 5];
    expect(REWARD_TIERS).toHaveLength(13);
    const rng = { rngState: 1 };
    for (let wins = 0; wins <= 12; wins++) for (let i = 0; i < 100; i++) {
      const rewards = rollRewards(rng, wins);
      expect(rewards).toHaveLength(sizes[wins]);
      expect(rewards[0]).toEqual({ type: 'pack' });
      for (const r of rewards) if (r.type === 'card') expect(cardDef(r.cardId).collectible).toBe(true);
    }
  });
});

describe('simulated runs', () => {
  it('finish legally and reproduce from the seed', () => {
    const runs = Array.from({ length: 6 }, (_, i) => simulateRun(`s${i}`));
    for (const r of runs) {
      expect(r.phase).toBe('DONE');
      expect(r.wins === 12 || r.losses === 3).toBe(true);
    }
    expect(winDistribution(runs).reduce((a, b) => a + b)).toBe(6);
    expect(simulateRun('s0')).toEqual(runs[0]);
  }, 30000);
});
