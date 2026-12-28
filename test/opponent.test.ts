import { describe, expect, it } from 'vitest';
import { chooseMulligan } from '../src/ai/mulligan';
import { imagine } from '../src/ai/imagine';
import { threatsOf } from '../src/ai/evaluate';
import { createPolicy } from '../src/ai/planner';
import { isPlayable } from '../src/decks/deck';
import { OPPONENTS } from '../src/decks/opponents';
import { apply, newGame } from '../src/engine/game';
import { cardDef } from '../src/engine/data';
import type { CardInstance, GameState } from '../src/engine/types';
import { SPARRING } from '../src/sim/sparring';
import { clearHand, giveCard, startGame } from './helpers';

const [SHAMAN] = OPPONENTS;
const deckOf = (id: string) => SPARRING.find((o) => o.id === id)!;
const COIN = 'VAN_GAME_002';
const GOLEM = 'AT_052', TUSKARR = 'AT_046', FERAL = 'VAN_EX1_248', STORM = 'VAN_EX1_259', SHREDDER = 'GVG_096', FIRE = 'VAN_CS2_042';

// The human holds seat 0 and the Shaman moves.
function open(foe = deckOf('hunter'), seed = 'open'): GameState {
  let s = newGame({ seed, pool: 'TGT', openLists: true, firstPlayer: 1, classes: [foe.heroClass, 'SHAMAN'], decks: [[...foe.cards], [...SHAMAN.cards]] });
  for (const player of [0, 1] as const) s = apply(s, { type: 'MULLIGAN', player, replace: [] }).state;
  return s;
}
const ids = (cards: CardInstance[]) => cards.map((c) => c.cardId).sort();

describe('opponent decks', () => {
  it('are legal, and so are the ones used only for testing', () => {
    for (const { heroClass, cards } of [...OPPONENTS, ...SPARRING]) expect(isPlayable({ heroClass, cards: [...cards] })).toBe(true);
  });
});

describe('open lists', () => {
  it('imagine only cards the list has left', () => {
    const s = open();
    const foe = s.players[0];
    const gone = foe.deck.pop()!; // seen to leave
    const left = ids([...foe.hand.filter((c) => c.cardId !== COIN), ...foe.deck]);
    expect(left).toHaveLength(29);
    for (let i = 0; i < 10; i++) {
      const world = imagine(s, { rngState: i }, true).players[0];
      expect(ids([...world.hand.filter((c) => c.cardId !== COIN), ...world.deck])).toEqual(left);
      expect([world.hand.length, world.deck.length]).toEqual([foe.hand.length, foe.deck.length]);
    }
    expect(left).not.toEqual(ids([...foe.deck, gone]));
  });

  it('never tell which cards are in hand, or their order', () => {
    const s = open();
    const other = structuredClone(s);
    const foe = other.players[0];
    // Every hidden card changes place: the hand takes the bottom of the deck, and the rest is turned over.
    const at = foe.hand.findIndex((c) => c.cardId !== COIN);
    [foe.hand[at], foe.deck[foe.deck.length - 1]] = [foe.deck[foe.deck.length - 1], foe.hand[at]];
    foe.deck.reverse();
    for (let i = 0; i < 5; i++) {
      expect(imagine(other, { rngState: i }, true).players[0]).toEqual(imagine(s, { rngState: i }, true).players[0]);
    }
    const bot = createPolicy({ 'known-cards': true, 'known-threats': true });
    expect(bot(other, { rngState: 3 })).toEqual(bot(s, { rngState: 3 }));
  });

  it('do not tell which secret is set', () => {
    const [one, two] = ['VAN_EX1_611', 'VAN_EX1_610'].map((set, _, both) => {
      const s = open();
      const foe = s.players[0];
      const hidden = both.find((id) => id !== set)!;
      const cards = [...foe.hand, ...foe.deck].filter((c) => c.cardId !== COIN);
      for (const id of both) {
        const card = cards.find((c) => c.cardId === id)!;
        foe.hand = foe.hand.filter((c) => c !== card);
        foe.deck = foe.deck.filter((c) => c !== card);
      }
      foe.secrets = [set];
      foe.ruledOut = [[]];
      foe.hand = [{ iid: 1, cardId: hidden, costMod: 0 }];
      return s;
    });
    const guesses = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const world = imagine(one, { rngState: i }, true).players[0];
      expect(world).toEqual(imagine(two, { rngState: i }, true).players[0]);
      guesses.add(world.secrets[0]);
    }
    expect([...guesses].sort()).toEqual(['VAN_EX1_610', 'VAN_EX1_611']);
  });

  it('remember a card seen going back to the hand, and only guess at one made during the match', () => {
    const s = open();
    s.players[0].hand = [];
    giveCard(s, 0, 'VAN_CS2_182');
    giveCard(s, 0, 'VAN_CS2_182');
    s.players[0].hand[0].shown = true;
    const made = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const { hand } = imagine(s, { rngState: i }, true).players[0];
      expect(hand[0].cardId).toBe('VAN_CS2_182');
      made.add(hand[1].cardId);
    }
    expect(made.size).toBeGreaterThan(3);
  });

  it('fear only the area damage and burst the list has left', () => {
    const threats = (id: string) => threatsOf(imagine(open(deckOf(id)), { rngState: 1 }, true).players[0]);
    expect(threats('hunter').sweeps).toEqual([]);
    expect(threats('mech').sweeps).toEqual([]);
    expect(threats('paladin').sweeps.length).toBeGreaterThan(0);
    expect(Math.max(...threats('hunter').burst.map(([, n]) => n))).toBe(3);
  });

  it('are used only when the match has them', () => {
    const s = startGame('closed', ['HUNTER', 'SHAMAN']);
    expect(imagine(s, { rngState: 1 }, true)).toEqual(imagine(s, { rngState: 1 }));
  });
});

describe('opening hands', () => {
  const kept = (cards: string[], foe?: string) => {
    const s = foe ? open(deckOf(foe)) : startGame('hand', ['SHAMAN', 'PRIEST']);
    const seat = foe ? 1 : 0;
    clearHand(s, seat);
    for (const c of cards) giveCard(s, seat, c);
    const out = chooseMulligan(s, seat);
    return cards.filter((_, i) => !out.includes(i));
  };

  it('keep Feral Spirit behind a turn 2 play, in Arena as well', () => {
    for (const foe of [undefined, 'hunter']) {
      expect(kept([GOLEM, FERAL, FIRE], foe)).toEqual([GOLEM, FERAL]);
      expect(kept([FERAL, FIRE, SHREDDER], foe)).toEqual([]);
      expect(kept([GOLEM, FERAL, TUSKARR], foe)).toEqual([GOLEM, TUSKARR]);
      expect(kept([GOLEM, FERAL, FERAL], foe)).toEqual([GOLEM, FERAL]);
    }
  });

  it('count a summoning spell without Overload as a minion of its cost', () => {
    const companion = 'VAN_NEW1_031';
    expect(kept([companion, FIRE])).toEqual([companion]);
    expect(kept(['VAN_CS2_120', companion, 'VAN_CS2_182'])).toEqual(['VAN_CS2_120', companion, 'VAN_CS2_182']);
  });

  it('keep Lightning Storm for a list full of small minions, whatever the class', () => {
    expect(kept([STORM], 'zoo')).toEqual([STORM]);
    expect(kept([STORM], 'warrior')).toEqual([]);
    expect(deckOf('paladin').cards.filter((id) => cardDef(id).type === 'MINION').length).toBeGreaterThan(10);
  });
});
