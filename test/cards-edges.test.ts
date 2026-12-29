// Edge cases for Classic cards: spell damage, Silence, full boards and empty hands, as in June 2014.
import { describe, expect, it } from 'vitest';
import { effectiveCost } from '../src/engine/game';
import {
  at, attack, AXE, canAttack, COIN, costIn, end, equip, face, FIREBALL, get, giveCard, handIds, HERO_ATTACKER, ids,
  MOONFIRE, OGRE, play, putMinion, RAPTOR, ready, seeds, stats, WISP, YETI,
} from './cardkit';

const KOBOLD = 'VAN_CS2_142'; // Kobold Geomancer, Spell Damage +1
const SILENCE = 'VAN_EX1_332';

describe('spell damage on Classic spells', () => {
  it('adds to every damage number on a spell', () => {
    const cases: [string, number][] = [
      ['VAN_CS1_130', 3], ['VAN_DS1_185', 3], ['VAN_CS2_094', 4], ['VAN_EX1_278', 2], ['VAN_EX1_279', 11],
      ['VAN_EX1_241', 6], ['VAN_EX1_308', 5], ['VAN_EX1_624', 6], ['VAN_EX1_408', 5], ['VAN_CS2_037', 2],
    ];
    for (const [id, dmg] of cases) {
      const s = ready();
      putMinion(s, 0, KOBOLD);
      expect([id, 30 - play(s, id, face(1)).players[1].hp]).toEqual([id, dmg]);
    }
  });

  it('boosts spells that only hit the enemy hero', () => {
    for (const [id, dmg] of [['VAN_DS1_233', 6], ['VAN_EX1_137', 3]] as const) {
      const s = ready();
      putMinion(s, 0, KOBOLD);
      expect([id, 30 - play(s, id).players[1].hp]).toEqual([id, dmg]);
    }
  });

  it('does not boost healing on Holy Nova or Holy Fire', () => {
    const s = ready('PRIEST');
    putMinion(s, 0, KOBOLD);
    s.players[0].hp = 10;
    let r = play(s, 'VAN_CS1_112');
    expect([r.players[0].hp, r.players[1].hp]).toEqual([12, 27]);
    r = play(r, 'VAN_EX1_624', face(1));
    expect([r.players[0].hp, r.players[1].hp]).toEqual([17, 21]);
  });

  it('boosts both parts of Swipe', () => {
    const s = ready('DRUID');
    putMinion(s, 0, KOBOLD);
    const m = putMinion(s, 1, OGRE);
    const r = play(s, 'VAN_CS2_012', at(m));
    expect([get(r, m)!.damage, r.players[1].hp]).toEqual([5, 28]);
  });

  it('adds a missile to Avenging Wrath', () => {
    const s = ready('PALADIN');
    putMinion(s, 0, KOBOLD);
    expect(play(s, 'VAN_EX1_384').players[1].hp).toBe(21);
  });

  it('makes Lightning Storm deal 3 or 4', () => {
    seeds(8, (i) => {
      const s = ready('SHAMAN');
      s.rngState += i;
      putMinion(s, 0, KOBOLD);
      const m = putMinion(s, 1, OGRE);
      expect([3, 4]).toContain(get(play(s, 'VAN_EX1_259'), m)!.damage);
    });
  });

  it('boosts Hellfire on every character', () => {
    const s = ready('WARLOCK');
    putMinion(s, 0, 'VAN_CS2_155');
    const e = putMinion(s, 1, OGRE);
    const r = play(s, 'VAN_CS2_062');
    expect([r.players[0].hp, r.players[1].hp, get(r, e)!.damage]).toEqual([26, 26, 4]);
  });

  it('boosts Cleave, Forked Lightning, Kill Command and Mortal Coil', () => {
    for (const id of ['VAN_CS2_114', 'VAN_EX1_251']) {
      const s = ready();
      putMinion(s, 0, KOBOLD);
      putMinion(s, 1, OGRE);
      putMinion(s, 1, OGRE);
      expect([id, play(s, id).players[1].board.map((m) => m.damage)]).toEqual([id, [3, 3]]);
    }
    const s = ready('HUNTER');
    putMinion(s, 0, KOBOLD);
    expect(play(s, 'VAN_EX1_539', face(1)).players[1].hp).toBe(26);
    const t = ready('WARLOCK');
    putMinion(t, 0, KOBOLD);
    const m = putMinion(t, 1, RAPTOR);
    const r = play(t, 'VAN_EX1_302', at(m));
    expect([r.players[1].board.length, r.players[0].hand.length]).toEqual([0, 1]);
  });

  it('does not boost Betrayal, which is minion damage', () => {
    const s = ready('ROGUE');
    putMinion(s, 0, KOBOLD);
    const a = putMinion(s, 1, OGRE);
    const b = putMinion(s, 1, RAPTOR);
    expect(get(play(s, 'VAN_EX1_126', at(b)), a)!.damage).toBe(3);
  });
});

describe('Silence on Classic minions', () => {
  it('removes a Hunter\'s Mark or Equality health change', () => {
    for (const id of ['VAN_CS2_084', 'VAN_EX1_619']) {
      const s = ready();
      const m = putMinion(s, 1, OGRE);
      const r = play(play(s, id, id === 'VAN_CS2_084' ? at(m) : undefined), SILENCE, at(m));
      expect([id, stats(get(r, m))]).toEqual([id, [6, 7]]);
    }
  });

  it('removes Aldor Peacekeeper and Inner Fire attack changes', () => {
    const s = ready();
    const m = putMinion(s, 1, OGRE);
    expect(stats(get(play(play(s, 'VAN_EX1_382', at(m)), SILENCE, at(m)), m))).toEqual([6, 7]);
    const t = ready();
    const n = putMinion(t, 0, 'VAN_CS2_120');
    expect(stats(get(play(play(t, 'VAN_CS1_129', at(n)), SILENCE, at(n)), n))).toEqual([2, 3]);
  });

  it('turns a silenced Lightspawn back to 0 Attack', () => {
    const s = ready();
    const m = putMinion(s, 1, 'VAN_EX1_335');
    expect(get(play(s, SILENCE, at(m)), m)!.attack).toBe(0);
  });

  it('lets a silenced Ragnaros attack and stops his end-of-turn shot', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_298');
    const r = play(s, SILENCE, at(m));
    expect(canAttack(r, m)).toBe(true);
    expect(end(r).players[1].hp).toBe(30);
  });

  it('stops deathrattles and auras', () => {
    const s = ready();
    const c = putMinion(s, 0, 'VAN_EX1_110');
    let r = play(s, SILENCE, at(c));
    r = play(r, FIREBALL, at(c));
    expect(r.players[0].board).toHaveLength(0);
    const t = ready();
    const w = putMinion(t, 0, 'VAN_EX1_162');
    putMinion(t, 0, WISP);
    expect(play(t, SILENCE, at(w)).players[0].board[1].attack).toBe(1);
  });

  it('restores the printed stats Crazed Alchemist swapped', () => {
    const s = ready();
    const m = putMinion(s, 1, OGRE);
    expect(stats(get(play(play(s, 'VAN_EX1_059', at(m)), SILENCE, at(m)), m))).toEqual([6, 7]);
  });

  it('keeps the form Druid of the Claw chose', () => {
    const r = play(ready('DRUID'), 'VAN_EX1_165', undefined, 1);
    const m = r.players[0].board[0];
    expect(stats(get(play(r, SILENCE, at(m)), m))).toEqual([4, 6]);
  });

  it('gives Druid of the Claw back the stats of its form', () => {
    for (const [choice, health] of [[0, 4], [1, 6]] as const) {
      let r = play(ready('DRUID'), 'VAN_EX1_165', undefined, choice);
      const m = r.players[0].board[0];
      r = play(r, 'VAN_CS2_084', at(m)); // Hunter's Mark
      expect(stats(get(r, m))).toEqual([4, 1]);
      expect(stats(get(play(r, SILENCE, at(m)), m))).toEqual([4, health]);
    }
  });

  it('keeps the form of a Druid of the Claw returned to hand', () => {
    let r = play(ready('DRUID'), 'VAN_EX1_165', undefined, 1);
    r = play(r, 'VAN_EX1_049', at(r.players[0].board[0])); // Youthful Brewmaster
    expect(handIds(r, 0)).toEqual(['VAN_EX1_165t2']);
    r = play(r, 'VAN_EX1_165t2');
    const bear = r.players[0].board.find((m) => m.cardId === 'VAN_EX1_165t2')!;
    expect(stats(bear)).toEqual([4, 6]);
    expect(bear.taunt).toBe(true);
  });

  it('removes Enrage and Windfury', () => {
    const s = ready();
    const g = putMinion(s, 1, 'VAN_EX1_414');
    g.damage = 1;
    let r = play(s, SILENCE, at(g));
    expect(get(r, g)!.attack).toBe(4);
    const t = ready();
    const m = putMinion(t, 0, YETI);
    r = play(play(t, 'VAN_EX1_587', at(m)), SILENCE, at(m));
    expect(get(r, m)!.windfury).toBe(false);
  });

  it('removes a Divine Spirit buff without killing the minion', () => {
    const s = ready();
    const m = putMinion(s, 0, YETI);
    let r = play(s, 'VAN_CS2_236', at(m));
    r = play(r, MOONFIRE, at(m));
    r = play(r, SILENCE, at(m));
    expect(stats(get(r, m))).toEqual([4, 5]);
  });

  it('stops an Alarm-o-Bot from swapping', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_006');
    giveCard(s, 0, OGRE);
    const r = end(end(play(s, SILENCE, at(m))));
    expect(ids(r, 0)).toEqual(['VAN_EX1_006']);
  });
});

describe('Classic cards at the limits', () => {
  it('summoning battlecries add nothing to a full board', () => {
    for (const id of ['VAN_CS2_151', 'VAN_CS2_196', 'VAN_EX1_506', 'VAN_EX1_562']) {
      const s = ready();
      for (let i = 0; i < 6; i++) putMinion(s, 0, WISP);
      expect([id, play(s, id).players[0].board.length]).toEqual([id, 7]);
    }
  });

  it('Leeroy gives no Whelps to a full enemy board', () => {
    const s = ready();
    for (let i = 0; i < 6; i++) putMinion(s, 1, WISP);
    expect(play(s, 'VAN_EX1_116').players[1].board).toHaveLength(7);
  });

  it('Sylvanas steals nothing when the enemy board is empty', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_016');
    expect(play(s, FIREBALL, at(m)).players[0].board).toHaveLength(0);
  });

  it('Doomguard and Soulfire still work with a short hand', () => {
    const s = ready('WARLOCK');
    giveCard(s, 0, WISP);
    expect(play(s, 'VAN_EX1_310').players[0].hand).toHaveLength(0);
    expect(play(ready('WARLOCK'), 'VAN_EX1_308', face(1)).players[1].hp).toBe(26);
  });

  it('Void Terror at the edge eats only its one neighbour', () => {
    const s = ready('WARLOCK');
    putMinion(s, 0, YETI);
    putMinion(s, 0, WISP);
    const r = play(s, 'VAN_EX1_304', undefined, undefined, 0);
    expect(ids(r, 0)).toEqual(['VAN_EX1_304', WISP]);
    expect(stats(r.players[0].board[0])).toEqual([7, 8]);
  });

  it('Betrayal on an edge minion hits only its one neighbour', () => {
    const s = ready('ROGUE');
    const a = putMinion(s, 1, RAPTOR);
    const b = putMinion(s, 1, OGRE);
    const r = play(s, 'VAN_EX1_126', at(a));
    expect(get(r, b)!.damage).toBe(3);
  });

  it('Sea Giant and Dread Corsair never cost less than 0', () => {
    const s = ready();
    for (let i = 0; i < 7; i++) putMinion(s, 0, WISP);
    for (let i = 0; i < 7; i++) putMinion(s, 1, WISP);
    expect(costIn(s, 0, 'VAN_EX1_586')).toBe(0);
    const t = ready();
    equip(t, 0, 'VAN_EX1_567', 8, 8);
    expect(costIn(t, 0, 'VAN_NEW1_022')).toBe(0);
  });

  it('two Pint-Sized Summoners stack', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_076');
    putMinion(s, 0, 'VAN_EX1_076');
    expect(costIn(s, 0, YETI)).toBe(2);
  });

  it('Millhouse also makes enemy Secrets free', () => {
    const r = end(play(ready(), 'VAN_NEW1_029'));
    expect(costIn(r, 1, 'VAN_EX1_289')).toBe(0);
  });

  it('Mind Vision and Lorewalker Cho give nothing to a full hand', () => {
    const s = ready('PRIEST');
    putMinion(s, 1, 'VAN_EX1_100');
    for (let i = 0; i < 10; i++) giveCard(s, 1, WISP);
    expect(play(s, COIN).players[1].hand).toHaveLength(10);
  });

  it('Brawl can spare a minion on either side', () => {
    const sides = new Set<number>();
    seeds(30, (i) => {
      const s = ready('WARRIOR');
      s.rngState += i;
      putMinion(s, 0, YETI);
      putMinion(s, 1, YETI);
      const r = play(s, 'VAN_EX1_407');
      sides.add(r.players[0].board.length);
    });
    expect([...sides].sort()).toEqual([0, 1]);
  });

  it('Blade Flurry uses the weapon attack including Captain Greenskin', () => {
    const s = ready('ROGUE');
    equip(s, 0, AXE, 3, 2);
    const r = play(play(s, 'VAN_NEW1_024'), 'VAN_CS2_233');
    expect(r.players[1].hp).toBe(26);
  });

  it('Gladiator\'s Longbow leaves the hero hittable outside its own attacks', () => {
    const s = ready('HUNTER');
    equip(s, 0, 'VAN_DS1_188', 5, 2);
    expect(play(s, MOONFIRE, face(0)).players[0].hp).toBe(29);
  });

  it('Deathwing kills minions with Divine Shield', () => {
    const s = ready();
    putMinion(s, 1, 'VAN_EX1_032');
    expect(play(s, 'VAN_NEW1_030').players[1].board).toHaveLength(0);
  });

  it('Shadowstep\'s discount survives into later turns', () => {
    const s = ready('ROGUE');
    const m = putMinion(s, 0, YETI);
    const r = end(end(play(s, 'VAN_EX1_144', at(m))));
    expect(r.players[0].hand.find((h) => h.cardId === YETI)!.costMod).toBe(-2);
  });

  it('Shadowstep cannot make a minion cost less than 0', () => {
    const s = ready('ROGUE');
    const m = putMinion(s, 0, WISP);
    const r = play(s, 'VAN_EX1_144', at(m));
    expect(costIn(r, 0, WISP) >= 0 && effectiveCost(r, 0, r.players[0].hand[0])).toBe(0);
  });

  it('a frozen hero cannot use Claw to attack', () => {
    const s = ready('DRUID');
    s.players[0].heroFrozen = true;
    const r = play(s, 'VAN_CS2_005');
    expect(canAttack(r, HERO_ATTACKER)).toBe(false);
  });

  it('a hero with Heroic Strike and a weapon adds both', () => {
    const s = ready('WARRIOR');
    equip(s, 0, AXE, 3, 2);
    expect(attack(play(s, 'VAN_CS2_105'), HERO_ATTACKER, face(1)).players[1].hp).toBe(23);
  });

  it('Acolyte of Pain does not draw when its Divine Shield absorbs a hit', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_007');
    m.divineShield = true;
    expect(play(s, MOONFIRE, at(m)).players[0].hand).toHaveLength(0);
  });

  it('Gurubashi Berserker and Frothing Berserker ignore a popped Divine Shield', () => {
    const s = ready();
    const g = putMinion(s, 0, 'VAN_EX1_399');
    const f = putMinion(s, 0, 'VAN_EX1_604');
    g.divineShield = true;
    const r = play(s, MOONFIRE, at(g));
    expect([get(r, g)!.attack, get(r, f)!.attack]).toEqual([2, 2]);
  });

  it('Headcrack returns only once even if comboed late', () => {
    const r = play(play(ready('ROGUE'), COIN), 'VAN_EX1_137');
    const n = end(end(r));
    expect(handIds(n, 0).filter((x) => x === 'VAN_EX1_137')).toHaveLength(1);
    expect(handIds(end(end(n)), 0).filter((x) => x === 'VAN_EX1_137')).toHaveLength(1);
  });
});
