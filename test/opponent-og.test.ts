import { describe, expect, it } from 'vitest';
import { CONTROL, evaluate, handValue, minionValue, reach } from '../src/ai/evaluate';
import { findLethal } from '../src/ai/lethal';
import { createPolicy } from '../src/ai/planner';
import { misplay } from '../src/ai/plans';
import { apply, legalActions } from '../src/engine/game';
import type { CardClass, GameState } from '../src/engine/types';
import { equip, giveCard, handIds, ids, OGRE, putMinion, RAPTOR, ready, WISP, YETI } from './cardkit';

const oldGods = (cls: CardClass = 'MAGE', foe: CardClass = 'WARRIOR'): GameState => { const s = ready(cls, foe); s.pool = 'OG'; return s; };
const bot = createPolicy();

// Plays the turn with this hand, and says which cards were played.
function turn(s: GameState, mana: number, hand: string[]) {
  Object.assign(s.players[0], { mana, maxMana: mana });
  for (const id of hand) giveCard(s, 0, id);
  const rng = { rngState: 1 };
  const played: string[] = [];
  for (let i = 0; i < 20 && s.phase === 'PLAY'; i++) {
    const a = bot(s, rng);
    if (a.type === 'END_TURN') break;
    if (a.type === 'PLAY') played.push(s.players[0].hand.find((h) => h.iid === a.iid)!.cardId);
    s = apply(s, a).state;
  }
  return { played, s };
}

// What playing the card now would lose, for the first way to play it that fits.
function loss(s: GameState, id: string, fits: (a: { choice?: number }) => boolean = () => true): number {
  const iid = giveCard(s, 0, id);
  const a = legalActions(s, 0).find((x) => x.type === 'PLAY' && x.iid === iid && fits(x))!;
  return misplay(s, 0, a, CONTROL);
}

describe('what the opponent knows of Whispers of the Old Gods', () => {
  it('fears Validated Doomsayer and Scaled Nightmare for their next turn', () => {
    const s = oldGods();
    const doom = putMinion(s, 1, 'OG_200');
    expect(reach(s.players[1], s.players[0])).toBe(7);
    expect(minionValue(doom)).toBeGreaterThan(12);
    doom.silenced = true;
    expect(reach(s.players[1], s.players[0])).toBe(0);
    putMinion(s, 1, 'OG_271');
    expect(reach(s.players[1], s.players[0])).toBe(4);
  });

  it('counts Silithid Swarmer only beside a hero that can attack', () => {
    const s = oldGods();
    putMinion(s, 1, 'OG_034');
    expect(reach(s.players[1], s.players[0])).toBe(0);
    equip(s, 1, 'VAN_CS2_106', 3, 2);
    expect(reach(s.players[1], s.players[0])).toBe(6);
  });

  it('values what a weapon leaves behind, and what C\'Thun has gained while he can still come', () => {
    const s = oldGods('SHAMAN');
    equip(s, 0, 'OG_031', 4, 1);
    const hammer = evaluate(s, 0);
    equip(s, 0, 'VAN_CS2_106', 4, 1);
    expect(hammer).toBeGreaterThan(evaluate(s, 0));
    const plain = evaluate(s, 0);
    s.players[0].cthun = { attack: 4, health: 4 };
    expect(evaluate(s, 0)).toBe(plain);
    s.players[0].deck[0].cardId = 'OG_280';
    expect(evaluate(s, 0)).toBeGreaterThan(plain);
  });

  it('keeps the Forbidden cards and removal for their moment', () => {
    const s = oldGods();
    const worth = (id: string) => handValue(s, 0, { iid: 1, cardId: id, costMod: 0 });
    for (const id of ['OG_086', 'OG_101', 'OG_114', 'OG_198', 'OG_100', 'OG_239', 'OG_081']) expect(worth(id)).toBeGreaterThan(worth(YETI));
    s.players[0].mana = 2;
    expect(loss(s, 'OG_101')).toBe(3);
    s.players[0].mana = 7;
    expect(loss(s, 'OG_101')).toBe(0);
  });

  it('knows when a spell would do nothing, or little', () => {
    const s = oldGods('DRUID');
    for (const id of ['OG_045', 'OG_027', 'OG_276']) expect(loss(s, id)).toBe(10);
    expect(loss(s, 'OG_133')).toBe(9);
    expect(loss(s, 'OG_273')).toBe(0);
    for (let i = 0; i < 5; i++) putMinion(s, 0, WISP);
    expect(loss(s, 'OG_273')).toBe(4.5);
    expect(loss(s, 'OG_195', (a) => a.choice === 0)).toBe(7.5);
    expect(loss(s, 'OG_195', (a) => a.choice === 1)).toBe(0);
    for (let i = 0; i < 2; i++) putMinion(s, 0, WISP);
    expect(loss(s, 'OG_211')).toBe(10);
  });

  it('waits with Eater of Secrets only against a class that has some', () => {
    expect(loss(oldGods('MAGE', 'WARRIOR'), 'OG_254')).toBe(0);
    const s = oldGods('MAGE', 'HUNTER');
    expect(loss(s, 'OG_254')).toBe(2);
    s.players[1].secrets = ['VAN_EX1_554'];
    expect(loss(s, 'OG_254')).toBe(0);
  });
});

describe('whole turns with the new cards', () => {
  it('does not cast Stand Against Darkness or Call of the Wild on a full board', () => {
    for (const [cls, id] of [['PALADIN', 'OG_273'], ['HUNTER', 'OG_211']] as const) {
      const s = oldGods(cls);
      for (let i = 0; i < 7; i++) putMinion(s, 0, WISP).attacksThisTurn = 1;
      expect(turn(s, 8, [id]).played).toEqual([]);
    }
  });

  it('spends Forbidden Flame on a big minion and not on a small one', () => {
    const big = oldGods();
    putMinion(big, 1, OGRE);
    expect(turn(big, 7, ['OG_086']).played).toEqual(['OG_086']);
    const small = oldGods();
    putMinion(small, 1, WISP);
    expect(turn(small, 7, ['OG_086', OGRE]).played).toEqual([OGRE]);
  });

  it('plays Darkshire Councilman and Fandral Staghelm before what they answer', () => {
    expect(turn(oldGods('WARLOCK'), 5, [RAPTOR, 'OG_113']).played).toEqual(['OG_113', RAPTOR]);
    const s = turn(oldGods('DRUID'), 8, ['OG_202', 'OG_044']);
    expect(s.played).toEqual(['OG_044', 'OG_202']);
    expect(ids(s.s, 0)).toContain('OG_202c');
  });

  it('clears a lost board with DOOM!, and keeps it when ahead', () => {
    const behind = oldGods('WARLOCK');
    for (let i = 0; i < 4; i++) putMinion(behind, 1, OGRE);
    expect(turn(behind, 10, ['OG_239', OGRE]).played).toContain('OG_239');
    const ahead = oldGods('WARLOCK');
    for (let i = 0; i < 3; i++) putMinion(ahead, 0, OGRE);
    putMinion(ahead, 1, RAPTOR);
    const after = turn(ahead, 10, ['OG_239', OGRE]).s;
    expect(handIds(after, 0)).toContain('OG_239');
  });

  it('kills with C\'Thun when he cannot miss', () => {
    const s = oldGods();
    s.players[0].cthun = { attack: 6, health: 6 };
    s.players[1].hp = 11;
    const iid = giveCard(s, 0, 'OG_280');
    expect(findLethal([s], 0).sure).toEqual([{ type: 'PLAY', player: 0, iid }]);
  });
});
