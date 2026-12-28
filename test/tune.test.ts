import { afterEach, describe, expect, it } from 'vitest';
import { createPolicy } from '../src/ai/planner';
import { parseSwitches } from '../src/ai/switches';
import { apply } from '../src/engine/game';
import { cloneState } from '../src/engine/state';
import { expectedWins, formatReport, summarize } from '../src/sim/report';
import { playPairs } from '../src/sim/tune';
import { clearHand, giveCard, putMinion, setMana, startGame, breathe } from './helpers';

afterEach(breathe);

describe('tune harness', () => {
  it('scores a policy against itself at exactly half in every pair', async () => {
    for (const from of [0, 1, 2]) {
      expect(playPairs({ variant: 'baseline', base: 'baseline', seed: 'self', from, to: from + 1, pool: from ? 'CLASSIC' : 'TGT' }).pairs).toEqual([1]);
      await breathe();
    }
  }, 120_000);

  it('repeats the same results for the same seed', async () => {
    const turns = async (from: number) => {
      await breathe();
      return playPairs({ variant: 'baseline', base: 'baseline', seed: 'again', from, to: from + 1 }).turns;
    };
    for (const from of [0, 1]) expect(await turns(from)).toBe(await turns(from));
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

  it('clears a lethal threat instead of hitting the hero', () => {
    const s = startGame('threat');
    clearHand(s, 0);
    s.players[0].hp = 4;
    const own = putMinion(s, 0, 'VAN_CS2_182');
    const threat = putMinion(s, 1, 'VAN_CS2_182');
    threat.damage = 1;
    expect(createPolicy()(s, { rngState: 1 })).toEqual({ type: 'ATTACK', player: 0, attacker: own.iid, target: { kind: 'minion', iid: threat.iid } });
  });

  it('finds lethal that takes several actions', () => {
    let s = startGame('lethal', ['MAGE', 'WARRIOR']);
    clearHand(s, 0);
    setMana(s, 0, 10);
    giveCard(s, 0, 'VAN_CS2_029');
    putMinion(s, 0, 'VAN_CS2_182');
    s.players[1].hp = 11;
    for (let i = 0; i < 3; i++) s = apply(s, createPolicy()(s, { rngState: i })).state;
    expect(s.winner).toBe(0);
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
