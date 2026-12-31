import { describe, expect, it } from 'vitest';
import { castAtRandom } from '../src/engine/cast';
import { hasMechanic } from '../src/engine/keywords';
import { apply, cardDef, effectiveCost } from '../src/engine/game';
import type { CardClass, GameState, Minion } from '../src/engine/types';
import { at, attack, AXE, canPlay, end, equip, face, get, handIds, hit, ids, MURLOC, OGRE, play, putMinion, ready, seeds, stats, targetsOf, WISP, YETI } from './cardkit';

const STEWARD = 'OG_310', RECRUIT = 'VAN_CS2_101t', SWORD = 'VAN_EX1_366', BRANN = 'LOE_077', SQUIRE = 'VAN_EX1_008', KOBOLD = 'VAN_CS2_142';
const TOXINS = ['OG_080b', 'OG_080c', 'OG_080d', 'OG_080e', 'OG_080f'];
const game = (cls: CardClass, foe: CardClass = 'WARRIOR', seed = 1): GameState => { const s = ready(cls, foe); s.pool = 'OG'; s.rngState = seed * 7919; return s; };
const last = (s: GameState, p: 0 | 1 = 0): Minion => s.players[p].board.at(-1)!;
const shields = (s: GameState) => s.players[0].board.map((m) => m.divineShield);
const choose = (s: GameState, index: number) => apply(s, { type: 'DISCOVER', player: s.active, index }).state;

describe('Old Gods Paladin', () => {
  it('Selfless Hero shields a random other friendly minion, one with a shield included', () => {
    const got = new Set<number>();
    seeds(40, (i) => {
      const s = game('PALADIN', 'WARRIOR', i + 1);
      const hero = putMinion(s, 0, 'OG_221');
      putMinion(s, 0, SQUIRE); putMinion(s, 0, YETI);
      const theirs = putMinion(s, 1, YETI);
      hit(s, hero.iid, 1);
      expect([s.players[0].board[0].divineShield, theirs.divineShield]).toEqual([true, false]);
      got.add(shields(s).filter(Boolean).length);
    });
    expect([...got].sort()).toEqual([1, 2]);
  });

  it('Selfless Hero does not pick a minion dying with her, and does nothing alone', () => {
    const s = game('PALADIN');
    const hero = putMinion(s, 0, 'OG_221');
    const wisp = putMinion(s, 0, WISP), yeti = putMinion(s, 0, YETI);
    wisp.pendingDestroy = true;
    hit(s, hero.iid, 1);
    expect([ids(s, 0), yeti.divineShield]).toEqual([[YETI], true]);
    const alone = game('PALADIN');
    hit(alone, putMinion(alone, 0, 'OG_221').iid, 1);
    expect(ids(alone, 0)).toEqual([]);
  });

  it('Rallying Blade gives +1/+1 to its owner\'s shielded minions, twice with Brann', () => {
    const s = game('PALADIN');
    const mine = putMinion(s, 0, SQUIRE), bare = putMinion(s, 0, YETI), theirs = putMinion(s, 1, SQUIRE);
    const after = play(s, 'OG_222');
    expect([mine, bare, theirs].map((m) => stats(get(after, m)))).toEqual([[2, 2], [4, 5], [1, 1]]);
    expect(after.players[0].weapon).toMatchObject({ attack: 3, durability: 2 });
    putMinion(s, 0, BRANN);
    expect(stats(get(play(s, 'OG_222'), mine))).toEqual([3, 3]);
  });

  it('Divine Strength gives +1/+2 to any minion', () => {
    const s = game('PALADIN');
    const mine = putMinion(s, 0, YETI), theirs = putMinion(s, 1, YETI);
    expect(targetsOf(s, 'OG_223')).toHaveLength(2);
    expect([stats(get(play(s, 'OG_223', at(mine)), mine)), stats(get(play(s, 'OG_223', at(theirs)), theirs))]).toEqual([[5, 7], [5, 7]]);
  });

  it('Ragnaros, Lightlord heals a damaged friendly character for 8 at the end of his owner\'s turn', () => {
    const healed = new Set<string>();
    seeds(60, (i) => {
      const s = game('PALADIN', 'WARRIOR', i + 1);
      const rag = putMinion(s, 0, 'OG_229'), yeti = putMinion(s, 0, YETI), whole = putMinion(s, 0, OGRE), foe = putMinion(s, 1, OGRE);
      rag.damage = 7; yeti.damage = 2; foe.damage = 3;
      s.players[0].hp = 15; s.players[1].hp = 15;
      const after = end(s);
      const now = [get(after, rag)!.damage, get(after, yeti)!.damage, after.players[0].hp];
      expect([get(after, whole)!.damage, get(after, foe)!.damage, after.players[1].hp]).toEqual([0, 3, 15]);
      healed.add(now.join());
      expect(end(after).players[0].hp).toBe(now[2]); // not at the end of the other turn
    });
    expect([...healed].sort()).toEqual(['0,2,15', '7,0,15', '7,2,23']);
  });

  it('Ragnaros, Lightlord does nothing when nobody is hurt, and can attack', () => {
    const s = game('PALADIN');
    const rag = putMinion(s, 0, 'OG_229');
    expect(end(s).log.some((e) => e.type === 'heal')).toBe(false);
    expect(attack(s, rag, face(1)).players[1].hp).toBe(22);
  });

  it('Stand Against Darkness summons five Recruits, or as many as fit', () => {
    const s = game('PALADIN');
    expect(ids(play(s, 'OG_273'), 0)).toEqual(Array(5).fill(RECRUIT));
    for (let i = 0; i < 4; i++) putMinion(s, 0, YETI);
    expect(ids(play(s, 'OG_273'), 0)).toEqual([...Array(4).fill(YETI), ...Array(3).fill(RECRUIT)]);
    for (let i = 0; i < 3; i++) putMinion(s, 0, YETI);
    expect([canPlay(s, 'OG_273'), ids(play(s, 'OG_273'), 0).length]).toEqual([true, 7]);
  });

  it('Steward of Darkshire shields 1-Health minions, played or summoned, on its own side', () => {
    const s = game('PALADIN');
    putMinion(s, 0, STEWARD);
    expect(shields(play(s, 'OG_273'))).toEqual([false, true, true, true, true, true]);
    expect([last(play(s, WISP)).divineShield, last(play(s, YETI)).divineShield, last(play(s, STEWARD)).divineShield]).toEqual([true, false, false]);
    const theirs = end(s);
    expect(last(play(theirs, WISP), 1).divineShield).toBe(false);
  });

  it('Steward of Darkshire looks before the Battlecry, and at the most Health a minion can have', () => {
    const s = game('PALADIN');
    putMinion(s, 0, STEWARD);
    s.players[0].hand = [{ iid: 9001, cardId: YETI, costMod: 0 }];
    const drake = last(play(s, 'VAN_EX1_043')); // Twilight Drake
    expect([stats(drake), drake.divineShield]).toEqual([[4, 2], true]);
    s.players[0].secrets = ['VAN_EX1_136']; // Redemption: a Yeti back with 1 Health left
    const yeti = putMinion(s, 0, YETI);
    const theirs = end(s);
    hit(theirs, yeti.iid, 5);
    expect([stats(last(theirs)), last(theirs).divineShield]).toEqual([[4, 1], false]);
  });

  it('Steward of Darkshire comes after Hobgoblin and Health auras', () => {
    const s = game('PALADIN');
    putMinion(s, 0, STEWARD); putMinion(s, 0, 'GVG_104');
    expect([stats(last(play(s, WISP))), last(play(s, WISP)).divineShield]).toEqual([[3, 3], false]);
    const aura = game('PALADIN');
    putMinion(aura, 0, STEWARD); putMinion(aura, 0, 'VAN_CS2_222'); // Stormwind Champion
    expect(last(play(aura, WISP)).divineShield).toBe(false);
  });

  it('Steward of Darkshire comes before Sword of Justice for a played minion and after it for a summoned one', () => {
    const s = game('PALADIN');
    putMinion(s, 0, STEWARD);
    equip(s, 0, SWORD, 1, 5);
    const played = last(play(s, WISP)), called = last(apply(s, { type: 'POWER', player: 0 }).state);
    expect([stats(played), played.divineShield, stats(called), called.divineShield]).toEqual([[2, 2], true, [2, 2], false]);
  });

  it('Steward of Darkshire and Rallying Blade work together', () => {
    const s = game('PALADIN');
    putMinion(s, 0, STEWARD);
    expect(play(play(s, 'OG_273'), 'OG_222').players[0].board.slice(1).map(stats)).toEqual(Array(5).fill([2, 2]));
  });

  it('A Light in the Darkness discovers a minion with +1/+1, lost on its way back to the hand', () => {
    seeds(10, (i) => {
      const mid = play(game('PALADIN', 'WARRIOR', i + 1), 'OG_311');
      const { options } = mid.discovery!;
      expect(options.map((id) => [cardDef(id).type, ['PALADIN', 'NEUTRAL'].includes(cardDef(id).cardClass)])).toEqual(Array(3).fill(['MINION', true]));
      const s = choose(mid, 1);
      expect(s.players[0].hand).toMatchObject([{ cardId: options[1], handAttack: 1, handHealth: 1 }]);
    });
    let s = choose(play(game('PALADIN'), 'OG_311'), 0);
    s.players[0].hand[0].cardId = YETI;
    s.players[0].mana = 10;
    s = apply(s, { type: 'PLAY', player: 0, iid: s.players[0].hand[0].iid }).state;
    expect(stats(last(s))).toEqual([5, 6]);
    s = play(s, 'VAN_EX1_144', at(last(s))); // Shadowstep
    expect(stats(last(play(s, handIds(s, 0)[0])))).toEqual([4, 5]);
  });
});

describe('Old Gods Priest', () => {
  it('Power Word: Tentacles gives +2/+6 to any minion', () => {
    const s = game('PRIEST');
    const mine = putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    expect([targetsOf(s, 'OG_094').length, stats(get(play(s, 'OG_094', at(mine)), mine))]).toEqual([2, [6, 11]]);
  });

  it('Shadow Word: Horror destroys every minion with 2 or less Attack now, on both sides', () => {
    const s = game('PRIEST');
    putMinion(s, 0, WISP); putMinion(s, 0, YETI); putMinion(s, 1, MURLOC); putMinion(s, 1, SQUIRE);
    const weak = putMinion(s, 1, OGRE), strong = putMinion(s, 1, WISP);
    weak.buffAttack = -4; strong.buffAttack = 2;
    const after = play(s, 'OG_100');
    expect([ids(after, 0), ids(after, 1)]).toEqual([[YETI], [WISP]]);
  });

  it('Darkshire Alchemist restores 5 Health to any character, or deals 5 with Auchenai Soulpriest', () => {
    const s = game('PRIEST');
    s.players[0].hp = 20;
    const ogre = putMinion(s, 0, OGRE);
    ogre.damage = 6;
    expect(play(s, 'OG_234', face(0)).players[0].hp).toBe(25);
    expect(get(play(s, 'OG_234', at(ogre)), ogre)!.damage).toBe(1);
    putMinion(s, 0, 'VAN_EX1_591');
    expect(play(s, 'OG_234', face(1)).players[1].hp).toBe(25);
    expect(play(play(game('PRIEST'), 'OG_104'), 'OG_234', face(1)).players[1].hp).toBe(25); // Embrace the Shadow
  });

  it('Shifting Shade copies a card from the opponent\'s deck, which keeps it', () => {
    const got = new Set<string>();
    seeds(30, (i) => {
      const s = game('PRIEST', 'WARRIOR', i + 1);
      s.players[1].deck = [WISP, OGRE].map((cardId, n) => ({ iid: 9000 + n, cardId, costMod: 0 }));
      hit(s, putMinion(s, 0, 'OG_335').iid, 3);
      expect([s.players[0].hand.length, s.players[1].deck.length]).toEqual([1, 2]);
      got.add(handIds(s, 0)[0]);
    });
    expect(got).toEqual(new Set([WISP, OGRE]));
    const s = game('PRIEST');
    s.players[1].deck = [];
    hit(s, putMinion(s, 0, 'OG_335').iid, 3);
    expect(handIds(s, 0)).toEqual([]);
  });
});

describe('Old Gods Rogue', () => {
  it('Bladed Cultist gains +1/+1 with Combo only', () => {
    const s = game('ROGUE');
    expect([stats(last(play(s, 'OG_070'))), stats(last(play(play(s, WISP), 'OG_070')))]).toEqual([[1, 2], [2, 3]]);
  });

  it('Journey Below discovers a Deathrattle card of the class or a neutral one', () => {
    seeds(20, (i) => {
      const mid = play(game('ROGUE', 'WARRIOR', i + 1), 'OG_072');
      const { options } = mid.discovery!;
      expect(new Set(options).size).toBe(3);
      for (const id of options) expect([hasMechanic(cardDef(id), 'DEATHRATTLE'), ['ROGUE', 'NEUTRAL'].includes(cardDef(id).cardClass)]).toEqual([true, true]);
      expect(handIds(choose(mid, 2), 0)).toEqual([options[2]]);
    });
  });

  it('Thistle Tea draws a card and adds two copies without its cost change', () => {
    const s = game('ROGUE');
    s.players[0].deck[0] = { iid: 9000, cardId: OGRE, costMod: -3 };
    const after = play(s, 'OG_073');
    expect([handIds(after, 0), after.players[0].hand.map((h) => effectiveCost(after, 0, h))]).toEqual([[OGRE, OGRE, OGRE], [3, 6, 6]]);
    expect(after.players[0].deck).toHaveLength(s.players[0].deck.length - 1);
  });

  it('Thistle Tea adds only what fits, and nothing from an empty deck', () => {
    const s = game('ROGUE');
    s.players[0].hand = Array.from({ length: 8 }, (_, i) => ({ iid: 9000 + i, cardId: WISP, costMod: 0 }));
    expect(handIds(play(s, 'OG_073'), 0).slice(8)).toEqual([YETI, YETI]);
    const empty = game('ROGUE');
    empty.players[0].deck = [];
    const after = play(empty, 'OG_073');
    expect([handIds(after, 0), after.players[0].hp]).toEqual([[], 29]);
    const full = game('ROGUE'); // cast by Yogg-Saron with a full hand: the card is burned
    full.players[0].hand = Array.from({ length: 10 }, (_, i) => ({ iid: 9000 + i, cardId: WISP, costMod: 0 }));
    castAtRandom(full, 0, 'OG_073');
    expect(handIds(full, 0)).toEqual(Array(10).fill(WISP));
  });

  it('Xaril gives a random Toxin when played and another when he dies', () => {
    const got = new Set<string>();
    seeds(60, (i) => {
      const s = play(game('ROGUE', 'WARRIOR', i + 1), 'OG_080');
      expect(handIds(s, 0)).toHaveLength(1);
      hit(s, last(s).iid, 2);
      expect([ids(s, 0), handIds(s, 0).length]).toEqual([[], 2]);
      for (const id of handIds(s, 0)) got.add(id);
    });
    expect([...got].sort()).toEqual(TOXINS);
  });

  it('Kingsblood draws, Briarthorn gives +3 Attack, Firebloom deals 2 plus Spell Damage', () => {
    const s = game('ROGUE');
    const mine = putMinion(s, 0, KOBOLD), theirs = putMinion(s, 1, YETI);
    expect(handIds(play(s, 'OG_080b'), 0)).toEqual([YETI]);
    expect(targetsOf(s, 'OG_080d')).toHaveLength(2);
    expect(stats(get(play(s, 'OG_080d', at(theirs)), theirs))).toEqual([7, 5]);
    expect([play(s, 'OG_080f', face(1)).players[1].hp, stats(get(play(s, 'OG_080f', at(theirs)), theirs))]).toEqual([27, [4, 2]]);
    expect(targetsOf(s, 'OG_080f')).toContainEqual(at(mine));
  });

  it('Bloodthistle returns a friendly minion that then costs 2 less', () => {
    const s = game('ROGUE');
    const mine = putMinion(s, 0, OGRE);
    putMinion(s, 1, YETI);
    expect(targetsOf(s, 'OG_080c')).toEqual([at(mine)]);
    const after = play(s, 'OG_080c', at(mine));
    expect([ids(after, 0), handIds(after, 0), effectiveCost(after, 0, after.players[0].hand[0])]).toEqual([[], [OGRE], 4]);
  });

  it('Fadeleaf hides a friendly minion until its owner\'s next turn, and leaves lasting Stealth alone', () => {
    const s = game('ROGUE');
    const yeti = putMinion(s, 0, YETI), tiger = putMinion(s, 0, 'VAN_EX1_028'); // Stranglethorn Tiger
    putMinion(s, 1, YETI);
    expect(targetsOf(s, 'OG_080e')).toEqual([at(yeti), at(tiger)]);
    const hidden = (x: GameState) => [yeti, tiger].map((m) => get(x, m)!.stealth);
    const theirs = end(play(play(s, 'OG_080e', at(yeti)), 'OG_080e', at(tiger)));
    expect([hidden(s), hidden(theirs), hidden(end(theirs))]).toEqual([[false, true], [true, true], [false, true]]);
  });

  it('Shadow Strike deals 5 to an undamaged character, heroes included', () => {
    const s = game('ROGUE');
    const whole = putMinion(s, 1, OGRE), hurt = putMinion(s, 1, YETI);
    hurt.damage = 1;
    s.players[0].hp = 29;
    expect(targetsOf(s, 'OG_176')).toEqual([at(whole), face(1)]);
    expect([stats(get(play(s, 'OG_176', at(whole)), whole)), play(s, 'OG_176', face(1)).players[1].hp]).toEqual([[6, 2], 25]);
    putMinion(s, 0, KOBOLD);
    expect(play(s, 'OG_176', face(1)).players[1].hp).toBe(24);
  });

  it('Southsea Squidface gives his owner\'s weapon +2 Attack, if there is one', () => {
    const s = game('ROGUE');
    const squid = putMinion(s, 0, 'OG_267'), other = putMinion(s, 0, 'OG_267');
    equip(s, 1, AXE, 3, 2);
    hit(s, squid.iid, 4);
    expect(s.players[0].weapon).toBeNull();
    equip(s, 0, AXE, 3, 2);
    hit(s, other.iid, 4);
    expect([s.players[0].weapon!.attack, s.players[1].weapon!.attack]).toEqual([5, 3]);
  });

  it('Undercity Huckster gives a random card of the opponent\'s class', () => {
    const got = new Set<string>();
    seeds(30, (i) => {
      const s = game('ROGUE', 'DRUID', i + 1);
      hit(s, putMinion(s, 0, 'OG_330').iid, 2);
      expect(handIds(s, 0).map((id) => cardDef(id).cardClass)).toEqual(['DRUID']);
      got.add(handIds(s, 0)[0]);
    });
    expect(got.size).toBeGreaterThan(10);
  });
});
