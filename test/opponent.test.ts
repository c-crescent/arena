import { describe, expect, it } from 'vitest';
import { chooseMulligan } from '../src/ai/mulligan';
import { defaultPolicy } from '../src/ai/planner';
import { isPlayable } from '../src/decks/deck';
import { OPPONENTS, UPCOMING } from '../src/decks/opponents';
import { apply, newGame } from '../src/engine/game';
import { cardDef } from '../src/engine/data';
import type { GameState } from '../src/engine/types';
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

describe('opponent decks', () => {
  it('are legal, and so are the ones still to come and the ones used only for testing', () => {
    for (const { heroClass, cards } of [...OPPONENTS, ...UPCOMING, ...SPARRING]) expect(isPlayable({ heroClass, cards: [...cards] })).toBe(true);
  });
});

describe('open lists', () => {
  it('never tell the opponent which cards are in hand, or their order', () => {
    const s = open();
    const other = structuredClone(s);
    const foe = other.players[0];
    // Every hidden card changes place: the hand takes the bottom of the deck, and the rest is turned over.
    const at = foe.hand.findIndex((c) => c.cardId !== COIN);
    [foe.hand[at], foe.deck[foe.deck.length - 1]] = [foe.deck[foe.deck.length - 1], foe.hand[at]];
    foe.deck.reverse();
    expect(defaultPolicy(other, { rngState: 3 })).toEqual(defaultPolicy(s, { rngState: 3 }));
    expect(chooseMulligan(other, 1)).toEqual(chooseMulligan(s, 1));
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
