import { describe, expect, it } from 'vitest';
import { cardDef } from '../src/engine/data';
import { apply } from '../src/engine/game';
import { silence } from '../src/engine/effects/primitives';
import { handStats } from '../src/engine/cthun';
import { hasDeathrattle } from '../src/engine/keywords';
import type { CardClass, GameState } from '../src/engine/types';
import { at, BOAR, canAttack, canPlay, end, face, FIREBALL, get, giveCard, handIds, hit, ids, MOONFIRE, OGRE, play, putMinion, RAPTOR, ready, seeds, stats, targetsOf, WISP, YETI } from './cardkit';

const FANDRAL = 'OG_044', GRIZZLY = 'OG_313', BRANN = 'LOE_077', HIGHMANE = 'VAN_EX1_534', HOARDER = 'VAN_EX1_096';
const HUFFER = 'VAN_NEW1_034', LEOKK = 'VAN_NEW1_033', MISHA = 'VAN_NEW1_032', KOBOLD = 'VAN_CS2_142', SQUIRE = 'VAN_EX1_008';
const game = (cls: CardClass = 'MAGE', foe: CardClass = 'WARRIOR'): GameState => { const s = ready(cls, foe); s.pool = 'OG'; return s; };
const crowd = (s: GameState, p: 0 | 1, n: number, id = WISP) => Array.from({ length: n }, () => putMinion(s, p, id));
const board = (s: GameState, p: 0 | 1 = 0) => s.players[p].board.map((m) => stats(m));
const seeded = (seed: number, cls?: CardClass) => { const s = game(cls); s.rngState = seed * 7919 + 1; return s; };
const playExact = (s: GameState, iid: number, choice?: number) => apply(s, { type: 'PLAY', player: 0, iid, choice }).state;
const beast = (id: string) => cardDef(id).race === 'BEAST' && cardDef(id).type === 'MINION';

describe('Druid', () => {
  it('Feral Rage gives 4 Attack for the turn, or 8 Armor, or both', () => {
    let s = play(game('DRUID'), 'OG_047', undefined, 0);
    expect([s.players[0].heroAttack, s.players[0].armor]).toEqual([4, 0]);
    s = end(s);
    expect(s.players[0].heroAttack).toBe(0);
    s = play(game('DRUID'), 'OG_047', undefined, 1);
    expect([s.players[0].heroAttack, s.players[0].armor]).toEqual([0, 8]);
    const f = game('DRUID');
    putMinion(f, 0, FANDRAL);
    s = play(f, 'OG_047');
    expect([s.players[0].heroAttack, s.players[0].armor]).toEqual([4, 8]);
  });

  it('Mark of Y\'Shaarj gives +2/+2 and draws only for a Beast', () => {
    const s = game('DRUID');
    const yeti = putMinion(s, 0, YETI), boar = putMinion(s, 1, BOAR);
    const plain = play(s, 'OG_048', at(yeti));
    expect([stats(get(plain, yeti)), plain.players[0].hand.length]).toEqual([[6, 7], 0]);
    s.players[0].hand = [];
    const drew = play(s, 'OG_048', at(boar));
    expect([stats(get(drew, boar)), drew.players[0].hand.length, drew.players[1].hand.length]).toEqual([[3, 3], 1, 0]);
  });

  it('Wisps of the Old Gods summons seven, or gives +2/+2', () => {
    const s = game('DRUID');
    const yeti = putMinion(s, 0, YETI), theirs = putMinion(s, 1, YETI);
    const many = play(s, 'OG_195', undefined, 0);
    expect(ids(many, 0)).toEqual([YETI, ...Array(6).fill('OG_195c')]);
    expect(ids(play(game('DRUID'), 'OG_195', undefined, 0), 0)).toHaveLength(7);
    const big = play(s, 'OG_195', undefined, 1);
    expect([stats(get(big, yeti)), stats(get(big, theirs))]).toEqual([[6, 7], [4, 5]]);
  });

  it('Wisps of the Old Gods with Fandral Staghelm buffs the new Wisps too, and can be cast on a full board', () => {
    const s = game('DRUID');
    putMinion(s, 0, FANDRAL);
    expect(board(play(s, 'OG_195'))).toEqual([[5, 7], ...Array(6).fill([3, 3])]);
    const full = game('DRUID');
    crowd(full, 0, 7);
    expect(canPlay(full, 'OG_195')).toBe(true);
  });

  it('Mire Keeper summons a Slime beside it, or gains an empty Mana Crystal', () => {
    const s = game('DRUID');
    putMinion(s, 0, YETI);
    expect(ids(play(s, 'OG_202', undefined, 0, 0), 0)).toEqual(['OG_202', 'OG_202c', YETI]);
    const full = play(s, 'OG_202', undefined, 1);
    expect([full.players[0].maxMana, full.players[0].mana, ids(full, 0)]).toEqual([10, 6, [YETI, 'OG_202']]);
  });

  it('Mire Keeper\'s crystal is empty', () => {
    const s = game('DRUID');
    const iid = giveCard(s, 0, 'OG_202');
    s.players[0].maxMana = 5;
    s.players[0].mana = 5;
    const after = playExact(s, iid, 1);
    expect([after.players[0].maxMana, after.players[0].mana]).toEqual([6, 1]);
    putMinion(s, 0, FANDRAL);
    const both = playExact(s, iid);
    expect([both.players[0].maxMana, both.players[0].mana, ids(both, 0)]).toEqual([6, 1, [FANDRAL, 'OG_202', 'OG_202c']]);
  });

  it('Addled Grizzly gives +1/+1 to what you summon, but not to itself or enemies', () => {
    let s = play(game('DRUID'), GRIZZLY);
    expect(board(s)).toEqual([[2, 2]]);
    s = play(s, YETI);
    expect(board(s)).toEqual([[2, 2], [5, 6]]);
    s = play(s, 'OG_195', undefined, 0);
    expect(board(s).slice(2)).toEqual(Array(5).fill([2, 2]));
    expect(board(play(end(s), YETI), 1)).toEqual([[4, 5]]);
    silence(s, s.players[0].board[0]);
    s.players[0].board.splice(2);
    expect(stats(play(s, YETI).players[0].board.at(-1))).toEqual([4, 5]);
  });

  it('Addled Grizzly also buffs the minion whose Battlecry summoned it', () => {
    let found = false;
    seeds(400, (seed) => {
      if (found) return;
      const s = play(seeded(seed), 'OG_207');
      if (ids(s, 0)[1] !== GRIZZLY) return;
      found = true;
      expect(board(s)).toEqual([[6, 6], [2, 2]]);
    });
    expect(found).toBe(true);
  });
});

describe('Hunter', () => {
  it('Infest makes each of your minions leave a random Beast, silence aside', () => {
    const found = new Set<string>();
    seeds(60, (seed) => {
      const s = seeded(seed, 'HUNTER');
      const [a, b, quiet] = crowd(s, 0, 3), theirs = putMinion(s, 1, WISP);
      const t = play(s, 'OG_045');
      expect([hasDeathrattle(get(t, a)!), hasDeathrattle(get(t, theirs)!)]).toEqual([true, false]);
      silence(t, get(t, quiet)!);
      for (const m of [a, b, quiet, theirs]) hit(t, m.iid, 1);
      const got = handIds(t, 0);
      expect([got.length, t.players[1].hand.length]).toEqual([2, 0]);
      expect(got.every(beast)).toBe(true);
      got.forEach((id) => found.add(cardDef(id).cardClass));
    });
    expect(found.has('NEUTRAL') && found.has('HUNTER')).toBe(true);
  });

  it('Infest adds to a minion\'s own Deathrattle, and stacks', () => {
    const s = game('HUNTER');
    const m = putMinion(s, 0, HOARDER);
    const t = play(play(s, 'OG_045'), 'OG_045');
    hit(t, m.iid, 1);
    expect(t.players[0].hand).toHaveLength(3);
  });

  it('On the Hunt deals 1 damage, more with Spell Damage, and summons a Mastiff', () => {
    const s = game('HUNTER');
    const yeti = putMinion(s, 1, YETI);
    const plain = play(s, 'OG_061', at(yeti));
    expect([stats(get(plain, yeti)), ids(plain, 0)]).toEqual([[4, 4], ['OG_061t']]);
    putMinion(s, 0, KOBOLD);
    expect(play(s, 'OG_061', face(1)).players[1].hp).toBe(28);
    crowd(s, 0, 6);
    expect(play(s, 'OG_061', face(1)).players[1].hp).toBe(28);
  });

  it('Fiery Bat hits a random enemy for 1 when it dies', () => {
    const hits = new Set<string>();
    seeds(30, (seed) => {
      const s = seeded(seed, 'HUNTER');
      const bat = putMinion(s, 0, 'OG_179'), mine = putMinion(s, 0, YETI), yeti = putMinion(s, 1, YETI);
      hit(s, bat.iid, 1);
      expect([30 - s.players[1].hp + get(s, yeti)!.damage, get(s, mine)!.damage, s.players[0].hp]).toEqual([1, 0, 30]);
      hits.add(s.players[1].hp < 30 ? 'hero' : 'minion');
    });
    expect(hits.size).toBe(2);
  });

  it('Call of the Wild summons Huffer, then Leokk, then Misha', () => {
    const s = game('HUNTER');
    let t = play(s, 'OG_211');
    expect([ids(t, 0), board(t)]).toEqual([[HUFFER, LEOKK, MISHA], [[5, 2], [2, 4], [5, 4]]]);
    expect(t.players[0].board.map((m) => canAttack(t, m))).toEqual([true, false, false]);
    crowd(s, 0, 5);
    expect(ids(play(s, 'OG_211'), 0).slice(5)).toEqual([HUFFER, LEOKK]);
    crowd(s, 0, 1);
    expect(ids(play(s, 'OG_211'), 0).slice(6)).toEqual([HUFFER]);
    crowd(s, 0, 1);
    expect(canPlay(s, 'OG_211')).toBe(true);
    t = play(s, 'OG_211');
    expect(ids(t, 0)).toEqual(Array(7).fill(WISP));
  });

  it('Infested Wolf leaves two Spiders, or one if there is no more room', () => {
    const s = game('HUNTER');
    const wolf = putMinion(s, 0, 'OG_216');
    hit(s, wolf.iid, 3);
    expect(ids(s, 0)).toEqual(['OG_216a', 'OG_216a']);
    expect(beast('OG_216a')).toBe(true);
    const full = game('HUNTER');
    const w = putMinion(full, 0, 'OG_216');
    crowd(full, 0, 6);
    hit(full, w.iid, 3);
    expect(ids(full, 0).filter((id) => id === 'OG_216a')).toHaveLength(1);
  });

  it('Forlorn Stalker gives +1/+1 to the Deathrattle minions in hand', () => {
    const s = game('HUNTER');
    for (const id of [HIGHMANE, YETI, 'OG_045', 'FP1_021', HOARDER]) giveCard(s, 0, id); // FP1_021 is Death's Bite, a weapon
    giveCard(s, 1, HOARDER);
    const t = play(s, 'OG_292');
    expect(t.players[0].hand.map((h) => h.handAttack ?? 0)).toEqual([1, 0, 0, 0, 1]);
    expect(t.players[1].hand[0].handAttack).toBeUndefined();
    expect(handStats(t.players[0], t.players[0].hand[4])).toEqual({ attack: 3, health: 2 });
    const { iid } = t.players[0].hand[4];
    expect(stats(playExact(t, iid).players[0].board.at(-1))).toEqual([3, 2]);
  });

  it('Forlorn Stalker works twice with Brann Bronzebeard', () => {
    const s = game('HUNTER');
    putMinion(s, 0, BRANN);
    giveCard(s, 0, HOARDER);
    const [h] = play(s, 'OG_292').players[0].hand;
    expect([h.handAttack, h.handHealth]).toEqual([2, 2]);
  });

  it('Princess Huhuran sets off a friendly Deathrattle and leaves the minion alive', () => {
    const s = game('HUNTER');
    const mane = putMinion(s, 0, HIGHMANE), yeti = putMinion(s, 0, YETI);
    putMinion(s, 1, HIGHMANE);
    expect(targetsOf(s, 'OG_309')).toEqual([at(mane)]);
    const t = play(s, 'OG_309', at(mane));
    expect([ids(t, 0).filter((id) => id === 'EX1_534t').length, stats(get(t, mane)), stats(get(t, yeti))]).toEqual([2, [6, 5], [4, 5]]);
  });

  it('Princess Huhuran sets off a given Deathrattle, and needs no target', () => {
    const s = game('HUNTER');
    const yeti = putMinion(s, 0, YETI);
    const t = play(play(s, 'OG_045'), 'OG_309', at(yeti));
    expect([t.players[0].hand.length, beast(handIds(t, 0)[0])]).toEqual([1, true]);
    expect(ids(play(s, 'OG_309'), 0)).toEqual([YETI, 'OG_309']);
  });

  it('Carrion Grub is a plain 2/5 Beast', () => {
    const s = play(game('HUNTER'), 'OG_325');
    expect([board(s), beast('OG_325')]).toEqual([[[2, 5]], true]);
  });
});

describe('Mage', () => {
  it('Shatter destroys a Frozen minion and cannot be aimed at any other', () => {
    const s = game();
    const ogre = putMinion(s, 1, OGRE), mine = putMinion(s, 0, YETI);
    expect(canPlay(s, 'OG_081')).toBe(false);
    ogre.frozen = mine.frozen = true;
    expect(targetsOf(s, 'OG_081')).toEqual([at(mine), at(ogre)]);
    expect(get(play(s, 'OG_081', at(ogre)), ogre)).toBeUndefined();
  });

  it('Twilight Flamecaller deals 1 to every enemy minion', () => {
    const s = game();
    const yeti = putMinion(s, 1, YETI), squire = putMinion(s, 1, SQUIRE), mine = putMinion(s, 0, YETI);
    putMinion(s, 1, WISP);
    putMinion(s, 0, KOBOLD); // no Spell Damage for a Battlecry
    const t = play(s, 'OG_083');
    expect([stats(get(t, yeti)), get(t, squire)!.divineShield, stats(get(t, mine)), t.players[1].hp, ids(t, 1).length]).toEqual([[4, 4], false, [4, 5], 30, 2]);
  });

  it('Demented Frostcaller freezes a random enemy that is not Frozen after each of your spells', () => {
    const frozen = new Set<string>();
    seeds(30, (seed) => {
      const s = seeded(seed);
      const caller = putMinion(s, 0, 'OG_085'), a = putMinion(s, 1, YETI), hidden = putMinion(s, 1, YETI);
      hidden.stealth = true;
      const cold = (t: GameState) => [t.players[1].heroFrozen && 'hero', get(t, a)?.frozen && 'a', get(t, hidden)?.frozen && 'hidden'].filter(Boolean) as string[];
      let t = play(s, MOONFIRE, face(1));
      expect(cold(t)).toHaveLength(1);
      cold(t).forEach((x) => frozen.add(x));
      t = play(play(t, MOONFIRE, face(1)), MOONFIRE, face(1));
      expect(cold(t)).toHaveLength(3);
      expect([get(t, caller)!.frozen, t.players[0].heroFrozen]).toEqual([false, false]);
      expect(play(t, MOONFIRE, face(1)).players[1].hp).toBe(26);
    });
    expect(frozen.size).toBe(3);
  });

  it('Demented Frostcaller ignores enemy spells and minions the spell has killed', () => {
    seeds(15, (seed) => {
      const s = seeded(seed);
      putMinion(s, 0, 'OG_085');
      const raptor = putMinion(s, 1, RAPTOR);
      expect(play(s, FIREBALL, at(raptor)).players[1].heroFrozen).toBe(true);
      const theirs = play(end(s), MOONFIRE, face(0));
      expect([theirs.players[0].heroFrozen, theirs.players[1].heroFrozen]).toEqual([false, false]);
    });
  });

  it('Cabalist\'s Tome adds three Mage spells, itself included, and stops at ten cards', () => {
    const found = new Set<string>();
    seeds(150, (seed) => {
      const got = handIds(play(seeded(seed), 'OG_090'), 0);
      expect(got).toHaveLength(3);
      got.forEach((id) => { found.add(id); expect([cardDef(id).type, cardDef(id).cardClass]).toEqual(['SPELL', 'MAGE']); });
    });
    expect(found.has('OG_090')).toBe(true);
    const s = game();
    for (let i = 0; i < 9; i++) giveCard(s, 0, WISP);
    expect(play(s, 'OG_090').players[0].hand).toHaveLength(10);
  });

  it('Anomalus deals 8 to all minions when it dies, and Divine Shield holds', () => {
    const s = game();
    const boss = putMinion(s, 0, 'OG_120'), squire = putMinion(s, 1, SQUIRE), giant = putMinion(s, 0, 'VAN_EX1_620'); // Molten Giant 8/8
    crowd(s, 1, 2, OGRE);
    giant.buffHealth = 1;
    hit(s, boss.iid, 6);
    expect([ids(s, 0), stats(get(s, giant)), ids(s, 1), get(s, squire)!.divineShield]).toEqual([['VAN_EX1_620'], [8, 1], [SQUIRE], false]);
    expect([s.players[0].hp, s.players[1].hp]).toEqual([30, 30]);
  });

  it('Faceless Summoner summons a random minion that costs 3 beside it', () => {
    const found = new Set<string>();
    seeds(60, (seed) => {
      const s = seeded(seed);
      putMinion(s, 0, YETI);
      const t = play(s, 'OG_207', undefined, undefined, 0);
      const i = ids(t, 0).indexOf('OG_207');
      const id = ids(t, 0)[i + 1];
      expect([cardDef(id).cost, cardDef(id).collectible]).toEqual([3, true]);
      found.add(id);
    });
    expect(found.size).toBeGreaterThan(20);
    const full = game();
    crowd(full, 0, 6);
    expect(ids(play(full, 'OG_207'), 0)).toHaveLength(7);
  });
});
