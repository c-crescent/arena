import { describe, expect, it } from 'vitest';
import { defaultPolicy } from '../src/ai/planner';
import { CTHUN_RENOLOCK } from '../src/ai/decks/cthun-renolock';
import { CONTROL } from '../src/ai/evaluate';
import { apply } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const DOOMSAYER = 'VAN_NEW1_021', CTHUN = 'OG_280', VEKLOR = 'OG_131', RENO = 'LOE_011', YETI = 'VAN_CS2_182', CROC = 'VAN_CS2_120';

function table(mana: number, hand: string[], deckId: string | null = 'cthun-renolock'): GameState {
  const s = startGame('plans', ['WARLOCK', 'PRIEST']);
  s.openLists = true;
  s.deckIds = [deckId, null];
  clearHand(s, 0);
  for (const id of hand) giveCard(s, 0, id);
  Object.assign(s.players[0], { mana, maxMana: mana });
  return s;
}

function turn(s: GameState): string[] {
  const rng = { rngState: 1 };
  const did: string[] = [];
  for (let after = s; after.phase === 'PLAY' && did.length < 30;) {
    const action = defaultPolicy(after, rng);
    if (action.type === 'END_TURN') break;
    did.push(action.type === 'PLAY' ? after.players[0].hand.find((h) => h.iid === action.iid)!.cardId : action.type);
    after = apply(after, action).state;
  }
  return did;
}

// What playing the first card in hand loses by coming now.
const loss = (s: GameState) => CTHUN_RENOLOCK.misplay!(s, 0, { type: 'PLAY', player: 0, iid: s.players[0].hand[0].iid }, CONTROL);

describe("the C'Thun Renolock plan", () => {
  it('keeps Doomsayer off a board it is winning, which any other deck does not', () => {
    const play = (deckId?: null) => {
      const s = table(2, [DOOMSAYER], deckId);
      for (const id of [YETI, YETI]) putMinion(s, 0, id);
      return turn(s);
    };
    expect(play()).not.toContain(DOOMSAYER);
    expect(play(null)).toContain(DOOMSAYER);
  });

  it('counts Doomsayer as in its moment against a board of small minions', () => {
    const s = table(2, [DOOMSAYER]);
    expect(loss(s)).toBe(4);
    for (const id of [CROC, CROC]) putMinion(s, 1, id);
    expect(loss(s)).toBe(0);
  });

  it('plays nothing beside a waiting Doomsayer that would die with it', () => {
    const s = table(4, [YETI]);
    expect(loss(s)).toBeUndefined();
    putMinion(s, 0, DOOMSAYER);
    expect(loss(s)).toBe(5);
  });

  it("holds Twin Emperor Vek'lor until C'Thun has 10 Attack, and C'Thun until 12", () => {
    const veklor = table(7, [VEKLOR]);
    expect(loss(veklor)).toBe(6);
    veklor.players[0].cthun = { attack: 4, health: 4 };
    expect(loss(veklor)).toBe(0);
    const cthun = table(10, [CTHUN]);
    expect(loss(cthun)).toBe(6);
    cthun.players[0].cthun = { attack: 6, health: 6 };
    expect(loss(cthun)).toBe(0);
  });

  it('holds Reno Jackson until there is enough to heal', () => {
    const s = table(6, [RENO]);
    expect(loss(s)).toBeCloseTo(9.8);
    s.players[0].hp = 16;
    expect(loss(s)).toBe(0);
  });
});
