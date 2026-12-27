// Per-card tests for Classic neutral minions, checked against June 2014 behaviour.
import { describe, expect, it } from 'vitest';
import {
  at, attack, AXE, BOAR, canAttack, canPlay, costIn, equip, face, FIREBALL, get, giveCard, handIds, health, ids,
  MOONFIRE, MURLOC, play, putMinion, RAPTOR, ready, seeds, stats, targetsOf, WISP, YETI, end, COIN,
} from './cardkit';

describe('neutral keyword minions', () => {
  it('printed keywords arrive on the minion', () => {
    const want: [string, Partial<Record<'taunt' | 'charge' | 'divineShield' | 'stealth' | 'windfury', boolean>>][] = [
      ['VAN_CS1_042', { taunt: true }], ['VAN_CS2_127', { taunt: true }], ['VAN_CS2_162', { taunt: true }],
      ['VAN_CS2_187', { taunt: true }], ['VAN_EX1_405', { taunt: true }],
      ['VAN_CS2_131', { charge: true }], ['VAN_CS2_173', { charge: true }], ['VAN_CS2_213', { charge: true }],
      ['VAN_CS2_161', { stealth: true }],
      ['VAN_CS2_169', { windfury: true }], ['VAN_EX1_021', { windfury: true }],
      ['VAN_EX1_020', { divineShield: true }], ['VAN_EX1_023', { divineShield: true }],
      ['VAN_EX1_032', { taunt: true, divineShield: true }], ['VAN_EX1_067', { charge: true, divineShield: true }],
      ['VAN_EX1_390', { taunt: true }],
    ];
    for (const [id, flags] of want) {
      const m = play(ready(), id).players[0].board[0];
      expect([id, m]).toMatchObject([id, flags]);
    }
  });

  it('Charge minions can attack the turn they are played', () => {
    for (const id of ['VAN_CS2_131', 'VAN_CS2_173', 'VAN_CS2_213', 'VAN_EX1_067']) {
      const s = play(ready(), id);
      expect([id, canAttack(s, s.players[0].board[0])]).toEqual([id, true]);
    }
  });

  it('Windfury minions attack twice', () => {
    const s = play(ready(), 'VAN_EX1_021');
    const m = s.players[0].board[0];
    m.summonedTurn = 0;
    const r = attack(attack(s, m, face(1)), m, face(1));
    expect(r.players[1].hp).toBe(26);
    expect(canAttack(r, m)).toBe(false);
  });

  it('Ravenholdt Assassin cannot be targeted while stealthed and loses Stealth on attacking', () => {
    const s = ready();
    const m = putMinion(s, 1, 'VAN_CS2_161');
    expect(targetsOf(s, FIREBALL).some((t) => t.kind === 'minion' && t.iid === m.iid)).toBe(false);
    const own = putMinion(s, 0, 'VAN_CS2_161');
    expect(get(attack(s, own, face(1)), own)!.stealth).toBe(false);
  });

  it('Sunwalker loses its shield before its health', () => {
    const s = ready();
    const m = putMinion(s, 1, 'VAN_EX1_032');
    let r = play(s, FIREBALL, at(m));
    expect(get(r, m)).toMatchObject({ divineShield: false, damage: 0 });
    r = play(r, MOONFIRE, at(m));
    expect(get(r, m)!.damage).toBe(1);
  });
});

describe('neutral battlecries', () => {
  it('Ironforge Rifleman and Stormpike Commando deal 1 and 2 damage', () => {
    for (const [id, dmg] of [['VAN_CS2_141', 1], ['VAN_CS2_150', 2]] as const) {
      const s = ready();
      const m = putMinion(s, 1, YETI);
      expect(get(play(s, id, at(m)), m)!.damage).toBe(dmg);
      expect(play(ready(), id, face(1)).players[1].hp).toBe(30 - dmg);
    }
  });

  it('Gnomish Inventor draws a card', () => {
    expect(handIds(play(ready(), 'VAN_CS2_147'), 0)).toEqual([YETI]);
  });

  it('Silver Hand Knight, Razorfen Hunter, Dragonling Mechanic and Murloc Tidehunter bring their token', () => {
    for (const [id, token, st] of [
      ['VAN_CS2_151', 'VAN_CS2_152', [2, 2]], ['VAN_CS2_196', 'VAN_CS2_boar', [1, 1]],
      ['VAN_EX1_025', 'EX1_025t', [2, 1]], ['VAN_EX1_506', 'VAN_EX1_506a', [1, 1]],
    ] as const) {
      const b = play(ready(), id).players[0].board;
      expect([id, b.map((m) => m.cardId)]).toEqual([id, [id, token]]);
      expect(stats(b[1])).toEqual(st);
    }
  });

  it('Frostwolf Warlord grows for each other friendly minion only', () => {
    const s = ready();
    putMinion(s, 0, WISP);
    putMinion(s, 0, WISP);
    putMinion(s, 1, WISP);
    expect(stats(play(s, 'VAN_CS2_226').players[0].board[2])).toEqual([6, 6]);
  });

  it('Injured Blademaster damages itself for 4', () => {
    const m = play(ready(), 'VAN_CS2_181').players[0].board[0];
    expect(stats(m)).toEqual([4, 3]);
    expect(m.damage).toBe(4);
  });

  it('The Black Knight destroys only an enemy Taunt minion', () => {
    const s = ready();
    const t = putMinion(s, 1, 'VAN_CS1_042');
    putMinion(s, 1, YETI);
    putMinion(s, 0, 'VAN_CS1_042');
    expect(targetsOf(s, 'VAN_EX1_002')).toEqual([at(t)]);
    expect(ids(play(s, 'VAN_EX1_002', at(t)), 1)).toEqual([YETI]);
  });

  it('Voodoo Doctor restores 2 Health', () => {
    const s = ready();
    s.players[0].hp = 20;
    expect(play(s, 'VAN_EX1_011', face(0)).players[0].hp).toBe(22);
  });

  it('King Mukla gives the opponent two Bananas', () => {
    expect(handIds(play(ready(), 'VAN_EX1_014'), 1)).toEqual(['EX1_014t', 'EX1_014t']);
  });

  it('Dark Iron Dwarf gives +2 Attack until end of turn', () => {
    const s = ready();
    const m = putMinion(s, 0, YETI);
    const r = play(s, 'VAN_EX1_046', at(m));
    expect(get(r, m)!.attack).toBe(6);
    expect(get(end(r), m)!.attack).toBe(4);
  });

  it('Spellbreaker silences a minion', () => {
    const s = ready();
    const m = putMinion(s, 1, 'VAN_CS1_042');
    expect(get(play(s, 'VAN_EX1_048', at(m)), m)).toMatchObject({ silenced: true, taunt: false });
  });

  it('Youthful and Ancient Brewmaster return a friendly minion to hand', () => {
    for (const id of ['VAN_EX1_049', 'VAN_EX1_057']) {
      const s = ready();
      const m = putMinion(s, 0, YETI);
      m.damage = 3;
      const e = putMinion(s, 1, YETI);
      expect(targetsOf(s, id)).toEqual([at(m)]);
      const r = play(s, id, at(m));
      expect(ids(r, 0)).toEqual([id]);
      expect(handIds(r, 0)).toEqual([YETI]);
      expect(get(r, e)).toBeDefined();
    }
  });

  it('Brewmasters can be played with no other friendly minion', () => {
    expect(canPlay(ready(), 'VAN_EX1_049')).toBe(true);
    expect(ids(play(ready(), 'VAN_EX1_057'), 0)).toEqual(['VAN_EX1_057']);
  });

  it('Sunfury Protector gives Taunt to its neighbours only', () => {
    const s = ready();
    const a = putMinion(s, 0, WISP);
    const b = putMinion(s, 0, WISP);
    const c = putMinion(s, 0, WISP);
    const r = play(s, 'VAN_EX1_058', undefined, undefined, 1);
    expect([a, b, c].map((m) => get(r, m)!.taunt)).toEqual([true, true, false]);
  });

  it('Acidic Swamp Ooze destroys the enemy weapon', () => {
    const s = ready();
    equip(s, 1, AXE, 3, 2);
    equip(s, 0, AXE, 3, 2);
    const r = play(s, 'VAN_EX1_066');
    expect(r.players[1].weapon).toBeNull();
    expect(r.players[0].weapon).not.toBeNull();
  });

  it('Arcane Golem has Charge and gives the opponent a full Mana Crystal', () => {
    const s = ready();
    s.players[1].maxMana = 3;
    const r = play(s, 'VAN_EX1_089');
    expect(r.players[1].maxMana).toBe(4);
    expect(canAttack(r, r.players[0].board[0])).toBe(true);
    expect(end(r).players[1].mana).toBe(5);
  });

  it('Coldlight Seer gives every other Murloc +2 Health', () => {
    const s = ready();
    const a = putMinion(s, 0, MURLOC);
    const b = putMinion(s, 1, MURLOC);
    const y = putMinion(s, 0, YETI);
    const r = play(s, 'VAN_EX1_103');
    expect([a, b, y].map((m) => stats(get(r, m)))).toEqual([[2, 3], [2, 3], [4, 5]]);
  });

  it('Gelbin Mekkatorque summons one of the four inventions', () => {
    const seen = new Set<string>();
    seeds(40, (i) => {
      const s = ready();
      s.rngState += i;
      const b = play(s, 'VAN_EX1_112').players[0].board;
      expect(b).toHaveLength(2);
      seen.add(b[1].cardId);
    });
    expect([...seen].sort()).toEqual(['Mekka1', 'Mekka2', 'Mekka3', 'Mekka4']);
  });

  it('Leeroy Jenkins charges in and gives the opponent two 1/1 Whelps', () => {
    const r = play(ready(), 'VAN_EX1_116');
    expect(r.players[1].board.map(stats)).toEqual([[1, 1], [1, 1]]);
    expect(canAttack(r, r.players[0].board[0])).toBe(true);
  });

  it('Frost Elemental freezes a character', () => {
    const s = ready();
    const m = putMinion(s, 1, YETI);
    expect(get(play(s, 'VAN_EX1_283', at(m)), m)!.frozen).toBe(true);
    expect(play(ready(), 'VAN_EX1_283', face(1)).players[1].heroFrozen).toBe(true);
  });

  it('Azure Drake draws a card and adds 1 spell damage', () => {
    const r = play(ready(), 'VAN_EX1_284');
    expect(r.players[0].hand).toHaveLength(1);
    expect(play(r, FIREBALL, face(1)).players[1].hp).toBe(23);
  });

  it('Priestess of Elune heals her hero for 4', () => {
    const s = ready();
    s.players[0].hp = 20;
    expect(play(s, 'VAN_EX1_583').players[0].hp).toBe(24);
  });

  it('Ancient Mage gives its neighbours +1 spell damage', () => {
    const s = ready();
    const a = putMinion(s, 0, WISP);
    const b = putMinion(s, 0, WISP);
    const r = play(s, 'VAN_EX1_584', undefined, undefined, 1);
    expect([get(r, a)!.spellDamage, get(r, b)!.spellDamage]).toEqual([1, 1]);
    expect(play(r, MOONFIRE, face(1)).players[1].hp).toBe(27);
  });

  it('Blood Knight strips every Divine Shield and gains +3/+3 for each', () => {
    const s = ready();
    const a = putMinion(s, 0, 'VAN_EX1_020');
    const b = putMinion(s, 1, 'VAN_EX1_023');
    const r = play(s, 'VAN_EX1_590');
    expect([get(r, a)!.divineShield, get(r, b)!.divineShield]).toEqual([false, false]);
    expect(stats(r.players[0].board[1])).toEqual([9, 9]);
  });

  it('Nightblade hits the enemy hero for 3', () => {
    expect(play(ready(), 'VAN_EX1_593').players[1].hp).toBe(27);
  });

  it('Hungry Crab eats a Murloc and grows', () => {
    const s = ready();
    const m = putMinion(s, 1, MURLOC);
    putMinion(s, 1, YETI);
    expect(targetsOf(s, 'VAN_NEW1_017')).toEqual([at(m)]);
    const r = play(s, 'VAN_NEW1_017', at(m));
    expect(ids(r, 1)).toEqual([YETI]);
    expect(stats(r.players[0].board[0])).toEqual([3, 4]);
  });

  it('Bloodsail Raider gains its weapon attack', () => {
    const s = ready();
    equip(s, 0, AXE, 3, 2);
    expect(stats(play(s, 'VAN_NEW1_018').players[0].board[0])).toEqual([5, 3]);
    expect(stats(play(ready(), 'VAN_NEW1_018').players[0].board[0])).toEqual([2, 3]);
  });

  it('Captain Greenskin gives the weapon +1/+1', () => {
    const s = ready();
    equip(s, 0, AXE, 3, 2);
    expect(play(s, 'VAN_NEW1_024').players[0].weapon).toMatchObject({ attack: 4, durability: 3 });
  });

  it('Bloodsail Corsair takes 1 durability off the enemy weapon', () => {
    const s = ready();
    equip(s, 1, AXE, 3, 2);
    expect(play(s, 'VAN_NEW1_025').players[1].weapon!.durability).toBe(1);
    const t = ready();
    equip(t, 1, AXE, 3, 1);
    expect(play(t, 'VAN_NEW1_025').players[1].weapon).toBeNull();
  });

  it('Harrison Jones breaks the enemy weapon and draws its durability', () => {
    const s = ready();
    equip(s, 1, AXE, 3, 2);
    const r = play(s, 'VAN_EX1_558');
    expect(r.players[1].weapon).toBeNull();
    expect(r.players[0].hand).toHaveLength(2);
  });

  it('Onyxia fills her side with Whelps', () => {
    const s = ready();
    putMinion(s, 0, WISP);
    const b = play(s, 'VAN_EX1_562').players[0].board;
    expect(b).toHaveLength(7);
    expect(b.filter((m) => m.cardId === 'EX1_116t')).toHaveLength(5);
  });

  it('Millhouse Manastorm makes the enemy spells free on their next turn only', () => {
    const s = play(ready(), 'VAN_NEW1_029');
    let r = end(s);
    expect(costIn(r, 1, FIREBALL)).toBe(0);
    r = end(end(r));
    expect(costIn(r, 1, FIREBALL)).toBe(4);
  });

  it('Deathwing destroys every other minion and empties its owner hand', () => {
    const s = ready();
    putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    giveCard(s, 0, WISP);
    const r = play(s, 'VAN_NEW1_030');
    expect(ids(r, 0)).toEqual(['VAN_NEW1_030']);
    expect(r.players[1].board).toHaveLength(0);
    expect(r.players[0].hand).toHaveLength(0);
  });

  it('Stampeding Kodo destroys a random enemy with 2 or less Attack', () => {
    const s = ready();
    putMinion(s, 1, YETI);
    putMinion(s, 1, MURLOC);
    putMinion(s, 0, WISP);
    const r = play(s, 'VAN_NEW1_041');
    expect(ids(r, 1)).toEqual([YETI]);
    expect(r.players[0].board).toHaveLength(2);
  });

  it('Elite Tauren Chieftain gives each player a Power Chord card', () => {
    const r = play(ready(), 'VAN_PRO_001');
    for (const p of [0, 1] as const) {
      expect(r.players[p].hand).toHaveLength(1);
      expect(r.players[p].hand[0].cardId).toMatch(/PRO_001[abc]/);
    }
  });

  it('Captain\'s Parrot draws a Pirate from the deck', () => {
    const s = ready();
    s.players[0].deck[10].cardId = 'VAN_NEW1_027';
    expect(handIds(play(s, 'VAN_NEW1_016'), 0)).toEqual(['VAN_NEW1_027']);
    expect(play(ready(), 'VAN_NEW1_016').players[0].hand).toHaveLength(0);
  });
});

describe('neutral deathrattles', () => {
  it('Bloodmage Thalnos adds spell damage and draws when it dies', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_012');
    let r = play(s, MOONFIRE, face(1));
    expect(r.players[1].hp).toBe(28);
    r = play(r, MOONFIRE, at(m));
    expect(r.players[0].hand).toHaveLength(1);
  });

  it('Leper Gnome hits the enemy hero for 2 when it dies', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_029');
    expect(play(s, MOONFIRE, at(m)).players[1].hp).toBe(28);
  });

  it('Cairne Bloodhoof leaves Baine Bloodhoof', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_110');
    const r = play(s, 'VAN_EX1_279', at(m));
    expect(ids(r, 0)).toEqual(['VAN_EX1_110t']);
    expect(stats(r.players[0].board[0])).toEqual([4, 5]);
  });

  it('Sylvanas Windrunner steals a random enemy minion when she dies', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_016');
    putMinion(s, 1, YETI);
    const r = play(s, 'VAN_EX1_279', at(m));
    expect(ids(r, 0)).toEqual([YETI]);
    expect(r.players[1].board).toHaveLength(0);
    expect(r.players[0].board[0].owner).toBe(0);
  });

  it('The Beast leaves a 3/3 for the opponent', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_577');
    const r = play(s, 'VAN_EX1_279', at(m));
    expect(r.players[0].board).toHaveLength(0);
    expect(r.players[1].board.map(stats)).toEqual([[3, 3]]);
  });
});

describe('neutral minions with ongoing effects', () => {
  it('Archmage and Dalaran Mage add 1 spell damage', () => {
    for (const id of ['VAN_CS2_155', 'VAN_EX1_582']) {
      const s = ready();
      putMinion(s, 0, id);
      expect(play(s, MOONFIRE, face(1)).players[1].hp).toBe(28);
    }
  });

  it('Alarm-o-Bot swaps with a minion in hand at the start of its owner turn', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_006');
    giveCard(s, 0, 'VAN_EX1_543');
    giveCard(s, 0, FIREBALL);
    const r = end(end(s));
    expect(ids(r, 0)).toEqual(['VAN_EX1_543']);
    expect(handIds(r, 0)).toContain('VAN_EX1_006');
    expect(handIds(r, 0)).toContain(FIREBALL);
  });

  it('Alarm-o-Bot stays put with no minion in hand', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_006');
    giveCard(s, 0, FIREBALL);
    s.players[0].deck = [];
    expect(ids(end(end(s)), 0)).toEqual(['VAN_EX1_006']);
  });

  it('Acolyte of Pain draws for each hit', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_007');
    let r = play(s, MOONFIRE, at(m));
    r = play(r, MOONFIRE, at(m));
    expect(r.players[0].hand).toHaveLength(2);
  });

  it('Angry Chicken, Tauren Warrior and Grommash gain Attack only while damaged', () => {
    for (const [id, base, angry] of [['VAN_EX1_009', 1, 6], ['VAN_EX1_390', 2, 5], ['VAN_EX1_414', 4, 10]] as const) {
      const s = ready();
      const m = putMinion(s, 0, id);
      m.divineShield = false;
      expect(m.attack).toBe(base);
      if (id === 'VAN_EX1_009') {
        // A 1-health chicken dies to any damage, so Blessing of Kings keeps it alive first.
        const r = play(s, 'VAN_CS2_092', at(m));
        expect(get(play(r, MOONFIRE, at(m)), m)!.attack).toBe(angry + 4);
        continue;
      }
      expect(get(play(s, MOONFIRE, at(m)), m)!.attack).toBe(angry);
    }
  });

  it('Mana Addict gains +2 Attack for the turn on each spell', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_055');
    let r = play(play(s, COIN), COIN);
    expect(get(r, m)!.attack).toBe(5);
    r = end(r);
    expect(get(r, m)!.attack).toBe(1);
  });

  it('Old Murk-Eye counts every other Murloc on both sides', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_062');
    putMinion(s, 0, MURLOC);
    putMinion(s, 1, MURLOC);
    putMinion(s, 1, YETI);
    expect(m.attack).toBe(4);
    expect(m.charge).toBe(true);
  });

  it('Pint-Sized Summoner cuts the first minion each turn by 1', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_076');
    expect(costIn(s, 0, YETI)).toBe(3);
    expect(costIn(s, 0, FIREBALL)).toBe(4);
    const r = play(s, WISP);
    expect(costIn(r, 0, YETI)).toBe(4);
  });

  it('Lorewalker Cho copies each spell to the other player', () => {
    const s = ready();
    putMinion(s, 1, 'VAN_EX1_100');
    const r = play(s, MOONFIRE, face(1));
    expect(handIds(r, 1)).toEqual([MOONFIRE]);
    expect(handIds(r, 0)).toEqual([]);
  });

  it('Demolisher deals 2 to a random enemy at the start of its owner turn', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_102');
    const r = end(end(s));
    expect(r.players[1].hp).toBe(28);
  });

  it('Dire Wolf Alpha gives its neighbours +1 Attack', () => {
    const s = ready();
    const a = putMinion(s, 0, WISP);
    const b = putMinion(s, 0, WISP);
    const c = putMinion(s, 0, WISP);
    const r = play(s, 'VAN_EX1_162', undefined, undefined, 1);
    expect([a, b, c].map((m) => get(r, m)!.attack)).toEqual([2, 2, 1]);
  });

  it('Baron Geddon hits every other character for 2 at the end of his owner turn', () => {
    const s = ready();
    const g = putMinion(s, 0, 'VAN_EX1_249');
    const a = putMinion(s, 0, YETI);
    const b = putMinion(s, 1, YETI);
    const r = end(s);
    expect([r.players[0].hp, r.players[1].hp]).toEqual([28, 28]);
    expect([get(r, a)!.damage, get(r, b)!.damage, get(r, g)!.damage]).toEqual([2, 2, 0]);
  });

  it('Ragnaros cannot attack and hits a random enemy for 8 at the end of his owner turn', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_298');
    expect(canAttack(s, m)).toBe(false);
    expect(end(s).players[1].hp).toBe(22);
  });

  it('Gurubashi Berserker gains +3 Attack each time it is hurt', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_399');
    expect(get(play(play(s, MOONFIRE, at(m)), MOONFIRE, at(m)), m)!.attack).toBe(8);
  });

  it('Grimscale Oracle gives every other Murloc +1 Attack', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_508');
    expect([putMinion(s, 0, MURLOC).attack, putMinion(s, 1, MURLOC).attack, putMinion(s, 0, YETI).attack]).toEqual([3, 3, 4]);
  });

  it('Nat Pagle sometimes draws an extra card at the start of his owner turn', () => {
    const counts = new Set<number>();
    seeds(30, (i) => {
      const s = ready();
      s.rngState += i;
      putMinion(s, 0, 'VAN_EX1_557');
      counts.add(end(end(s)).players[0].hand.length);
    });
    expect([...counts].sort()).toEqual([1, 2]);
  });

  it('Nozdormu is a plain 8/8 in this game', () => {
    expect(stats(play(ready(), 'VAN_EX1_560').players[0].board[0])).toEqual([8, 8]);
  });

  it('Ysera adds a Dream card at the end of her owner turn', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_572');
    expect(end(s).players[0].hand[0].cardId).toMatch(/DREAM_0[1-5]/);
  });

  it('Sea Giant costs 1 less for each minion on the battlefield', () => {
    const s = ready();
    for (let i = 0; i < 3; i++) putMinion(s, 0, WISP);
    for (let i = 0; i < 4; i++) putMinion(s, 1, WISP);
    expect(costIn(s, 0, 'VAN_EX1_586')).toBe(3);
  });

  it('Cult Master draws when another friendly minion dies', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_595');
    const m = putMinion(s, 0, WISP);
    const e = putMinion(s, 1, WISP);
    let r = play(s, MOONFIRE, at(e));
    expect(r.players[0].hand).toHaveLength(0);
    r = play(r, MOONFIRE, at(m));
    expect(r.players[0].hand).toHaveLength(1);
  });

  it('Imp Master hurts itself and makes an Imp at the end of its owner turn', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_597');
    const r = end(s);
    expect(get(r, m)!.damage).toBe(1);
    expect(ids(r, 0)).toEqual(['VAN_EX1_597', 'VAN_EX1_598']);
  });

  it('Mana Wraith makes every minion cost 1 more for both players', () => {
    const s = ready();
    putMinion(s, 1, 'VAN_EX1_616');
    expect([costIn(s, 0, YETI), costIn(s, 1, YETI), costIn(s, 0, FIREBALL)]).toEqual([5, 5, 4]);
  });

  it('Wild Pyromancer hits every minion for 1 after its owner casts a spell', () => {
    const s = ready();
    const p = putMinion(s, 0, 'VAN_NEW1_020');
    const a = putMinion(s, 1, YETI);
    const r = play(s, COIN);
    expect([get(r, p)!.damage, get(r, a)!.damage]).toEqual([1, 1]);
    expect(r.players[1].hp).toBe(30);
  });

  it('Wild Pyromancer does not react to the spell that summons it', () => {
    const s = ready();
    expect(play(s, 'VAN_NEW1_020').players[0].board[0].damage).toBe(0);
  });

  it('Dread Corsair has Taunt and costs 1 less per weapon attack', () => {
    const s = ready();
    equip(s, 0, AXE, 3, 2);
    expect(costIn(s, 0, 'VAN_NEW1_022')).toBe(1);
    expect(play(s, 'VAN_NEW1_022').players[0].board[0].taunt).toBe(true);
  });

  it('Violet Teacher makes an Apprentice per spell cast', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_NEW1_026');
    expect(ids(play(s, COIN), 0)).toEqual(['VAN_NEW1_026', 'VAN_NEW1_026t']);
  });

  it('Southsea Captain gives other Pirates +1/+1', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_NEW1_027');
    expect(stats(putMinion(s, 0, 'VAN_NEW1_018'))).toEqual([3, 4]);
    expect(stats(putMinion(s, 1, 'VAN_NEW1_018'))).toEqual([2, 3]);
    expect(stats(putMinion(s, 0, YETI))).toEqual([4, 5]);
  });

  it('Master Swordsmith gives another friendly minion +1 Attack at end of turn', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_NEW1_037');
    const y = putMinion(s, 0, YETI);
    const r = end(s);
    expect([get(r, m)!.attack, get(r, y)!.attack]).toEqual([1, 5]);
  });

  it('Gruul grows at the end of every turn', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_NEW1_038');
    expect(stats(get(end(end(s)), m))).toEqual([9, 9]);
  });

  it('Hogger makes a 2/2 Taunt Gnoll at the end of his owner turn', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_NEW1_040');
    const g = end(s).players[0].board[1];
    expect([stats(g), g.taunt]).toEqual([[2, 2], true]);
  });

  it('Flesheating Ghoul gains +1 Attack whenever any minion dies', () => {
    const s = ready();
    const g = putMinion(s, 0, 'VAN_tt_004');
    putMinion(s, 1, WISP);
    putMinion(s, 1, WISP);
    expect(get(play(s, 'VAN_CS2_032'), g)!.attack).toBe(4);
    const t = ready();
    const g2 = putMinion(t, 0, 'VAN_tt_004');
    const w = putMinion(t, 1, WISP);
    const w2 = putMinion(t, 0, WISP);
    expect(get(play(play(t, MOONFIRE, at(w)), MOONFIRE, at(w2)), g2)!.attack).toBe(4);
  });
});

// Unused imports kept out of lint noise.
void BOAR; void RAPTOR; void health;
