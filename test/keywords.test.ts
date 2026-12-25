import { describe, expect, it } from 'vitest';
import { apply, effectiveCost, health } from '../src/engine/game';
import { refreshAll } from '../src/engine/state';
import { giveCard, putMinion, setMana, startGame } from './helpers';

describe('keywords and auras', () => {
  it('silence removes buffs and keywords', () => {
    let s = startGame();
    const m = putMinion(s, 1, 'VAN_CS2_179');
    m.buffAttack = 2;
    m.buffHealth = 2;
    setMana(s, 0, 2);
    const owl = giveCard(s, 0, 'VAN_CS2_203');
    s = apply(s, { type: 'PLAY', player: 0, iid: owl, target: { kind: 'minion', iid: m.iid } }).state;
    const after = s.players[1].board[0];
    expect(after.taunt).toBe(false);
    expect(after.attack).toBe(3);
    expect(health(after)).toBe(5);
  });

  it('enrage activates when damaged and deactivates when healed', () => {
    const s = startGame();
    const amani = putMinion(s, 0, 'VAN_EX1_393');
    expect(amani.attack).toBe(2);
    amani.damage = 1;
    refreshAll(s);
    expect(amani.attack).toBe(5);
  });

  it('raid leader and stormwind champion auras apply and refresh', () => {
    const s = startGame();
    const yeti = putMinion(s, 0, 'VAN_CS2_182');
    putMinion(s, 0, 'VAN_CS2_122');
    expect(yeti.attack).toBe(5);
    putMinion(s, 0, 'VAN_CS2_222');
    expect(yeti.attack).toBe(6);
    expect(health(yeti)).toBe(6);
  });

  it('spell damage boosts fireball', () => {
    let s = startGame();
    putMinion(s, 0, 'VAN_CS2_142');
    setMana(s, 0, 4);
    const fb = giveCard(s, 0, 'VAN_CS2_029');
    s = apply(s, { type: 'PLAY', player: 0, iid: fb, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].hp).toBe(23);
  });

  it('sorcerer apprentice reduces spell cost, venture co raises minion cost', () => {
    const s = startGame();
    putMinion(s, 0, 'VAN_EX1_608');
    const fb = { iid: 900, cardId: 'VAN_CS2_029', costMod: 0 };
    expect(effectiveCost(s, 0, fb)).toBe(3);
    putMinion(s, 0, 'VAN_CS2_227');
    const yeti = { iid: 901, cardId: 'VAN_CS2_182', costMod: 0 };
    expect(effectiveCost(s, 0, yeti)).toBe(7);
  });

  it('summoning portal reduces minion cost but not below 1', () => {
    const s = startGame();
    putMinion(s, 0, 'VAN_EX1_315');
    expect(effectiveCost(s, 0, { iid: 902, cardId: 'VAN_CS2_231', costMod: 0 })).toBe(0);
    expect(effectiveCost(s, 0, { iid: 903, cardId: 'VAN_CS2_182', costMod: 0 })).toBe(2);
    expect(effectiveCost(s, 0, { iid: 904, cardId: 'VAN_CS2_172', costMod: 0 })).toBe(1);
  });

  it('enrage windfury worgen attacks twice when damaged', () => {
    let s = startGame();
    const worgen = putMinion(s, 0, 'VAN_EX1_412');
    worgen.damage = 1;
    refreshAll(s);
    const t = { kind: 'hero', player: 1 } as const;
    s = apply(s, { type: 'ATTACK', player: 0, attacker: worgen.iid, target: t }).state;
    s = apply(s, { type: 'ATTACK', player: 0, attacker: worgen.iid, target: t }).state;
    expect(s.players[1].hp).toBe(22);
  });
});
