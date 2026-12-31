import { describe, expect, it } from 'vitest';
import { minionValue } from '../src/ai/evaluate';
import { giveDeathrattle, transform, triggerDeathrattles } from '../src/engine/effects/primitives';
import { hasDeathrattle } from '../src/engine/keywords';
import type { GameState, Minion } from '../src/engine/types';
import { at, get, handIds, hit, ids, play, putMinion, ready, stats, targetsOf, WISP, YETI } from './cardkit';

const HAT = 'LOE_105', RAPTOR = 'LOE_019', BRANN = 'LOE_077', CREEPER = 'FP1_002', SPIDER = 'FP1_002t';
const game = (): GameState => { const s = ready('ROGUE'); s.pool = 'LOE'; return s; };
const kill = (s: GameState, m: Minion | undefined) => hit(s, m!.iid, 99);

describe('Deathrattles given to other minions', () => {
  it('Explorer\'s Hat gives +1/+1 and comes back when the minion dies, once for each', () => {
    const s = game();
    const wisp = putMinion(s, 0, WISP);
    const end = play(play(s, HAT, at(wisp)), HAT, at(wisp));
    expect([stats(get(end, wisp)), hasDeathrattle(get(end, wisp)!), hasDeathrattle(wisp)]).toEqual([[3, 3], true, false]);
    kill(end, wisp);
    expect([ids(end, 0), handIds(end, 0)]).toEqual([[], [HAT, HAT]]);
  });

  it('go to the owner of the minion, after its own, and twice with Baron Rivendare', () => {
    const s = game();
    putMinion(s, 1, 'FP1_031');
    const creeper = putMinion(s, 1, CREEPER);
    const end = play(s, HAT, at(creeper));
    kill(end, creeper);
    expect([ids(end, 1), handIds(end, 0), handIds(end, 1)]).toEqual([['FP1_031', SPIDER, SPIDER, SPIDER, SPIDER], [], [HAT, HAT]]);
  });

  it('are lost to Silence, transformation and a trip to the hand', () => {
    for (const undo of ['VAN_EX1_332', 'VAN_CS2_022']) {
      const s = game();
      const yeti = putMinion(s, 0, YETI);
      giveDeathrattle(yeti, HAT);
      const end = play(s, undo, at(yeti));
      expect(hasDeathrattle(get(end, yeti)!)).toBe(false);
      kill(end, yeti);
      expect(handIds(end, 0)).toEqual([]);
    }
    const s = game();
    const yeti = putMinion(s, 0, YETI);
    giveDeathrattle(yeti, HAT);
    transform(s, yeti, WISP);
    expect(yeti.deathrattles).toBeUndefined();
    giveDeathrattle(yeti, HAT);
    expect(handIds(play(s, 'VAN_EX1_144', at(yeti)), 0)).toEqual([WISP]);
  });

  it('come along when the minion is copied, without being shared', () => {
    const s = game();
    const wisp = putMinion(s, 0, WISP);
    giveDeathrattle(wisp, HAT);
    const end = play(s, 'VAN_EX1_564', at(wisp)); // Faceless Manipulator
    const [first, copy] = end.players[0].board;
    giveDeathrattle(copy, CREEPER);
    expect([first.deathrattles, copy.deathrattles, wisp.deathrattles]).toEqual([[HAT], [HAT, CREEPER], [HAT]]);
  });

  it('Unearthed Raptor copies a minion\'s own Deathrattle and the ones it was given', () => {
    const s = game();
    const creeper = putMinion(s, 0, CREEPER);
    giveDeathrattle(creeper, HAT);
    creeper.soulOfForest = 1;
    creeper.ancestralSpirit = 1;
    const end = play(s, RAPTOR, at(creeper));
    const raptor = end.players[0].board[1];
    kill(end, raptor);
    expect([ids(end, 0).sort(), handIds(end, 0)]).toEqual([[CREEPER, SPIDER, SPIDER, RAPTOR, 'VAN_EX1_tk9'].sort(), [HAT]]);
  });

  it('Unearthed Raptor is aimed at a Deathrattle only, copies twice with Brann, and never more than 16 at once', () => {
    const copied = (set: (m: Minion, s: GameState) => void) => {
      const s = game();
      const creeper = putMinion(s, 0, CREEPER);
      set(creeper, s);
      return play(s, RAPTOR, at(creeper)).players[0].board.at(-1)!.deathrattles?.length ?? 0;
    };
    expect(copied(() => {})).toBe(1);
    const s = game();
    const creeper = putMinion(s, 0, CREEPER);
    putMinion(s, 0, CREEPER).silenced = true;
    putMinion(s, 0, YETI);
    putMinion(s, 1, CREEPER);
    expect(targetsOf(s, RAPTOR)).toEqual([at(creeper)]);
    expect(copied((_, s) => { putMinion(s, 0, BRANN); })).toBe(2);
    expect(copied((m) => { for (let i = 0; i < 20; i++) giveDeathrattle(m, HAT); })).toBe(16);
    expect(play(game(), RAPTOR).players[0].board).toHaveLength(1);
  });

  it('can be set off while the minion lives, beside it', () => {
    const s = game();
    const creeper = putMinion(s, 0, CREEPER);
    putMinion(s, 0, YETI);
    creeper.soulOfForest = 1;
    triggerDeathrattles(s, creeper);
    expect(ids(s, 0)).toEqual([CREEPER, 'VAN_EX1_tk9', YETI, SPIDER, SPIDER]);
    creeper.silenced = true;
    triggerDeathrattles(s, creeper);
    expect(s.players[0].board).toHaveLength(5);
  });

  it('count for the opponent when it values the minion', () => {
    const s = game();
    const yeti = putMinion(s, 0, YETI);
    const before = minionValue(yeti);
    giveDeathrattle(yeti, CREEPER);
    expect(minionValue(yeti)).toBe(before + 4);
  });
});
