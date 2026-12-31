import { describe, expect, it } from 'vitest';
import { randomPolicy } from '../src/ai/policy';
import { damageHero } from '../src/engine/effects/primitives';
import { allCards, apply, cardDef, HERO_ATTACKER, PLAYABLE_CLASSES } from '../src/engine/game';
import type { CardClass, GameState, PlayerId } from '../src/engine/types';
import { playGame } from '../src/sim/run';
import {
  at, attack, BOAR, canPlay, COIN, costIn, end, equip, face, FIREBALL, get, giveCard, handIds, hit, ids, MURLOC, OGRE, play, putMinion, ready, seeds,
  stats, targetsOf, WISP, YETI,
} from './cardkit';
import { breathe, setMana } from './helpers';

const BRANN = 'LOE_077', BOLF = 'AT_124', ARMOR = 'LOE_119', BLADE = 'LOE_118', MOONKIN = 'LOE_051', TROGG = 'LOE_018', RUMBLING = 'LOE_016';
const TRIAL = 'LOE_027', DART = 'LOE_021', CURSED = 'LOE_007t', TORCH = 'LOE_002t', SCARAB = 'LOE_009t';
const SILENCE = 'VAN_EX1_332', FACELESS = 'VAN_EX1_564', VELEN = 'VAN_EX1_350', RIVENDARE = 'FP1_031', KOBOLD = 'VAN_CS2_142';
const SNIPE = 'VAN_EX1_609', MIRROR = 'VAN_EX1_294', REPENTANCE = 'VAN_EX1_379', ICE_BLOCK = 'VAN_EX1_295', JARAXXUS = 'VAN_EX1_323';

const game = (cls: CardClass, foe: CardClass = 'WARRIOR'): GameState => { const s = ready(cls, foe); s.pool = 'LOE'; return s; };
const choose = (s: GameState, index: number) => apply(s, { type: 'DISCOVER', player: s.active, index }).state;
const power = (s: GameState, target?: ReturnType<typeof face>) => { setMana(s, s.active, 10); return apply(s, { type: 'POWER', player: s.active, target }).state; };
const deckOf = (s: GameState, p: PlayerId, cards: string[]) => { s.players[p].deck = cards.map((cardId) => ({ iid: s.nextIid++, cardId, costMod: 0 })); };
const deckIds = (s: GameState, p: PlayerId) => s.players[p].deck.map((c) => c.cardId);
const hp = (s: GameState) => s.players.map((p) => p.hp);
const fill = (s: GameState, p: PlayerId, n: number, id = WISP) => Array.from({ length: n }, () => putMinion(s, p, id));

// Everything the card offers over many deals.
function offers(cls: CardClass, id: string, choice?: number): ReturnType<typeof cardDef>[] {
  const seen = new Set<string>();
  seeds(120, (i) => {
    const s = game(cls);
    s.rngState = i * 7919;
    const r = play(s, id, undefined, choice);
    expect(new Set(r.discovery!.options).size).toBe(3);
    for (const o of r.discovery!.options) seen.add(o);
    expect(handIds(choose(r, 1), 0)).toEqual([r.discovery!.options[1]]);
  });
  const cards = [...seen].map(cardDef);
  for (const d of cards) expect([cls, 'NEUTRAL']).toContain(d.cardClass);
  return cards;
}

describe('Druid', () => {
  it('Mounted Raptor leaves a random 1-Cost minion', () => {
    const seen = new Set<string>();
    seeds(20, (i) => {
      const s = game('DRUID');
      s.rngState = i;
      hit(s, putMinion(s, 0, 'LOE_050').iid, 2);
      expect(s.players[0].board).toHaveLength(1);
      expect([cardDef(ids(s, 0)[0]).cost, cardDef(ids(s, 0)[0]).type]).toEqual([1, 'MINION']);
      seen.add(ids(s, 0)[0]);
    });
    expect(seen.size).toBeGreaterThan(5);
  });

  it('Jungle Moonkin gives both players Spell Damage +2 until it is silenced or gone', () => {
    const s = play(game('MAGE', 'MAGE'), MOONKIN);
    expect(s.players.map((p) => p.spellDamageTotal)).toEqual([2, 2]);
    expect(hp(play(s, FIREBALL, face(1)))).toEqual([30, 22]);
    expect(hp(play(end(s), FIREBALL, face(0)))).toEqual([22, 30]);
    const moonkin = s.players[0].board[0];
    expect(play(s, SILENCE, at(moonkin)).players.map((p) => p.spellDamageTotal)).toEqual([0, 0]);
    hit(s, moonkin.iid, 4);
    expect(s.players.map((p) => p.spellDamageTotal)).toEqual([0, 0]);
  });

  it('Jungle Moonkin on the other side counts for Master of Ceremonies', () => {
    const s = game('DRUID');
    expect(stats(play(s, 'AT_117').players[0].board[0])).toEqual([4, 2]);
    putMinion(s, 1, MOONKIN);
    expect(stats(play(s, 'AT_117').players[0].board[0])).toEqual([6, 4]);
  });

  it('Raven Idol discovers a minion or a spell, another Raven Idol included', () => {
    expect(offers('DRUID', 'LOE_115', 0).every((d) => d.type === 'MINION')).toBe(true);
    const spells = offers('DRUID', 'LOE_115', 1);
    expect(spells.every((d) => d.type === 'SPELL')).toBe(true);
    expect(spells.map((d) => d.id)).toContain('LOE_115');
  });
});

describe('Hunter', () => {
  it('Desert Camel calls a 1-Cost minion from each deck, yours first and beside it', () => {
    const s = game('HUNTER');
    putMinion(s, 0, YETI);
    deckOf(s, 0, [YETI, BOAR, FIREBALL]);
    deckOf(s, 1, [OGRE, MURLOC, YETI]);
    const r = play(s, 'LOE_020', undefined, undefined, 0);
    expect([ids(r, 0), ids(r, 1)]).toEqual([['LOE_020', BOAR, YETI], [MURLOC]]);
    expect([deckIds(r, 0), deckIds(r, 1)]).toEqual([[YETI, FIREBALL], [OGRE, YETI]]);
    expect(r.players[0].board[1].iid).toBeLessThan(r.players[1].board[0].iid);
  });

  it('Desert Camel leaves the minion in the deck without one that costs 1 or without room', () => {
    const s = game('HUNTER');
    fill(s, 0, 6);
    deckOf(s, 0, [BOAR]);
    deckOf(s, 1, [YETI, COIN]);
    const r = play(s, 'LOE_020');
    expect([deckIds(r, 0), deckIds(r, 1), r.players[0].board.length, r.players[1].board.length]).toEqual([[BOAR], [YETI, COIN], 7, 0]);
  });

  it('Dart Trap deals 5 to a random enemy after the opposing Hero Power', () => {
    let hero = 0;
    let recruit = 0;
    seeds(30, (i) => {
      const s = game('PALADIN', 'HUNTER');
      s.rngState = i;
      s.players[1].secrets = [DART];
      const r = power(s);
      expect(r.players[1].secrets).toEqual([]);
      if (r.players[0].hp === 25) hero++;
      if (r.players[0].board.length === 0) recruit++;
    });
    expect([hero + recruit, hero > 5, recruit > 5]).toEqual([30, true, true]);
  });

  it('Dart Trap gains Spell Damage, waits for the other player, and is ruled out when it stays hidden', () => {
    const s = game('MAGE', 'HUNTER');
    s.players[0].secrets = [DART];
    s.players[1].secrets = [SNIPE];
    const own = power(s, face(1));
    expect([own.players[0].secrets, own.players[1].secrets, hp(own)]).toEqual([[DART], [SNIPE], [30, 29]]);
    expect(own.players[1].ruledOut![0]).toContain(DART);
    s.players[1].secrets = [DART];
    putMinion(s, 1, KOBOLD);
    expect(hp(power(s, face(1)))).toEqual([24, 29]);
  });

  it('Dart Trap comes with Inspire: a minion it kills has still answered', () => {
    let killed = 0;
    seeds(20, (i) => {
      const s = game('MAGE', 'HUNTER');
      s.rngState = i;
      s.players[1].secrets = [DART];
      putMinion(s, 0, 'AT_099'); // Kodorider, 3/5, summons a War Kodo
      const r = power(s, face(1));
      expect(r.log.some((e) => e.type === 'minionSummoned' && e.cardId === 'AT_099t')).toBe(true);
      if (!ids(r, 0).includes('AT_099')) killed++;
    });
    expect(killed).toBeGreaterThan(0);
  });

  it('Explorer\'s Hat returns when the minion dies', () => {
    const s = game('HUNTER');
    const r = play(s, 'LOE_105', at(putMinion(s, 0, WISP)));
    hit(r, r.players[0].board[0].iid, 2);
    expect(handIds(r, 0)).toEqual(['LOE_105']);
  });
});

describe('Mage', () => {
  it('Forgotten Torch deals 3 and shuffles in a Roaring Torch that deals 6', () => {
    const s = game('MAGE');
    const r = play(s, 'LOE_002', face(1));
    expect([hp(r), r.players[0].deck.length - s.players[0].deck.length, deckIds(r, 0).filter((id) => id === TORCH)]).toEqual([[30, 27], 1, [TORCH]]);
    putMinion(r, 0, KOBOLD);
    expect(hp(play(r, TORCH, face(1)))).toEqual([30, 20]);
    expect(hp(play(r, 'LOE_002', face(1)))).toEqual([30, 23]);
    const yeti = putMinion(s, 1, YETI);
    expect(ids(play(s, TORCH, at(yeti)), 1)).toEqual([]);
  });

  it('Ethereal Conjurer discovers a spell of your class', () => {
    expect(offers('MAGE', 'LOE_003').every((d) => d.type === 'SPELL' && d.cardClass === 'MAGE')).toBe(true);
  });

  it('Animated Armor lets the hero take only 1 damage at a time, armor and fatigue included', () => {
    const s = game('MAGE');
    const armor = putMinion(s, 0, ARMOR);
    damageHero(s, 0, 8);
    s.players[0].armor = 5;
    damageHero(s, 0, 8);
    expect([s.players[0].hp, s.players[0].armor, hp(play(s, FIREBALL, face(1)))]).toEqual([29, 4, [29, 24]]);
    s.players[0].armor = 0;
    s.players[0].fatigue = 6;
    deckOf(s, 0, []);
    expect(play(s, 'VAN_CS2_023').players[0].hp).toBe(27); // Arcane Intellect, two cards
    armor.silenced = true;
    damageHero(s, 0, 8);
    expect(s.players[0].hp).toBe(21);
  });

  it('Animated Armor and Bolf Ramshield answer in the order they were played', () => {
    for (const [first, second, taken] of [[ARMOR, BOLF, 1], [BOLF, ARMOR, 6]] as const) {
      const s = game('MAGE');
      putMinion(s, 0, first);
      putMinion(s, 0, second);
      damageHero(s, 0, 6);
      expect([s.players[0].hp, s.players[0].board.find((m) => m.cardId === BOLF)!.damage]).toEqual([30, taken]);
    }
  });

  it('Animated Armor keeps Ice Block hidden', () => {
    const s = game('WARRIOR', 'MAGE');
    s.players[1].secrets = [ICE_BLOCK];
    s.players[1].hp = 5;
    putMinion(s, 1, ARMOR);
    const r = play(s, FIREBALL, face(1));
    expect([r.players[1].hp, r.players[1].secrets]).toEqual([4, [ICE_BLOCK]]);
  });
});

describe('Paladin', () => {
  it('Keeper of Uldaman sets a minion to 3/3, whatever its size, damage and buffs', () => {
    const s = game('PALADIN');
    const [ogre, wisp] = [putMinion(s, 1, OGRE), putMinion(s, 0, WISP)];
    Object.assign(ogre, { damage: 5, buffAttack: 4 });
    const r = play(s, 'LOE_017', at(ogre));
    expect(stats(get(r, ogre))).toEqual([3, 3]);
    expect(stats(get(play(s, 'LOE_017', at(wisp)), wisp))).toEqual([3, 3]);
    expect(stats(get(play(r, SILENCE, at(ogre)), ogre))).toEqual([6, 7]);
    expect(play(game('PALADIN'), 'LOE_017').players[0].board).toHaveLength(1);
  });

  it('Keeper of Uldaman leaves auras on top', () => {
    const s = game('PALADIN');
    putMinion(s, 0, 'VAN_CS2_222'); // Stormwind Champion
    const wisp = putMinion(s, 0, WISP);
    expect(stats(get(play(s, 'LOE_017', at(wisp)), wisp))).toEqual([4, 4]);
  });

  it('Anyfin Can Happen summons the dead Murlocs of both sides, each once', () => {
    const s = game('PALADIN');
    for (const m of [...fill(s, 0, 2, MURLOC), putMinion(s, 1, 'VAN_EX1_506'), putMinion(s, 0, YETI)]) hit(s, m.iid, 9);
    putMinion(s, 0, MURLOC);
    const r = play(s, 'LOE_026');
    expect(ids(r, 0).sort()).toEqual([MURLOC, MURLOC, MURLOC, 'VAN_EX1_506'].sort());
    expect(r.players[1].board).toHaveLength(0);
  });

  it('Anyfin Can Happen picks at random when more than seven have died, and stops at a full board', () => {
    const picked = new Set<string>();
    seeds(15, (i) => {
      const s = game('PALADIN');
      s.rngState = i;
      s.players[0].graveyard = Array(5).fill(MURLOC);
      s.players[1].graveyard = Array(5).fill('VAN_EX1_506');
      const n = ids(play(s, 'LOE_026'), 0);
      expect(n).toHaveLength(7);
      picked.add(String(n.filter((id) => id === MURLOC).length));
      fill(s, 0, 5);
      expect(play(s, 'LOE_026').players[0].board).toHaveLength(7);
    });
    expect(picked.size).toBeGreaterThan(1);
    expect(play(game('PALADIN'), 'LOE_026').players[0].board).toHaveLength(0);
  });

  it('Sacred Trial destroys the fourth minion, not the third', () => {
    const s = game('MAGE', 'PALADIN');
    s.players[1].secrets = [TRIAL];
    fill(s, 0, 2);
    const third = play(s, OGRE);
    expect([ids(third, 0), third.players[1].secrets]).toEqual([[WISP, WISP, OGRE], [TRIAL]]);
    const fourth = play(third, YETI);
    expect([ids(fourth, 0), fourth.players[1].secrets]).toEqual([[WISP, WISP, OGRE], []]);
  });

  it('Sacred Trial counts what the Battlecry summons, and is ruled out when a fourth minion stays', () => {
    const s = game('MAGE', 'PALADIN');
    s.players[1].secrets = [TRIAL];
    putMinion(s, 0, WISP);
    expect(ids(play(s, 'GVG_110'), 0)).toEqual([WISP, 'GVG_110t', 'GVG_110t']); // Dr. Boom
    s.players[1].secrets = [REPENTANCE];
    expect(play(s, YETI).players[1].ruledOut?.[0] ?? []).not.toContain(TRIAL);
    s.players[1].secrets = [ICE_BLOCK];
    fill(s, 0, 2);
    expect(play(s, YETI).players[1].ruledOut![0]).toContain(TRIAL);
  });

  it('Sacred Trial works with the other secrets for a played minion, in either order', () => {
    const run = (...secrets: string[]) => {
      const s = game('MAGE', 'PALADIN');
      s.players[1].secrets = secrets;
      fill(s, 0, 3);
      const r = play(s, OGRE);
      expect(ids(r, 0)).toEqual([WISP, WISP, WISP]);
      return [r.players[1].secrets, r.players[1].board.map(stats)];
    };
    expect(run(TRIAL, REPENTANCE, SNIPE)).toEqual([[], []]);
    expect(run(TRIAL, MIRROR)).toEqual([[], [[6, 7]]]);
    expect(run(REPENTANCE, SNIPE, TRIAL)).toEqual([[], []]);
  });

  it('Sacred Trial is wasted on Lord Jaraxxus', () => {
    const s = game('WARLOCK', 'PALADIN');
    s.players[1].secrets = [TRIAL];
    fill(s, 0, 3);
    const r = play(s, JARAXXUS);
    expect([r.phase, r.players[0].hp, r.players[0].board.length, r.players[1].secrets]).toEqual(['PLAY', 15, 3, []]);
  });
});

describe('Priest', () => {
  it('Museum Curator discovers a Deathrattle card', () => {
    const cards = offers('PRIEST', 'LOE_006');
    expect(cards.every((d) => d.mechanics?.includes('DEATHRATTLE'))).toBe(true);
    expect(cards.map((d) => d.id)).not.toContain('LOE_019');
  });

  it('Entomb shuffles an enemy minion into your deck, without its Deathrattle', () => {
    const s = game('PRIEST');
    const [mine, theirs] = [putMinion(s, 0, WISP), putMinion(s, 1, 'VAN_EX1_110')]; // Cairne Bloodhoof
    expect(targetsOf(s, 'LOE_104')).toEqual([at(theirs)]);
    const n = s.players.map((p) => p.deck.length);
    const r = play(s, 'LOE_104', at(theirs));
    expect([ids(r, 1), r.players.map((p) => p.deck.length), deckIds(r, 0).includes('VAN_EX1_110'), get(r, mine) !== undefined]).toEqual([[], [n[0] + 1, n[1]], true, true]);
    expect(r.players[1].graveyard ?? []).toEqual([]);
    fill(s, 0, 6);
    expect(deckIds(play(s, 'LOE_104', at(theirs)), 0)).toContain('VAN_EX1_110');
    expect(canPlay(game('PRIEST'), 'LOE_104')).toBe(false);
  });

  it('Entomb takes Djinni of Zephyrs along, unless he is silenced', () => {
    for (const silenced of [false, true]) {
      const s = game('PRIEST');
      putMinion(s, 0, 'LOE_053').silenced = silenced;
      const r = play(s, 'LOE_104', at(putMinion(s, 1, YETI)));
      expect([ids(r, 0), deckIds(r, 0).includes('LOE_053')]).toEqual(silenced ? [['LOE_053'], false] : [[], true]);
    }
  });

  it('Excavated Evil deals 3 to all minions and goes into the other deck', () => {
    const s = game('PRIEST');
    const [yeti, ogre] = [putMinion(s, 0, YETI), putMinion(s, 1, OGRE)];
    putMinion(s, 1, WISP);
    const r = play(s, 'LOE_111');
    expect([stats(get(r, yeti)), stats(get(r, ogre)), ids(r, 1), hp(r)]).toEqual([[4, 2], [6, 4], [OGRE], [30, 30]]);
    expect(r.players.map((p) => p.deck.filter((c) => c.cardId === 'LOE_111').length)).toEqual([0, 1]);
    const back = play(end(r), 'LOE_111');
    expect(deckIds(back, 0)).toContain('LOE_111');
  });
});

describe('Rogue', () => {
  it('Pit Snake destroys any minion it damages, but not through a Divine Shield or once silenced', () => {
    const s = game('ROGUE');
    const [snake, ogre] = [putMinion(s, 0, 'LOE_010'), putMinion(s, 1, OGRE)];
    expect(ids(attack(s, snake, at(ogre)), 1)).toEqual([]);
    expect(hp(attack(play(s, SILENCE, at(ogre)), snake, face(1)))).toEqual([30, 28]);
    expect(ids(attack(play(s, SILENCE, at(snake)), snake, at(ogre)), 1)).toEqual([OGRE]);
    ogre.divineShield = true;
    expect(ids(attack(s, snake, at(ogre)), 1)).toEqual([OGRE]);
    const later = end(game('ROGUE'));
    const [defender, attacker] = [putMinion(later, 0, 'LOE_010'), putMinion(later, 1, OGRE)];
    expect(ids(attack(later, attacker, at(defender)), 1)).toEqual([]);
  });

  it('Tomb Pillager leaves a Coin', () => {
    const s = game('ROGUE');
    hit(s, putMinion(s, 0, 'LOE_012').iid, 4);
    expect(handIds(s, 0)).toEqual([COIN]);
    putMinion(s, 1, RIVENDARE);
    hit(s, putMinion(s, 1, 'LOE_012').iid, 4);
    expect(handIds(s, 1)).toEqual([COIN, COIN]);
  });

  it('Unearthed Raptor copies a Deathrattle', () => {
    const s = game('ROGUE');
    const r = play(s, 'LOE_019', at(putMinion(s, 0, 'LOE_012')));
    hit(r, r.players[0].board[1].iid, 4);
    expect(handIds(r, 0)).toEqual([COIN]);
  });
});

describe('Shaman', () => {
  it('Rumbling Elemental deals 2 to a random enemy after each Battlecry minion you play, once even with Brann', () => {
    const s = game('SHAMAN');
    putMinion(s, 0, RUMBLING);
    const dealt = (r: GameState) => 30 - r.players[1].hp;
    expect(dealt(play(s, 'VAN_EX1_015'))).toBe(2); // Novice Engineer
    expect(dealt(play(s, YETI))).toBe(0);
    expect(dealt(play(s, FIREBALL, face(0)))).toBe(0);
    putMinion(s, 0, BRANN);
    expect(dealt(play(s, 'VAN_EX1_015'))).toBe(2);
    expect(hp(play(end(s), 'VAN_EX1_015'))).toEqual([30, 30]);
    seeds(10, (i) => {
      s.rngState = i;
      const m = putMinion(s, 1, OGRE);
      const r = play(s, 'VAN_EX1_015');
      expect(dealt(r) + r.players[1].board.reduce((n, x) => n + x.damage, 0)).toBe(2);
      s.players[1].board.splice(s.players[1].board.indexOf(m), 1);
    });
  });

  it('Rumbling Elemental goes by what the minion has become', () => {
    const s = game('SHAMAN');
    putMinion(s, 0, RUMBLING);
    const [yeti, novice] = [putMinion(s, 0, YETI), putMinion(s, 0, 'VAN_EX1_015')];
    expect(play(s, FACELESS, at(yeti)).players[1].hp).toBe(30);
    expect(play(s, FACELESS, at(novice)).players[1].hp).toBe(28);
    novice.silenced = true;
    expect(play(s, FACELESS, at(novice)).players[1].hp).toBe(30);
    expect(play(s, JARAXXUS).players[1].hp).toBe(30);
  });

  it('Tunnel Trogg gains 1 Attack for each crystal you Overload', () => {
    const s = game('SHAMAN');
    putMinion(s, 0, TROGG);
    const theirs = putMinion(s, 1, TROGG);
    const bolt = play(s, 'VAN_EX1_238', face(1)); // Lightning Bolt, Overload 1
    expect([stats(bolt.players[0].board[0]), stats(get(bolt, theirs))]).toEqual([[2, 3], [1, 3]]);
    const elemental = play(bolt, 'VAN_EX1_250'); // Earth Elemental, Overload 3
    expect(stats(elemental.players[0].board[0])).toEqual([5, 3]);
    const hammer = play(elemental, 'VAN_EX1_567'); // Doomhammer, Overload 2
    expect([stats(hammer.players[0].board[0]), hammer.players[0].overloadPending]).toEqual([[7, 3], 6]);
  });

  it('Tunnel Trogg gains nothing from a countered spell', () => {
    const s = game('SHAMAN', 'MAGE');
    s.players[1].secrets = ['VAN_EX1_287'];
    putMinion(s, 0, TROGG);
    expect(stats(play(s, 'VAN_EX1_238', face(1)).players[0].board[0])).toEqual([1, 3]);
  });

  it('Everyfin is Awesome gives +2/+2 and costs 1 less for each Murloc you control', () => {
    const s = game('SHAMAN');
    putMinion(s, 1, MURLOC);
    expect(costIn(s, 0, 'LOE_113')).toBe(7);
    fill(s, 0, 2, MURLOC);
    putMinion(s, 0, YETI);
    expect(costIn(s, 0, 'LOE_113')).toBe(5);
    const r = play(s, 'LOE_113');
    expect([r.players[0].board.map(stats), stats(r.players[1].board[0]), r.players[0].mana]).toEqual([[[4, 3], [4, 3], [6, 7]], [2, 1], 5]);
  });
});

describe('Warlock', () => {
  it('Curse of Rafaam hands over a card that deals 2 at the start of each of their turns until it is played', () => {
    let s = play(game('WARLOCK'), 'LOE_007');
    putMinion(s, 0, KOBOLD);
    putMinion(s, 0, VELEN);
    expect(handIds(s, 1)).toEqual([CURSED]);
    s = end(s);
    expect(hp(s)).toEqual([30, 28]);
    const kept = end(end(s));
    expect(hp(kept)).toEqual([30, 26]);
    setMana(s, 1, 2);
    const rid = apply(s, { type: 'PLAY', player: 1, iid: s.players[1].hand.find((h) => h.cardId === CURSED)!.iid }).state;
    expect([rid.players[1].mana, handIds(rid, 1).includes(CURSED), hp(end(end(rid)))]).toEqual([0, false, [30, 28]]);
  });

  it('Cursed! can end the game, and is lost on a full hand', () => {
    const s = game('WARLOCK');
    s.players[1].hp = 2;
    giveCard(s, 1, CURSED);
    const r = end(s);
    expect([r.phase, r.winner]).toEqual(['ENDED', 0]);
    for (let i = 0; i < 9; i++) giveCard(s, 1, YETI);
    expect(handIds(play(s, 'LOE_007'), 1)).toHaveLength(10);
  });

  it('Dark Peddler discovers a 1-Cost card', () => {
    const cards = offers('WARLOCK', 'LOE_023');
    expect(cards.every((d) => d.cost === 1)).toBe(true);
    expect(new Set(cards.map((d) => d.type)).size).toBeGreaterThan(1);
  });

  it('Reliquary Seeker gains +4/+4 only with six other minions', () => {
    const s = game('WARLOCK');
    fill(s, 0, 5);
    expect(stats(play(s, 'LOE_116').players[0].board[5])).toEqual([1, 1]);
    putMinion(s, 0, BRANN);
    expect(stats(play(s, 'LOE_116').players[0].board[6])).toEqual([9, 9]);
    s.players[0].board.pop();
    putMinion(s, 0, WISP);
    expect(stats(play(s, 'LOE_116').players[0].board[6])).toEqual([5, 5]);
  });
});

describe('Warrior', () => {
  it('Obsidian Destroyer summons a Scarab with Taunt beside it at the end of your turn only', () => {
    const s = game('WARRIOR');
    putMinion(s, 0, 'LOE_009');
    putMinion(s, 0, YETI);
    const r = end(s);
    expect([ids(r, 0), r.players[0].board[1].taunt, stats(r.players[0].board[1])]).toEqual([['LOE_009', SCARAB, YETI], true, [1, 1]]);
    expect(end(r).players[0].board).toHaveLength(3);
  });

  it('Fierce Monkey has Taunt', () => {
    const m = play(game('WARRIOR'), 'LOE_022').players[0].board[0];
    expect([stats(m), m.taunt]).toEqual([[3, 4], true]);
  });

  it('Cursed Blade doubles the damage your hero takes on either turn, its own attacks included', () => {
    const s = play(game('WARRIOR'), BLADE);
    expect(s.players[0].weapon).toEqual({ cardId: BLADE, attack: 2, durability: 3 });
    expect(hp(play(s, FIREBALL, face(0)))).toEqual([18, 30]);
    expect(hp(play(end(s), FIREBALL, face(0)))).toEqual([18, 30]);
    const yeti = putMinion(s, 1, YETI);
    const r = attack(s, HERO_ATTACKER, at(yeti));
    expect([r.players[0].hp, get(r, yeti)!.damage, r.players[0].weapon!.durability]).toEqual([22, 2, 2]);
    s.players[0].weapon = null;
    expect(hp(play(s, FIREBALL, face(0)))).toEqual([24, 30]);
  });

  it('Cursed Blade counts for armor, Ice Block, Bolf Ramshield and Animated Armor', () => {
    const s = game('MAGE', 'WARRIOR');
    equip(s, 1, BLADE, 2, 3);
    s.players[1].armor = 4;
    expect(play(s, FIREBALL, face(1)).players[1]).toMatchObject({ hp: 22, armor: 0 });
    s.players[1].armor = 0;
    s.players[1].hp = 12;
    s.players[1].secrets = [ICE_BLOCK];
    const saved = play(s, FIREBALL, face(1));
    expect([saved.players[1].hp, saved.players[1].secrets]).toEqual([12, []]);
    putMinion(s, 1, ARMOR);
    expect(play(s, FIREBALL, face(1)).players[1].hp).toBe(10);
    putMinion(s, 1, BOLF);
    expect(play(s, FIREBALL, face(1)).players[1].board[1].damage).toBe(2);
    s.players[1].board.shift();
    const alone = play(s, FIREBALL, face(1)); // 12 damage kills Bolf, a 3/9
    expect([ids(alone, 1), alone.players[1].hp]).toEqual([[], 12]);
  });
});

describe('whole games', () => {
  it('finish with decks full of these cards', async () => {
    for (let i = 0; i < 90; i++) {
      const classes: [CardClass, CardClass] = [PLAYABLE_CLASSES[i % 9], PLAYABLE_CLASSES[(i * 5 + 1) % 9]];
      const deck = (cls: CardClass) => [
        ...allCards().filter((c) => c.set === 'LOE' && c.collectible && c.cardClass === cls).flatMap((c) => Array<string>(6).fill(c.id)),
        ...[MURLOC, 'VAN_EX1_015', FIREBALL, YETI].flatMap((id) => [id, id, id]),
      ];
      const s = playGame({ seed: `loe-class-${i}`, classes, decks: [deck(classes[0]), deck(classes[1])], pool: 'LOE' }, [randomPolicy, randomPolicy], (x) => {
        for (const p of x.players) if (p.board.length > 7 || p.hand.length > 10 || p.board.some((m) => m.pendingDestroy)) throw new Error('broken state');
      });
      expect(s.phase).toBe('ENDED');
      if (i % 10 === 0) await breathe();
    }
  });
});
