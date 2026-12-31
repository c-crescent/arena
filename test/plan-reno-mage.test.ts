import { describe, expect, it } from 'vitest';
import { defaultPolicy } from '../src/ai/planner';
import { CONTROL } from '../src/ai/evaluate';
import { chooseMulligan } from '../src/ai/mulligan';
import { RENO_MAGE } from '../src/ai/decks/reno-mage';
import { apply } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const DOOMSAYER = 'VAN_NEW1_021', FROST_NOVA = 'VAN_CS2_026', RENO = 'LOE_011', FLAME = 'OG_086', ANTONIDAS = 'VAN_EX1_559', YETI = 'VAN_CS2_182', CROC = 'VAN_CS2_120';

function table(mana: number, hand: string[], deckId: string | null = 'reno-mage'): GameState {
  const s = startGame('plans', ['MAGE', 'PRIEST']);
  s.openLists = true;
  s.deckIds = [deckId, null];
  clearHand(s, 0);
  for (const id of hand) giveCard(s, 0, id);
  Object.assign(s.players[0], { mana, maxMana: mana });
  return s;
}

const loss = (s: GameState, id: string) =>
  RENO_MAGE.misplay!(s, 0, { type: 'PLAY', player: 0, iid: s.players[0].hand.find((h) => h.cardId === id)!.iid }, CONTROL);

describe('the Reno Mage plan', () => {
  it('freezes the enemy board and clears it with Doomsayer', () => {
    let s = table(5, [FROST_NOVA, DOOMSAYER, CROC]);
    for (let i = 0; i < 3; i++) putMinion(s, 1, YETI);
    const rng = { rngState: 1 };
    const did: string[] = [];
    while (s.phase === 'PLAY' && did.length < 10) {
      const action = defaultPolicy(s, rng);
      if (action.type !== 'PLAY') break;
      did.push(s.players[0].hand.find((h) => h.iid === action.iid)!.cardId);
      s = apply(s, action).state;
    }
    expect(did.sort()).toEqual([FROST_NOVA, DOOMSAYER].sort());
  });

  it('holds Doomsayer when the enemy can kill him', () => {
    const s = table(2, [DOOMSAYER]);
    expect(loss(s, DOOMSAYER)).toBe(0);
    for (let i = 0; i < 2; i++) putMinion(s, 1, YETI);
    expect(loss(s, DOOMSAYER)).toBeGreaterThan(0);
  });

  it('keeps Reno Jackson for the opening hand, and then for a real heal', () => {
    const s = table(6, [RENO]);
    expect(loss(s, RENO)).toBeGreaterThan(0);
    s.players[0].hp = 10;
    expect(loss(s, RENO)).toBe(0);
    expect(chooseMulligan(table(1, [RENO]), 0)).toEqual([]);
    expect(chooseMulligan(table(1, [RENO], null), 0)).toEqual([0]);
  });

  it('casts Forbidden Flame without Mana only for a Fireball', () => {
    const s = table(0, [FLAME]);
    expect(loss(s, FLAME)).toBeGreaterThan(0);
    putMinion(s, 0, ANTONIDAS);
    expect(loss(s, FLAME)).toBe(0);
  });
});
