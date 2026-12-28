import { afterEach, describe, expect, it } from 'vitest';
import { createPolicy } from '../src/ai/planner';
import { parseSwitches } from '../src/ai/switches';
import { apply } from '../src/engine/game';
import { cloneState } from '../src/engine/state';
import { expectedWins, formatReport, summarize } from '../src/sim/report';
import { playPairs } from '../src/sim/tune';
import { clearHand, putMinion, startGame, breathe } from './helpers';

afterEach(breathe);

describe('tune harness', () => {
  it('scores a policy against itself at exactly half in every pair', async () => {
    for (const from of [0, 1, 2]) {
      expect(playPairs({ variant: 'baseline', base: 'baseline', seed: 'self', from, to: from + 1, pool: from ? 'CLASSIC' : 'TGT' }).pairs).toEqual([1]);
      await breathe();
    }
  }, 120_000);

  it('calls a result only when the interval excludes half', () => {
    expect(summarize([...Array(60).fill(2), ...Array(40).fill(1)]).verdict).toBe('better');
    expect(summarize([...Array(60).fill(0), ...Array(40).fill(1)]).verdict).toBe('worse');
    expect(summarize([2, 0, 1, 1]).verdict).toBe('unclear');
  });

  it('converts a win rate to average arena wins', () => {
    expect(expectedWins(0)).toBe(0);
    expect(expectedWins(1)).toBe(12);
    expect(expectedWins(0.5)).toBeCloseTo(3, 1);
  });

  it('reports one row per variant', () => {
    const row = { variant: 'x', base: 'baseline', pairs: [1, 1], turns: 80, msPerGame: 5 };
    expect(formatReport([row, row]).split('\n')).toHaveLength(3);
  });

  it('rejects an unknown switch', () => {
    expect(() => parseSwitches('nonsense')).toThrow('unknown switch');
  });
});

describe('policy', () => {
  it('does not change the state it is given', () => {
    const s = startGame('pure');
    clearHand(s, 0);
    putMinion(s, 0, 'VAN_CS2_182');
    const copy = structuredClone(s);
    apply(s, createPolicy()(s, { rngState: 3 }));
    expect(s).toEqual(copy);
  });
});

describe('cloneState', () => {
  it('shares nothing but log entries with the original', () => {
    const s = startGame('clone');
    putMinion(s, 0, 'VAN_CS2_182').wisdom.push(0);
    s.players[1].weapon = { cardId: 'VAN_CS2_106', attack: 3, durability: 2 };
    s.players[1].secrets = ['VAN_EX1_289'];
    const copy = cloneState(s);
    expect(copy).toEqual(s);
    const objects = (v: unknown): object[] => (v && typeof v === 'object' ? [v, ...Object.values(v).flatMap(objects)] : []);
    const originals = new Set(objects({ ...s, log: [] }));
    expect(objects({ ...copy, log: [] }).filter((o) => originals.has(o))).toEqual([]);
  });
});
