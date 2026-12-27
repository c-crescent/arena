// Per-card tests for Classic Druid, Hunter, Paladin and Priest cards, checked against June 2014 behaviour.
import { describe, expect, it } from 'vitest';
import { apply } from '../src/engine/game';
import {
  at, attack, BOAR, canAttack, canPlay, end, equip, face, FIREBALL, get, giveCard, handIds, HERO_ATTACKER, ids,
  MOONFIRE, play, putMinion, RAPTOR, ready, stats, targetsOf, WISP, YETI, OGRE, COIN,
} from './cardkit';

describe('Druid', () => {
  it('Claw gives the hero +2 Attack for the turn and 2 Armor', () => {
    const r = play(ready('DRUID'), 'VAN_CS2_005');
    expect(r.players[0]).toMatchObject({ armor: 2 });
    expect(attack(r, HERO_ATTACKER, face(1)).players[1].hp).toBe(28);
    expect(end(r).players[0].heroAttack).toBe(0);
  });

  it('Bite gives the hero +4 Attack for the turn and 4 Armor', () => {
    const r = play(ready('DRUID'), 'VAN_EX1_570');
    expect(r.players[0].armor).toBe(4);
    expect(attack(r, HERO_ATTACKER, face(1)).players[1].hp).toBe(26);
  });

  it('Healing Touch restores 8 Health', () => {
    const s = ready('DRUID');
    s.players[0].hp = 10;
    expect(play(s, 'VAN_CS2_007', face(0)).players[0].hp).toBe(18);
  });

  it('Savage Roar gives every friendly character +2 Attack for the turn', () => {
    const s = ready('DRUID');
    const m = putMinion(s, 0, WISP);
    const e = putMinion(s, 1, WISP);
    const r = play(s, 'VAN_CS2_011');
    expect([get(r, m)!.attack, get(r, e)!.attack]).toEqual([3, 1]);
    expect(attack(r, HERO_ATTACKER, face(1)).players[1].hp).toBe(28);
    expect(get(end(r), m)!.attack).toBe(1);
  });

  it('Swipe deals 4 to one enemy and 1 to every other enemy', () => {
    const s = ready('DRUID');
    const a = putMinion(s, 1, YETI);
    const b = putMinion(s, 1, YETI);
    const own = putMinion(s, 0, YETI);
    expect(targetsOf(s, 'VAN_CS2_012').some((t) => t.kind === 'minion' && t.iid === own.iid)).toBe(false);
    const r = play(s, 'VAN_CS2_012', at(a));
    expect([get(r, a)!.damage, get(r, b)!.damage, get(r, own)!.damage]).toEqual([4, 1, 0]);
    expect([r.players[0].hp, r.players[1].hp]).toEqual([30, 29]);
  });

  it('Power of the Wild either buffs your minions or summons a 3/2 Panther', () => {
    const s = ready('DRUID');
    const m = putMinion(s, 0, WISP);
    expect(stats(get(play(s, 'VAN_EX1_160', undefined, 0), m))).toEqual([2, 2]);
    const b = play(ready('DRUID'), 'VAN_EX1_160', undefined, 1).players[0].board;
    expect(b.map(stats)).toEqual([[3, 2]]);
  });

  it('Nourish either gives 2 full Mana Crystals or draws 3', () => {
    const s = ready('DRUID');
    s.players[0].maxMana = 5;
    s.players[0].mana = 5;
    const r = apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, 'VAN_EX1_164'), choice: 0 }).state.players[0];
    expect([r.maxMana, r.mana]).toEqual([7, 2]);
    expect(play(ready('DRUID'), 'VAN_EX1_164', undefined, 1).players[0].hand).toHaveLength(3);
  });

  it('Keeper of the Grove either deals 2 or silences', () => {
    const s = ready('DRUID');
    const m = putMinion(s, 1, 'VAN_CS1_042');
    expect(get(play(s, 'VAN_EX1_166', at(m), 0), m)).toBeUndefined();
    expect(get(play(s, 'VAN_EX1_166', at(m), 1), m)).toMatchObject({ silenced: true, taunt: false, damage: 0 });
    expect(play(ready('DRUID'), 'VAN_EX1_166', face(1), 0).players[1].hp).toBe(28);
  });

  it('Innervate gives 2 mana for this turn only', () => {
    const s = ready('DRUID');
    s.players[0].maxMana = 3;
    s.players[0].mana = 3;
    const n = apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, 'VAN_EX1_169') }).state.players[0];
    expect([n.mana, n.maxMana]).toEqual([5, 3]);
  });

  it('Ancient of War either gains +5 Attack or +5 Health and Taunt', () => {
    expect(stats(play(ready('DRUID'), 'VAN_EX1_178', undefined, 0).players[0].board[0])).toEqual([10, 5]);
    const m = play(ready('DRUID'), 'VAN_EX1_178', undefined, 1).players[0].board[0];
    expect([stats(m), m.taunt]).toEqual([[5, 10], true]);
  });

  it('Ironbark Protector has Taunt', () => {
    expect(play(ready('DRUID'), 'VAN_CS2_232').players[0].board[0].taunt).toBe(true);
  });
});

describe('Hunter', () => {
  it('Hunter\'s Mark sets a minion to 1 Health', () => {
    const s = ready('HUNTER');
    const m = putMinion(s, 1, OGRE);
    expect(stats(get(play(s, 'VAN_CS2_084', at(m)), m))).toEqual([6, 1]);
  });

  it('Arcane Shot deals 2', () => {
    expect(play(ready('HUNTER'), 'VAN_DS1_185', face(1)).players[1].hp).toBe(28);
  });

  it('Kill Command deals 3, or 5 with a friendly Beast', () => {
    expect(play(ready('HUNTER'), 'VAN_EX1_539', face(1)).players[1].hp).toBe(27);
    const s = ready('HUNTER');
    putMinion(s, 0, BOAR);
    putMinion(s, 1, BOAR);
    expect(play(s, 'VAN_EX1_539', face(1)).players[1].hp).toBe(25);
    const t = ready('HUNTER');
    putMinion(t, 1, BOAR);
    expect(play(t, 'VAN_EX1_539', face(1)).players[1].hp).toBe(27);
  });

  it('Houndmaster gives a friendly Beast +2/+2 and Taunt', () => {
    const s = ready('HUNTER');
    const b = putMinion(s, 0, BOAR);
    putMinion(s, 0, YETI);
    putMinion(s, 1, BOAR);
    expect(targetsOf(s, 'VAN_DS1_070')).toEqual([at(b)]);
    const r = get(play(s, 'VAN_DS1_070', at(b)), b)!;
    expect([stats(r), r.taunt]).toEqual([[3, 3], true]);
  });

  it('Timber Wolf gives other friendly Beasts +1 Attack', () => {
    const s = ready('HUNTER');
    const w = putMinion(s, 0, 'VAN_DS1_175');
    expect([putMinion(s, 0, BOAR).attack, putMinion(s, 1, BOAR).attack, putMinion(s, 0, YETI).attack, w.attack]).toEqual([2, 1, 4, 1]);
  });

  it('Tundra Rhino gives friendly Beasts Charge', () => {
    const s = ready('HUNTER');
    putMinion(s, 0, 'VAN_DS1_178');
    const r = play(s, 'VAN_CS2_boar');
    expect(canAttack(r, r.players[0].board[1])).toBe(true);
    const y = play(r, YETI);
    expect(canAttack(y, y.players[0].board[2])).toBe(false);
  });

  it('Gladiator\'s Longbow keeps the hero Immune while attacking', () => {
    const s = ready('HUNTER');
    equip(s, 0, 'VAN_DS1_188', 5, 2);
    const m = putMinion(s, 1, YETI);
    const r = attack(s, HERO_ATTACKER, at(m));
    expect(r.players[0].hp).toBe(30);
    expect(get(r, m)).toBeUndefined();
  });

  it('Scavenging Hyena grows when a friendly Beast dies', () => {
    const s = ready('HUNTER');
    const h = putMinion(s, 0, 'VAN_EX1_531');
    const b = putMinion(s, 0, BOAR);
    const e = putMinion(s, 1, BOAR);
    let r = play(s, MOONFIRE, at(e));
    expect(stats(get(r, h))).toEqual([2, 2]);
    r = play(r, MOONFIRE, at(b));
    expect(stats(get(r, h))).toEqual([4, 3]);
  });

  it('Savannah Highmane leaves two 2/2 Hyenas', () => {
    const s = ready('HUNTER');
    const m = putMinion(s, 0, 'VAN_EX1_534');
    const r = play(s, 'VAN_EX1_279', at(m));
    expect(r.players[0].board.map(stats)).toEqual([[2, 2], [2, 2]]);
  });

  it('King Krush has Charge', () => {
    const r = play(ready('HUNTER'), 'VAN_EX1_543');
    expect(canAttack(r, r.players[0].board[0])).toBe(true);
  });
});

describe('Paladin', () => {
  it('Guardian of Kings heals its hero for 6', () => {
    const s = ready('PALADIN');
    s.players[0].hp = 10;
    expect(play(s, 'VAN_CS2_088').players[0].hp).toBe(16);
  });

  it('Hammer of Wrath deals 3 and draws', () => {
    const r = play(ready('PALADIN'), 'VAN_CS2_094', face(1));
    expect([r.players[1].hp, r.players[0].hand.length]).toEqual([27, 1]);
  });

  it('Divine Favor draws until hands are even', () => {
    const s = ready('PALADIN');
    for (let i = 0; i < 4; i++) giveCard(s, 1, WISP);
    giveCard(s, 0, WISP);
    expect(play(s, 'VAN_EX1_349').players[0].hand).toHaveLength(4);
    const t = ready('PALADIN');
    giveCard(t, 0, WISP);
    expect(play(t, 'VAN_EX1_349').players[0].hand).toHaveLength(1);
  });

  it('Lay on Hands heals 8 and draws 3', () => {
    const s = ready('PALADIN');
    s.players[0].hp = 10;
    const r = play(s, 'VAN_EX1_354', face(0));
    expect([r.players[0].hp, r.players[0].hand.length]).toEqual([18, 3]);
  });

  it('Argent Protector gives a friendly minion Divine Shield', () => {
    const s = ready('PALADIN');
    const m = putMinion(s, 0, YETI);
    const e = putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_EX1_362')).toEqual([at(m)]);
    expect(get(play(s, 'VAN_EX1_362', at(m)), m)!.divineShield).toBe(true);
    void e;
  });

  it('Aldor Peacekeeper sets an enemy minion to 1 Attack', () => {
    const s = ready('PALADIN');
    const m = putMinion(s, 1, OGRE);
    putMinion(s, 0, OGRE);
    expect(targetsOf(s, 'VAN_EX1_382')).toEqual([at(m)]);
    expect(stats(get(play(s, 'VAN_EX1_382', at(m)), m))).toEqual([1, 7]);
  });

  it('Tirion Fordring has Taunt and Divine Shield and leaves a 5/3 Ashbringer', () => {
    const s = ready('PALADIN');
    const m = putMinion(s, 0, 'VAN_EX1_383');
    expect([m.taunt, m.divineShield]).toEqual([true, true]);
    m.divineShield = false;
    const r = play(s, 'VAN_EX1_279', at(m));
    expect(r.players[0].weapon).toMatchObject({ attack: 5, durability: 3 });
  });

  it('Avenging Wrath splits 8 damage among enemies', () => {
    const s = ready('PALADIN');
    const m = putMinion(s, 1, OGRE);
    const own = putMinion(s, 0, OGRE);
    const r = play(s, 'VAN_EX1_384');
    expect(get(r, m)!.damage + (30 - r.players[1].hp)).toBe(8);
    expect([get(r, own)!.damage, r.players[0].hp]).toEqual([0, 30]);
  });

  it('Avenging Wrath stops hitting a minion once it dies', () => {
    const s = ready('PALADIN');
    putMinion(s, 1, WISP);
    const r = play(s, 'VAN_EX1_384');
    expect(r.players[1].board).toHaveLength(0);
    expect(r.players[1].hp).toBe(23);
  });

  it('Equality sets every minion to 1 Health', () => {
    const s = ready('PALADIN');
    const a = putMinion(s, 0, YETI);
    const b = putMinion(s, 1, OGRE);
    const r = play(s, 'VAN_EX1_619');
    expect([stats(get(r, a)), stats(get(r, b))]).toEqual([[4, 1], [6, 1]]);
  });
});

describe('Priest', () => {
  it('Holy Nova hits enemies for 2 and heals friends for 2', () => {
    const s = ready('PRIEST');
    s.players[0].hp = 20;
    const own = putMinion(s, 0, YETI);
    own.damage = 3;
    const e = putMinion(s, 1, YETI);
    const r = play(s, 'VAN_CS1_112');
    expect([r.players[0].hp, r.players[1].hp, get(r, own)!.damage, get(r, e)!.damage]).toEqual([22, 28, 1, 2]);
  });

  it('Inner Fire sets Attack equal to Health', () => {
    const s = ready('PRIEST');
    const m = putMinion(s, 0, YETI);
    m.damage = 1;
    expect(stats(get(play(s, 'VAN_CS1_129', at(m)), m))).toEqual([4, 4]);
    const n = putMinion(s, 0, RAPTOR);
    expect(stats(get(play(s, 'VAN_CS1_129', at(n)), n))).toEqual([2, 2]);
  });

  it('Holy Smite deals 2', () => {
    expect(play(ready('PRIEST'), 'VAN_CS1_130', face(1)).players[1].hp).toBe(28);
  });

  it('Mind Vision copies a card from the enemy hand', () => {
    const s = ready('PRIEST');
    giveCard(s, 1, 'VAN_EX1_543');
    const r = play(s, 'VAN_CS2_003');
    expect(handIds(r, 0)).toEqual(['VAN_EX1_543']);
    expect(handIds(r, 1)).toEqual(['VAN_EX1_543']);
    expect(play(ready('PRIEST'), 'VAN_CS2_003').players[0].hand).toHaveLength(0);
  });

  it('Shadow Word: Pain kills only 3 Attack or less', () => {
    const s = ready('PRIEST');
    const lo = putMinion(s, 1, RAPTOR);
    const hi = putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_CS2_234')).toEqual([at(lo)]);
    expect(ids(play(s, 'VAN_CS2_234', at(lo)), 1)).toEqual([YETI]);
    void hi;
  });

  it('Shadow Word: Death kills only 5 Attack or more', () => {
    const s = ready('PRIEST');
    putMinion(s, 1, YETI);
    const hi = putMinion(s, 1, OGRE);
    expect(targetsOf(s, 'VAN_EX1_622')).toEqual([at(hi)]);
    expect(ids(play(s, 'VAN_EX1_622', at(hi)), 1)).toEqual([YETI]);
  });

  it('Divine Spirit doubles current Health', () => {
    const s = ready('PRIEST');
    const m = putMinion(s, 0, YETI);
    m.damage = 2;
    const r = get(play(s, 'VAN_CS2_236', at(m)), m)!;
    expect([r.attack, r.maxHealth, r.maxHealth - r.damage]).toEqual([4, 8, 6]);
  });

  it('Mind Blast hits only the enemy hero, for 5', () => {
    expect(play(ready('PRIEST'), 'VAN_DS1_233').players[1].hp).toBe(25);
  });

  it('Cabal Shadow Priest steals an enemy with 2 or less Attack', () => {
    const s = ready('PRIEST');
    const lo = putMinion(s, 1, 'VAN_CS2_120');
    putMinion(s, 1, RAPTOR);
    expect(targetsOf(s, 'VAN_EX1_091')).toEqual([at(lo)]);
    const r = play(s, 'VAN_EX1_091', at(lo));
    expect(ids(r, 0)).toEqual(['VAN_EX1_091', 'VAN_CS2_120']);
  });

  it('Lightspawn attack always matches its health', () => {
    const s = ready('PRIEST');
    const m = putMinion(s, 0, 'VAN_EX1_335');
    expect(m.attack).toBe(5);
    expect(get(play(s, MOONFIRE, at(m)), m)!.attack).toBe(4);
  });

  it('Circle of Healing heals every minion for 4 but no hero', () => {
    const s = ready('PRIEST');
    s.players[0].hp = 20;
    const a = putMinion(s, 0, OGRE);
    const b = putMinion(s, 1, OGRE);
    a.damage = 5;
    b.damage = 2;
    const r = play(s, 'VAN_EX1_621');
    expect([get(r, a)!.damage, get(r, b)!.damage, r.players[0].hp]).toEqual([1, 0, 20]);
  });

  it('Temple Enforcer gives a friendly minion +3 Health', () => {
    const s = ready('PRIEST');
    const m = putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_EX1_623')).toEqual([at(m)]);
    expect(stats(get(play(s, 'VAN_EX1_623', at(m)), m))).toEqual([4, 8]);
  });

  it('Holy Fire deals 5 and heals its hero for 5', () => {
    const s = ready('PRIEST');
    s.players[0].hp = 20;
    const r = play(s, 'VAN_EX1_624', face(1));
    expect([r.players[0].hp, r.players[1].hp]).toEqual([25, 25]);
  });

  it('Mass Dispel silences every enemy minion and draws', () => {
    const s = ready('PRIEST');
    const e = putMinion(s, 1, 'VAN_CS1_042');
    const own = putMinion(s, 0, 'VAN_CS1_042');
    const r = play(s, 'VAN_EX1_626');
    expect([get(r, e)!.silenced, get(r, own)!.silenced, r.players[0].hand.length]).toEqual([true, false, 1]);
  });
});

void canPlay; void FIREBALL; void COIN;
