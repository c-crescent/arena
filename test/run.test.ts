import { describe, expect, it } from 'vitest';
import { chooseClass, HUMAN, newRun, nextMatch, opponentSkill, pickCard, recordResult, upgradeMatch, upgradeRun, type RunState } from '../src/draft/run';
import { simulateRun, winDistribution } from '../src/sim/run';
import { PLAYABLE_CLASSES } from '../src/engine/data';
import { cardDef } from '../src/engine/data';
import { newGame } from '../src/engine/game';
import type { PoolId } from '../src/draft/cardPool';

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
  it('ends at 12 wins', () => {
    const run = play(drafted(), Array(11).fill(HUMAN));
    expect(run.phase).toBe('PLAY');
    const done = recordResult(run, HUMAN);
    expect(done.phase).toBe('DONE');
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

  it('scales opponents from poor drafts at 0-2 to good ones at 11-0', () => {
    expect(opponentSkill(0, 2)).toBe(-0.35);
    expect(opponentSkill(0, 0)).toBeLessThan(0);
    expect(opponentSkill(11, 0)).toBeCloseTo(0.9);
    expect(opponentSkill(3, 1)).toBe(opponentSkill(2, 0));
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

describe('card pools', () => {
  it('starts a Classic run by default and keeps the pool through the draft and matches', () => {
    let run = chooseClass(newRun('pool'), newRun('pool').classOffer[0]);
    expect(run.pool).toBe('CLASSIC');
    while (run.phase === 'DRAFT') run = pickCard(run, 0);
    for (const id of [...run.deck, ...nextMatch(run).decks[1]]) expect(cardDef(id).set).toBe('VANILLA');
  });

  it('drafts Naxxramas and Goblins vs Gnomes cards in the second format, and the match knows its pool', () => {
    const sets = new Set<string>();
    for (let i = 0; i < 20; i++) {
      let run = newRun(`gvg${i}`, 'GVG');
      run = chooseClass(run, run.classOffer[0]);
      while (run.phase === 'DRAFT') run = pickCard(run, 0);
      const match = nextMatch(run);
      expect(match.pool).toBe('GVG');
      for (const id of [...run.deck, ...match.decks[1]]) sets.add(cardDef(id).set!);
    }
    expect([...sets].sort()).toEqual(['GVG', 'NAXX', 'VANILLA']);
  });

  it('treats runs saved before pools as Classic runs', () => {
    const { pool: _, ...old } = newRun('old');
    expect(upgradeRun(old as RunState)!.pool).toBe('CLASSIC');
    expect(upgradeRun(null)).toBeNull();
  });

  it('moves a run and a match saved in a retired format to the next one up', () => {
    for (const [old, now] of [['NAXX', 'GVG'], ['BRM', 'TGT'], ['LOE', 'OG'], ['GVG', 'GVG']] as [PoolId, PoolId][]) {
      const run = { ...newRun('old'), pool: old };
      expect(upgradeRun(run)!.pool).toBe(now);
      const match = newGame({ seed: 'old', classes: ['MAGE', 'MAGE'], decks: [Array(30).fill('VAN_CS2_182'), Array(30).fill('VAN_CS2_182')], pool: old });
      expect(upgradeMatch(match)).toEqual({ ...match, pool: now });
    }
    expect(upgradeMatch(null)).toBeNull();
  });
});
