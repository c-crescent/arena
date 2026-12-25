import { describe, expect, it } from 'vitest';
import { apply, canMinionAttack, HERO_ATTACKER } from '../src/engine/game';
import { giveCard, putMinion, setMana, startGame } from './helpers';

describe('attacks', () => {
  it('summoning sickness blocks attack; charge ignores it', () => {
    const s = startGame();
    const yeti = putMinion(s, 0, 'VAN_CS2_182', false);
    const boar = putMinion(s, 0, 'VAN_CS2_171', false);
    expect(canMinionAttack(s, yeti)).toBe(false);
    expect(canMinionAttack(s, boar)).toBe(true);
  });

  it('taunt forces attacks onto taunt minions', () => {
    let s = startGame();
    const attacker = putMinion(s, 0, 'VAN_CS2_182');
    putMinion(s, 1, 'VAN_CS2_121');
    const heroTarget = { kind: 'hero', player: 1 } as const;
    expect(() => apply(s, { type: 'ATTACK', player: 0, attacker: attacker.iid, target: heroTarget })).toThrow();
    const taunt = s.players[1].board[0];
    s = apply(s, { type: 'ATTACK', player: 0, attacker: attacker.iid, target: { kind: 'minion', iid: taunt.iid } }).state;
    expect(s.players[1].board.length).toBe(0);
    expect(s.players[0].board[0].damage).toBe(2);
  });

  it('divine shield absorbs one hit', () => {
    let s = startGame();
    const squire = putMinion(s, 0, 'VAN_EX1_008');
    const yeti = putMinion(s, 1, 'VAN_CS2_182');
    s = apply(s, { type: 'ATTACK', player: 0, attacker: squire.iid, target: { kind: 'minion', iid: yeti.iid } }).state;
    const after = s.players[0].board[0];
    expect(after.divineShield).toBe(false);
    expect(after.damage).toBe(0);
    expect(s.players[1].board[0].damage).toBe(1);
  });

  it('windfury allows two attacks per turn', () => {
    let s = startGame();
    const harpy = putMinion(s, 0, 'VAN_EX1_033');
    const t = { kind: 'hero', player: 1 } as const;
    s = apply(s, { type: 'ATTACK', player: 0, attacker: harpy.iid, target: t }).state;
    s = apply(s, { type: 'ATTACK', player: 0, attacker: harpy.iid, target: t }).state;
    expect(s.players[1].hp).toBe(22);
    expect(() => apply(s, { type: 'ATTACK', player: 0, attacker: harpy.iid, target: t })).toThrow();
  });

  it('stealth blocks targeting and breaks on attack', () => {
    let s = startGame();
    const panther = putMinion(s, 0, 'VAN_EX1_017');
    const tiger = putMinion(s, 1, 'VAN_EX1_028');
    expect(() => apply(s, { type: 'ATTACK', player: 0, attacker: panther.iid, target: { kind: 'minion', iid: tiger.iid } })).toThrow();
    s = apply(s, { type: 'ATTACK', player: 0, attacker: panther.iid, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[0].board[0].stealth).toBe(false);
  });

  it('weapon gives hero attack and loses durability', () => {
    let s = startGame();
    setMana(s, 0, 2);
    const axe = giveCard(s, 0, 'VAN_CS2_106');
    s = apply(s, { type: 'PLAY', player: 0, iid: axe }).state;
    expect(s.players[0].weapon).toMatchObject({ attack: 3, durability: 2 });
    s = apply(s, { type: 'ATTACK', player: 0, attacker: HERO_ATTACKER, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(27);
    expect(s.players[0].weapon!.durability).toBe(1);
    expect(() => apply(s, { type: 'ATTACK', player: 0, attacker: HERO_ATTACKER, target: { kind: 'hero', player: 1 } })).toThrow();
  });

  it('minions trade damage simultaneously', () => {
    let s = startGame();
    const a = putMinion(s, 0, 'VAN_CS2_172');
    const b = putMinion(s, 1, 'VAN_CS2_172');
    s = apply(s, { type: 'ATTACK', player: 0, attacker: a.iid, target: { kind: 'minion', iid: b.iid } }).state;
    expect(s.players[0].board.length).toBe(0);
    expect(s.players[1].board.length).toBe(0);
  });

  it('hero power fireblast deals 1 and is once per turn', () => {
    let s = startGame();
    setMana(s, 0, 2);
    s = apply(s, { type: 'POWER', player: 0, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(29);
    setMana(s, 0, 2);
    expect(() => apply(s, { type: 'POWER', player: 0, target: { kind: 'hero', player: 1 } })).toThrow();
  });

  it('gorehowl loses attack instead of durability vs minions', () => {
    let s = startGame();
    setMana(s, 0, 7);
    const gore = giveCard(s, 0, 'VAN_EX1_411');
    s = apply(s, { type: 'PLAY', player: 0, iid: gore }).state;
    const yeti = putMinion(s, 1, 'VAN_CS2_182');
    s = apply(s, { type: 'ATTACK', player: 0, attacker: HERO_ATTACKER, target: { kind: 'minion', iid: yeti.iid } }).state;
    expect(s.players[0].weapon).toMatchObject({ attack: 6, durability: 1 });
    expect(s.players[1].board.length).toBe(0);
  });
});
