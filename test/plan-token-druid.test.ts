import { describe, expect, it } from 'vitest';
import { chooseMulligan } from '../src/ai/mulligan';
import { createPolicy } from '../src/ai/planner';
import { stanceOf } from '../src/ai/evaluate';
import { misplay, planned } from '../src/ai/plans';
import { apply } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const ROOTS = 'AT_037', FORCE = 'VAN_EX1_571', ROAR = 'VAN_CS2_011', CENARIUS = 'VAN_EX1_573', CROC = 'VAN_CS2_120', OGRE = 'VAN_CS2_200', WISP = 'VAN_CS2_231';

function table(hand: string[], mana = 6, id: string | null = 'token-druid'): GameState {
  const s = startGame('token', ['DRUID', 'PRIEST']);
  s.openLists = true;
  s.deckIds = [id, null];
  clearHand(s, 0);
  for (const card of hand) giveCard(s, 0, card);
  setMana(s, 0, mana);
  return s;
}
const cost = (s: GameState, cardId: string) =>
  misplay(s, 0, { type: 'PLAY', player: 0, iid: s.players[0].hand.find((h) => h.cardId === cardId)!.iid }, planned(s, 0, stanceOf(s, 0)));

describe('the Token Druid plan', () => {
  it('keeps Living Roots in the opening hand, and no other Druid deck does', () => {
    expect(chooseMulligan(table([ROOTS, CENARIUS]), 0)).toEqual([1]);
    expect(chooseMulligan(table([ROOTS, CENARIUS], 1, 'dragon-druid'), 0)).toEqual([0, 1]);
  });

  it('saves Force of Nature and Savage Roar far more while it holds both', () => {
    const both = table([FORCE, ROAR]);
    expect(cost(both, FORCE)).toBeGreaterThan(3 * cost(table([FORCE]), FORCE));
    expect(cost(both, ROAR)).toBeGreaterThan(2 * cost(table([ROAR]), ROAR));
    expect(cost(table([FORCE], 6, 'dragon-druid'), FORCE)).toBe(25);
  });

  it('saves neither when the board is being lost', () => {
    const s = table([FORCE, ROAR]);
    for (const id of [OGRE, OGRE, CROC]) putMinion(s, 1, id);
    s.players[0].hp = 14;
    expect([cost(s, FORCE), cost(s, ROAR)]).toEqual([0, 0]);
  });

  it('counts its own small minions, up to five', () => {
    const { deck } = planned(table([]), 0, stanceOf(table([]), 0));
    const worth = (n: number) => {
      const s = table([]);
      for (let i = 0; i < n; i++) putMinion(s, 0, WISP);
      return deck!.worth!(s, 0, stanceOf(s, 0));
    };
    expect(worth(0)).toBe(0);
    expect(worth(5)).toBeCloseTo(5 * worth(1));
    expect(worth(7)).toBe(worth(5));
  });

  it('still kills with both together', () => {
    let s = table([FORCE, ROAR], 9);
    s.players[1].hp = 14;
    const bot = createPolicy();
    const rng = { rngState: 1 };
    for (let i = 0; i < 12 && s.phase === 'PLAY'; i++) {
      const action = bot(s, rng);
      if (action.type === 'END_TURN') break;
      s = apply(s, action).state;
    }
    expect(s.winner).toBe(0);
  });
});
