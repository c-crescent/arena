import { describe, expect, it } from 'vitest';
import { SCRIPTS } from '../src/engine/effects/cards';
import { silence } from '../src/engine/effects/primitives';
import { apply, effectiveCost, legalActions } from '../src/engine/game';
import type { GameState, Minion } from '../src/engine/types';
import { at, attack, BOAR, end, face, FIREBALL, get, giveCard, handIds, hit, HERO_ATTACKER, ids, MOONFIRE, MURLOC, OGRE, play, putMinion, RAPTOR, ready, seeds, stats, targetsOf, WISP, YETI } from './cardkit';

const CHAMPION = 'VAN_CS2_222', AUCHENAI = 'VAN_EX1_591', PYROMANCER = 'VAN_NEW1_020', BANANA = 'EX1_014t';
const game = (): GameState => { const s = ready(); s.pool = 'OG'; return s; };
const last = (s: GameState, p: 0 | 1 = 0): Minion => s.players[p].board.at(-1)!;
const setDeck = (s: GameState, ...cards: string[]) => { s.players[0].deck = cards.map((cardId) => ({ iid: s.nextIid++, cardId, costMod: 0 })); };

it('all 18 cards have a script', () => {
  for (const n of ['042', '082', 102, 122, 138, 141, 142, 145, 147, 150, 151, 152, 153, 156, 158, 161, 174, 200]) expect(SCRIPTS[`OG_${n}`], `OG_${n}`).toBeDefined();
});

describe('stats and keywords', () => {
  it('Faceless Behemoth and Eldritch Horror are plain bodies', () => {
    expect(stats(last(play(game(), 'OG_141')))).toEqual([10, 10]);
    expect(stats(last(play(game(), 'OG_142')))).toEqual([6, 10]);
  });

  it('Evolved Kobold gives Spell Damage +2, until silenced', () => {
    const s = play(game(), 'OG_082');
    expect(play(s, FIREBALL, face(1)).players[1].hp).toBe(22);
    silence(s, last(s));
    expect(play(s, FIREBALL, face(1)).players[1].hp).toBe(24);
  });

  it('Psych-o-Tron has Taunt and Divine Shield', () => {
    const s = game();
    const ogre = putMinion(s, 0, OGRE);
    const bot = putMinion(s, 1, 'OG_145');
    expect(legalActions(s, 0).filter((a) => a.type === 'ATTACK' && a.attacker === ogre.iid)).toHaveLength(1);
    const out = attack(s, ogre, at(bot));
    expect([stats(get(out, bot)), get(out, bot)!.divineShield, stats(get(out, ogre))]).toEqual([[3, 4], false, [6, 4]]);
  });

  it('Bog Creeper has Taunt', () => {
    const s = game();
    const boar = putMinion(s, 0, BOAR);
    const creeper = putMinion(s, 1, 'OG_153');
    expect(legalActions(s, 0).flatMap((a) => (a.type === 'ATTACK' && a.attacker === boar.iid ? [a.target] : []))).toEqual([at(creeper)]);
    expect(stats(creeper)).toEqual([6, 8]);
  });

  it('Grotesque Dragonhawk attacks twice', () => {
    const s = game();
    const hawk = putMinion(s, 0, 'OG_152');
    const out = attack(attack(s, hawk, face(1)), hawk, face(1));
    expect(out.players[1].hp).toBe(20);
    expect(() => attack(out, hawk, face(1))).toThrow();
  });

  it('Aberrant Berserker has +2 Attack while damaged', () => {
    let s = game();
    const b = putMinion(s, 0, 'OG_150');
    s = play(s, MOONFIRE, at(b));
    expect(stats(get(s, b))).toEqual([5, 4]);
    s = play(s, 'VAN_CS2_117', at(b)); // Earthen Ring Farseer
    expect(stats(get(s, b))).toEqual([3, 5]);
  });
});

describe('Y\'Shaarj, Rage Unbound', () => {
  it('puts a random minion from the deck into play at the end of your turn, and no spell', () => {
    const seen = new Set<string>();
    seeds(20, (seed) => {
      const s = game();
      s.rngState = seed + 1;
      putMinion(s, 0, 'OG_042');
      setDeck(s, FIREBALL, YETI, MOONFIRE, OGRE);
      const out = end(s);
      expect(out.players[0].board).toHaveLength(2);
      expect(out.players[0].deck).toHaveLength(3);
      seen.add(last(out).cardId);
    });
    expect([...seen].sort()).toEqual([YETI, OGRE].sort());
  });

  it('sets off no Battlecry, and does nothing on the enemy\'s turn, without minions or without room', () => {
    let s = game();
    putMinion(s, 0, 'OG_042');
    setDeck(s, 'VAN_EX1_593', FIREBALL, FIREBALL); // Nightblade
    s = end(s);
    expect([ids(s, 0), s.players[1].hp]).toEqual([['OG_042', 'VAN_EX1_593'], 30]);
    s = end(s);
    expect(ids(s, 0)).toHaveLength(2);
    s = end(s);
    expect(ids(s, 0)).toHaveLength(2);
    const full = game();
    putMinion(full, 0, 'OG_042');
    for (let i = 0; i < 6; i++) putMinion(full, 0, WISP);
    expect(end(full).players[0].deck).toHaveLength(full.players[0].deck.length);
  });
});

describe('Darkspeaker', () => {
  it('swaps current stats with a friendly minion and leaves neither damaged', () => {
    let s = game();
    const ogre = putMinion(s, 0, OGRE);
    putMinion(s, 1, YETI);
    hit(s, ogre.iid, 3);
    expect(targetsOf(s, 'OG_102')).toEqual([at(ogre)]);
    s = play(s, 'OG_102', at(ogre));
    expect([stats(last(s)), stats(get(s, ogre))]).toEqual([[6, 4], [3, 6]]);
    expect([last(s).damage, get(s, ogre)!.damage]).toEqual([0, 0]);
  });

  it('makes a bonus for the turn last, and counts auras twice', () => {
    let s = game();
    const wisp = putMinion(s, 0, WISP);
    s = play(play(s, 'VAN_CS2_188', at(wisp)), 'OG_102', at(wisp)); // Abusive Sergeant
    s = end(s);
    expect([stats(last(s)), stats(get(s, wisp))]).toEqual([[3, 1], [3, 6]]);
    let t = game();
    putMinion(t, 0, CHAMPION);
    const w = putMinion(t, 0, WISP);
    t = play(t, 'OG_102', at(w));
    expect([stats(last(t)), stats(get(t, w))]).toEqual([[3, 3], [5, 8]]);
  });

  it('can be played with no friendly minion, and silence gives the printed stats back', () => {
    expect(stats(last(play(game(), 'OG_102')))).toEqual([3, 6]);
    let s = game();
    const ogre = putMinion(s, 0, OGRE);
    s = play(s, 'OG_102', at(ogre));
    silence(s, get(s, ogre)!);
    silence(s, last(s));
    expect([stats(get(s, ogre)), stats(last(s))]).toEqual([[6, 7], [3, 6]]);
  });
});

describe('Faceless Shambler', () => {
  it('copies the current Attack and Health of a friendly minion, and keeps Taunt', () => {
    let s = game();
    const ogre = putMinion(s, 0, OGRE);
    putMinion(s, 1, YETI);
    hit(s, ogre.iid, 2);
    expect(targetsOf(s, 'OG_174')).toEqual([at(ogre)]);
    s = play(play(s, 'VAN_CS2_188', at(ogre)), 'OG_174', at(ogre));
    expect([stats(last(s)), last(s).taunt, stats(get(s, ogre))]).toEqual([[8, 5], true, [8, 5]]);
    s = end(s);
    expect([stats(last(s)), stats(get(s, ogre))]).toEqual([[8, 5], [6, 5]]);
  });

  it('is a 1/1 with nothing to copy, and Brann Bronzebeard adds nothing', () => {
    expect(stats(last(play(game(), 'OG_174')))).toEqual([1, 1]);
    const s = game();
    putMinion(s, 0, 'LOE_077');
    const yeti = putMinion(s, 0, YETI);
    expect(stats(last(play(s, 'OG_174', at(yeti))))).toEqual([4, 5]);
  });
});

describe('cards in hand', () => {
  it('Mukla, Tyrant of the Vale gives his owner two Bananas', () => {
    let s = play(game(), 'OG_122');
    expect([handIds(s, 0), handIds(s, 1)]).toEqual([[BANANA, BANANA], []]);
    const mukla = last(s);
    s = play(s, BANANA, at(mukla));
    expect(stats(get(s, mukla))).toEqual([6, 6]);
  });

  it('Mukla\'s Bananas stop at ten cards', () => {
    const s = game();
    for (let i = 0; i < 9; i++) giveCard(s, 0, WISP);
    expect(play(s, 'OG_122').players[0].hand).toHaveLength(10);
  });

  it('Nerubian Prophet costs 1 less at the start of each of your turns, but not on the turn it is drawn', () => {
    let s = game();
    giveCard(s, 0, 'OG_138');
    setDeck(s, 'OG_138', ...Array.from({ length: 12 }, () => MOONFIRE));
    const costs = () => s.players[0].hand.filter((h) => h.cardId === 'OG_138').map((h) => effectiveCost(s, 0, h));
    s = end(s);
    expect(costs()).toEqual([6]);
    s = end(s);
    expect(costs()).toEqual([5, 6]);
    s = end(end(s));
    expect(costs()).toEqual([4, 5]);
    for (let i = 0; i < 5; i++) s = end(end(s));
    expect(costs()).toEqual([0, 0]);
    s.players[0].mana = 0;
    s = apply(s, { type: 'PLAY', player: 0, iid: s.players[0].hand[0].iid }).state;
    expect(stats(last(s))).toEqual([4, 4]);
  });
});

describe('Deathrattles', () => {
  it('Corrupted Healbot heals the enemy hero by 8, up to full', () => {
    const s = game();
    const bot = putMinion(s, 0, 'OG_147');
    s.players[0].hp = 10;
    s.players[1].hp = 10;
    const again = structuredClone(s);
    hit(s, bot.iid, 6);
    expect([s.players[0].hp, s.players[1].hp]).toEqual([10, 18]);
    again.players[1].hp = 25;
    hit(again, bot.iid, 6);
    expect(again.players[1].hp).toBe(30);
  });

  it('Corrupted Healbot hurts them with Auchenai Soulpriest', () => {
    const s = game();
    const bot = putMinion(s, 0, 'OG_147');
    putMinion(s, 0, AUCHENAI);
    hit(s, bot.iid, 6);
    expect(s.players[1].hp).toBe(22);
  });

  it('Corrupted Healbot does not save a hero who dies attacking it', () => {
    const s = game();
    const bot = putMinion(s, 1, 'OG_147');
    s.players[0].hp = 5;
    s.players[0].heroAttack = 6;
    const out = attack(s, HERO_ATTACKER, at(bot));
    expect([out.phase, out.winner]).toEqual(['ENDED', 1]);
  });

  it('Tentacle of N\'Zoth deals 1 damage to all minions and no hero', () => {
    const s = game();
    const [tentacle, yeti, theirs, wisp] = [putMinion(s, 0, 'OG_151'), putMinion(s, 0, YETI), putMinion(s, 1, OGRE), putMinion(s, 1, WISP)];
    hit(s, tentacle.iid, 1);
    expect([stats(get(s, yeti)), stats(get(s, theirs)), get(s, wisp), s.players[0].hp, s.players[1].hp]).toEqual([[4, 4], [6, 6], undefined, 30, 30]);
  });

  it('Zealous Initiate gives one random friendly minion +1/+1', () => {
    const grown = new Set<number>();
    seeds(20, (seed) => {
      const s = game();
      s.rngState = seed + 1;
      const [initiate, a, b, theirs] = [putMinion(s, 0, 'OG_158'), putMinion(s, 0, YETI), putMinion(s, 0, YETI), putMinion(s, 1, YETI)];
      hit(s, initiate.iid, 1);
      const bigger = [a, b, theirs].filter((m) => get(s, m)!.attack === 5);
      expect(bigger).toHaveLength(1);
      expect(stats(get(s, bigger[0]))).toEqual([5, 6]);
      grown.add([a, b, theirs].indexOf(bigger[0]));
    });
    expect([...grown].sort()).toEqual([0, 1]);
    const alone = game();
    hit(alone, putMinion(alone, 0, 'OG_158').iid, 1);
    expect(ids(alone, 0)).toEqual([]);
  });

  it('Zealous Initiate passes over a minion dying with it', () => {
    let s = game();
    putMinion(s, 0, 'OG_158');
    putMinion(s, 0, WISP);
    const raptor = putMinion(s, 0, RAPTOR);
    putMinion(s, 0, PYROMANCER);
    s = play(s, MOONFIRE, face(1));
    expect([ids(s, 0), stats(get(s, raptor))]).toEqual([[RAPTOR, PYROMANCER], expect.anything()]);
    expect(s.players[0].board.reduce((n, m) => n + m.buffAttack, 0)).toBe(1);
  });
});

describe('the rest', () => {
  it('Bilefin Tidehunter summons a 1/1 Ooze with Taunt to its right', () => {
    const s = game();
    putMinion(s, 0, YETI);
    putMinion(s, 0, YETI);
    const out = play(s, 'OG_156', undefined, undefined, 1);
    expect(ids(out, 0)).toEqual([YETI, 'OG_156', 'OG_156a', YETI]);
    expect([stats(out.players[0].board[2]), out.players[0].board[2].taunt]).toEqual([[1, 1], true]);
  });

  it('Corrupted Seer deals 2 to every minion that is not a Murloc, on both sides', () => {
    let s = game();
    const [yeti, murloc, theirs, theirMurloc, wisp] = [putMinion(s, 0, YETI), putMinion(s, 0, MURLOC), putMinion(s, 1, OGRE), putMinion(s, 1, MURLOC), putMinion(s, 1, WISP)];
    s = play(s, 'OG_161');
    expect([yeti, murloc, theirs, theirMurloc, wisp].map((m) => stats(get(s, m)))).toEqual([[4, 3], [2, 1], [6, 5], [2, 1], undefined]);
    expect([stats(last(s)), s.players[1].hp]).toEqual([[2, 3], 30]);
  });

  it('Validated Doomsayer has 7 Attack from the start of your turn, whatever it had', () => {
    let s = play(game(), 'OG_200');
    const doom = last(s);
    s = end(s);
    expect(stats(get(s, doom))).toEqual([0, 7]);
    s = end(s);
    expect(stats(get(s, doom))).toEqual([7, 7]);
    s = play(s, BANANA, at(doom));
    expect(stats(get(s, doom))).toEqual([8, 8]);
    s = end(end(s));
    expect(stats(get(s, doom))).toEqual([7, 8]);
    silence(s, get(s, doom)!);
    expect(stats(get(end(end(s)), doom))).toEqual([0, 7]);
  });
});
