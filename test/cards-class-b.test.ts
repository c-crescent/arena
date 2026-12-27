// Per-card tests for Classic Rogue, Shaman, Warlock and Warrior cards, checked against June 2014 behaviour.
import { describe, expect, it } from 'vitest';
import { apply, effectiveCost } from '../src/engine/game';
import {
  at, attack, AXE, canAttack, canPlay, COIN, costIn, DAGGER, end, equip, face, FIREBALL, get, giveCard, handIds,
  HERO_ATTACKER, ids, MOONFIRE, OGRE, play, putMinion, RAPTOR, ready, seeds, stats, targetsOf, WISP, YETI,
} from './cardkit';

describe('Rogue', () => {
  it('Backstab hits only an undamaged minion, for 2', () => {
    const s = ready('ROGUE');
    const a = putMinion(s, 1, YETI);
    const b = putMinion(s, 1, YETI);
    b.damage = 1;
    expect(targetsOf(s, 'VAN_CS2_072')).toEqual([at(a)]);
    expect(get(play(s, 'VAN_CS2_072', at(a)), a)!.damage).toBe(2);
  });

  it('Sprint draws 4', () => {
    expect(play(ready('ROGUE'), 'VAN_CS2_077').players[0].hand).toHaveLength(4);
  });

  it('Blade Flurry breaks the weapon and deals its attack to every enemy', () => {
    const s = ready('ROGUE');
    expect(canPlay(s, 'VAN_CS2_233')).toBe(false);
    equip(s, 0, AXE, 3, 2);
    const e = putMinion(s, 1, YETI);
    const own = putMinion(s, 0, YETI);
    const r = play(s, 'VAN_CS2_233');
    expect(r.players[0].weapon).toBeNull();
    expect([get(r, e)!.damage, get(r, own)!.damage, r.players[1].hp, r.players[0].hp]).toEqual([3, 0, 27, 30]);
  });

  it('Betrayal makes an enemy minion hit its neighbours', () => {
    const s = ready('ROGUE');
    const a = putMinion(s, 1, YETI);
    const b = putMinion(s, 1, RAPTOR);
    const c = putMinion(s, 1, YETI);
    const r = play(s, 'VAN_EX1_126', at(b));
    expect([get(r, a)!.damage, get(r, b)!.damage, get(r, c)!.damage]).toEqual([3, 0, 3]);
  });

  it('Defias Ringleader adds a 2/1 Bandit only with Combo', () => {
    expect(ids(play(ready('ROGUE'), 'VAN_EX1_131'), 0)).toEqual(['VAN_EX1_131']);
    const r = play(play(ready('ROGUE'), COIN), 'VAN_EX1_131');
    expect(r.players[0].board.map(stats)).toEqual([[3, 2], [2, 1]]);
  });

  it('Perdition\'s Blade deals 1, or 2 with Combo', () => {
    expect(play(ready('ROGUE'), 'VAN_EX1_133', face(1)).players[1].hp).toBe(29);
    expect(play(play(ready('ROGUE'), COIN), 'VAN_EX1_133', face(1)).players[1].hp).toBe(28);
  });

  it('SI:7 Agent deals 2 only with Combo', () => {
    expect(targetsOf(ready('ROGUE'), 'VAN_EX1_134')).toEqual([]);
    expect(play(play(ready('ROGUE'), COIN), 'VAN_EX1_134', face(1)).players[1].hp).toBe(28);
  });

  it('Headcrack deals 2 to the enemy hero and with Combo comes back next turn', () => {
    let r = play(ready('ROGUE'), 'VAN_EX1_137');
    expect(r.players[1].hp).toBe(28);
    expect(handIds(end(end(r)), 0)).not.toContain('VAN_EX1_137');
    r = play(play(ready('ROGUE'), COIN), 'VAN_EX1_137');
    expect(handIds(r, 0)).not.toContain('VAN_EX1_137');
    expect(handIds(end(end(r)), 0)).toContain('VAN_EX1_137');
  });

  it('Shadowstep returns a friendly minion that then costs 2 less', () => {
    const s = ready('ROGUE');
    const m = putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_EX1_144')).toEqual([at(m)]);
    const r = play(s, 'VAN_EX1_144', at(m));
    expect(handIds(r, 0)).toEqual([YETI]);
    expect(effectiveCost(r, 0, r.players[0].hand[0])).toBe(2);
  });

  it('Preparation takes 3 off the next spell this turn only', () => {
    const s = play(ready('ROGUE'), 'VAN_EX1_145');
    expect([costIn(s, 0, FIREBALL), costIn(s, 0, YETI)]).toEqual([1, 4]);
    const r = play(s, COIN);
    expect(costIn(r, 0, FIREBALL)).toBe(4);
    expect(costIn(end(end(play(ready('ROGUE'), 'VAN_EX1_145'))), 0, FIREBALL)).toBe(4);
  });

  it('Shiv deals 1 and draws', () => {
    const r = play(ready('ROGUE'), 'VAN_EX1_278', face(1));
    expect([r.players[1].hp, r.players[0].hand.length]).toEqual([29, 1]);
  });

  it('Sap returns an enemy minion to its owner hand', () => {
    const s = ready('ROGUE');
    const e = putMinion(s, 1, YETI);
    putMinion(s, 0, YETI);
    expect(targetsOf(s, 'VAN_EX1_581')).toEqual([at(e)]);
    const r = play(s, 'VAN_EX1_581', at(e));
    expect([r.players[1].board.length, handIds(r, 1)]).toEqual([0, [YETI]]);
  });

  it('Vanish returns every minion to its owner hand', () => {
    const s = ready('ROGUE');
    putMinion(s, 0, WISP);
    putMinion(s, 1, YETI);
    const r = play(s, 'VAN_NEW1_004');
    expect([r.players[0].board.length, r.players[1].board.length, handIds(r, 0), handIds(r, 1)]).toEqual([0, 0, [WISP], [YETI]]);
  });

  it('Vanish destroys minions that do not fit in a full hand', () => {
    const s = ready('ROGUE');
    putMinion(s, 1, YETI);
    for (let i = 0; i < 10; i++) giveCard(s, 1, WISP);
    const r = play(s, 'VAN_NEW1_004');
    expect([r.players[1].board.length, r.players[1].hand.length]).toEqual([0, 10]);
  });

  it('Kidnapper returns a minion only with Combo', () => {
    const s = ready('ROGUE');
    putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_NEW1_005')).toEqual([]);
    const t = play(ready('ROGUE'), COIN);
    const e = putMinion(t, 1, YETI);
    expect(handIds(play(t, 'VAN_NEW1_005', at(e)), 1)).toEqual([YETI]);
  });

  it('Master of Disguise gives a friendly minion Stealth', () => {
    const s = ready('ROGUE');
    const m = putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_NEW1_014')).toEqual([at(m)]);
    const r = play(s, 'VAN_NEW1_014', at(m));
    expect(get(r, m)!.stealth).toBe(true);
    expect(get(end(end(r)), m)!.stealth).toBe(true);
  });
});

describe('Shaman', () => {
  it('Frost Shock deals 1 to an enemy and freezes it', () => {
    const s = ready('SHAMAN');
    const own = putMinion(s, 0, YETI);
    expect(targetsOf(s, 'VAN_CS2_037').some((t) => t.kind === 'minion' && t.iid === own.iid)).toBe(false);
    const r = play(s, 'VAN_CS2_037', face(1));
    expect([r.players[1].hp, r.players[1].heroFrozen]).toEqual([29, true]);
  });

  it('Fire Elemental deals 3', () => {
    expect(play(ready('SHAMAN'), 'VAN_CS2_042', face(1)).players[1].hp).toBe(27);
  });

  it('Rockbiter Weapon gives a friendly character +3 Attack for the turn', () => {
    const s = ready('SHAMAN');
    const m = putMinion(s, 0, WISP);
    const r = play(s, 'VAN_CS2_045', at(m));
    expect(get(r, m)!.attack).toBe(4);
    expect(get(end(r), m)!.attack).toBe(1);
    const h = play(ready('SHAMAN'), 'VAN_CS2_045', face(0));
    expect(attack(h, HERO_ATTACKER, face(1)).players[1].hp).toBe(27);
  });

  it('Bloodlust gives friendly minions +3 Attack for the turn', () => {
    const s = ready('SHAMAN');
    const m = putMinion(s, 0, WISP);
    const e = putMinion(s, 1, WISP);
    const r = play(s, 'VAN_CS2_046');
    expect([get(r, m)!.attack, get(r, e)!.attack, get(end(r), m)!.attack]).toEqual([4, 1, 1]);
  });

  it('Far Sight draws a card that costs 3 less', () => {
    const r = play(ready('SHAMAN'), 'VAN_CS2_053');
    expect(effectiveCost(r, 0, r.players[0].hand[0])).toBe(1);
  });

  it('Lava Burst deals 5 and overloads 2', () => {
    const r = play(ready('SHAMAN'), 'VAN_EX1_241', face(1));
    expect([r.players[1].hp, r.players[0].overloadPending]).toEqual([25, 2]);
    const n = end(end(r)).players[0];
    expect(n.overloadLocked).toBe(2);
  });

  it('Overload cards lock their crystals next turn', () => {
    for (const [id, n] of [['VAN_EX1_243', 2], ['VAN_EX1_250', 3], ['VAN_EX1_247', 1], ['VAN_EX1_567', 2]] as const) {
      expect([id, play(ready('SHAMAN'), id).players[0].overloadPending]).toEqual([id, n]);
    }
  });

  it('Dust Devil and Doomhammer have Windfury', () => {
    expect(play(ready('SHAMAN'), 'VAN_EX1_243').players[0].board[0].windfury).toBe(true);
    let r = play(ready('SHAMAN'), 'VAN_EX1_567');
    expect(r.players[0].weapon).toMatchObject({ attack: 2, durability: 8 });
    r = attack(attack(r, HERO_ATTACKER, face(1)), HERO_ATTACKER, face(1));
    expect(r.players[1].hp).toBe(26);
  });

  it('Earth Elemental has Taunt', () => {
    expect(play(ready('SHAMAN'), 'VAN_EX1_250').players[0].board[0].taunt).toBe(true);
  });

  it('Totemic Might gives only Totems +2 Health', () => {
    const s = ready('SHAMAN');
    const t = putMinion(s, 0, 'VAN_CS2_050');
    const y = putMinion(s, 0, YETI);
    const r = play(s, 'VAN_EX1_244');
    expect([stats(get(r, t)), stats(get(r, y))]).toEqual([[1, 3], [4, 5]]);
  });

  it('Earth Shock silences and then deals 1', () => {
    const s = ready('SHAMAN');
    const m = putMinion(s, 1, 'VAN_EX1_023');
    const r = get(play(s, 'VAN_EX1_245', at(m)), m)!;
    expect([r.silenced, r.divineShield, r.damage]).toEqual([true, false, 1]);
  });

  it('Forked Lightning needs two enemy minions and hits two of them for 2', () => {
    const s = ready('SHAMAN');
    putMinion(s, 1, YETI);
    expect(canPlay(s, 'VAN_EX1_251')).toBe(false);
    putMinion(s, 1, YETI);
    putMinion(s, 1, YETI);
    const r = play(s, 'VAN_EX1_251');
    expect(r.players[1].board.map((m) => m.damage).sort()).toEqual([0, 2, 2]);
    expect(r.players[0].overloadPending).toBe(2);
  });

  it('Unbound Elemental grows from each Overload card', () => {
    const s = ready('SHAMAN');
    const m = putMinion(s, 0, 'VAN_EX1_258');
    let r = play(s, 'VAN_EX1_241', face(1));
    r = play(r, 'VAN_EX1_243');
    expect(stats(get(r, m))).toEqual([4, 6]);
    expect(stats(get(play(r, COIN), m))).toEqual([4, 6]);
  });

  it('Lightning Storm deals 2 or 3 to each enemy minion', () => {
    const seen = new Set<number>();
    seeds(10, (i) => {
      const s = ready('SHAMAN');
      s.rngState += i;
      const own = putMinion(s, 0, OGRE);
      for (let k = 0; k < 3; k++) putMinion(s, 1, OGRE);
      const r = play(s, 'VAN_EX1_259');
      for (const m of r.players[1].board) { expect([2, 3]).toContain(m.damage); seen.add(m.damage); }
      expect([get(r, own)!.damage, r.players[1].hp, r.players[0].overloadPending]).toEqual([0, 30, 2]);
    });
    expect([...seen].sort()).toEqual([2, 3]);
  });

  it('Windspeaker gives a friendly minion Windfury', () => {
    const s = ready('SHAMAN');
    const m = putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_EX1_587')).toEqual([at(m)]);
    expect(get(play(s, 'VAN_EX1_587', at(m)), m)!.windfury).toBe(true);
  });

  it('Al\'Akir has Charge, Divine Shield, Taunt and Windfury', () => {
    const r = play(ready('SHAMAN'), 'VAN_NEW1_010');
    expect(r.players[0].board[0]).toMatchObject({ charge: true, divineShield: true, taunt: true, windfury: true });
    expect(attack(attack(r, r.players[0].board[0], face(1)), r.players[0].board[0], face(1)).players[1].hp).toBe(24);
  });
});

describe('Warlock', () => {
  it('Hellfire deals 3 to every character', () => {
    const s = ready('WARLOCK');
    const a = putMinion(s, 0, YETI);
    const b = putMinion(s, 1, YETI);
    const r = play(s, 'VAN_CS2_062');
    expect([r.players[0].hp, r.players[1].hp, get(r, a)!.damage, get(r, b)!.damage]).toEqual([27, 27, 3, 3]);
  });

  it('Mortal Coil deals 1 to a minion and draws if it dies', () => {
    const s = ready('WARLOCK');
    const w = putMinion(s, 1, WISP);
    const y = putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_EX1_302').every((t) => t.kind === 'minion')).toBe(true);
    let r = play(s, 'VAN_EX1_302', at(y));
    expect(r.players[0].hand).toHaveLength(0);
    r = play(r, 'VAN_EX1_302', at(w));
    expect(r.players[0].hand).toHaveLength(1);
  });

  it('Shadowflame destroys a friendly minion and deals its Attack to enemy minions', () => {
    const s = ready('WARLOCK');
    const own = putMinion(s, 0, YETI);
    const e = putMinion(s, 1, OGRE);
    expect(targetsOf(s, 'VAN_EX1_303')).toEqual([at(own)]);
    const r = play(s, 'VAN_EX1_303', at(own));
    expect([r.players[0].board.length, get(r, e)!.damage, r.players[1].hp]).toEqual([0, 4, 30]);
  });

  it('Void Terror eats its neighbours and gains their stats', () => {
    const s = ready('WARLOCK');
    putMinion(s, 0, WISP);
    putMinion(s, 0, YETI);
    putMinion(s, 0, RAPTOR);
    const r = play(s, 'VAN_EX1_304', undefined, undefined, 2);
    expect(ids(r, 0)).toEqual([WISP, 'VAN_EX1_304']);
    expect(stats(r.players[0].board[1])).toEqual([10, 10]);
  });

  it('Soulfire deals 4 and discards a random card', () => {
    const s = ready('WARLOCK');
    giveCard(s, 0, WISP);
    const r = play(s, 'VAN_EX1_308', face(1));
    expect([r.players[1].hp, r.players[0].hand.length]).toEqual([26, 0]);
  });

  it('Siphon Soul destroys a minion and heals its hero for 3', () => {
    const s = ready('WARLOCK');
    s.players[0].hp = 20;
    const m = putMinion(s, 1, OGRE);
    const r = play(s, 'VAN_EX1_309', at(m));
    expect([r.players[1].board.length, r.players[0].hp]).toEqual([0, 23]);
  });

  it('Doomguard has Charge and discards two random cards', () => {
    const s = ready('WARLOCK');
    for (let i = 0; i < 3; i++) giveCard(s, 0, WISP);
    const r = play(s, 'VAN_EX1_310');
    expect(r.players[0].hand).toHaveLength(1);
    expect(canAttack(r, r.players[0].board[0])).toBe(true);
  });

  it('Twisting Nether destroys every minion', () => {
    const s = ready('WARLOCK');
    putMinion(s, 0, YETI);
    putMinion(s, 1, 'VAN_EX1_032');
    const r = play(s, 'VAN_EX1_312');
    expect([r.players[0].board.length, r.players[1].board.length]).toEqual([0, 0]);
  });

  it('Pit Lord deals 5 to its own hero', () => {
    expect(play(ready('WARLOCK'), 'VAN_EX1_313').players[0].hp).toBe(25);
  });

  it('Sense Demons draws two Demons, or gives Worthless Imps when there are none', () => {
    const s = ready('WARLOCK');
    s.players[0].deck[5].cardId = 'VAN_CS2_065';
    s.players[0].deck[9].cardId = 'VAN_CS2_065';
    s.players[0].deck[12].cardId = 'VAN_CS2_065';
    let r = play(s, 'VAN_EX1_317');
    expect(handIds(r, 0)).toEqual(['VAN_CS2_065', 'VAN_CS2_065']);
    expect(r.players[0].deck).toHaveLength(s.players[0].deck.length - 2);
    r = play(ready('WARLOCK'), 'VAN_EX1_317');
    expect(handIds(r, 0)).toEqual(['EX1_317t', 'EX1_317t']);
  });
});

describe('Warrior', () => {
  it('Heroic Strike gives the hero +4 Attack for the turn', () => {
    const r = play(ready('WARRIOR'), 'VAN_CS2_105');
    expect(attack(r, HERO_ATTACKER, face(1)).players[1].hp).toBe(26);
  });

  it('Cleave needs two enemy minions and hits two of them for 2', () => {
    const s = ready('WARRIOR');
    putMinion(s, 1, YETI);
    expect(canPlay(s, 'VAN_CS2_114')).toBe(false);
    putMinion(s, 1, YETI);
    const r = play(s, 'VAN_CS2_114');
    expect(r.players[1].board.map((m) => m.damage)).toEqual([2, 2]);
  });

  it('Slam deals 2 to a minion and draws if it survives', () => {
    const s = ready('WARRIOR');
    const w = putMinion(s, 1, RAPTOR);
    const y = putMinion(s, 1, YETI);
    let r = play(s, 'VAN_EX1_391', at(w));
    expect(r.players[0].hand).toHaveLength(0);
    r = play(r, 'VAN_EX1_391', at(y));
    expect(r.players[0].hand).toHaveLength(1);
  });

  it('Battle Rage draws for each damaged friendly character, hero included', () => {
    const s = ready('WARRIOR');
    s.players[0].hp = 29;
    putMinion(s, 0, YETI).damage = 1;
    putMinion(s, 0, YETI);
    putMinion(s, 1, YETI).damage = 1;
    expect(play(s, 'VAN_EX1_392').players[0].hand).toHaveLength(2);
  });

  it('Arathi Weaponsmith equips a 2/2 weapon', () => {
    expect(play(ready('WARRIOR'), 'VAN_EX1_398').players[0].weapon).toMatchObject({ attack: 2, durability: 2 });
  });

  it('Brawl leaves exactly one minion and needs two', () => {
    const s = ready('WARRIOR');
    putMinion(s, 0, YETI);
    expect(canPlay(s, 'VAN_EX1_407')).toBe(false);
    putMinion(s, 1, YETI);
    putMinion(s, 1, WISP);
    const r = play(s, 'VAN_EX1_407');
    expect(r.players[0].board.length + r.players[1].board.length).toBe(1);
  });

  it('Mortal Strike deals 4, or 6 at 12 Health or less', () => {
    expect(play(ready('WARRIOR'), 'VAN_EX1_408', face(1)).players[1].hp).toBe(26);
    const s = ready('WARRIOR');
    s.players[0].hp = 12;
    expect(play(s, 'VAN_EX1_408', face(1)).players[1].hp).toBe(24);
  });

  it('Upgrade! buffs a weapon or equips a 1/3', () => {
    expect(play(ready('WARRIOR'), 'VAN_EX1_409').players[0].weapon).toMatchObject({ attack: 1, durability: 3 });
    const s = ready('WARRIOR');
    equip(s, 0, AXE, 3, 2);
    expect(play(s, 'VAN_EX1_409').players[0].weapon).toMatchObject({ attack: 4, durability: 3 });
  });

  it('Shield Slam deals damage equal to Armor', () => {
    const s = ready('WARRIOR');
    s.players[0].armor = 5;
    const m = putMinion(s, 1, OGRE);
    expect(get(play(s, 'VAN_EX1_410', at(m)), m)!.damage).toBe(5);
    expect(targetsOf(s, 'VAN_EX1_410').every((t) => t.kind === 'minion')).toBe(true);
  });

  it('Grommash Hellscream has Charge', () => {
    const r = play(ready('WARRIOR'), 'VAN_EX1_414');
    expect(canAttack(r, r.players[0].board[0])).toBe(true);
  });

  it('Cruel Taskmaster deals 1 and gives +2 Attack', () => {
    const s = ready('WARRIOR');
    const m = putMinion(s, 0, YETI);
    expect(stats(get(play(s, 'VAN_EX1_603', at(m)), m))).toEqual([6, 4]);
  });

  it('Frothing Berserker gains +1 Attack whenever any minion is hurt', () => {
    const s = ready('WARRIOR');
    const f = putMinion(s, 0, 'VAN_EX1_604');
    putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    expect(get(play(s, 'VAN_CS2_062'), f)!.attack).toBe(5);
    const t = ready('WARRIOR');
    const f2 = putMinion(t, 0, 'VAN_EX1_604');
    putMinion(t, 0, YETI);
    putMinion(t, 1, YETI);
    expect(get(play(t, 'VAN_EX1_400'), f2)!.attack).toBe(5);
  });

  it('Shield Block gives 5 Armor and draws', () => {
    const r = play(ready('WARRIOR'), 'VAN_EX1_606');
    expect([r.players[0].armor, r.players[0].hand.length]).toEqual([5, 1]);
  });

  it('Kor\'kron Elite has Charge', () => {
    const r = play(ready('WARRIOR'), 'VAN_NEW1_011');
    expect(canAttack(r, r.players[0].board[0])).toBe(true);
  });
});

describe('Mage', () => {
  it('Pyroblast deals 10', () => {
    expect(play(ready(), 'VAN_EX1_279', face(1)).players[1].hp).toBe(20);
  });

  it('Ethereal Arcanist grows at end of turn only while a Secret is up', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_274');
    expect(stats(get(end(s), m))).toEqual([3, 3]);
    const t = ready();
    const n = putMinion(t, 0, 'VAN_EX1_274');
    t.players[0].secrets = ['VAN_EX1_289'];
    expect(stats(get(end(t), n))).toEqual([5, 5]);
  });
});

void apply; void DAGGER; void MOONFIRE;
