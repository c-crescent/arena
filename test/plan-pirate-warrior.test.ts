import { describe, expect, it } from 'vitest';
import { createPolicy } from '../src/ai/planner';
import { apply } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const LEEROY = 'VAN_EX1_116', MORTAL_STRIKE = 'VAN_EX1_408', CROC = 'VAN_CS2_120', YETI = 'VAN_CS2_182', OGRE = 'VAN_CS2_200';
const bot = createPolicy();

function table(hand: string[], deckId = 'pirate-warrior'): GameState {
  const s = startGame('pirate', ['WARRIOR', 'PRIEST']);
  Object.assign(s, { openLists: true, deckIds: [deckId, null] });
  clearHand(s, 0);
  for (const id of hand) giveCard(s, 0, id);
  Object.assign(s.players[0], { mana: 5, maxMana: 5, heroPowerUsed: true });
  return s;
}

const firstTarget = (s: GameState) => {
  const action = bot(s, { rngState: 1 });
  return action.type === 'PLAY' || action.type === 'ATTACK' ? action.target?.kind : action.type;
};

function winner(s: GameState): number | null {
  const rng = { rngState: 1 };
  let after = s;
  for (let i = 0; i < 30 && after.phase === 'PLAY'; i++) {
    const action = bot(after, rng);
    if (action.type === 'END_TURN') break;
    after = apply(after, action).state;
  }
  return after.winner;
}

describe('Pirate Warrior', () => {
  it('attacks the hero, where Control Warrior takes the board apart', () => {
    const target = (deckId: string) => {
      const s = table([], deckId);
      putMinion(s, 0, OGRE);
      putMinion(s, 1, CROC);
      return firstTarget(s);
    };
    expect(target('pirate-warrior')).toBe('hero');
    expect(target('control-warrior')).toBe('minion');
  });

  it('keeps Leeroy Jenkins for the kill', () => {
    expect(firstTarget(table([LEEROY]))).toBe('END_TURN');
    const kill = table([LEEROY]);
    kill.players[1].hp = 6;
    expect(winner(kill)).toBe(0);
  });

  it('aims Mortal Strike at the hero until the board is being lost', () => {
    const s = table([MORTAL_STRIKE]);
    putMinion(s, 1, YETI);
    expect(firstTarget(s)).not.toBe('minion');
    const behind = table([MORTAL_STRIKE]);
    for (const id of [YETI, YETI, OGRE]) putMinion(behind, 1, id);
    behind.players[0].hp = 14;
    expect(firstTarget(behind)).toBe('minion');
  });
});
