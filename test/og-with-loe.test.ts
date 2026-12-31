import { describe, expect, it } from 'vitest';
import type { CardClass, GameState } from '../src/engine/types';
import { at, costIn, end, get, giveCard, play, putMinion, ready, stats, YETI } from './cardkit';
import { apply, effectiveCost } from '../src/engine/game';

const game = (cls: CardClass): GameState => { const s = ready(cls); s.pool = 'OG'; return s; };
const WITCH = 'LOE_038', DJINNI = 'LOE_053', BRANN = 'LOE_077', THING = 'OG_028', PIRATE = 'OG_322';

describe('Whispers of the Old Gods beside The League of Explorers', () => {
  it('Naga Sea Witch sets a cost, and only what comes later changes it', () => {
    const s = game('SHAMAN');
    s.players[0].totemsSummoned = 2;
    expect(costIn(s, 0, THING)).toBe(4);
    const held = giveCard(s, 0, THING);
    putMinion(s, 0, PIRATE);
    expect(costIn(s, 0, 'OG_031')).toBe(3);
    putMinion(s, 0, WITCH);
    const cost = (iid: number) => effectiveCost(s, 0, s.players[0].hand.find((h) => h.iid === iid)!);
    expect(cost(held)).toBe(5);
    expect(costIn(s, 0, 'OG_031')).toBe(5);
    putMinion(s, 0, PIRATE);
    expect(costIn(s, 0, 'OG_031')).toBe(3);
  });

  it('a Shadowcaster copy costs 1 beside an older Naga Sea Witch, and 5 beside a newer one', () => {
    let s = game('ROGUE');
    putMinion(s, 0, WITCH);
    const yeti = putMinion(s, 0, YETI);
    s = play(s, 'OG_291', at(yeti));
    const copy = () => effectiveCost(s, 0, s.players[0].hand[0]);
    expect(copy()).toBe(1);
    s.players[0].board = s.players[0].board.filter((m) => m.cardId !== WITCH);
    expect(copy()).toBe(1);
    s = play(s, WITCH);
    expect(copy()).toBe(5);
  });

  it('Djinni of Zephyrs repeats an Old Gods buff on itself', () => {
    let s = game('PRIEST');
    const djinni = putMinion(s, 0, DJINNI);
    const yeti = putMinion(s, 0, YETI);
    const before = stats(djinni)!;
    s = play(s, 'OG_094', at(yeti));
    expect(stats(get(s, yeti))).toEqual([6, 11]);
    expect(stats(get(s, djinni))).toEqual([before[0] + 2, before[1] + 6]);
  });

  it('Brann Bronzebeard feeds C\'Thun twice', () => {
    let s = game('MAGE');
    putMinion(s, 0, BRANN);
    s = play(s, 'OG_281');
    expect(s.players[0].cthun).toMatchObject({ attack: 4, health: 4 });
  });

  it('Tunnel Trogg counts the Overload of an Old Gods minion', () => {
    let s = game('SHAMAN');
    const trogg = putMinion(s, 0, 'LOE_018');
    s = play(s, 'OG_024');
    expect(stats(get(s, trogg))![0]).toBe(3);
    s = end(s);
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    expect(s.players[0].overloadLocked).toBe(2);
  });
});
