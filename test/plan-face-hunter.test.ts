import { describe, expect, it } from 'vitest';
import { defaultPolicy } from '../src/ai/planner';
import type { GameState } from '../src/engine/types';
import { clearHand, putMinion, startGame } from './helpers';

const YETI = 'VAN_CS2_182', CROC = 'VAN_CS2_120', OGRE = 'VAN_CS2_200';

// A Hunter on turn 4 with a Yeti that may attack, and no mana or cards to do anything else.
function table(deck: string, enemies: string[], hp = 30): GameState {
  const s = startGame('face', ['HUNTER', 'PRIEST']);
  s.openLists = true;
  s.deckIds = [deck, null];
  clearHand(s, 0);
  Object.assign(s.players[0], { mana: 0, maxMana: 4, hp });
  putMinion(s, 0, YETI);
  for (const id of enemies) putMinion(s, 1, id);
  return s;
}

const target = (s: GameState) => {
  const a = defaultPolicy(s, { rngState: 1 });
  return a.type === 'ATTACK' ? a.target.kind : a.type;
};

describe('Face Hunter', () => {
  it('goes for the face before turn 6, and Midrange Hunter does not', () => {
    expect(target(table('face-hunter', [CROC]))).toBe('hero');
    expect(target(table('midrange-hunter', [CROC]))).toBe('minion');
  });

  it('turns to the board when it is about to lose it', () => {
    expect(target(table('face-hunter', [CROC, OGRE, OGRE], 14))).toBe('minion');
  });
});
