import { describe, expect, it } from 'vitest';
import { castAtRandom, castRandomSpells } from '../src/engine/cast';
import { cthunHasTen, cthunStats, empower, handStats } from '../src/engine/cthun';
import { cardDef, HERO_POWER_BY_CLASS, poolCards } from '../src/engine/data';
import { silence, steal, summon, transform } from '../src/engine/effects/primitives';
import { putIntoPlay } from '../src/engine/hand';
import { apply, legalActions } from '../src/engine/game';
import type { CardClass, GameState, Minion } from '../src/engine/types';
import { at, attack, AXE, BOAR, canAttack, costIn, end, equip, face, FIREBALL, get, giveCard, hit, HERO_ATTACKER, ids, OGRE, play, putMinion, RAPTOR, ready, seeds, stats, targetsOf, WISP, YETI } from './cardkit';

const CTHUN = 'OG_280', BECKONER = 'OG_281', BRANN = 'LOE_077', FANDRAL = 'OG_044', YOGG = 'OG_134', ZERUS = 'OG_123';
const game = (cls: CardClass = 'MAGE', foe: CardClass = 'WARRIOR'): GameState => { const s = ready(cls, foe); s.pool = 'OG'; return s; };
const last = (s: GameState, p: 0 | 1 = 0): Minion => s.players[p].board.at(-1)!;
/** Plays a card with exactly this much mana. */
const playWith = (s: GameState, mana: number, id: string, target?: ReturnType<typeof at> | ReturnType<typeof face>) => {
  const iid = giveCard(s, 0, id);
  s.players[0].mana = mana;
  return apply(s, { type: 'PLAY', player: 0, iid, target }).state;
};
const events = (s: GameState, type: string) => s.log.filter((e) => e.type === type);

describe('C\'Thun', () => {
  it('has grown when he is played, wherever he was', () => {
    let s = game();
    const iid = giveCard(s, 0, CTHUN);
    s = play(play(s, BECKONER), 'OG_293');
    expect(handStats(s.players[0], s.players[0].hand[0])).toEqual({ attack: 11, health: 11 });
    s.players[0].mana = 10;
    s = apply(s, { type: 'PLAY', player: 0, iid }).state;
    expect([stats(last(s)), s.players[1].hp]).toEqual([[11, 11], 19]);
  });

  it('grows in play, keeps it through the hand, and is not fed by the other side', () => {
    let s = game();
    const c = putMinion(s, 0, CTHUN);
    s = play(s, BECKONER);
    empower(s, 1, 5, 5);
    expect(stats(get(s, c))).toEqual([8, 8]);
    s = play(s, 'VAN_EX1_144', at(c)); // Shadowstep
    expect(handStats(s.players[0], s.players[0].hand[0])).toEqual({ attack: 8, health: 8 });
    s = play(s, CTHUN);
    expect(stats(last(s))).toEqual([8, 8]);
  });

  it('silenced is a 6/6 that stops growing; transformed into, he starts at 6/6 and grows from there', () => {
    const s = game();
    empower(s, 0, 2, 2);
    const c = putMinion(s, 0, CTHUN), yeti = putMinion(s, 0, YETI);
    silence(s, c);
    transform(s, yeti, CTHUN);
    empower(s, 0, 1, 1);
    expect([stats(c), stats(yeti)]).toEqual([[6, 6], [7, 7]]);
  });

  it('keeps his bonuses when stolen and then gains the new owner\'s', () => {
    const s = game();
    empower(s, 1, 4, 4);
    empower(s, 0, 9, 9);
    const c = putMinion(s, 1, CTHUN);
    steal(s, c, 0);
    empower(s, 0, 1, 1);
    expect(stats(c)).toEqual([11, 11]);
  });

  it('hits enemies for his Attack, one at a time, and stops at 100', () => {
    const s = game();
    putMinion(s, 1, YETI);
    const after = play(s, CTHUN);
    expect(30 - after.players[1].hp + (after.players[1].board[0]?.damage ?? 5)).toBe(6);
    const big = game();
    big.players[1].hp = big.players[1].maxHp = 300;
    empower(big, 0, 200, 0);
    expect(play(big, CTHUN).players[1].hp).toBe(200);
  });

  it('is reported to both players only once this player has had one', () => {
    const s = game();
    empower(s, 0, 1, 1);
    giveCard(s, 0, CTHUN);
    empower(s, 0, 1, 1);
    s.players[0].hand = [];
    empower(s, 0, 1, 1);
    expect(events(s, 'cthun').map((e) => [e.attack, e.shown])).toEqual([[7, false], [8, true], [9, true]]);
  });

  it('is fed by each of his cards', () => {
    const grown = (s: GameState) => { const { attack: a, health, taunt } = cthunStats(s.players[0]); return [a - 6, health - 6, taunt]; };
    for (const id of [BECKONER, 'OG_283', 'OG_339']) expect(grown(play(game(), id))).toEqual([2, 2, false]);
    expect(grown(play(game(), 'OG_293'))).toEqual([3, 3, false]);
    const disciple = play(game(), 'OG_162', face(1));
    expect([grown(disciple), disciple.players[1].hp]).toEqual([[2, 2, false], 28]);
    const s = game();
    const ogre = putMinion(s, 1, OGRE);
    ogre.damage = 3;
    const blade = play(s, 'OG_282', at(ogre));
    expect([grown(blade), ids(blade, 1)]).toEqual([[6, 4, false], []]);
    expect(grown(play(putMinion(s, 0, BRANN) && s, BECKONER))).toEqual([4, 4, false]);
  });

  it('gets Taunt in play and later', () => {
    const s = game();
    putMinion(s, 0, CTHUN);
    const after = play(s, 'OG_284');
    expect([after.players[0].board[0].taunt, putMinion(after, 0, CTHUN).taunt]).toEqual([true, true]);
  });

  it('is fed by minions that watch: turns, deaths, spells, their own wounds and healing', () => {
    const n = (s: GameState) => cthunStats(s.players[0]).attack - 6;
    let s = game();
    putMinion(s, 0, 'OG_286');
    expect([n(end(s)), n(end(end(s)))]).toEqual([1, 1]);
    s = game();
    putMinion(s, 0, 'OG_302');
    hit(s, putMinion(s, 1, WISP).iid, 1);
    expect(n(s)).toBe(0);
    hit(s, putMinion(s, 0, WISP).iid, 1);
    expect(n(s)).toBe(1);
    s = game();
    putMinion(s, 0, 'OG_303');
    expect(n(play(s, FIREBALL, face(1)))).toBe(1);
    s = game();
    const w = putMinion(s, 0, 'OG_321');
    hit(s, w.iid, 3);
    expect(n(s)).toBe(1);
    s = game();
    putMinion(s, 0, 'OG_334');
    s.players[1].hp = 20;
    expect(n(play(s, 'VAN_CS2_007', face(1)))).toBe(1);
  });

  it('counts as having 10 Attack by his bonuses alone, or by one in hand or play', () => {
    const s = game();
    expect(cthunHasTen(s.players[0])).toBe(false);
    s.players[0].hand.push({ iid: 900, cardId: CTHUN, costMod: 0, handAttack: 4, handHealth: 4 });
    expect(cthunHasTen(s.players[0])).toBe(true);
    const with4 = (g = 4) => { const x = game(); empower(x, 0, g, g); x.players[0].hp = 10; return x; };
    expect([play(with4(), 'OG_096').players[0].hp, play(with4(3), 'OG_096').players[0].hp]).toEqual([20, 10]);
    expect([ids(play(with4(), 'OG_131'), 0), ids(play(with4(3), 'OG_131'), 0)]).toEqual([['OG_131', 'OG_319'], ['OG_131']]);
    expect([stats(last(play(with4(), 'OG_188'))), stats(last(play(with4(3), 'OG_188')))]).toEqual([[4, 10], [4, 5]]);
    expect([play(with4(), 'OG_301').players[0].armor, play(with4(3), 'OG_301').players[0].armor]).toEqual([10, 0]);
  });

  it('comes back into the deck with Doomcaller once he has died', () => {
    const s = game();
    s.players[0].deck = [];
    expect(play(s, 'OG_255').players[0].deck).toEqual([]);
    hit(s, putMinion(s, 0, CTHUN).iid, 99);
    const after = play(s, 'OG_255');
    expect([after.players[0].deck.map((c) => c.cardId), cthunStats(after.players[0]).attack]).toEqual([[CTHUN], 8]);
  });
});

describe('Spending all your Mana', () => {
  it('scales each Forbidden card and leaves none, even for nothing', () => {
    const s = game();
    const ogre = putMinion(s, 1, OGRE);
    const flame = playWith(s, 5, 'OG_086', at(ogre));
    expect([get(flame, ogre)!.damage, flame.players[0].mana]).toEqual([5, 0]);
    const ancient = playWith(s, 5, 'OG_051');
    expect([stats(last(ancient)), ancient.players[0].mana]).toEqual([[5, 5], 0]);
    s.players[0].hp = 5;
    expect(playWith(s, 6, 'OG_198', face(0)).players[0].hp).toBe(17);
    for (let n = 0; n <= 10; n++) {
      const x = playWith(s, n, 'OG_101');
      expect([cardDef(last(x).cardId).cost, x.players[0].mana]).toEqual([n, 0]);
    }
    const ritual = playWith(s, 10, 'OG_114');
    expect([ids(ritual, 0), ritual.players[0].mana]).toEqual([Array(7).fill('OG_114a'), 0]);
    expect(playWith(ritual, 0, 'OG_114').players[0].board).toHaveLength(7);
  });

  it('comes after the cost, and only once with Brann', () => {
    const s = game();
    s.players[0].spellsCostMore = 5;
    expect(cardDef(last(playWith(s, 9, 'OG_101')).cardId).cost).toBe(4);
    putMinion(s, 0, BRANN);
    expect(stats(last(playWith(s, 5, 'OG_051')))).toEqual([5, 5]);
  });
});

describe('Spells cast at random', () => {
  it('are one for each spell played this match, up to 30, countered ones and Yogg\'s own aside', () => {
    let s = game();
    s = play(play(s, 'VAN_GAME_002'), FIREBALL, face(1));
    s.players[1].secrets = ['VAN_EX1_287'];
    s = play(s, FIREBALL, face(1));
    expect(s.players[0].spellsCastThisGame).toBe(2);
    seeds(20, (seed) => {
      const x = structuredClone(s);
      x.rngState = seed;
      x.players[1].hp = x.players[1].maxHp = x.players[0].hp = x.players[0].maxHp = 500;
      const after = play(x, YOGG);
      expect([events(after, 'randomCast').length, after.players[0].spellsCastThisGame, after.players[0].overloadPending]).toEqual([2, 2, 0]);
    });
    s.players[0].spellsCastThisGame = 80;
    s.players[0].hp = s.players[1].hp = s.players[0].maxHp = s.players[1].maxHp = 5000;
    expect(events(play(s, YOGG), 'randomCast')).toHaveLength(30);
  });

  it('go on when he is gone, change sides with him, and stop when the game ends', () => {
    const s = game();
    for (const p of s.players) p.hp = p.maxHp = 5000;
    const yogg = putMinion(s, 0, YOGG);
    hit(s, yogg.iid, 99);
    castRandomSpells(s, yogg, 5);
    expect(events(s, 'randomCast').map((e) => e.player)).toEqual([0, 0, 0, 0, 0]);
    const taken = putMinion(s, 0, YOGG);
    steal(s, taken, 1);
    castRandomSpells(s, taken, 2);
    expect(events(s, 'randomCast').slice(5).map((e) => e.player)).toEqual([1, 1]);
    const x = game();
    x.players[1].hp = 1;
    castRandomSpells(x, putMinion(x, 0, YOGG), 30, (d) => d.id === 'VAN_CS2_093'); // Consecration
    expect([x.phase, x.winner, events(x, 'randomCast').length]).toEqual(['ENDED', 0, 1]);
  });

  it('are nobody\'s to answer', () => {
    const s = game();
    putMinion(s, 0, 'VAN_NEW1_012'); // Mana Wyrm
    putMinion(s, 0, 'VAN_NEW1_020'); // Wild Pyromancer
    s.players[1].secrets = ['VAN_EX1_287', 'VAN_tt_010'];
    castAtRandom(s, 0, 'VAN_CS2_075'); // Sinister Strike
    expect([s.players[1].hp, s.players[1].secrets.length, stats(s.players[0].board[0]), s.players[0].board[1].damage]).toEqual([27, 2, [1, 3], 0]);
  });

  it('count Spell Damage, and Combo by the cards played before', () => {
    const s = game();
    putMinion(s, 0, 'VAN_CS2_142'); // Kobold Geomancer
    castAtRandom(s, 0, 'VAN_CS2_075');
    castAtRandom(s, 0, 'VAN_EX1_137'); // Headcrack
    expect([s.players[1].hp, s.players[0].headcrackReturn]).toEqual([23, 0]);
    s.players[0].cardsPlayedThisTurn = 1;
    castAtRandom(s, 0, 'VAN_EX1_137');
    expect(s.players[0].headcrackReturn).toBe(1);
  });

  it('fizzle without a legal target or when they could not be played', () => {
    const s = game();
    castAtRandom(s, 0, 'VAN_CS2_076'); // Assassinate
    castAtRandom(s, 0, 'VAN_CS2_074'); // Deadly Poison
    expect(events(s, 'randomCast').map((e) => e.fizzled)).toEqual([true, true]);
    const [mine, theirs] = [putMinion(s, 0, YETI), putMinion(s, 1, YETI)];
    castAtRandom(s, 0, 'VAN_CS2_076');
    expect([get(s, mine), get(s, theirs)].map((m) => !!m)).toEqual([true, false]);
  });

  it('set secrets without naming them, unless there is one already', () => {
    const s = game();
    castAtRandom(s, 0, 'VAN_EX1_287');
    castAtRandom(s, 0, 'VAN_EX1_287');
    expect([s.players[0].secrets, events(s, 'randomCast').map((e) => [e.cardId, !!e.fizzled])]).toEqual([['VAN_EX1_287'], [[undefined, false], [undefined, true]]]);
  });

  it('choose at random, and both with Fandral Staghelm', () => {
    const drawn = new Set<number>();
    seeds(20, (seed) => { const s = game(); s.rngState = seed; castAtRandom(s, 0, 'VAN_EX1_164'); drawn.add(s.players[0].hand.length); });
    expect([...drawn].sort()).toEqual([0, 3]);
    const s = game();
    s.players[0].maxMana = 5;
    putMinion(s, 0, FANDRAL);
    castAtRandom(s, 0, 'VAN_EX1_164');
    expect([s.players[0].hand.length, s.players[0].maxMana]).toEqual([3, 7]);
  });

  it('Servant of Yogg-Saron casts one that costs 5 or less', () => {
    seeds(60, (seed) => {
      const s = game();
      s.rngState = seed;
      const cast = events(play(s, 'OG_087'), 'randomCast');
      expect(cast).toHaveLength(1);
      if (cast[0].cardId) expect(cardDef(cast[0].cardId as string).cost).toBeLessThanOrEqual(5);
    });
  });

  it('are safe with every spell in the game', () => {
    const spells = poolCards('OG').filter((d) => d.type === 'SPELL');
    expect(spells.length).toBeGreaterThan(250);
    const tables: ((s: GameState) => void)[] = [
      () => {},
      (s) => { for (const p of [0, 1] as const) for (const id of [OGRE, 'FP1_002', 'VAN_EX1_012', BOAR]) putMinion(s, p, id).damage = id === OGRE ? 2 : 0; equip(s, 0, AXE, 3, 2); },
      (s) => { for (let i = 0; i < 7; i++) { putMinion(s, 0, i ? WISP : FANDRAL); putMinion(s, 1, RAPTOR); } for (let i = 0; i < 10; i++) giveCard(s, 0, YETI); s.players[0].deck = []; },
    ];
    for (const { id } of spells) tables.forEach((set, i) => {
      const s = game('PRIEST');
      s.rngState = i + id.length * 7;
      set(s);
      castAtRandom(s, 0, id);
      const where = `${id} ${cardDef(id).name} on table ${i}`;
      expect(s.discovery, where).toBeUndefined();
      expect(s.spellMult, where).toBe(1);
      for (const pl of s.players) {
        expect(pl.board.length <= 7 && pl.hand.length <= 10 && pl.secrets.length <= 5 && pl.mana >= 0, where).toBe(true);
        expect(pl.board.every((m) => !m.pendingDestroy && m.maxHealth > m.damage), where).toBe(true);
      }
    });
  });
});

describe('What the match remembers', () => {
  it('makes Thing from Below cheaper by every Totem summoned, however it came', () => {
    let s = game('SHAMAN');
    s = apply(s, { type: 'POWER', player: 0 }).state;
    s = play(s, 'AT_052');
    summon(s, 0, 'AT_132_SHAMANa');
    summon(s, 1, 'AT_052');
    putMinion(s, 0, WISP);
    hit(s, s.players[0].board[0].iid, 9);
    expect(costIn(s, 0, 'OG_028')).toBe(3);
    s.players[0].totemsSummoned = 12;
    expect(costIn(s, 0, 'OG_028')).toBe(0);
  });

  it('N\'Zoth returns minions with a printed Deathrattle, at random when there are too many', () => {
    const s = game();
    for (const id of [WISP, 'FP1_002', 'VAN_EX1_012']) { const m = putMinion(s, 0, id); silence(s, m); hit(s, m.iid, 99); }
    expect(ids(play(s, 'OG_133'), 0)).toEqual(['OG_133', 'FP1_002', 'VAN_EX1_012']);
    s.players[0].graveyard = [...Array(6).fill('FP1_002'), ...Array(6).fill('VAN_EX1_012')];
    const seen = new Set<string>();
    seeds(20, (seed) => { s.rngState = seed; const got = ids(play(s, 'OG_133'), 0); expect(got).toHaveLength(7); seen.add(got.join()); });
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('Fandral Staghelm', () => {
  const cast: typeof play = (s, ...rest) => { s.players[0].hand = []; return play(s, ...rest); };
  const druid = () => { const s = game('DRUID'); putMinion(s, 0, FANDRAL); return s; };

  it('asks for no choice and stops when silenced', () => {
    const s = druid();
    const iid = giveCard(s, 0, 'VAN_EX1_164');
    const choices = () => legalActions(s, 0).flatMap((a) => (a.type === 'PLAY' && a.iid === iid ? [a.choice] : []));
    expect(choices()).toEqual([undefined]);
    silence(s, s.players[0].board[0]);
    expect(choices()).toEqual([0, 1]);
  });

  it('combines the spells', () => {
    const s = druid();
    const ogre = putMinion(s, 1, OGRE), other = putMinion(s, 1, OGRE);
    putMinion(s, 0, 'VAN_CS2_142'); // Spell Damage +1
    const wrath = cast(s, 'VAN_EX1_154', at(ogre));
    expect([get(wrath, ogre)!.damage, wrath.players[0].hand.length, events(wrath, 'damage').length]).toEqual([5, 1, 1]);
    const fall = cast(s, 'VAN_NEW1_007', at(other));
    expect([get(fall, ogre)!.damage, get(fall, other)]).toEqual([3, undefined]);
    expect(stats(get(cast(s, 'VAN_EX1_155', at(ogre)), ogre))).toEqual([10, 11]);
    expect(cast(s, 'VAN_EX1_164').players[0].hand).toHaveLength(3);
    const wild = cast(s, 'VAN_EX1_160');
    expect([ids(wild, 0).at(-1), stats(last(wild)), stats(wild.players[0].board[0])]).toEqual(['EX1_160t', [4, 3], [4, 6]]);
    const roots = cast(s, 'AT_037', face(1));
    expect([roots.players[1].hp, ids(roots, 0).slice(2)]).toEqual([27, ['AT_037t', 'AT_037t']]);
    const whispers = cast(s, 'GVG_041', at(s.players[0].board[0]));
    expect([stats(whispers.players[0].board[0]), stats(last(whispers)), whispers.players[0].board.length]).toEqual([[8, 10], [1, 1], 7]);
  });

  it('combines the minions', () => {
    const s = druid();
    s.players[0].hp = 10;
    expect(['VAN_EX1_165', 'BRM_010', 'AT_042'].map((id) => last(cast(s, id)).cardId)).toEqual(['OG_044a', 'OG_044b', 'OG_044c']);
    const claw = last(cast(s, 'VAN_EX1_165'));
    expect([claw.charge, claw.taunt, stats(claw)]).toEqual([true, true, [4, 6]]);
    expect([stats(last(cast(s, 'VAN_EX1_178'))), last(cast(s, 'VAN_EX1_178')).taunt]).toEqual([[10, 10], true]);
    const lore = cast(s, 'VAN_NEW1_008');
    expect([lore.players[0].hp, lore.players[0].hand.length]).toEqual([15, 2]);
    const cenarius = cast(s, 'VAN_EX1_573');
    expect(cenarius.players[0].board.map(stats)).toEqual([[5, 7], [5, 8], [4, 4], [4, 4]]);
    const drake = putMinion(s, 1, 'VAN_CS2_222'); // Stormwind Champion 6/6
    const keeper = cast(s, 'VAN_EX1_166', at(drake));
    expect([get(keeper, drake)!.silenced, get(keeper, drake)!.damage]).toEqual([true, 2]);
    expect(targetsOf(s, 'VAN_EX1_166')).toContainEqual(face(1));
    expect(stats(last(cast(s, 'GVG_030')))).toEqual([3, 3]);
    expect(cast(s, 'GVG_032').players[1].hand).toHaveLength(1);
  });
});

describe('Transforming, paying with Health and changing class', () => {
  it('Evolve and Master of Evolution go one cost up, twice with Brann, and leave what has nothing above it', () => {
    const s = game('SHAMAN');
    const [wisp, giant] = [putMinion(s, 0, WISP), putMinion(s, 0, 'VAN_EX1_620')]; // 0 and 25 Mana
    giant.damage = 1;
    const after = play(s, 'OG_027');
    expect([cardDef(get(after, wisp)!.cardId).cost, get(after, giant)!.cardId, get(after, giant)!.damage]).toEqual([1, 'VAN_EX1_620', 1]);
    expect(cardDef(get(play(s, 'OG_328', at(wisp)), wisp)!.cardId).cost).toBe(1);
    putMinion(s, 0, BRANN);
    expect(cardDef(get(play(s, 'OG_328', at(wisp)), wisp)!.cardId).cost).toBe(2);
  });

  it('Cho\'gall makes the next spell cost Health, Armor first, and only this turn', () => {
    let s = play(game('WARLOCK'), 'OG_121');
    s.players[0].armor = 1;
    s = playWith(s, 0, FIREBALL, face(1));
    expect([s.players[0].hp, s.players[0].armor, s.players[0].mana]).toEqual([27, 0, 0]);
    expect(() => playWith(s, 0, FIREBALL, face(1))).toThrow();
    s = play(s, 'OG_121');
    s.players[0].hp = 4;
    expect(() => playWith(structuredClone(s), 10, FIREBALL, face(1))).toThrow();
    expect(playWith(structuredClone(s), 5, YETI).players[0].mana).toBe(1);
    expect(end(end(s)).players[0].nextSpellCostsHealth).toBeUndefined();
  });

  it('Renounce Darkness trades the Hero Power and Warlock cards for one other class', () => {
    seeds(20, (seed) => {
      const s = game('WARLOCK');
      s.rngState = seed;
      s.players[0].deck = ['VAN_CS2_062', YETI, 'VAN_CS2_062'].map((cardId, i) => ({ iid: 800 + i, cardId, costMod: 0 }));
      giveCard(s, 0, 'VAN_CS2_057');
      giveCard(s, 0, YETI);
      const after = play(s, 'OG_118');
      const [mine] = after.players;
      const cls = cardDef(mine.heroPowerId).cardClass;
      expect([mine.heroClass, cls !== 'WARLOCK', HERO_POWER_BY_CLASS[cls]]).toEqual(['WARLOCK', true, mine.heroPowerId]);
      expect(mine.hand.map((c) => [cardDef(c.cardId).cardClass, c.costMod])).toEqual([[cls, -1], ['NEUTRAL', 0]]);
      expect(mine.deck.map((c) => [cardDef(c.cardId).cardClass, c.costMod])).toEqual([[cls, 0], ['NEUTRAL', 0], [cls, 0]]);
      const drew = end(end(after)).players[0];
      expect(drew.hand.filter((c) => cardDef(c.cardId).cardClass === cls && c.costMod === -1).length).toBeGreaterThanOrEqual(2);
    });
  });

  it('Vilefin Inquisitor brings a Hero Power that Justicar Trueheart leaves alone', () => {
    let s = play(game('PALADIN'), 'OG_006');
    s = apply(s, { type: 'POWER', player: 0 }).state;
    expect(ids(s, 0)).toEqual(['OG_006', 'OG_006a']);
    expect(play(s, 'AT_132').players[0].heroPowerId).toBe('OG_006b');
    const full = play(game('PALADIN'), 'OG_006');
    for (let i = 0; i < 6; i++) putMinion(full, 0, WISP);
    expect(legalActions(full, 0).some((a) => a.type === 'POWER')).toBe(false);
  });
});

describe('Copies and cards in hand', () => {
  it('Shifter Zerus changes at the start of each of your turns, keeps what it gained and stops once played', () => {
    let s = game();
    const iid = giveCard(s, 0, ZERUS, -1);
    Object.assign(s.players[0].hand[0], { handAttack: 1, handHealth: 1 });
    const card = () => s.players[0].hand.find((c) => c.iid === iid)!;
    const forms = new Set<string>();
    for (let i = 0; i < 6; i++) {
      s = end(end(s));
      expect([cardDef(card().cardId).type, card().costMod, card().shifting]).toEqual(['MINION', -1, true]);
      forms.add(card().cardId);
    }
    expect(forms.size).toBeGreaterThan(3);
    expect(events(s, 'handTransform')).toHaveLength(6);
    Object.assign(card(), { cardId: YETI });
    const m = putIntoPlay(s, 0, card())!;
    expect(stats(m)).toEqual([5, 6]);
    s = play(s, 'VAN_EX1_144', at(m));
    expect(s.players[0].hand.at(-1)).toMatchObject({ cardId: YETI });
    expect(s.players[0].hand.at(-1)!.shifting).toBeUndefined();
  });

  it('Shifter Zerus as C\'Thun takes only what comes while he is one, and keeps it', () => {
    const s = game();
    s.pool = 'OG';
    empower(s, 0, 5, 5);
    s.players[0].hand = [{ iid: 700, cardId: CTHUN, costMod: 0, shifting: true, cthunFrom: { attack: 5, health: 5 } }];
    empower(s, 0, 2, 2);
    expect(handStats(s.players[0], s.players[0].hand[0])).toEqual({ attack: 8, health: 8 });
    const next = end(end(s)).players[0].hand.find((c) => c.iid === 700)!;
    if (next.cardId !== CTHUN) expect([next.handAttack, next.handHealth, next.cthunFrom]).toEqual([2, 2, undefined]);
  });

  it('Shadowcaster adds a 1/1 copy for 1 Mana, which Silence restores', () => {
    let s = game('ROGUE');
    const ogre = putMinion(s, 0, OGRE);
    ogre.buffAttack = 3;
    s = play(s, 'OG_291', at(ogre));
    const [copy] = s.players[0].hand;
    expect(handStats(s.players[0], copy)).toEqual({ attack: 1, health: 1 });
    s = playWith(s, 1, WISP);
    s.players[0].mana = 1;
    s = apply(s, { type: 'PLAY', player: 0, iid: copy.iid }).state;
    expect([stats(last(s)), s.players[0].mana]).toEqual([[1, 1], 0]);
    silence(s, last(s));
    expect(stats(last(s))).toEqual([6, 7]);
  });

  it('Shadowcaster\'s C\'Thun is a 1/1 that grows by what comes after', () => {
    let s = game('ROGUE');
    empower(s, 0, 4, 4);
    s = play(s, 'OG_291', at(putMinion(s, 0, CTHUN)));
    empower(s, 0, 2, 2);
    const [copy] = s.players[0].hand;
    expect(handStats(s.players[0], copy)).toEqual({ attack: 3, health: 3 });
    expect(stats(putIntoPlay(s, 0, copy)!)).toEqual([3, 3]);
  });

  it('Herald Volazj copies the others as 1/1s, enchantments and all, while there is room', () => {
    const s = game('PRIEST');
    const ogre = putMinion(s, 0, OGRE);
    Object.assign(ogre, { divineShield: true, damage: 2, buffAttack: 5 });
    putMinion(s, 0, 'FP1_002');
    const after = play(s, 'OG_316');
    expect(after.players[0].board.map((m) => [m.cardId, ...stats(m)!])).toEqual([[OGRE, 11, 5], ['FP1_002', 1, 2], ['OG_316', 5, 5], [OGRE, 1, 1], ['FP1_002', 1, 1]]);
    expect(after.players[0].board[3].divineShield).toBe(true);
    for (let i = 0; i < 3; i++) putMinion(s, 0, WISP);
    expect(play(s, 'OG_316').players[0].board).toHaveLength(7);
  });

  it('a minion put into play brings what its card had, and stays put without room', () => {
    const s = game();
    const iid = giveCard(s, 0, YETI);
    s.players[0].hand[0].handAttack = 2;
    const juggler = putMinion(s, 0, 'VAN_NEW1_019');
    expect(stats(putIntoPlay(s, 0, s.players[0].hand[0])!)).toEqual([6, 5]);
    expect([s.players[0].hand.some((c) => c.iid === iid), s.players[1].hp, !!juggler]).toEqual([false, 29, true]);
    for (let i = 0; i < 5; i++) putMinion(s, 0, WISP);
    const [top] = s.players[0].deck;
    expect([putIntoPlay(s, 0, top), s.players[0].deck[0]]).toEqual([null, top]);
  });
});

describe('Attacking, merging and healing', () => {
  it('Silithid Swarmer waits for its hero', () => {
    const s = game('WARRIOR', 'MAGE');
    const m = putMinion(s, 0, 'OG_034');
    equip(s, 0, AXE, 3, 2);
    expect(canAttack(s, m)).toBe(false);
    const after = attack(s, HERO_ATTACKER, face(1));
    expect(canAttack(after, m)).toBe(true);
    silence(s, m);
    expect(canAttack(s, m)).toBe(true);
  });

  it('Giant Sand Worm attacks again after each kill, on top of Windfury', () => {
    let s = game('HUNTER');
    const worm = putMinion(s, 0, 'OG_308');
    const foes = [putMinion(s, 1, WISP), putMinion(s, 1, WISP)];
    for (const f of foes) { s = attack(s, worm, at(f)); expect(canAttack(s, worm)).toBe(true); }
    s = attack(s, worm, face(1));
    expect(canAttack(s, worm)).toBe(false);
    get(s, worm)!.windfury = true;
    s = attack(s, worm, face(1));
    expect(canAttack(s, worm)).toBe(false);
  });

  it('The Boogeymonster grows by its own kills only', () => {
    let s = game();
    const boogey = putMinion(s, 0, 'OG_300');
    s = attack(s, boogey, at(putMinion(s, 1, RAPTOR)));
    expect(stats(get(s, boogey))).toEqual([8, 6]);
    const t = end(game());
    const mine = putMinion(t, 0, 'OG_300');
    expect(stats(get(attack(t, putMinion(t, 1, BOAR), at(mine)), mine))).toEqual([6, 6]);
  });

  it('Two Bloods of The Ancient One merge at the end of your turn, a silenced second included', () => {
    const s = game();
    const a = putMinion(s, 0, 'OG_173');
    expect(ids(end(s), 0)).toEqual(['OG_173']);
    putMinion(s, 0, 'OG_173');
    silence(s, a);
    expect(ids(end(s), 0)).toEqual(['OG_173a']);
    putMinion(s, 0, 'OG_173');
    const after = end(s);
    expect([ids(after, 0).sort(), stats(after.players[0].board.find((m) => m.cardId === 'OG_173a'))]).toEqual([['OG_173', 'OG_173a'], [30, 30]]);
    const theirs = game();
    putMinion(theirs, 1, 'OG_173'); putMinion(theirs, 1, 'OG_173');
    expect(ids(end(theirs), 1)).toHaveLength(2);
  });

  it('Embrace the Shadow turns healing into damage for the turn', () => {
    const s = play(game('PRIEST'), 'OG_104');
    const after = play(s, 'VAN_CS2_007', face(1));
    expect([after.players[1].hp, end(after).players[0].healingHurts]).toEqual([22, undefined]);
  });

  it('Hallazeal heals for what your spells deal, and for nothing else', () => {
    let s = game('SHAMAN');
    s.players[0].hp = 5;
    putMinion(s, 0, 'OG_209');
    for (let i = 0; i < 2; i++) putMinion(s, 1, YETI);
    s = play(s, 'VAN_CS2_032'); // Flamestrike: 4 to each
    expect(s.players[0].hp).toBe(13);
    castAtRandom(s, 0, 'VAN_CS2_075');
    expect(s.players[0].hp).toBe(16);
    castAtRandom(s, 1, 'VAN_CS2_075');
    expect(s.players[0].hp).toBe(13);
    equip(s, 0, AXE, 3, 2);
    s = attack(s, HERO_ATTACKER, face(1));
    s = play(s, 'VAN_CS2_189', face(1)); // Elven Archer
    expect(s.players[0].hp).toBe(13);
    const abomination = putMinion(s, 0, 'VAN_EX1_097');
    abomination.damage = 3;
    s = play(s, FIREBALL, at(abomination)); // its Deathrattle is not the spell
    expect(s.players[0].hp).toBe(17);
  });
});

describe('Targets of the Old Gods cards', () => {
  it('follow the launch rules', () => {
    const s = game('ROGUE');
    const [hurt, cold, egg] = [putMinion(s, 0, OGRE), putMinion(s, 1, YETI), putMinion(s, 0, 'FP1_007')];
    hurt.damage = 1;
    cold.frozen = true;
    s.players[0].hp = 20;
    expect(targetsOf(s, 'OG_176')).toEqual([at(egg), at(cold), face(1)]);
    expect(targetsOf(s, 'OG_081')).toEqual([at(cold)]);
    expect(targetsOf(s, 'OG_309')).toEqual([at(egg)]);
  });
});
