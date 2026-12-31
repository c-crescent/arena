import { describe, expect, it } from 'vitest';
import { CONTROL, stanceOf } from '../src/ai/evaluate';
import { chooseMulligan } from '../src/ai/mulligan';
import { misplay, planned } from '../src/ai/plans';
// After the bot, since the two import each other.
import { NZOTH_PALADIN } from '../src/ai/decks/nzoth-paladin';
import type { GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const DOOMSAYER = 'VAN_NEW1_021', HEALING = 'OG_198', TIRION = 'VAN_EX1_383', YETI = 'VAN_CS2_182', CROC = 'VAN_CS2_120', SUMMONER = 'OG_272';

function table(hand: string[], deckId: string | null = 'nzoth-paladin'): GameState {
  const s = startGame('plans', ['PALADIN', 'PRIEST']);
  s.openLists = true;
  s.deckIds = [deckId, null];
  clearHand(s, 0);
  for (const id of hand) giveCard(s, 0, id);
  Object.assign(s.players[0], { mana: 6, maxMana: 6 });
  return s;
}

const worth = (mine: string[], theirs: string[]) => {
  const s = table([]);
  for (const id of mine) putMinion(s, 0, id);
  for (const id of theirs) putMinion(s, 1, id);
  return NZOTH_PALADIN.worth!(s, 0, CONTROL);
};

describe("the N'Zoth Paladin plan", () => {
  it('counts Doomsayer for the board it clears', () => {
    expect(worth([YETI], [CROC])).toBe(0);
    expect(worth([DOOMSAYER], [CROC, CROC])).toBeGreaterThan(worth([DOOMSAYER], [CROC]));
    // Its own minions die too, unless a Deathrattle leaves something.
    expect(worth([DOOMSAYER, YETI], [CROC])).toBeLessThan(worth([DOOMSAYER], [CROC]));
    expect(worth([DOOMSAYER, SUMMONER], [CROC])).toBeGreaterThan(worth([DOOMSAYER, YETI], [CROC]));
  });

  it('keeps Doomsayer in the opening hand, which any other deck does not', () => {
    expect(chooseMulligan(table([DOOMSAYER, TIRION]), 0)).toEqual([1]);
    expect(chooseMulligan(table([DOOMSAYER, TIRION], null), 0)).toEqual([0, 1]);
  });

  it('saves Forbidden Healing for the hero', () => {
    const s = table([HEALING]);
    const yeti = putMinion(s, 0, YETI);
    yeti.damage = 4;
    s.players[0].hp = 10;
    const stance = planned(s, 0, stanceOf(s, 0));
    const iid = s.players[0].hand[0].iid;
    const on = (target: { kind: 'hero'; player: 0 } | { kind: 'minion'; iid: number }) => misplay(s, 0, { type: 'PLAY', player: 0, iid, target }, stance);
    expect(on({ kind: 'minion', iid: yeti.iid })).toBeGreaterThan(on({ kind: 'hero', player: 0 }));
  });
});
