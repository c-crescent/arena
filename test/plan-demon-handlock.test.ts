import { describe, expect, it } from 'vitest';
import { defaultPolicy } from '../src/ai/planner';
import { apply } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { DEMON_HANDLOCK } from '../src/ai/decks/demon-handlock';
import { CONTROL } from '../src/ai/evaluate';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const SUNFURY = 'VAN_EX1_058', ARGUS = 'VAN_EX1_093', WATCHER = 'VAN_EX1_045', BOOM = 'GVG_110', HEALBOT = 'GVG_069', CROC = 'VAN_CS2_120', GIANT = 'VAN_EX1_105';

function table(mana: number, hand: string[], deckId: string | null = 'demon-handlock'): GameState {
  const s = startGame('plans', ['WARLOCK', 'PRIEST']);
  s.openLists = true;
  s.deckIds = [deckId, null];
  clearHand(s, 0);
  for (const id of hand) giveCard(s, 0, id);
  Object.assign(s.players[0], { mana, maxMana: mana });
  return s;
}

// The cards played this turn, with POWER for the hero power.
function turn(s: GameState): { did: string[]; after: GameState } {
  const rng = { rngState: 1 };
  const did: string[] = [];
  let after = s;
  while (after.phase === 'PLAY' && did.length < 30) {
    const action = defaultPolicy(after, rng);
    if (action.type === 'END_TURN') break;
    did.push(action.type === 'PLAY' ? after.players[0].hand.find((h) => h.iid === action.iid)!.cardId : action.type);
    after = apply(after, action).state;
  }
  return { did, after };
}

describe('the Demon Handlock plan', () => {
  it('taps rather than play Sunfury Protector on an empty board, which any other deck does', () => {
    expect(turn(table(2, [SUNFURY, BOOM, HEALBOT])).did).toEqual(['POWER']);
    expect(turn(table(2, [SUNFURY, BOOM, HEALBOT], null)).did).toEqual([SUNFURY]);
  });

  it('puts Defender of Argus between two minions', () => {
    const s = table(4, [ARGUS]);
    for (const id of [WATCHER, WATCHER]) putMinion(s, 0, id);
    putMinion(s, 1, CROC);
    const { did, after } = turn(s);
    expect(did).toContain(ARGUS);
    expect(after.players[0].board.map((m) => m.cardId)).toEqual([WATCHER, ARGUS, WATCHER]);
    expect(after.players[0].board.filter((m) => m.taunt)).toHaveLength(2);
  });

  it('values a hand that lets it play Mountain Giant next turn', () => {
    const worth = (mana: number, others: number, giant = GIANT) => DEMON_HANDLOCK.worth!(table(mana, [giant, ...Array<string>(others).fill(BOOM)]), 0, CONTROL);
    expect(worth(3, 7)).toBe(3); // 12 - 7 - 1 for the next card = 4 mana, on turn 4
    expect(worth(3, 6)).toBe(2);
    expect(worth(3, 2)).toBe(0);
    expect(worth(3, 7, BOOM)).toBe(0);
  });
});
