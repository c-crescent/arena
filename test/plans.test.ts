import { describe, expect, it } from 'vitest';
import { chooseMulligan } from '../src/ai/mulligan';
import { createPolicy } from '../src/ai/planner';
import { apply } from '../src/engine/game';
import type { Action, CardClass, GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const YETI = 'VAN_CS2_182', CROC = 'VAN_CS2_120', OGRE = 'VAN_CS2_200', WISP = 'VAN_CS2_231';
const FORCE = 'VAN_EX1_571', ROAR = 'VAN_CS2_011', KILL = 'VAN_EX1_539', ALEX = 'VAN_EX1_561', GROM = 'VAN_EX1_414', DOOM = 'VAN_EX1_310';
const OVERWHELMING = 'VAN_EX1_316', BGH = 'VAN_EX1_005', EGG = 'FP1_007', EFFIGY = 'AT_002', AVENGE = 'FP1_020', CHALLENGER = 'AT_079', ABUSIVE = 'VAN_CS2_188';
const bot = createPolicy();

function table(me: CardClass, mana: number, hand: string[], enemy: CardClass = 'PRIEST'): GameState {
  const s = startGame('plans', [me, enemy]);
  s.openLists = true;
  clearHand(s, 0);
  for (const id of hand) giveCard(s, 0, id);
  Object.assign(s.players[0], { mana, maxMana: mana });
  return s;
}

function turn(s: GameState): { actions: Action[]; after: GameState; played: string[] } {
  const rng = { rngState: 1 };
  const actions: Action[] = [];
  const played: string[] = [];
  let after = s;
  while (after.phase === 'PLAY' && actions.length < 30) {
    const action = bot(after, rng);
    if (action.type === 'END_TURN') break;
    if (action.type === 'PLAY') played.push(after.players[0].hand.find((h) => h.iid === action.iid)!.cardId);
    actions.push(action);
    after = apply(after, action).state;
  }
  return { actions, after, played };
}

describe('constructed plans', () => {
  it('Druid: Force of Nature waits, and kills together with Savage Roar', () => {
    const wait = table('DRUID', 6, [FORCE, ROAR]);
    putMinion(wait, 1, CROC);
    expect(turn(wait).played).toEqual([]);
    const kill = table('DRUID', 9, [FORCE, ROAR]);
    kill.players[1].hp = 14;
    expect(turn(kill).after.winner).toBe(0);
  });

  it('Druid: Force of Nature saves a board that is being lost', () => {
    const s = table('DRUID', 6, [FORCE]);
    for (const id of [CROC, CROC, CROC]) putMinion(s, 1, id);
    s.players[0].hp = 14;
    expect(turn(s).played).toEqual([FORCE]);
  });

  it('Hunter: trades early and goes for the face from turn 6', () => {
    const face = (mana: number) => {
      const s = table('HUNTER', mana, []);
      s.players[0].mana = 0;
      putMinion(s, 0, YETI);
      putMinion(s, 1, CROC);
      return turn(s).actions.some((a) => a.type === 'ATTACK' && a.target.kind === 'hero');
    };
    expect(face(4)).toBe(false);
    expect(face(8)).toBe(true);
  });

  it('Hunter: Kill Command is kept for the kill', () => {
    const s = table('HUNTER', 5, [KILL]);
    putMinion(s, 1, CROC);
    expect(turn(s).played).toEqual([]);
    s.players[1].hp = 3;
    expect(turn(s).after.winner).toBe(0);
  });

  it('Mage: Effigy comes down behind a minion of 4 or more, and not instead of the curve', () => {
    const s = table('MAGE', 3, [EFFIGY]);
    putMinion(s, 0, YETI);
    expect(turn(s).played).toEqual([EFFIGY]);
    expect(turn(table('MAGE', 4, [EFFIGY, YETI])).played).toEqual([YETI]);
  });

  it('Warrior: Alexstrasza takes the enemy down to 15, or saves its own hero when low', () => {
    const aimed = (hp: number) => {
      const s = table('WARRIOR', 9, [ALEX]);
      s.players[0].hp = hp;
      const a = turn(s).actions.find((x) => x.type === 'PLAY');
      return a?.type === 'PLAY' && a.target?.kind === 'hero' ? a.target.player : null;
    };
    expect(aimed(25)).toBe(1);
    expect(aimed(8)).toBe(0);
  });

  it('Warrior: Grommash waits for the kill', () => {
    const s = table('WARRIOR', 8, [GROM]);
    putMinion(s, 0, YETI);
    expect(turn(s).played).toEqual([]);
    s.players[1].hp = 8;
    expect(turn(s).after.winner).toBe(0);
  });

  it('Warlock: Doomguard waits until two other cards or fewer would be at risk', () => {
    expect(turn(table('WARLOCK', 5, [DOOM, OGRE, OGRE, OGRE])).played).not.toContain(DOOM);
    expect(turn(table('WARLOCK', 5, [DOOM, OGRE])).played).toContain(DOOM);
  });

  it('Warlock: buffs go on the Nerubian Egg', () => {
    for (const buff of [OVERWHELMING, ABUSIVE]) {
      const s = table('WARLOCK', 1, [buff]);
      const egg = putMinion(s, 0, EGG);
      putMinion(s, 0, WISP);
      putMinion(s, 1, YETI);
      expect(turn(s).actions[0]).toMatchObject({ type: 'PLAY', target: { kind: 'minion', iid: egg.iid } });
    }
  });

  it('Big Game Hunter waits for a target', () => {
    expect(turn(table('ROGUE', 3, [BGH])).played).toEqual([]);
    const s = table('ROGUE', 3, [BGH]);
    putMinion(s, 1, 'VAN_CS2_201');
    expect(turn(s).played).toEqual([BGH]);
  });

  it('Paladin: a secret goes down only with mana nothing else needs', () => {
    expect(turn(table('PALADIN', 2, [AVENGE, CROC])).played).toEqual([CROC]);
    expect(turn(table('PALADIN', 6, [AVENGE, CHALLENGER])).played).toEqual([CHALLENGER]);
  });

  it('opening hands keep cheap answers, and Mysterious Challenger behind a curve', () => {
    const kept = (me: CardClass, cards: string[], open = true) => {
      const s = table(me, 0, cards);
      if (!open) delete s.openLists;
      const out = chooseMulligan(s, 0);
      return cards.filter((_, i) => !out.includes(i));
    };
    expect(kept('MAGE', ['VAN_CS2_024', OGRE])).toEqual(['VAN_CS2_024']);
    expect(kept('MAGE', ['VAN_CS2_024', OGRE], false)).toEqual([]);
    expect(kept('PALADIN', [CROC, 'VAN_CS2_125', CHALLENGER])).toEqual([CROC, 'VAN_CS2_125', CHALLENGER]);
    expect(kept('PALADIN', [CROC, CHALLENGER])).toEqual([CROC]);
  });
});
