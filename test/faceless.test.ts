import { describe, expect, it } from 'vitest';
import { DEATHRATTLES } from '../src/ai/knowledge';
import { createPolicy } from '../src/ai/planner';
import cards from '../data/cards.json';
import { POOLS } from '../src/draft/cardPool';
import { apply } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const FACELESS = 'VAN_EX1_564';

// What the bot copies with Faceless Manipulator in its turn, or null when it keeps the card.
function copies(theirs: string[], setup: (s: GameState) => void = () => {}): string | null {
  let s = startGame('faceless', ['MAGE', 'WARRIOR']);
  clearHand(s, 0);
  setMana(s, 0, 5);
  for (const id of theirs) putMinion(s, 1, id);
  const iid = giveCard(s, 0, FACELESS);
  setup(s);
  const bot = createPolicy(), rng = { rngState: 1 };
  while (s.phase === 'PLAY' && s.active === 0) {
    const a = bot(s, rng);
    if (a.type === 'PLAY' && a.iid === iid) {
      const target = a.target?.kind === 'minion' ? a.target.iid : null;
      return s.players[1].board.find((m) => m.iid === target)?.cardId ?? 'something else';
    }
    s = apply(s, a).state;
  }
  return null;
}

describe('the bot and Faceless Manipulator', () => {
  it('waits for at least 8 points of stats', () => {
    expect(copies(['VAN_EX1_008'])).toBeNull();
    expect(copies(['VAN_EX1_008', 'VAN_CS2_182'])).toBe('VAN_CS2_182');
  }, 60_000);

  it('passes over a minion too hurt to be worth copying', () => {
    const hurt = (damage: number) => copies(['VAN_CS2_200'], (s) => { s.players[1].board[0].damage = damage; s.players[0].heroPowerUsed = true; });
    expect(hurt(6)).toBeNull();
    expect(hurt(2)).toBe('VAN_CS2_200');
  }, 60_000);

  it('counts Divine Shield and what a Deathrattle leaves behind', () => {
    expect(copies(['VAN_EX1_020'])).toBeNull(); // Scarlet Crusader: a 3/1 with Divine Shield
    expect(copies(['VAN_EX1_556'])).toBe('VAN_EX1_556'); // Harvest Golem: a 2/3 that leaves a 2/1
    expect(copies(['FP1_007'])).toBe('FP1_007'); // Nerubian Egg: a 0/2 that leaves a 4/4
  }, 60_000);

  it('copies a cheap Taunt when that is what keeps it alive', () => {
    expect(copies(['VAN_CS2_125'], (s) => { s.players[0].hp = 3; s.players[0].heroPowerUsed = true; })).toBe('VAN_CS2_125');
  }, 60_000);

  it('has a value for every Deathrattle minion a player can meet', () => {
    const sets = POOLS.filter((p) => p.ready).flatMap((p) => p.sets);
    const missing = cards.filter((c) => sets.includes(c.set) && c.type === 'MINION' && c.mechanics?.includes('DEATHRATTLE') && !(c.id in DEATHRATTLES));
    expect(missing.map((c) => c.name)).toEqual([]);
  });

  it('takes Cairne Bloodhoof over a bigger body', () => {
    expect(copies(['VAN_CS2_200', 'VAN_EX1_110'])).toBe('VAN_EX1_110');
  }, 60_000);
});
