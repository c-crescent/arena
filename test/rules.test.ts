import { describe, expect, it } from 'vitest';
import { apply, newGame } from '../src/engine/game';
import { deck30, giveCard, putMinion, setMana, startGame } from './helpers';

describe('game setup', () => {
  it('deals 3 to first player, 4 + coin to second', () => {
    const s = newGame({ seed: 'x', classes: ['MAGE', 'WARRIOR'], decks: [deck30(), deck30()], firstPlayer: 0 });
    expect(s.players[0].hand.length).toBe(3);
    expect(s.players[1].hand.length).toBe(5);
    expect(s.players[1].hand.some((h) => h.cardId === 'VAN_GAME_002')).toBe(true);
    expect(s.phase).toBe('MULLIGAN');
  });

  it('mulligan replaces cards and starts the game', () => {
    let s = newGame({ seed: 'x', classes: ['MAGE', 'WARRIOR'], decks: [deck30(), deck30()], firstPlayer: 0 });
    const before = s.players[0].hand.map((h) => h.iid);
    s = apply(s, { type: 'MULLIGAN', player: 0, replace: [0, 1] }).state;
    expect(s.players[0].hand.length).toBe(3);
    expect(s.players[0].hand.map((h) => h.iid)).not.toEqual(before);
    expect(s.phase).toBe('MULLIGAN');
    s = apply(s, { type: 'MULLIGAN', player: 1, replace: [] }).state;
    expect(s.phase).toBe('PLAY');
    expect(s.turn).toBe(1);
    expect(s.players[0].maxMana).toBe(1);
    expect(s.players[0].hand.length).toBe(4);
  });
});

describe('mana and turns', () => {
  it('ramps to a cap of 10', () => {
    let s = startGame();
    for (let i = 0; i < 24; i++) {
      s = apply(s, { type: 'END_TURN', player: s.active }).state;
      expect(s.players[s.active].maxMana).toBeLessThanOrEqual(10);
    }
    expect(s.players[0].maxMana).toBe(10);
  });

  it('coin grants temporary mana only', () => {
    let s = startGame();
    s.players[1].hand = [];
    const coin = giveCard(s, 1, 'VAN_GAME_002');
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    const manaBefore = s.players[1].mana;
    s = apply(s, { type: 'PLAY', player: 1, iid: coin }).state;
    expect(s.players[1].mana).toBe(manaBefore + 1);
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    expect(s.players[1].mana).toBe(s.players[1].maxMana);
  });

  it('overload locks mana on the next own turn', () => {
    let s = startGame('ov', ['SHAMAN', 'WARRIOR']);
    setMana(s, 0, 3);
    const bolt = giveCard(s, 0, 'VAN_EX1_238');
    s = apply(s, { type: 'PLAY', player: 0, iid: bolt, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[0].overloadPending).toBe(1);
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    expect(s.players[0].overloadLocked).toBe(1);
    expect(s.players[0].mana).toBe(s.players[0].maxMana - 1);
  });
});

describe('fatigue, hand and board limits', () => {
  it('fatigue increments on empty draw', () => {
    let s = startGame();
    s.players[0].deck = [];
    s.players[0].hp = 30;
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    expect(s.players[0].fatigue).toBe(1);
    expect(s.players[0].hp).toBe(29);
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    expect(s.players[0].fatigue).toBe(2);
    expect(s.players[0].hp).toBe(27);
  });

  it('burns draws over hand size 10', () => {
    let s = startGame();
    s.players[0].hand = [];
    for (let i = 0; i < 10; i++) giveCard(s, 0, 'VAN_CS2_182');
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    expect(s.players[0].hand.length).toBe(10);
    expect(s.log.some((e) => e.type === 'burn')).toBe(true);
  });

  it('cannot play minions beyond board size 7', () => {
    let s = startGame();
    setMana(s, 0, 10);
    for (let i = 0; i < 7; i++) {
      const id = giveCard(s, 0, 'VAN_CS2_231');
      s = apply(s, { type: 'PLAY', player: 0, iid: id }).state;
    }
    const extra = giveCard(s, 0, 'VAN_CS2_231');
    expect(() => apply(s, { type: 'PLAY', player: 0, iid: extra })).toThrow();
  });
});

describe('freeze', () => {
  it('frozen minion misses its attack and thaws at end of owner turn', () => {
    let s = startGame();
    const m = putMinion(s, 1, 'VAN_CS2_182');
    setMana(s, 0, 2);
    const frost = giveCard(s, 0, 'VAN_CS2_024');
    s = apply(s, { type: 'PLAY', player: 0, iid: frost, target: { kind: 'minion', iid: m.iid } }).state;
    const frozen = s.players[1].board.find((x) => x.iid === m.iid)!;
    expect(frozen.frozen).toBe(true);
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    expect(s.players[1].board.find((x) => x.iid === m.iid)!.frozen).toBe(true);
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    expect(s.players[1].board.find((x) => x.iid === m.iid)!.frozen).toBe(false);
  });
});
