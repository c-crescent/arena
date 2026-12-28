import { afterEach, describe, expect, it } from 'vitest';
import { breathe } from './helpers';
import { createPolicy, defaultPolicy } from '../src/ai/planner';
import { randomPolicy } from '../src/ai/policy';
import { SPARE_PARTS } from '../src/engine/effects/gvg';
import { cardPool } from '../src/draft/cardPool';
import { allCards, apply, cardDef, legalActions, newGame } from '../src/engine/game';
import { refreshAll, weaponAttack } from '../src/engine/state';
import { minionTile } from '../src/web/render';
import type { GameState, PlayerId } from '../src/engine/types';
import {
  at, attack, AXE, BOAR, canAttack, canPlay, COIN, costIn, end, equip, face, FIREBALL, get, giveCard, handIds,
  ids, MOONFIRE, MURLOC, OGRE, play, putMinion, ready, stats, targetsOf, WISP, YETI,
} from './cardkit';

afterEach(breathe);

const TINKER = 'GVG_102';
const COGMASTER = 'GVG_013';
const MECH = 'GVG_044'; // Spider Tank 3/4
const DEMON = 'VAN_CS2_065'; // Voidwalker 1/3
const PIRATE = 'GVG_070'; // Salty Dog 7/4
const RECRUIT = 'VAN_CS2_101t';
const gvg = (...a: Parameters<typeof ready>): GameState => { const s = ready(...a); s.pool = 'GVG'; return s; };
const deckIds = (s: GameState, p: PlayerId) => s.players[p].deck.map((c) => c.cardId);
const parts = (s: GameState, p: PlayerId) => handIds(s, p).filter((id) => SPARE_PARTS.includes(id)).length;
const kill = (s: GameState, iid: number) => play(s, FIREBALL, { kind: 'minion', iid });
const stack = (s: GameState, p: PlayerId, ...cards: string[]) => { s.players[p].deck.unshift(...cards.map((cardId) => ({ iid: s.nextIid++, cardId, costMod: 0 }))); };
const power = (s: GameState, target?: Parameters<typeof play>[2]) => apply(s, { type: 'POWER', player: s.active, target }).state;

describe('the Goblins vs Gnomes data', () => {
  it('has the 123 cards with their December 2014 stats', () => {
    expect(allCards().filter((c) => c.set === 'GVG' && c.collectible)).toHaveLength(123);
    expect(cardDef('GVG_018')).toMatchObject({ name: 'Mistress of Pain', cost: 2 });
    expect(cardDef('GVG_004').text).toContain('4 damage');
    expect(cardDef('GVG_046')).toMatchObject({ cost: 5, attack: 2, health: 6 });
    expect(cardDef('GVG_053')).toMatchObject({ cost: 6 });
    expect(cardDef('GVG_109')).toMatchObject({ cost: 4, attack: 4, health: 1, spellDamage: 1 });
  });
  it('joins only its own pool', () => {
    expect(cardPool('MAGE', 'CLASSIC').some((c) => c.set === 'GVG')).toBe(false);
    expect(cardPool('MAGE', 'GVG').filter((c) => c.set === 'GVG')).toHaveLength(cardPool('NEUTRAL', 'GVG').filter((c) => c.set === 'GVG').length + 8);
  });
});

describe('vanilla and keyword minions', () => {
  it('have their printed keywords', () => {
    const s = gvg();
    for (const id of ['GVG_044', 'GVG_064', 'GVG_070', 'GVG_071']) expect(putMinion(s, 0, id).attack).toBe(cardDef(id).attack);
    expect(putMinion(s, 0, 'GVG_037').windfury).toBe(true);
    expect(putMinion(s, 0, 'GVG_084').windfury).toBe(true);
    expect(putMinion(s, 0, 'GVG_058').divineShield).toBe(true);
    expect(putMinion(s, 1, 'GVG_079').divineShield).toBe(true);
    expect(putMinion(s, 1, 'GVG_085')).toMatchObject({ taunt: true, divineShield: true });
    expect(putMinion(s, 1, 'GVG_081').stealth).toBe(true);
    expect(putMinion(s, 1, 'GVG_093').taunt).toBe(true);
    expect(putMinion(s, 1, 'GVG_098')).toMatchObject({ taunt: true, charge: true });
  });
  it('Arcane Nullifier cannot be targeted by spells or hero powers', () => {
    const s = gvg();
    const m = putMinion(s, 1, 'GVG_091');
    expect(targetsOf(s, FIREBALL)).not.toContainEqual(at(m));
    expect(legalActions(s, 0).some((a) => a.type === 'POWER' && a.target?.kind === 'minion')).toBe(false);
  });
});

describe('Spare Parts', () => {
  const use = (part: string, side: PlayerId = 0) => {
    const s = gvg();
    const m = putMinion(s, side, YETI);
    return { s: play(s, part, at(m)), m };
  };
  it('each does its one thing', () => {
    let r = use('PART_001'); expect(stats(get(r.s, r.m))).toEqual([4, 6]);
    r = use('PART_002'); expect(handIds(r.s, 0)).toEqual([YETI]);
    r = use('PART_003', 1); expect(get(r.s, r.m)!.taunt).toBe(true);
    r = use('PART_004'); expect(get(r.s, r.m)!.stealth).toBe(true);
    expect(get(end(end(r.s)), r.m)!.stealth).toBe(false);
    r = use('PART_005', 1); expect(get(r.s, r.m)!.frozen).toBe(true);
    r = use('PART_006'); expect(stats(get(r.s, r.m))).toEqual([5, 4]);
    r = use('PART_007'); expect(stats(get(r.s, r.m))).toEqual([5, 5]);
  });
  it('come from Clockwork Gnome, Mechanical Yeti, Toshley, Mech-Bear-Cat and Tinkertown Technician', () => {
    let s = gvg();
    s = kill(s, putMinion(s, 0, 'GVG_082').iid);
    expect(parts(s, 0)).toBe(1);
    s = kill(s, putMinion(s, 0, 'GVG_078').iid);
    expect([parts(s, 0), parts(s, 1)]).toEqual([2, 1]);
    s = play(s, 'GVG_115');
    expect(parts(s, 0)).toBe(3);
    s = kill(s, s.players[0].board.find((m) => m.cardId === 'GVG_115')!.iid);
    expect(parts(s, 0)).toBe(3);
    s = kill(s, s.players[0].board.find((m) => m.cardId === 'GVG_115')!.iid);
    expect(parts(s, 0)).toBe(4);
    const cat = putMinion(s, 0, 'GVG_034');
    s = play(s, MOONFIRE, at(cat));
    expect(parts(s, 0)).toBe(5);
    s = play(s, TINKER);
    expect(parts(s, 0)).toBe(6);
    expect(stats(s.players[0].board.at(-1))).toEqual([4, 4]);
    const alone = play(gvg(), TINKER);
    expect([parts(alone, 0), stats(alone.players[0].board[0])]).toEqual([0, [3, 3]]);
  });
});

describe('Mechs', () => {
  it('Cogmaster, its Wrench and Goblin Sapper grow with what is around them', () => {
    let s = gvg('ROGUE');
    const cog = putMinion(s, 0, COGMASTER);
    equip(s, 0, 'GVG_024', 1, 3);
    expect([cog.attack, weaponAttack(s, 0)]).toEqual([1, 1]);
    s = play(s, MECH);
    expect([get(s, cog)!.attack, weaponAttack(s, 0)]).toEqual([3, 3]);
    const sapper = play(s, 'GVG_095');
    expect(sapper.players[0].board.at(-1)!.attack).toBe(2);
    for (let i = 0; i < 6; i++) giveCard(sapper, 1, WISP);
    refreshAll(sapper);
    expect(sapper.players[0].board.at(-1)!.attack).toBe(6);
  });
  it('Mechwarper makes Mechs cheaper, and only Mechs', () => {
    const s = gvg();
    putMinion(s, 0, 'GVG_006');
    expect([costIn(s, 0, MECH), costIn(s, 0, YETI), costIn(s, 0, 'GVG_093')]).toEqual([2, 4, 0]);
  });
  it('Classic Mechs count in this pool', () => {
    const s = gvg();
    putMinion(s, 0, 'VAN_EX1_556');
    const cog = putMinion(s, 0, COGMASTER);
    expect(cog.attack).toBe(3);
  });
  it('Metaltooth, Screwjank, Repair Bot and Iron Sensei buff other Mechs', () => {
    let s = gvg();
    const mech = putMinion(s, 0, MECH);
    s = play(s, 'GVG_048');
    expect(get(s, mech)!.attack).toBe(5);
    s = play(s, 'GVG_055', at(mech));
    expect(stats(get(s, mech))).toEqual([7, 6]);
    s = play(s, 'GVG_083', at(mech));
    expect(stats(get(s, mech))).toEqual([7, 10]);
    const t = gvg();
    const other = putMinion(t, 0, MECH);
    const sensei = putMinion(t, 0, 'GVG_027');
    const after = end(t);
    expect([stats(get(after, other)), stats(get(after, sensei))]).toEqual([[5, 6], [2, 2]]);
  });
  it('Cobalt Guardian, Junkbot and Micro Machine grow', () => {
    let s = gvg();
    const guard = putMinion(s, 0, 'GVG_062');
    const junk = putMinion(s, 0, 'GVG_106');
    const micro = putMinion(s, 0, 'GVG_103');
    s = play(s, MECH);
    expect(get(s, guard)!.divineShield).toBe(true);
    s = kill(s, s.players[0].board.at(-1)!.iid);
    expect(stats(get(s, junk))).toEqual([3, 7]);
    s = end(s);
    expect(get(s, micro)!.attack).toBe(2);
  });
  it("Goblin Blastmage deals 4 split damage only with a Mech", () => {
    const hurt = (mech: boolean) => {
      const s = gvg();
      if (mech) putMinion(s, 0, MECH);
      return 30 - play(s, 'GVG_004').players[1].hp;
    };
    expect([hurt(false), hurt(true)]).toEqual([0, 4]);
  });
  it('Mimiron\'s Head forms V-07-TR-0N, which attacks four times', () => {
    let s = gvg();
    putMinion(s, 0, 'GVG_111');
    putMinion(s, 0, MECH);
    putMinion(s, 0, MECH);
    s = end(end(s));
    expect(ids(s, 0)).toEqual(['GVG_111t']);
    const v = s.players[0].board[0];
    for (let i = 0; i < 4; i++) s = attack(s, v, face(1));
    expect(s.players[1].hp).toBe(14);
    expect(canAttack(s, v)).toBe(false);
  });
});

describe('50% to attack the wrong enemy', () => {
  const misses = (cardId: string, mogor = false, weapon = false) => {
    let n = 0;
    for (let i = 0; i < 200; i++) {
      const s = gvg();
      s.rngState = i * 7919;
      const a = weapon ? null : putMinion(s, 0, cardId);
      if (weapon) equip(s, 0, cardId, 4, 2);
      if (mogor) putMinion(s, 1, 'GVG_112');
      else putMinion(s, 1, WISP);
      const out = apply(s, { type: 'ATTACK', player: 0, attacker: a ? a.iid : -1, target: face(1) });
      if (out.events.some((e) => e.type === 'misfire')) n++;
    }
    return n;
  };
  it('can land on a Stealthed minion', () => {
    let hit = 0;
    for (let i = 0; i < 100; i++) {
      const s = gvg();
      s.rngState = i * 7919;
      const brute = putMinion(s, 0, 'GVG_065');
      const hidden = putMinion(s, 1, WISP);
      hidden.stealth = true;
      if (!apply(s, { type: 'ATTACK', player: 0, attacker: brute.iid, target: face(1) }).state.players[1].board.length) hit++;
    }
    expect(hit).toBeGreaterThan(30);
  });
  it('applies to the ogres, the Warmaul, and every minion beside Mogor', () => {
    for (const id of ['GVG_065', 'GVG_066', 'GVG_054']) expect(misses(id, false, id === 'GVG_054')).toBeGreaterThan(60);
    expect(misses(YETI, true)).toBeGreaterThan(60);
    expect(misses(YETI)).toBe(0);
    const s = gvg();
    expect(putMinion(s, 0, 'GVG_088').stealth).toBe(true);
    expect(cardDef('GVG_088').mechanics).toContain('MISFIRE');
  });
});

describe('neutral minions', () => {
  it('Fel Reaver burns three cards when the opponent plays one', () => {
    let s = gvg();
    putMinion(s, 1, 'GVG_016');
    const before = s.players[1].deck.length;
    s = play(s, WISP);
    expect(s.players[1].deck.length).toBe(before - 3);
  });
  it('the Troggs grow, and Troggzor summons one, when the opponent casts a spell', () => {
    let s = gvg();
    const small = putMinion(s, 1, 'GVG_067');
    const big = putMinion(s, 1, 'GVG_068');
    putMinion(s, 1, 'GVG_118');
    s = play(s, COIN);
    expect([get(s, small)!.attack, get(s, big)!.attack]).toEqual([3, 5]);
    expect(ids(s, 1).filter((id) => id === 'GVG_068')).toHaveLength(2);
  });
  it('Antique Healbot and Illuminator heal their hero', () => {
    let s = gvg('PALADIN');
    s.players[0].hp = 10;
    s = play(s, 'GVG_069');
    expect(s.players[0].hp).toBe(18);
    putMinion(s, 0, 'GVG_089');
    expect(end(s).players[0].hp).toBe(18);
    s.players[0].secrets.push('VAN_EX1_130');
    expect(end(s).players[0].hp).toBe(22);
  });
  it('Kezan Mystic takes an enemy secret, or destroys a copy of one it has', () => {
    const s = gvg();
    s.players[1].secrets.push('VAN_EX1_294');
    const out = play(s, 'GVG_074');
    expect([out.players[0].secrets, out.players[1].secrets]).toEqual([['VAN_EX1_294'], []]);
    out.players[1].secrets.push('VAN_EX1_294');
    const again = play(out, 'GVG_074');
    expect([again.players[0].secrets, again.players[1].secrets]).toEqual([['VAN_EX1_294'], []]);
  });
  it("Ship's Cannon fires and One-eyed Cheat hides when a Pirate arrives", () => {
    let s = gvg('ROGUE');
    putMinion(s, 0, 'GVG_075');
    const cheat = putMinion(s, 0, 'GVG_025');
    s = play(s, PIRATE);
    expect(s.players[1].hp).toBe(28);
    expect(get(s, cheat)!.stealth).toBe(true);
  });
  it('Explosive Sheep hits all minions when it dies', () => {
    let s = gvg();
    const yeti = putMinion(s, 1, YETI);
    s = kill(s, putMinion(s, 0, 'GVG_076').iid);
    expect(get(s, yeti)!.damage).toBe(2);
  });
  it('Madder Bomber splits 6 damage among all other characters', () => {
    const out = play(gvg(), 'GVG_090');
    expect(60 - out.players[0].hp - out.players[1].hp).toBe(6);
    expect(out.players[0].board[0].damage).toBe(0);
  });
  it('Gnomish Experimenter turns a drawn minion into a Chicken, not a spell', () => {
    const s = gvg();
    stack(s, 0, YETI);
    expect(handIds(play(s, 'GVG_092'), 0)).toEqual(['GVG_092t']);
    const t = gvg();
    stack(t, 0, FIREBALL);
    expect(handIds(play(t, 'GVG_092'), 0)).toEqual([FIREBALL]);
    expect(play(s, 'GVG_092').log.filter((e) => e.type === 'handTransform')).toMatchObject([{ player: 0, cardId: YETI, into: 'GVG_092t' }]);
  });
  it('Jeeves fills the hand of whoever ends their turn to three cards', () => {
    let s = gvg();
    putMinion(s, 0, 'GVG_094');
    s = end(s);
    expect(s.players[0].hand).toHaveLength(3);
  });
  it('the Shredders, and Sneed, leave a random minion of the right kind', () => {
    for (const [id, check] of [['GVG_096', (c: string) => cardDef(c).cost === 2], ['GVG_105', (c: string) => cardDef(c).cost === 4], ['GVG_114', (c: string) => cardDef(c).rarity === 'LEGENDARY']] as const) {
      let s = gvg();
      s = kill(s, putMinion(s, 0, id).iid);
      if (s.players[0].board[0]?.damage) continue;
      expect(s.players[0].board.every((m) => check(m.cardId))).toBe(true);
    }
  });
  it("Lil' Exorcist grows for each enemy Deathrattle minion", () => {
    const s = gvg();
    putMinion(s, 1, 'GVG_096');
    putMinion(s, 1, 'GVG_082');
    expect(stats(play(s, 'GVG_097').players[0].board[0])).toEqual([4, 5]);
  });
  it('Bomb Lobber hits a random enemy minion for 4', () => {
    const s = gvg();
    const ogre = putMinion(s, 1, OGRE);
    expect(get(play(s, 'GVG_099'), ogre)!.damage).toBe(4);
  });
  it('Hobgoblin buffs a 1-Attack minion you play', () => {
    let s = gvg();
    putMinion(s, 0, 'GVG_104');
    s = play(s, WISP);
    expect(stats(s.players[0].board.at(-1))).toEqual([3, 3]);
    s = play(s, YETI);
    expect(stats(s.players[0].board.at(-1))).toEqual([4, 5]);
  });
  it('Enhance-o Mechano gives each other minion one keyword', () => {
    const s = gvg();
    putMinion(s, 0, YETI);
    const m = play(s, 'GVG_107').players[0].board[0];
    expect([m.windfury, m.taunt, m.divineShield].filter(Boolean)).toHaveLength(1);
  });
  it('Recombobulator transforms into a minion of the same cost', () => {
    const s = gvg();
    const yeti = putMinion(s, 0, YETI);
    const m = get(play(s, 'GVG_108', at(yeti)), yeti)!;
    expect(cardDef(m.cardId).cost).toBe(4);
  });
  it('Dr. Boom stands between two Boom Bots that explode', () => {
    let s = play(gvg(), 'GVG_110');
    expect(ids(s, 0)).toEqual(['GVG_110t', 'GVG_110', 'GVG_110t']);
    const hp = s.players[1].hp;
    s = kill(s, s.players[0].board[0].iid);
    expect(hp - s.players[1].hp).toBeGreaterThanOrEqual(1);
    expect(hp - s.players[1].hp).toBeLessThanOrEqual(4);
  });
  it('Foe Reaper 4000 damages the neighbours of what it attacks', () => {
    const s = gvg();
    const reaper = putMinion(s, 0, 'GVG_113');
    const [a, b, c] = [putMinion(s, 1, OGRE), putMinion(s, 1, OGRE), putMinion(s, 1, OGRE)];
    const out = attack(s, reaper, at(b));
    expect([a, c].map((m) => get(out, m)!.damage)).toEqual([6, 6]);
    expect(get(out, reaper)!.damage).toBe(6);
  });
  it('Thermaplugg raises a Leper Gnome for each enemy minion that dies', () => {
    let s = gvg();
    putMinion(s, 0, 'GVG_116');
    s = kill(s, putMinion(s, 1, WISP).iid);
    expect(ids(s, 0)).toContain('VAN_EX1_029');
  });
  it('Gazlowe adds a Mech after a 1-cost spell', () => {
    let s = gvg();
    putMinion(s, 0, 'GVG_117');
    s = play(s, COIN);
    expect(s.players[0].hand).toHaveLength(0);
    s = play(s, 'PART_007', at(s.players[0].board[0]));
    expect(cardDef(handIds(s, 0)[0]).race).toBe('MECHANICAL');
  });
  it('Blingtron arms both heroes', () => {
    const out = play(gvg(), 'GVG_119');
    expect(out.players.every((p) => p.weapon !== null)).toBe(true);
  });
  it('Hemet Nesingwary destroys a Beast', () => {
    const s = gvg();
    const boar = putMinion(s, 1, BOAR);
    expect(ids(play(s, 'GVG_120', at(boar)), 1)).toEqual([]);
  });
  it('Clockwork Giant costs less for each enemy card', () => {
    const s = gvg();
    for (let i = 0; i < 5; i++) giveCard(s, 1, WISP);
    expect(costIn(s, 0, 'GVG_121')).toBe(7);
  });
});

describe('Druid', () => {
  it('Anodized Robo Cub chooses attack or health', () => {
    expect(stats(play(gvg('DRUID'), 'GVG_030', undefined, 0).players[0].board[0])).toEqual([3, 2]);
    expect(stats(play(gvg('DRUID'), 'GVG_030', undefined, 1).players[0].board[0])).toEqual([2, 3]);
  });
  it('Recycle shuffles an enemy minion into its deck', () => {
    const s = gvg('DRUID');
    const ogre = putMinion(s, 1, OGRE);
    const out = play(s, 'GVG_031', at(ogre));
    expect(ids(out, 1)).toEqual([]);
    expect(deckIds(out, 1)).toContain(OGRE);
  });
  it('Grove Tender gives both a crystal or a card', () => {
    const s = gvg('DRUID');
    s.players[1].maxMana = 3;
    expect(play(s, 'GVG_032', undefined, 0).players[1].maxMana).toBe(4);
    expect(play(s, 'GVG_032', undefined, 1).players[1].hand).toHaveLength(1);
  });
  it('Tree of Life heals everyone fully', () => {
    const s = gvg('DRUID');
    s.players[0].hp = 3; s.players[1].hp = 7;
    const yeti = putMinion(s, 1, YETI);
    yeti.damage = 4;
    const out = play(s, 'GVG_033');
    expect([out.players[0].hp, out.players[1].hp, get(out, yeti)!.damage]).toEqual([30, 30, 0]);
  });
  it('Malorne goes back into the deck', () => {
    let s = gvg('DRUID');
    s = kill(s, putMinion(s, 0, 'GVG_035').iid);
    s = kill(s, s.players[0].board[0].iid);
    expect(deckIds(s, 0)).toContain('GVG_035');
  });
  it('Dark Wispers summons Wisps or grows a minion', () => {
    expect(ids(play(gvg('DRUID'), 'GVG_041', undefined, 0), 0)).toHaveLength(5);
    const s = gvg('DRUID');
    const yeti = putMinion(s, 0, YETI);
    const out = play(s, 'GVG_041', at(yeti), 1);
    expect([stats(get(out, yeti)), get(out, yeti)!.taunt]).toEqual([[9, 10], true]);
  });
  it('Druid of the Fang becomes a 7/7 with a Beast around', () => {
    expect(stats(play(gvg('DRUID'), 'GVG_080').players[0].board[0])).toEqual([4, 4]);
    const s = gvg('DRUID');
    putMinion(s, 0, BOAR);
    expect(stats(play(s, 'GVG_080').players[0].board.at(-1))).toEqual([7, 7]);
  });
});

describe('Hunter', () => {
  it('Call Pet discounts a drawn Beast', () => {
    const s = gvg('HUNTER');
    stack(s, 0, 'GVG_071');
    expect(play(s, 'GVG_017').players[0].hand[0].costMod).toBe(-4);
  });
  it('Feign Death triggers Deathrattles without killing', () => {
    const s = gvg('HUNTER');
    putMinion(s, 0, 'GVG_082');
    const out = play(s, 'GVG_026');
    expect([parts(out, 0), ids(out, 0)]).toEqual([1, ['GVG_082']]);
  });
  it('Glaivezooka and King of Beasts', () => {
    const s = gvg('HUNTER');
    const boar = putMinion(s, 0, BOAR);
    expect(get(play(s, 'GVG_043'), boar)!.attack).toBe(2);
    expect(play(s, 'GVG_046').players[0].board.at(-1)!.attack).toBe(3);
  });
  it("Gahz'rilla doubles its Attack when damaged", () => {
    const s = gvg('HUNTER');
    const g = putMinion(s, 0, 'GVG_049');
    expect(get(play(s, MOONFIRE, at(g)), g)!.attack).toBe(12);
  });
  it('Cobra Shot hits a minion and the enemy hero', () => {
    const s = gvg('HUNTER');
    const ogre = putMinion(s, 1, OGRE);
    const out = play(s, 'GVG_073', at(ogre));
    expect([get(out, ogre)!.damage, out.players[1].hp]).toEqual([3, 27]);
  });
  it('Steamwheedle Sniper lets Steady Shot pick a minion', () => {
    const s = gvg('HUNTER');
    const ogre = putMinion(s, 1, OGRE);
    expect(power(s).players[1].hp).toBe(28);
    putMinion(s, 0, 'GVG_087');
    expect(get(power(s, at(ogre)), ogre)!.damage).toBe(2);
    expect(power(s, face(1)).players[1].hp).toBe(28);
    expect(() => power(s, face(0))).toThrow();
  });
});

describe('Mage', () => {
  it('Flamecannon needs an enemy minion and hits it for 4', () => {
    const s = gvg();
    expect(canPlay(s, 'GVG_001')).toBe(false);
    const ogre = putMinion(s, 1, OGRE);
    expect(get(play(s, 'GVG_001'), ogre)!.damage).toBe(4);
  });
  it('Snowchugger freezes what it damages', () => {
    const s = gvg();
    const chug = putMinion(s, 0, 'GVG_002');
    expect(attack(s, chug, face(1)).players[1].heroFrozen).toBe(true);
  });
  it('Unstable Portal adds a discounted minion', () => {
    const c = play(gvg(), 'GVG_003').players[0].hand[0];
    expect([cardDef(c.cardId).type, c.costMod]).toEqual(['MINION', -3]);
  });
  it('Echo of Medivh copies your minions to your hand', () => {
    const s = gvg();
    putMinion(s, 0, YETI);
    putMinion(s, 0, WISP);
    expect(handIds(play(s, 'GVG_005'), 0)).toEqual([YETI, WISP]);
  });
  it('Flame Leviathan hits everything when drawn, but not in the opening hand', () => {
    const s = gvg();
    stack(s, 1, 'GVG_007');
    const out = end(s);
    expect([out.players[0].hp, out.players[1].hp]).toEqual([28, 28]);
    const open = newGame({ seed: 'lev', classes: ['MAGE', 'MAGE'], decks: [Array(30).fill('GVG_007'), Array(30).fill('GVG_007')], pool: 'GVG' });
    expect(open.players.map((p) => p.hp)).toEqual([30, 30]);
  });
  it('Wee Spellstopper protects its neighbours until it leaves', () => {
    let s = gvg();
    const yeti = putMinion(s, 1, YETI);
    const wee = putMinion(s, 1, 'GVG_122');
    expect(targetsOf(s, FIREBALL)).not.toContainEqual(at(yeti));
    s = kill(s, wee.iid);
    expect(targetsOf(s, FIREBALL)).toContainEqual(at(yeti));
  });
  it('Soot Spewer adds Spell Damage', () => {
    const s = gvg();
    putMinion(s, 0, 'GVG_123');
    refreshAll(s);
    expect(play(s, FIREBALL, face(1)).players[1].hp).toBe(23);
  });
});

describe('Paladin', () => {
  it('Seal of Light heals and arms the hero', () => {
    const s = gvg('PALADIN');
    s.players[0].hp = 20;
    const out = play(s, 'GVG_057');
    expect([out.players[0].hp, out.players[0].heroAttack]).toEqual([24, 2]);
  });
  it('Coghammer shields and taunts a friendly minion', () => {
    const s = gvg('PALADIN');
    const yeti = putMinion(s, 0, YETI);
    expect(get(play(s, 'GVG_059'), yeti)).toMatchObject({ divineShield: true, taunt: true });
  });
  it('Muster for Battle, then Quartermaster', () => {
    let s = play(gvg('PALADIN'), 'GVG_061');
    expect([ids(s, 0), s.players[0].weapon]).toEqual([[RECRUIT, RECRUIT, RECRUIT], { cardId: 'VAN_CS2_091', attack: 1, durability: 4 }]);
    s = play(s, 'GVG_060');
    expect(stats(s.players[0].board[0])).toEqual([3, 3]);
  });
  it('Bolvar gains Attack in hand as friendly minions die', () => {
    let s = gvg('PALADIN');
    const held = giveCard(s, 0, 'GVG_063');
    s = kill(s, putMinion(s, 0, WISP).iid);
    s = kill(s, putMinion(s, 0, WISP).iid);
    s = kill(s, putMinion(s, 1, WISP).iid);
    s.players[0].mana = 10;
    s = apply(s, { type: 'PLAY', player: 0, iid: held }).state;
    expect(s.players[0].board[0].attack).toBe(3);
  });
  it('Scarlet Purifier damages Deathrattle minions', () => {
    const s = gvg('PALADIN');
    const dr = putMinion(s, 1, 'GVG_105');
    const yeti = putMinion(s, 1, YETI);
    const out = play(s, 'GVG_101');
    expect([get(out, dr)!.damage, get(out, yeti)!.damage]).toEqual([2, 0]);
  });
});

describe('Priest', () => {
  it('Lightbomb deals each minion its Attack', () => {
    const s = gvg('PRIEST');
    const yeti = putMinion(s, 0, YETI);
    putMinion(s, 1, 'GVG_070');
    const out = play(s, 'GVG_008');
    expect([get(out, yeti)!.damage, ids(out, 1)]).toEqual([4, []]);
  });
  it('Shadowbomber hurts both heroes', () => {
    expect(play(gvg('PRIEST'), 'GVG_009').players.map((p) => p.hp)).toEqual([27, 27]);
  });
  it("Velen's Chosen buffs and adds Spell Damage", () => {
    const s = gvg('PRIEST');
    const yeti = putMinion(s, 0, YETI);
    const out = play(s, 'GVG_010', at(yeti));
    expect([stats(get(out, yeti)), out.players[0].spellDamageTotal]).toEqual([[6, 9], 1]);
  });
  it('Shrinkmeister lowers Attack for one turn', () => {
    const s = gvg('PRIEST');
    const yeti = putMinion(s, 1, YETI);
    const out = play(s, 'GVG_011', at(yeti));
    expect([get(out, yeti)!.attack, get(end(out), yeti)!.attack]).toEqual([2, 4]);
  });
  it('Light of the Naaru summons a Lightwarden if damage remains', () => {
    const s = gvg('PRIEST');
    s.players[0].hp = 20;
    expect(ids(play(s, 'GVG_012', face(0)), 0)).toEqual(['VAN_EX1_001']);
    s.players[0].hp = 28;
    expect(ids(play(s, 'GVG_012', face(0)), 0)).toEqual([]);
  });
  it("Vol'jin swaps Health", () => {
    const s = gvg('PRIEST');
    const ogre = putMinion(s, 1, OGRE);
    const out = play(s, 'GVG_014', at(ogre));
    expect([stats(get(out, ogre)), stats(out.players[0].board[0])]).toEqual([[6, 2], [6, 7]]);
  });
  it('Shadowboxer punishes healing', () => {
    const s = gvg('PRIEST');
    putMinion(s, 0, 'GVG_072');
    s.players[0].hp = 20;
    expect(power(s, face(0)).players[1].hp).toBe(29);
  });
});

describe('Rogue', () => {
  it("Tinker's Oil sharpens the weapon, and a minion on Combo", () => {
    const s = gvg('ROGUE');
    expect(canPlay(s, 'GVG_022')).toBe(false);
    equip(s, 0, AXE, 3, 2);
    const yeti = putMinion(s, 0, YETI);
    const out = play(play(s, COIN), 'GVG_022');
    expect([out.players[0].weapon!.attack, get(out, yeti)!.attack]).toEqual([6, 7]);
    expect(play(out, 'GVG_023').players[0].weapon!.attack).toBe(7);
  });
  it('Trade Prince Gallywix copies enemy spells and pays a Coin that he ignores', () => {
    let s = gvg();
    putMinion(s, 1, 'GVG_028');
    s = play(s, FIREBALL, face(1));
    expect([handIds(s, 1), handIds(s, 0)]).toEqual([[FIREBALL], ['GVG_028t']]);
    s.players[0].mana = 0;
    s = apply(s, { type: 'PLAY', player: 0, iid: s.players[0].hand[0].iid }).state;
    expect([s.players[0].mana, handIds(s, 1)]).toEqual([1, [FIREBALL]]);
  });
  it("Sabotage destroys a minion, and the weapon on Combo", () => {
    const s = gvg('ROGUE');
    putMinion(s, 1, OGRE);
    equip(s, 1, AXE, 3, 2);
    expect(play(s, 'GVG_047').players[1].weapon).not.toBeNull();
    const out = play(play(s, COIN), 'GVG_047');
    expect([ids(out, 1), out.players[1].weapon]).toEqual([[], null]);
  });
});

describe('Shaman', () => {
  it("Ancestor's Call summons a minion from each hand", () => {
    const s = gvg('SHAMAN');
    giveCard(s, 0, OGRE);
    giveCard(s, 1, YETI);
    const out = play(s, 'GVG_029');
    expect([ids(out, 0), ids(out, 1)]).toEqual([[OGRE], [YETI]]);
  });
  it('Powermace passes its power to a Mech', () => {
    let s = gvg('SHAMAN');
    const mech = putMinion(s, 0, MECH);
    equip(s, 0, 'GVG_036', 3, 1);
    s = attack(s, -1, face(1));
    expect(stats(get(s, mech))).toEqual([5, 6]);
  });
  it('Crackle deals 3 to 6 and overloads', () => {
    const out = play(gvg('SHAMAN'), 'GVG_038', face(1));
    expect(30 - out.players[1].hp).toBeGreaterThanOrEqual(3);
    expect(30 - out.players[1].hp).toBeLessThanOrEqual(6);
    expect(out.players[0].overloadPending).toBe(1);
  });
  it('Vitality Totem heals and Siltfin draws', () => {
    let s = gvg('SHAMAN');
    s.players[0].hp = 10;
    putMinion(s, 0, 'GVG_039');
    putMinion(s, 0, 'GVG_040');
    s = kill(s, putMinion(s, 0, MURLOC).iid);
    expect(s.players[0].hand).toHaveLength(1);
    expect(end(s).players[0].hp).toBe(14);
  });
  it('Neptulon brings four Murlocs', () => {
    const out = play(gvg('SHAMAN'), 'GVG_042');
    expect(handIds(out, 0).map((id) => cardDef(id).race)).toEqual(Array(4).fill('MURLOC'));
    expect(out.players[0].overloadPending).toBe(3);
  });
});

describe('Warlock', () => {
  it('Darkbomb', () => {
    expect(play(gvg('WARLOCK'), 'GVG_015', face(1)).players[1].hp).toBe(27);
  });
  it('Mistress of Pain heals for what it deals', () => {
    const s = gvg('WARLOCK');
    s.players[0].hp = 20;
    const m = putMinion(s, 0, 'GVG_018');
    expect(attack(s, m, face(1)).players[0].hp).toBe(21);
  });
  it('Demonheart hurts, or grows a friendly Demon', () => {
    const s = gvg('WARLOCK');
    const demon = putMinion(s, 0, DEMON);
    const ogre = putMinion(s, 1, OGRE);
    expect(stats(get(play(s, 'GVG_019', at(demon)), demon))).toEqual([6, 8]);
    expect(get(play(s, 'GVG_019', at(ogre)), ogre)!.damage).toBe(5);
  });
  it('Fel Cannon shoots a non-Mech', () => {
    const s = gvg('WARLOCK');
    const cannon = putMinion(s, 0, 'GVG_020');
    const yeti = putMinion(s, 1, YETI);
    const out = end(s);
    expect([get(out, yeti)!.damage, get(out, cannon)!.damage]).toEqual([2, 0]);
  });
  it("Mal'Ganis keeps its hero immune and buffs other Demons", () => {
    const s = gvg('WARLOCK');
    const demon = putMinion(s, 0, DEMON);
    putMinion(s, 0, 'GVG_021');
    refreshAll(s);
    expect(stats(demon)).toEqual([3, 5]);
    expect(power(s).players[0].hp).toBe(30);
    const t = end(s);
    expect(targetsOf(s, FIREBALL)).toContainEqual(face(0));
    expect(play(t, FIREBALL, face(0)).players[0].hp).toBe(30);
  });
  it('Imp-losion leaves an Imp for each damage', () => {
    const s = gvg('WARLOCK');
    const ogre = putMinion(s, 1, OGRE);
    const out = play(s, 'GVG_045', at(ogre));
    expect(ids(out, 0)).toEqual(Array(get(out, ogre)!.damage).fill('GVG_045t'));
  });
  it('Anima Golem dies alone', () => {
    const s = gvg('WARLOCK');
    putMinion(s, 0, 'GVG_077');
    expect(ids(end(s), 0)).toEqual([]);
    putMinion(s, 0, WISP);
    expect(ids(end(s), 0)).toContain('GVG_077');
  });
  it('Floating Watcher grows when its hero is hurt on its turn', () => {
    const s = gvg('WARLOCK');
    const w = putMinion(s, 0, 'GVG_100');
    expect(stats(get(power(s), w))).toEqual([6, 6]);
  });
});

describe('Warrior', () => {
  it('Bouncing Blade goes on until a minion dies', () => {
    const s = gvg('WARRIOR');
    putMinion(s, 1, OGRE);
    putMinion(s, 0, YETI);
    const out = play(s, 'GVG_050');
    expect(out.players[0].board.length + out.players[1].board.length).toBe(1);
  });
  it('Warbot is stronger while damaged', () => {
    const s = gvg('WARRIOR');
    const bot = putMinion(s, 0, 'GVG_051');
    expect(get(play(s, MOONFIRE, at(bot)), bot)!.attack).toBe(2);
  });
  it('Crush is cheaper with a damaged minion', () => {
    const s = gvg('WARRIOR');
    const yeti = putMinion(s, 0, YETI);
    expect(costIn(s, 0, 'GVG_052')).toBe(7);
    yeti.damage = 1;
    expect(costIn(s, 0, 'GVG_052')).toBe(3);
    expect(ids(play(s, 'GVG_052', at(yeti)), 0)).toEqual([]);
  });
  it('Shieldmaiden armors up and Siege Engine grows from it', () => {
    const s = gvg('WARRIOR');
    const engine = putMinion(s, 0, 'GVG_086');
    const out = play(s, 'GVG_053');
    expect([out.players[0].armor, get(out, engine)!.attack]).toEqual([5, 6]);
  });
  it("Iron Juggernaut's Mine explodes when drawn and another card comes", () => {
    let s = play(gvg('WARRIOR'), 'GVG_056');
    expect(deckIds(s, 1)).toContain('GVG_056t');
    s = gvg('WARRIOR');
    stack(s, 1, 'GVG_056t', WISP);
    s = end(s);
    expect([s.players[1].hp, handIds(s, 1)]).toEqual([20, [WISP]]);
  });
});

describe('whole games in the Goblins vs Gnomes pool', () => {
  const deck = (cls: Parameters<typeof cardPool>[0], seed: number) => {
    const pool = cardPool(cls, 'GVG');
    const gvgOnly = pool.filter((c) => c.set === 'GVG');
    return Array.from({ length: 30 }, (_, i) => (i % 3 ? gvgOnly[(seed * 31 + i * 17) % gvgOnly.length] : pool[(seed * 13 + i * 7) % pool.length]).id);
  };
  const CLASSES = ['DRUID', 'HUNTER', 'MAGE', 'PALADIN', 'PRIEST', 'ROGUE', 'SHAMAN', 'WARLOCK', 'WARRIOR'] as const;

  function game(seed: number, policy = randomPolicy): GameState {
    const classes: [typeof CLASSES[number], typeof CLASSES[number]] = [CLASSES[seed % 9], CLASSES[(seed * 5 + 3) % 9]];
    let s = newGame({ seed: `g${seed}`, classes, decks: [deck(classes[0], seed), deck(classes[1], seed + 1)], pool: 'GVG' });
    s = apply(s, { type: 'MULLIGAN', player: 0, replace: [] }).state;
    s = apply(s, { type: 'MULLIGAN', player: 1, replace: [] }).state;
    const rng = { rngState: seed };
    for (let i = 0; i < 3000 && s.phase === 'PLAY'; i++) {
      s = apply(s, policy(s, rng)).state;
      for (const p of s.players) {
        expect(p.board.length).toBeLessThanOrEqual(7);
        expect(p.hand.length).toBeLessThanOrEqual(10);
        expect(p.secrets.length).toBeLessThanOrEqual(5);
        for (const m of p.board) expect(Number.isFinite(m.attack) && m.maxHealth - m.damage > 0).toBe(true);
      }
    }
    expect(s.phase).toBe('ENDED');
    return s;
  }

  it('finish with random play', async () => {
    for (let seed = 0; seed < 400; seed++) { game(seed); if (seed % 50 === 49) await breathe(); }
  }, 120_000);
  it('finish with the opponent AI, and repeat from the same seed', async () => {
    for (let seed = 0; seed < 6; seed++) { game(seed, defaultPolicy); await breathe(); }
    const first = game(1, createPolicy()).log;
    await breathe();
    expect(game(1, createPolicy()).log).toEqual(first);
  }, 300_000);
});


describe('the Deathrattle skull', () => {
  const tile = (s: GameState, id: string, change?: (m: ReturnType<typeof putMinion>) => void) => {
    const m = putMinion(s, 0, id);
    change?.(m);
    return minionTile(m, '', 'x');
  };
  it('marks printed and granted Deathrattles, and goes with Silence', () => {
    const s = gvg();
    expect(tile(s, 'GVG_096')).toContain('class="skull"');
    expect(tile(s, YETI)).not.toContain('class="skull"');
    expect(tile(s, YETI, (m) => { m.soulOfForest = 1; })).toContain('class="skull"');
    expect(tile(s, YETI, (m) => { m.ancestralSpirit = 1; })).toContain('class="skull"');
    expect(tile(s, 'GVG_096', (m) => { m.silenced = true; })).not.toContain('class="skull"');
  });
});
