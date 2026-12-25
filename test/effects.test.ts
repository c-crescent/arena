import { describe, expect, it } from 'vitest';
import { apply, health } from '../src/engine/game';
import { refreshAll } from '../src/engine/state';
import { giveCard, putMinion, setMana, startGame } from './helpers';

describe('spells and battlecries', () => {
  it('polymorph and hex transform minions', () => {
    let s = startGame();
    const yeti = putMinion(s, 1, 'VAN_CS2_182');
    setMana(s, 0, 4);
    const poly = giveCard(s, 0, 'VAN_CS2_022');
    s = apply(s, { type: 'PLAY', player: 0, iid: poly, target: { kind: 'minion', iid: yeti.iid } }).state;
    expect(s.players[1].board[0].cardId).toBe('VAN_CS2_tk1');
    const frog = putMinion(s, 1, 'VAN_CS2_200');
    setMana(s, 0, 3);
    const hex = giveCard(s, 0, 'VAN_EX1_246');
    s = apply(s, { type: 'PLAY', player: 0, iid: hex, target: { kind: 'minion', iid: frog.iid } }).state;
    const hexed = s.players[1].board.find((m) => m.iid === frog.iid)!;
    expect(hexed.cardId).toBe('hexfrog');
    expect(hexed.taunt).toBe(true);
    expect(health(hexed)).toBe(1);
  });

  it('flamestrike clears a board of raptors', () => {
    let s = startGame();
    for (let i = 0; i < 3; i++) putMinion(s, 1, 'VAN_CS2_172');
    setMana(s, 0, 7);
    const fs = giveCard(s, 0, 'VAN_CS2_032');
    s = apply(s, { type: 'PLAY', player: 0, iid: fs }).state;
    expect(s.players[1].board.length).toBe(0);
  });

  it('elven archer battlecry pings', () => {
    let s = startGame();
    setMana(s, 0, 1);
    const archer = giveCard(s, 0, 'VAN_CS2_189');
    s = apply(s, { type: 'PLAY', player: 0, iid: archer, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(29);
    expect(s.players[0].board.length).toBe(1);
  });

  it('shattered sun cleric buffs a friendly minion', () => {
    let s = startGame();
    const yeti = putMinion(s, 0, 'VAN_CS2_182');
    setMana(s, 0, 3);
    const cleric = giveCard(s, 0, 'VAN_EX1_019');
    s = apply(s, { type: 'PLAY', player: 0, iid: cleric, target: { kind: 'minion', iid: yeti.iid } }).state;
    expect(s.players[0].board.find((m) => m.iid === yeti.iid)!.attack).toBe(5);
  });
});

describe('deathrattles', () => {
  it('harvest golem summons a damaged golem', () => {
    let s = startGame();
    const golem = putMinion(s, 0, 'VAN_EX1_556');
    const yeti = putMinion(s, 1, 'VAN_CS2_182');
    yeti.baseAttack = 10;
    refreshAll(s);
    s.active = 1;
    s = apply(s, { type: 'ATTACK', player: 1, attacker: yeti.iid, target: { kind: 'minion', iid: golem.iid } }).state;
    expect(s.players[0].board.map((m) => m.cardId)).toEqual(['VAN_skele21']);
  });

  it('loot hoarder draws a card', () => {
    let s = startGame();
    const hoarder = putMinion(s, 0, 'VAN_EX1_096');
    hoarder.pendingDestroy = true;
    const handBefore = s.players[0].hand.length;
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    expect(s.players[0].hand.length).toBe(handBefore + 1);
  });

  it('soul of the forest summons treants on death', () => {
    let s = startGame();
    const yeti = putMinion(s, 0, 'VAN_CS2_182');
    setMana(s, 0, 4);
    const sof = giveCard(s, 0, 'VAN_EX1_158');
    s = apply(s, { type: 'PLAY', player: 0, iid: sof }).state;
    const big = putMinion(s, 1, 'VAN_CS2_182');
    big.baseAttack = 10;
    refreshAll(s);
    s.active = 1;
    s = apply(s, { type: 'ATTACK', player: 1, attacker: big.iid, target: { kind: 'minion', iid: yeti.iid } }).state;
    expect(s.players[0].board.some((m) => m.cardId === 'VAN_EX1_tk9')).toBe(true);
  });
});

describe('choose one and combo', () => {
  it('druid of the claw forms', () => {
    let s = startGame('druid', ['DRUID', 'WARRIOR']);
    setMana(s, 0, 5);
    const dotc = giveCard(s, 0, 'VAN_EX1_165');
    s = apply(s, { type: 'PLAY', player: 0, iid: dotc, choice: 1 }).state;
    const bear = s.players[0].board[0];
    expect(bear.taunt).toBe(true);
    expect(health(bear)).toBe(6);
  });

  it('eviscerate combo deals 4', () => {
    let s = startGame('rogue', ['ROGUE', 'WARRIOR']);
    setMana(s, 0, 4);
    const wisp = giveCard(s, 0, 'VAN_CS2_231');
    s = apply(s, { type: 'PLAY', player: 0, iid: wisp }).state;
    const evis = giveCard(s, 0, 'VAN_EX1_124');
    s = apply(s, { type: 'PLAY', player: 0, iid: evis, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(26);
  });

  it('edwin van cleef grows with cards played', () => {
    let s = startGame('rogue2', ['ROGUE', 'WARRIOR']);
    setMana(s, 0, 6);
    const wisp1 = giveCard(s, 0, 'VAN_CS2_231');
    const wisp2 = giveCard(s, 0, 'VAN_CS2_231');
    s = apply(s, { type: 'PLAY', player: 0, iid: wisp1 }).state;
    s = apply(s, { type: 'PLAY', player: 0, iid: wisp2 }).state;
    const edwin = giveCard(s, 0, 'VAN_EX1_613');
    s = apply(s, { type: 'PLAY', player: 0, iid: edwin }).state;
    const e = s.players[0].board.find((m) => m.cardId === 'VAN_EX1_613')!;
    expect(e.attack).toBe(6);
    expect(health(e)).toBe(6);
  });
});

describe('secrets', () => {
  it('counterspell stops a spell', () => {
    let s = startGame();
    setMana(s, 1, 3);
    const cs = giveCard(s, 1, 'VAN_EX1_287');
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    s = apply(s, { type: 'PLAY', player: 1, iid: cs }).state;
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    setMana(s, 0, 4);
    const fb = giveCard(s, 0, 'VAN_CS2_029');
    s = apply(s, { type: 'PLAY', player: 0, iid: fb, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(30);
    expect(s.players[1].secrets.length).toBe(0);
  });

  it('explosive trap hits the attacking side', () => {
    let s = startGame();
    s.players[1].secrets.push('VAN_EX1_610');
    const boar = putMinion(s, 0, 'VAN_CS2_171');
    s = apply(s, { type: 'ATTACK', player: 0, attacker: boar.iid, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[0].hp).toBe(28);
    expect(s.players[1].hp).toBe(30);
    expect(s.players[0].board.length).toBe(0);
  });

  it('ice block prevents lethal and grants immune', () => {
    let s = startGame();
    s.players[0].hp = 3;
    s.players[0].secrets.push('VAN_EX1_295');
    setMana(s, 1, 4);
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    const fb = giveCard(s, 1, 'VAN_CS2_029');
    s = apply(s, { type: 'PLAY', player: 1, iid: fb, target: { kind: 'hero', player: 0 } }).state;
    expect(s.players[0].hp).toBe(3);
    expect(s.players[0].heroImmune).toBe(true);
    expect(s.phase).toBe('PLAY');
  });

  it('mirror entity copies a played minion', () => {
    let s = startGame();
    s.players[1].secrets.push('VAN_EX1_294');
    setMana(s, 0, 4);
    const yeti = giveCard(s, 0, 'VAN_CS2_182');
    s = apply(s, { type: 'PLAY', player: 0, iid: yeti }).state;
    expect(s.players[1].board.map((m) => m.cardId)).toEqual(['VAN_CS2_182']);
  });

  it('snipe kills a 4-health minion after play', () => {
    let s = startGame();
    s.players[1].secrets.push('VAN_EX1_609');
    setMana(s, 0, 4);
    const yeti = giveCard(s, 0, 'VAN_CS2_172');
    s = apply(s, { type: 'PLAY', player: 0, iid: yeti }).state;
    expect(s.players[0].board.length).toBe(0);
  });

  it('freezing trap returns the attacker with +2 cost', () => {
    let s = startGame();
    s.players[1].secrets.push('VAN_EX1_611');
    const yeti = putMinion(s, 0, 'VAN_CS2_182');
    const handBefore = s.players[0].hand.length;
    s = apply(s, { type: 'ATTACK', player: 0, attacker: yeti.iid, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[0].board.length).toBe(0);
    expect(s.players[0].hand.length).toBe(handBefore + 1);
    expect(s.players[0].hand.at(-1)!.costMod).toBe(2);
  });

  it('noble sacrifice redirects the attack', () => {
    let s = startGame();
    s.players[1].secrets.push('VAN_EX1_130');
    const yeti = putMinion(s, 0, 'VAN_CS2_182');
    s = apply(s, { type: 'ATTACK', player: 0, attacker: yeti.iid, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(30);
    expect(s.players[1].board.length).toBe(0);
    expect(s.players[0].board[0].damage).toBe(2);
  });
});

describe('special effects', () => {
  it('mind control steals a minion', () => {
    let s = startGame('mc', ['PRIEST', 'WARRIOR']);
    const yeti = putMinion(s, 1, 'VAN_CS2_182');
    setMana(s, 0, 10);
    const mc = giveCard(s, 0, 'VAN_CS1_113');
    s = apply(s, { type: 'PLAY', player: 0, iid: mc, target: { kind: 'minion', iid: yeti.iid } }).state;
    expect(s.players[0].board.map((m) => m.iid)).toEqual([yeti.iid]);
    expect(s.players[1].board.length).toBe(0);
  });

  it('shadow madness borrows and returns at end of turn', () => {
    let s = startGame('sm', ['PRIEST', 'WARRIOR']);
    const boar = putMinion(s, 1, 'VAN_CS2_171');
    setMana(s, 0, 4);
    const sm = giveCard(s, 0, 'VAN_EX1_334');
    s = apply(s, { type: 'PLAY', player: 0, iid: sm, target: { kind: 'minion', iid: boar.iid } }).state;
    expect(s.players[0].board.length).toBe(1);
    s = apply(s, { type: 'ATTACK', player: 0, attacker: boar.iid, target: { kind: 'hero', player: 1 } }).state;
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    expect(s.players[1].board.map((m) => m.iid)).toEqual([boar.iid]);
  });

  it('velen doubles spell damage', () => {
    let s = startGame('velen', ['PRIEST', 'WARRIOR']);
    putMinion(s, 0, 'VAN_EX1_350');
    setMana(s, 0, 4);
    const fb = giveCard(s, 0, 'VAN_CS2_029');
    s = apply(s, { type: 'PLAY', player: 0, iid: fb, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(18);
  });

  it('auchenai turns healing into damage', () => {
    let s = startGame('auch', ['PRIEST', 'WARRIOR']);
    putMinion(s, 0, 'VAN_EX1_591');
    setMana(s, 0, 2);
    const heal = giveCard(s, 0, 'VAN_CS2_089');
    s = apply(s, { type: 'PLAY', player: 0, iid: heal, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(24);
  });

  it('corruption destroys at the start of the caster turn', () => {
    let s = startGame('corr', ['WARLOCK', 'WARRIOR']);
    const yeti = putMinion(s, 1, 'VAN_CS2_182');
    setMana(s, 0, 1);
    const corr = giveCard(s, 0, 'VAN_CS2_063');
    s = apply(s, { type: 'PLAY', player: 0, iid: corr, target: { kind: 'minion', iid: yeti.iid } }).state;
    expect(s.players[1].board.length).toBe(1);
    s = apply(s, { type: 'END_TURN', player: 0 }).state;
    s = apply(s, { type: 'END_TURN', player: 1 }).state;
    expect(s.players[1].board.length).toBe(0);
  });

  it('commanding shout keeps minions at 1 health', () => {
    let s = startGame('shout', ['WARRIOR', 'MAGE']);
    const wisp = putMinion(s, 0, 'VAN_CS2_231');
    setMana(s, 0, 3);
    const shout = giveCard(s, 0, 'VAN_NEW1_036');
    s = apply(s, { type: 'PLAY', player: 0, iid: shout }).state;
    const ww = giveCard(s, 0, 'VAN_EX1_400');
    s = apply(s, { type: 'PLAY', player: 0, iid: ww }).state;
    const after = s.players[0].board.find((m) => m.iid === wisp.iid)!;
    expect(health(after)).toBe(1);
  });
});
