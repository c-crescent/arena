// The League of Explorers, neutral cards. Discover itself, Jeweled Scarab, Sir Finley, Rafaam and Brann are in discover.test.ts.
import { describe, expect, it } from 'vitest';
import { randomPolicy } from '../src/ai/policy';
import { poolCards } from '../src/engine/data';
import { drawCards, returnToHand, silence, steal } from '../src/engine/effects/primitives';
import { apply, cardDef, effectiveCost, hasTrigger, newGame } from '../src/engine/game';
import type { CardClass, GameState } from '../src/engine/types';
import {
  at, attack, BOAR, canAttack, canPlay, COIN, costIn, end, face, FIREBALL, get, giveCard, handIds, hit, ids, MOONFIRE, OGRE, play, putMinion, RAPTOR, ready, seeds,
  stats, targetsOf, WISP, YETI,
} from './cardkit';
import { breathe, deck30, setMana } from './helpers';

const BRANN = 'LOE_077', NAGA = 'LOE_038', STONE = 'LOE_086', DJINNI = 'LOE_053', STATUE = 'LOE_107', CURSE = 'LOE_110t', MAP = 'LOE_019t', MONKEY = 'LOE_019t2';
const SHIELD = 'VAN_CS2_004', MOLTEN = 'VAN_EX1_620', APPRENTICE = 'VAN_EX1_608', PYRO = 'VAN_NEW1_020', VELEN = 'VAN_EX1_350';

const explorers = (cls: CardClass = 'MAGE'): GameState => { const s = ready(cls); s.pool = 'LOE'; return s; };
const setDeck = (s: GameState, p: 0 | 1, cards: string[]) => { s.players[p].deck = cards.map((cardId) => ({ iid: s.nextIid++, cardId, costMod: 0 })); };
const deckIds = (s: GameState, p: 0 | 1) => s.players[p].deck.map((c) => c.cardId);
const costOf = (s: GameState, iid: number, p: 0 | 1 = 0) => effectiveCost(s, p, s.players[p].hand.find((h) => h.iid === iid)!);
const board = (s: GameState, id: string, p: 0 | 1 = 0) => s.players[p].board.find((m) => m.cardId === id);

describe('Rafaam\'s artifacts', () => {
  it('Lantern of Power gives any minion +10/+10', () => {
    const s = explorers();
    const [mine, theirs] = [putMinion(s, 0, YETI), putMinion(s, 1, WISP)];
    expect(targetsOf(s, 'LOEA16_3')).toEqual([at(mine), at(theirs)]);
    expect(stats(get(play(s, 'LOEA16_3', at(mine)), mine))).toEqual([14, 15]);
  });

  it('Timepiece of Horror splits 10 damage among the enemies, and more with Spell Damage', () => {
    for (const [extra, total] of [[undefined, 10], ['VAN_EX1_012', 11]] as const) {
      const s = explorers();
      const mine = putMinion(s, 0, extra ?? WISP);
      const [a, b] = [putMinion(s, 1, 'LOEA16_5t'), putMinion(s, 1, 'VAN_CS2_186')];
      a.baseHealth = b.baseHealth = 20;
      a.maxHealth = b.maxHealth = 20;
      const e = play(s, 'LOEA16_4');
      expect(get(e, a)!.damage + get(e, b)!.damage + 30 - e.players[1].hp).toBe(total);
      expect([e.players[0].hp, get(e, mine)!.damage]).toEqual([30, 0]);
    }
  });

  it('Mirror of Doom fills the board with 3/3 Mummy Zombies, and needs room', () => {
    const s = explorers();
    putMinion(s, 0, YETI);
    const e = play(s, 'LOEA16_5');
    expect(ids(e, 0)).toEqual([YETI, ...Array(6).fill('LOEA16_5t')]);
    expect(stats(e.players[0].board[1])).toEqual([3, 3]);
    expect(canPlay(e, 'LOEA16_5')).toBe(false);
  });
});

describe('Reno Jackson', () => {
  it('heals to 40 in a match that starts at 40 life', () => {
    let s = newGame({ seed: 'forty', classes: ['MAGE', 'WARRIOR'], decks: [deck30(), deck30()], firstPlayer: 0, life: 40 });
    expect(s.players.map((p) => p.hp)).toEqual([40, 40]);
    for (const player of [0, 1] as const) s = apply(s, { type: 'MULLIGAN', player, replace: [] }).state;
    s.players[0].deck = [];
    s.players[0].hp = 3;
    s.players[0].mana = 10;
    expect(play(s, 'LOE_011').players[0].hp).toBe(40);
  });

  const reno = (deck: string[], change: (s: GameState) => void = () => {}) => {
    const s = explorers();
    setDeck(s, 0, deck);
    s.players[0].hp = 3;
    change(s);
    return play(s, 'LOE_011').players[0].hp;
  };
  it('heals fully if the cards still in the deck are all different', () => {
    expect(reno([YETI, WISP, BOAR])).toBe(30);
    expect(reno([YETI, WISP, YETI])).toBe(3);
    expect(reno([])).toBe(30);
  });
  it('does not mind copies in the hand', () => {
    expect(reno([YETI, WISP], (s) => { giveCard(s, 0, YETI); giveCard(s, 0, YETI); })).toBe(30);
  });
  it('hurts by as much with Auchenai Soulpriest', () => {
    expect(reno([], (s) => { s.players[0].hp = 30; s.players[0].armor = 5; putMinion(s, 0, 'VAN_EX1_591'); })).toBe(5);
  });
});

describe('Naga Sea Witch', () => {
  it('makes every card of her owner cost 5, and stops when silenced', () => {
    const s = explorers();
    const naga = putMinion(s, 0, NAGA);
    expect([COIN, WISP, FIREBALL, 'LOE_092', 'VAN_CS2_106'].map((id) => costIn(s, 0, id))).toEqual([5, 5, 5, 5, 5]);
    expect(costIn(s, 1, WISP)).toBe(0);
    silence(s, naga);
    expect(costIn(s, 0, WISP)).toBe(0);
  });

  it('overrides what a card in hand or deck costs already, Giants included', () => {
    const s = explorers();
    s.players[0].hp = 10;
    const molten = giveCard(s, 0, MOLTEN);
    const cheap = giveCard(s, 0, OGRE, -3);
    setDeck(s, 0, [MOLTEN]);
    putMinion(s, 0, APPRENTICE);
    const spell = giveCard(s, 0, FIREBALL);
    expect([costOf(s, molten), costOf(s, cheap), costOf(s, spell)]).toEqual([0, 3, 3]);
    putMinion(s, 0, NAGA);
    drawCards(s, 0, 1);
    expect(s.players[0].hand.map((h) => effectiveCost(s, 0, h))).toEqual([5, 5, 5, 5]);
  });

  it('lets discounts that come later count', () => {
    const s = explorers();
    s.players[0].hp = 17;
    const ogre = giveCard(s, 0, OGRE, -3);
    const spell = giveCard(s, 0, FIREBALL);
    putMinion(s, 0, NAGA);
    s.players[0].hand[0].costMod -= 1; // Emperor Thaurissan
    putMinion(s, 0, APPRENTICE);
    expect([costOf(s, ogre), costOf(s, spell)]).toEqual([4, 4]);
    const giant = putMinion(s, 0, 'VAN_EX1_586');
    returnToHand(s, giant);
    expect(effectiveCost(s, 0, s.players[0].hand.at(-1)!)).toBe(3); // a Sea Giant bounced: two minions
    setDeck(s, 0, [YETI]);
    drawCards(s, 0, 1, -3); // Far Sight
    expect(effectiveCost(s, 0, s.players[0].hand.at(-1)!)).toBe(2);
    s.players[0].preparationActive = true;
    expect(costOf(s, spell)).toBe(1);
  });

  it('and Aviana: the newer one sets the cost of minions', () => {
    const cost = (order: string[]) => { const s = explorers(); for (const id of order) putMinion(s, 0, id); return [costIn(s, 0, OGRE), costIn(s, 0, FIREBALL)]; };
    expect(cost(['AT_045', NAGA])).toEqual([5, 5]);
    expect(cost([NAGA, 'AT_045'])).toEqual([1, 5]);
  });

  it('counts Loatheb only if she was there before him', () => {
    const cost = (before: boolean) => {
      const s = explorers();
      if (before) putMinion(s, 1, NAGA);
      let n = end(play(s, 'FP1_030'));
      setMana(n, 1, 10);
      if (!before) n = play(n, NAGA);
      return costIn(n, 1, MOONFIRE);
    };
    expect([cost(true), cost(false)]).toEqual([10, 5]);
  });

  it('works for whoever takes her', () => {
    const s = explorers();
    const ogre = giveCard(s, 0, OGRE, -4);
    const naga = putMinion(s, 1, NAGA);
    steal(s, naga, 0);
    expect([costOf(s, ogre), costIn(s, 1, OGRE)]).toEqual([5, 6]);
  });
});

describe('minions with a condition', () => {
  it('Gorillabot A-3 Discovers a Mech with another Mech only', () => {
    const s = explorers();
    expect(play(s, 'LOE_039').discovery).toBeUndefined();
    putMinion(s, 1, 'GVG_006');
    expect(play(s, 'LOE_039').discovery).toBeUndefined();
    putMinion(s, 0, 'GVG_006');
    const { options } = play(s, 'LOE_039').discovery!;
    expect(options).toHaveLength(3);
    for (const id of options) expect([cardDef(id).type, cardDef(id).race]).toEqual(['MINION', 'MECHANICAL']);
  });

  it('Tomb Spider Discovers a Beast', () => {
    const { options } = play(explorers('HUNTER'), 'LOE_047').discovery!;
    expect(options).toHaveLength(3);
    for (const id of options) expect([cardDef(id).race, ['HUNTER', 'NEUTRAL'].includes(cardDef(id).cardClass)]).toEqual(['BEAST', true]);
  });

  it('Fossilized Devilsaur gains Taunt with a Beast', () => {
    const s = explorers();
    putMinion(s, 0, YETI);
    putMinion(s, 1, BOAR);
    expect(board(play(s, 'LOE_073'), 'LOE_073')!.taunt).toBe(false);
    putMinion(s, 0, BOAR);
    expect(board(play(s, 'LOE_073'), 'LOE_073')!.taunt).toBe(true);
  });

  it('Murloc Tinyfin is a free 1/1 Murloc', () => {
    const s = explorers();
    putMinion(s, 0, 'VAN_EX1_507'); // Murloc Warleader
    const e = play(s, 'LOEA10_3');
    expect([costIn(s, 0, 'LOEA10_3'), stats(board(e, 'LOEA10_3'))]).toEqual([0, [3, 2]]);
  });
});

describe('Eerie Statue', () => {
  it('attacks only as the last minion on either side, from the moment it is alone', () => {
    const s = explorers();
    const statue = putMinion(s, 0, STATUE);
    expect(canAttack(s, statue)).toBe(true);
    const wisp = putMinion(s, 1, WISP);
    expect(canAttack(s, statue)).toBe(false);
    expect(() => attack(s, statue, face(1))).toThrow();
    const e = play(s, MOONFIRE, at(wisp));
    expect(canAttack(e, statue)).toBe(true);
    expect(attack(e, statue, face(1)).players[1].hp).toBe(23);
    putMinion(e, 0, WISP);
    expect(canAttack(e, statue)).toBe(false);
  });
  it('attacks freely once silenced, and is as exhausted as any minion', () => {
    const s = explorers();
    const statue = putMinion(s, 0, STATUE);
    putMinion(s, 1, WISP);
    silence(s, statue);
    expect(canAttack(s, statue)).toBe(true);
    const e = play(explorers(), STATUE);
    expect(canAttack(e, e.players[0].board[0])).toBe(false);
  });
});

describe('Deathrattles', () => {
  it('Huge Toad deals 1 damage to a random enemy', () => {
    const seen = new Set<string>();
    seeds(30, (i) => {
      const s = explorers();
      s.rngState = i * 7919;
      const [toad, yeti, own] = [putMinion(s, 0, 'LOE_046'), putMinion(s, 1, YETI), putMinion(s, 0, YETI)];
      hit(s, toad.iid, 2);
      expect([yeti.damage + 30 - s.players[1].hp, own.damage, s.players[0].hp]).toEqual([1, 0, 30]);
      seen.add(yeti.damage ? 'minion' : 'hero');
    });
    expect(seen.size).toBe(2);
  });

  it('Anubisath Sentinel gives a random friendly minion +3/+3', () => {
    const s = explorers();
    const [sentinel, yeti, foe] = [putMinion(s, 0, 'LOE_061'), putMinion(s, 0, YETI), putMinion(s, 1, YETI)];
    hit(s, sentinel.iid, 4);
    expect([stats(yeti), stats(foe)]).toEqual([[7, 8], [4, 5]]);
    const alone = explorers();
    hit(alone, putMinion(alone, 0, 'LOE_061').iid, 4);
    expect(ids(alone, 0)).toEqual([]);
  });

  it('Wobbling Runts leave three 2/2 Runts, as far as there is room', () => {
    const s = explorers();
    hit(s, putMinion(s, 0, 'LOE_089').iid, 6);
    expect(ids(s, 0)).toEqual(['LOE_089t', 'LOE_089t2', 'LOE_089t3']);
    expect(s.players[0].board.map(stats)).toEqual([[2, 2], [2, 2], [2, 2]]);
    const full = explorers();
    const runts = putMinion(full, 0, 'LOE_089');
    for (let i = 0; i < 6; i++) putMinion(full, 0, WISP);
    hit(full, runts.iid, 6);
    expect(full.players[0].board).toHaveLength(7);
  });
});

describe('Elise Starseeker', () => {
  it('shuffles in the map, which shuffles in the Golden Monkey and draws a card', () => {
    const s = explorers();
    setDeck(s, 0, [YETI, YETI, YETI]);
    const e = play(s, 'LOE_079');
    expect(deckIds(e, 0).sort()).toEqual([MAP, YETI, YETI, YETI].sort());
    const t = explorers();
    setDeck(t, 0, [YETI, YETI, YETI]);
    const m = play(t, MAP);
    expect([...deckIds(m, 0), ...handIds(m, 0)].sort()).toEqual([MONKEY, YETI, YETI, YETI].sort());
    expect(m.players[0].hand).toHaveLength(1);
  });

  it('The map can draw the monkey', () => {
    const s = explorers();
    setDeck(s, 0, []);
    expect(handIds(play(s, MAP), 0)).toEqual([MONKEY]);
  });

  it('Golden Monkey turns hand and deck into Legendary minions of the pool, at their own cost', () => {
    const s = explorers();
    setDeck(s, 0, Array(12).fill(YETI));
    giveCard(s, 0, WISP, -2);
    giveCard(s, 0, FIREBALL);
    giveCard(s, 1, WISP);
    const theirs = deckIds(s, 1);
    const e = play(s, MONKEY);
    const cards = [...e.players[0].hand, ...e.players[0].deck];
    expect([e.players[0].hand.length, e.players[0].deck.length]).toEqual([2, 12]);
    const pool = new Set(poolCards('LOE').map((c) => c.id));
    for (const c of cards) expect([cardDef(c.cardId).type, cardDef(c.cardId).rarity, pool.has(c.cardId), c.costMod]).toEqual(['MINION', 'LEGENDARY', true, 0]);
    expect(new Set(cards.map((c) => c.cardId)).size).toBeGreaterThan(5);
    expect(new Set(cards.map((c) => c.iid)).size).toBe(14);
    expect([handIds(e, 1), deckIds(e, 1), board(e, MONKEY)!.taunt]).toEqual([[WISP], theirs, true]);
  });
});

describe('Summoning Stone', () => {
  const costs = (s: GameState) => s.players[0].board.filter((m) => m.cardId !== STONE).map((m) => cardDef(m.cardId).cost);
  it('summons a minion of the spell\'s cost beside it', () => {
    seeds(15, (i) => {
      const s = explorers();
      s.rngState = i * 7919;
      putMinion(s, 0, STONE);
      putMinion(s, 0, WISP);
      const e = play(s, FIREBALL, face(1));
      expect([e.players[0].board[0].cardId, cardDef(e.players[0].board[1].cardId).cost, e.players[0].board[2].cardId]).toEqual([STONE, 4, WISP]);
    });
  });
  it('goes by the mana paid', () => {
    const s = explorers();
    putMinion(s, 0, STONE);
    s.players[0].preparationActive = true;
    expect(costs(play(s, FIREBALL, face(1)))).toEqual([1]);
    s.players[0].preparationActive = false;
    s.players[0].spellsCostMore = 5;
    expect(costs(play(s, FIREBALL, face(1)))).toEqual([9]);
  });
  it('ignores enemy spells, answers a countered one, and does nothing without room', () => {
    const s = explorers();
    putMinion(s, 1, STONE);
    expect(ids(play(s, FIREBALL, face(1)), 1)).toEqual([STONE]);
    const c = explorers();
    putMinion(c, 0, STONE);
    c.players[1].secrets = ['VAN_EX1_287'];
    expect(costs(play(c, FIREBALL, face(1)))).toEqual([4]);
    const f = explorers();
    putMinion(f, 0, STONE);
    for (let i = 0; i < 6; i++) putMinion(f, 0, WISP);
    expect(play(f, FIREBALL, face(1)).players[0].board).toHaveLength(7);
  });
});

describe('Ancient Shade', () => {
  it('shuffles the curse into its owner\'s deck', () => {
    const s = explorers();
    setDeck(s, 0, [YETI, YETI]);
    expect(deckIds(play(s, 'LOE_110'), 0).sort()).toEqual([CURSE, YETI, YETI].sort());
  });
  it('the curse deals 7 damage when drawn, leaves, and draws another card', () => {
    const s = explorers();
    setDeck(s, 0, [CURSE, YETI, WISP]);
    putMinion(s, 0, VELEN);
    drawCards(s, 0, 1);
    expect([s.players[0].hp, handIds(s, 0), deckIds(s, 0)]).toEqual([23, [YETI], [WISP]]);
    expect(s.log.some((e) => e.type === 'drawCast' && e.cardId === CURSE)).toBe(true);
    setDeck(s, 0, [CURSE, CURSE]);
    drawCards(s, 0, 1);
    expect(s.players[0].hp).toBe(8); // twice, then fatigue
  });
  it('is not raised by Prophet Velen or a spell that draws it', () => {
    const s = explorers();
    setDeck(s, 0, [CURSE, YETI, WISP, WISP]);
    putMinion(s, 0, VELEN);
    putMinion(s, 0, 'VAN_EX1_012');
    expect(play(s, 'VAN_CS2_023').players[0].hp).toBe(23); // Arcane Intellect
  });
  it('is burned harmlessly by a full hand, and a copy in hand does nothing when cast', () => {
    const s = explorers();
    for (let i = 0; i < 10; i++) giveCard(s, 0, WISP);
    setDeck(s, 0, [CURSE, YETI]);
    drawCards(s, 0, 1);
    expect([s.players[0].hp, deckIds(s, 0)]).toEqual([30, [YETI]]);
    const c = play(explorers(), CURSE);
    expect([c.players[0].hp, c.players[0].hand.length]).toEqual([30, 0]);
  });
  it('can kill at the start of the turn', () => {
    const s = explorers();
    setDeck(s, 1, [CURSE, YETI]);
    s.players[1].hp = 7;
    const e = end(s);
    expect([e.phase, e.winner]).toEqual(['ENDED', 0]);
  });
});

describe('Djinni of Zephyrs', () => {
  const withDjinni = (cls: CardClass = 'PRIEST') => { const s = explorers(cls); return { s, djinni: putMinion(s, 0, DJINNI) }; };

  it('takes a copy of a spell cast on another friendly minion, card draw included', () => {
    const { s, djinni } = withDjinni();
    const yeti = putMinion(s, 0, YETI);
    const e = play(s, SHIELD, at(yeti));
    expect([stats(get(e, yeti)), stats(get(e, djinni)), e.players[0].hand.length]).toEqual([[4, 7], [4, 8], 2]);
    expect(hasTrigger(DJINNI)).toBe(true);
    setMana(s, 0, 10);
    const { events } = apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, SHIELD), target: at(yeti) }, { showTriggers: true });
    expect(events.filter((x) => x.type === 'triggered').map((x) => x.iid)).toEqual([djinni.iid]);
  });

  it('leaves alone spells on itself, on enemies, on heroes, from the enemy and from the silenced', () => {
    const { s, djinni } = withDjinni();
    const [yeti, foe] = [putMinion(s, 0, YETI), putMinion(s, 1, OGRE)];
    expect(stats(get(play(s, SHIELD, at(djinni)), djinni))).toEqual([4, 8]);
    expect(stats(get(play(s, SHIELD, at(foe)), djinni))).toEqual([4, 6]);
    expect(stats(get(play(s, FIREBALL, face(0)), djinni))).toEqual([4, 6]);
    const theirs = end(s);
    expect(stats(get(play(theirs, SHIELD, at(yeti)), djinni))).toEqual([4, 6]);
    silence(s, djinni);
    expect(stats(get(play(s, SHIELD, at(yeti)), djinni))).toEqual([4, 6]);
  });

  it('does not ask whether it could have been the target, but an effect with a condition does', () => {
    const { s, djinni } = withDjinni('WARLOCK');
    const imp = putMinion(s, 0, 'VAN_CS2_065'); // Voidwalker
    const e = play(s, 'VAN_EX1_596', at(imp)); // Demonfire
    expect([stats(get(e, imp)), get(e, djinni)!.damage]).toEqual([[3, 5], 2]);
    const hurt = putMinion(s, 0, YETI);
    hurt.damage = 1;
    expect(stats(get(play(s, 'VAN_CS2_104', at(hurt)), djinni))).toEqual([7, 9]); // Rampage
    expect(get(play(s, 'VAN_CS2_234', at(imp)), djinni)).toBeUndefined(); // Shadow Word: Pain
  });

  it('repeats a spell whose target died or went back to the hand', () => {
    const { s, djinni } = withDjinni('ROGUE');
    const wisp = putMinion(s, 0, WISP);
    expect(get(play(s, FIREBALL, at(wisp)), djinni)).toBeUndefined();
    s.players[0].hand = [];
    expect(handIds(play(s, 'VAN_EX1_144', at(wisp)), 0)).toEqual([WISP, DJINNI]); // Shadowstep
  });

  it('answers a minion that has just been taken, moving to the end of the board, or dying with no room', () => {
    for (const spell of ['VAN_CS1_113', 'VAN_EX1_334']) { // Mind Control, Shadow Madness
      const { s, djinni } = withDjinni();
      putMinion(s, 0, YETI);
      const raptor = putMinion(s, 1, RAPTOR);
      const e = play(s, spell, at(raptor));
      expect(ids(e, 0)).toEqual([YETI, RAPTOR, DJINNI]);
      expect(canAttack(e, djinni)).toBe(spell === 'VAN_EX1_334');
      const next = end(e);
      expect(ids(next, 0).sort()).toEqual((spell === 'VAN_EX1_334' ? [YETI, DJINNI] : [YETI, RAPTOR, DJINNI]).sort());
      for (let i = 0; i < 4; i++) putMinion(s, 0, WISP);
      expect(get(play(s, spell, at(raptor)), djinni)).toBeUndefined();
    }
  });

  it('gets nothing from a spell that was countered or caught by Spellbender', () => {
    for (const secret of ['VAN_EX1_287', 'VAN_tt_010']) {
      const { s, djinni } = withDjinni();
      const yeti = putMinion(s, 0, YETI);
      s.players[1].secrets = [secret];
      expect(stats(get(play(s, SHIELD, at(yeti)), djinni))).toEqual([4, 6]);
    }
  });

  it('comes after Wild Pyromancer, and a second Djinni does not answer the first', () => {
    const { s, djinni } = withDjinni();
    const second = putMinion(s, 0, DJINNI);
    const pyro = putMinion(s, 0, PYRO);
    const e = play(s, 'VAN_CS2_236', at(pyro)); // Divine Spirit doubles the 5 Health left after the Pyromancer
    expect([stats(get(e, djinni)), stats(get(e, second)), stats(get(e, pyro))]).toEqual([[4, 10], [4, 10], [3, 3]]);
  });

  it('keeps Combo, Choose One and Prophet Velen', () => {
    const { s, djinni } = withDjinni('ROGUE');
    const yeti = putMinion(s, 0, YETI);
    putMinion(s, 0, VELEN);
    s.players[0].cardsPlayedThisTurn = 1;
    const e = play(s, 'VAN_EX1_124', at(yeti)); // Eviscerate for 4, doubled
    expect([get(e, yeti), get(e, djinni)]).toEqual([undefined, undefined]);
    const d = withDjinni('DRUID');
    const ogre = putMinion(d.s, 0, OGRE);
    const w = play(d.s, 'VAN_EX1_154', at(ogre), 1); // Wrath for 1 and a card
    expect([get(w, ogre)!.damage, get(w, d.djinni)!.damage, w.players[0].hand.length]).toEqual([1, 1, 2]);
  });

  it('takes the Lantern of Power too', () => {
    const { s, djinni } = withDjinni();
    const yeti = putMinion(s, 0, YETI);
    expect(stats(get(play(s, 'LOEA16_3', at(yeti)), djinni))).toEqual([14, 16]);
  });
});

describe('Brann Bronzebeard with the new Battlecries', () => {
  it('repeats Elise and Ancient Shade', () => {
    for (const [id, token] of [['LOE_079', MAP], ['LOE_110', CURSE]]) {
      const s = explorers();
      putMinion(s, 0, BRANN);
      expect(deckIds(play(s, id), 0).filter((x) => x === token)).toHaveLength(2);
    }
  });
});

describe('whole games', () => {
  it('end properly with decks of nothing but these cards', async () => {
    const cards = poolCards('LOE').filter((c) => c.set === 'LOE' && c.cardClass === 'NEUTRAL').map((c) => c.id);
    expect(cards).toHaveLength(18);
    const extra = [SHIELD, FIREBALL, 'LOEA16_3', 'LOEA16_4', 'LOEA16_5', MAP];
    for (let seed = 0; seed < 40; seed++) {
      let s = explorers('PRIEST');
      s.rngState = seed;
      for (const p of [0, 1] as const) setDeck(s, p, Array.from({ length: 30 }, (_, i) => [...cards, ...extra][(i * 7 + seed + p) % 24]));
      const rng = { rngState: seed };
      for (let step = 0; step < 1500 && s.phase === 'PLAY'; step++) {
        s = apply(s, randomPolicy(s, rng)).state;
        for (const pl of s.players) expect([pl.board.length <= 7, pl.hand.length <= 10, pl.mana >= 0]).toEqual([true, true, true]);
      }
      expect(s.phase).toBe('ENDED');
      if (seed % 10 === 9) await breathe();
    }
  }, 60_000);
});

