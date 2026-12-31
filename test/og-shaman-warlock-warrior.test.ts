import { describe, expect, it } from 'vitest';
import { poolCards } from '../src/engine/data';
import { SCRIPTS } from '../src/engine/effects/cards';
import { apply } from '../src/engine/game';
import type { CardClass, GameState } from '../src/engine/types';
import {
  at, attack, AXE, canPlay, end, equip, face, get, giveCard, handIds, hit, HERO_ATTACKER, ids, OGRE, play, putMinion, RAPTOR, ready, seeds,
  stats, targetsOf, WISP, YETI,
} from './cardkit';

const game = (cls: CardClass, foe: CardClass = 'MAGE'): GameState => { const s = ready(cls, foe); s.pool = 'OG'; return s; };
const KOBOLD = 'VAN_CS2_142'; // Spell Damage +1
const BRANN = 'LOE_077', HEALING_TOTEM = 'AT_132_SHAMANa', PIRATE = 'VAN_CS2_146', ACOLYTE = 'VAN_EX1_007';
const weapon = (s: GameState, p: 0 | 1 = 0) => { const w = s.players[p].weapon; return w && [w.cardId, w.attack, w.durability]; };

it('Every Old Gods card of the three classes has a script', () => {
  const mine = poolCards('OG').filter((d) => d.set === 'OG' && ['SHAMAN', 'WARLOCK', 'WARRIOR'].includes(d.cardClass));
  expect(mine).toHaveLength(27);
  expect(mine.filter((d) => !SCRIPTS[d.id]).map((d) => d.name)).toEqual([]);
});

describe('Shaman', () => {
  it('Primal Fusion counts your Totems, those without a tribe in the data too, and may go on any minion', () => {
    const s = game('SHAMAN');
    const mine = putMinion(s, 0, YETI), theirs = putMinion(s, 1, YETI);
    putMinion(s, 0, 'VAN_CS2_050');
    putMinion(s, 0, HEALING_TOTEM);
    putMinion(s, 1, 'VAN_CS2_050');
    expect(targetsOf(s, 'OG_023')).toHaveLength(5);
    const after = play(play(s, 'OG_023', at(mine)), 'OG_023', at(theirs));
    expect([stats(get(after, mine)), stats(get(after, theirs))]).toEqual([[6, 7], [6, 7]]);
    const none = game('SHAMAN');
    const yeti = putMinion(none, 0, YETI);
    expect(stats(get(play(none, 'OG_023', at(yeti)), yeti))).toEqual([4, 5]);
  });

  it('Flamewreathed Faceless is a 7/7 that Overloads for 2', () => {
    const s = play(game('SHAMAN'), 'OG_024');
    expect([stats(s.players[0].board[0]), s.players[0].overloadPending]).toEqual([[7, 7], 2]);
    expect(end(end(s)).players[0].overloadLocked).toBe(2);
  });

  it('Eternal Sentinel gives back this turn\'s crystals and clears the next turn\'s', () => {
    const s = game('SHAMAN');
    Object.assign(s.players[0], { overloadLocked: 3, overloadPending: 2, mana: 4, maxMana: 7 });
    const after = apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, 'OG_026') }).state;
    expect(after.players[0]).toMatchObject({ mana: 5, overloadLocked: 0, overloadPending: 0 });
    expect(end(end(after)).players[0].mana).toBe(8);
    // Overload from after it was played still counts.
    expect(play(after, 'OG_024').players[0].overloadPending).toBe(2);
  });

  it('Eternal Sentinel never gives more than ten, or more crystals than there are', () => {
    const coined = game('SHAMAN');
    Object.assign(coined.players[0], { overloadLocked: 2, mana: 10, maxMana: 10 });
    coined.players[0].board = [];
    const iid = giveCard(coined, 0, 'OG_026', -2);
    expect(apply(coined, { type: 'PLAY', player: 0, iid }).state.players[0].mana).toBe(10);
    const early = game('SHAMAN');
    Object.assign(early.players[0], { overloadLocked: 5, mana: 2, maxMana: 2 });
    const second = giveCard(early, 0, 'OG_026');
    expect(apply(early, { type: 'PLAY', player: 0, iid: second }).state.players[0].mana).toBe(2);
  });

  it('Hammer of Twilight leaves a 4/2 Elemental when it breaks or is replaced', () => {
    let s = play(game('SHAMAN'), 'OG_031');
    expect(weapon(s)).toEqual(['OG_031', 4, 2]);
    expect(ids(play(s, 'OG_031'), 0)).toEqual(['OG_031a']);
    s = attack(s, HERO_ATTACKER, face(1));
    expect(ids(s, 0)).toEqual([]);
    s = attack(end(end(s)), HERO_ATTACKER, face(1));
    expect([weapon(s), ids(s, 0), stats(s.players[0].board[0]), s.players[1].hp]).toEqual([null, ['OG_031a'], [4, 2], 22]);
  });

  it('Stormcrack deals 4 to a minion, more with Spell Damage, and Overloads for 1', () => {
    const s = game('SHAMAN');
    const ogre = putMinion(s, 1, OGRE);
    const once = play(s, 'OG_206', at(ogre));
    expect([get(once, ogre)!.damage, once.players[0].overloadPending]).toEqual([4, 1]);
    putMinion(s, 0, KOBOLD);
    expect(get(play(s, 'OG_206', at(ogre)), ogre)!.damage).toBe(5);
    expect(targetsOf(s, 'OG_206').every((t) => t.kind === 'minion')).toBe(true);
  });
});

describe('Warlock', () => {
  it('Darkshire Librarian discards a card when played and draws one when she dies', () => {
    const s = game('WARLOCK');
    for (let i = 0; i < 3; i++) giveCard(s, 0, WISP);
    const after = play(s, 'OG_109');
    expect(handIds(after, 0)).toEqual([WISP, WISP]);
    hit(after, after.players[0].board[0].iid, 2);
    expect(handIds(after, 0)).toEqual([WISP, WISP, YETI]);
    expect(ids(play(game('WARLOCK'), 'OG_109'), 0)).toEqual(['OG_109']); // nothing to discard
  });

  it('Darkshire Councilman gains 1 Attack after each other minion you summon, tokens included', () => {
    let s = play(game('WARLOCK'), 'OG_113');
    const council = s.players[0].board[0];
    expect(stats(council)).toEqual([1, 5]);
    s = play(s, WISP);
    putMinion(s, 0, BRANN); // set down by the test, not summoned
    s = play(s, 'OG_312'); // N'Zoth's First Mate
    expect(stats(get(s, council))).toEqual([3, 5]);
    s.players[0].mana = 2;
    s = apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, 'OG_114') }).state; // Forbidden Ritual: two Tentacles
    expect(stats(get(s, council))).toEqual([5, 5]);
    expect(stats(get(play(end(s), WISP), council))).toEqual([5, 5]);
  });

  it('Spreading Madness deals 9 split among everyone, and Spell Damage adds to it', () => {
    const hitWho = new Set<string>();
    seeds(30, (seed) => {
      const s = game('WARLOCK');
      s.rngState = seed;
      const [mine, theirs] = [putMinion(s, 0, 'VAN_EX1_105'), putMinion(s, 1, 'VAN_EX1_105')]; // Mountain Giants, 8/8
      const dealt = (t: GameState) => {
        const parts = { me: 30 - t.players[0].hp, foe: 30 - t.players[1].hp, mine: get(t, mine)?.damage ?? 8, theirs: get(t, theirs)?.damage ?? 8 };
        for (const [who, n] of Object.entries(parts)) if (n) hitWho.add(who);
        return Object.values(parts).reduce((a, b) => a + b);
      };
      expect(dealt(play(s, 'OG_116'))).toBe(9);
      const kobold = putMinion(s, 0, KOBOLD);
      kobold.baseHealth = 40;
      const more = play(s, 'OG_116');
      expect(dealt(more) + get(more, kobold)!.damage).toBe(10);
    });
    expect(hitWho.size).toBe(4);
  });

  it('Spreading Madness does not waste hits on a minion that is already dying', () => {
    seeds(30, (seed) => {
      const s = game('WARLOCK');
      s.rngState = seed;
      const wisp = putMinion(s, 1, WISP);
      const after = play(s, 'OG_116');
      expect(60 - after.players[0].hp - after.players[1].hp).toBe(get(after, wisp) ? 9 : 8);
    });
  });

  it('DOOM! destroys every minion and draws a card for each, before their Deathrattles', () => {
    const s = game('WARLOCK');
    putMinion(s, 0, 'OG_241');
    putMinion(s, 1, OGRE);
    putMinion(s, 1, 'VAN_EX1_012').divineShield = true; // Bloodmage Thalnos draws for the other side
    const deck = s.players[0].deck.length;
    const after = play(s, 'OG_239');
    expect([ids(after, 0), ids(after, 1)]).toEqual([['OG_241a'], []]);
    expect([deck - after.players[0].deck.length, handIds(after, 0).length, handIds(after, 1).length]).toEqual([3, 3, 1]);
    const order = after.log.slice(s.log.length).filter((e) => e.type === 'draw' || e.type === 'minionDies').map((e) => e.type);
    expect(order.slice(0, 4)).toEqual(['draw', 'draw', 'draw', 'minionDies']);
    expect(handIds(play(game('WARLOCK'), 'OG_239'), 0)).toEqual([]);
  });

  it('Possessed Villager leaves a 1/1 Shadowbeast', () => {
    const s = game('WARLOCK');
    hit(s, putMinion(s, 0, 'OG_241').iid, 1);
    expect([ids(s, 0), stats(s.players[0].board[0])]).toEqual([['OG_241a'], [1, 1]]);
  });
});

describe('Warrior', () => {
  it('Tentacles for Arms comes back to the hand as it was printed, unless the hand is full', () => {
    let s = game('WARRIOR');
    equip(s, 0, 'OG_033', 5, 1);
    const broken = attack(s, HERO_ATTACKER, face(1));
    expect([weapon(broken), handIds(broken, 0)]).toEqual([null, ['OG_033']]);
    expect(weapon(play(broken, 'OG_033'))).toEqual(['OG_033', 2, 2]);
    expect(handIds(play(s, AXE), 0)).toEqual(['OG_033']); // replaced
    s.players[0].hand = [];
    for (let i = 0; i < 10; i++) giveCard(s, 0, WISP);
    s = attack(s, HERO_ATTACKER, face(1));
    expect(handIds(s, 0)).toEqual(Array(10).fill(WISP));
  });

  it('Tentacles for Arms destroyed by the other side goes back to its owner', () => {
    const s = end(game('WARRIOR'));
    equip(s, 0, 'OG_033', 2, 2);
    s.players[0].hand = [];
    const after = play(s, 'VAN_EX1_066'); // Acidic Swamp Ooze
    expect([weapon(after), handIds(after, 0)]).toEqual([null, ['OG_033']]);
  });

  it('Ravaging Ghoul hurts all other minions at once', () => {
    const s = game('WARRIOR');
    const [mine, theirs] = [putMinion(s, 0, YETI), putMinion(s, 1, YETI)];
    putMinion(s, 1, WISP);
    const after = play(s, 'OG_149');
    expect([get(after, mine)!.damage, get(after, theirs)!.damage, ids(after, 1)]).toEqual([1, 1, [YETI]]);
    expect(stats(after.players[0].board[1])).toEqual([3, 3]);
    expect([after.players[0].hp, after.players[1].hp]).toEqual([30, 30]);
  });

  it('Bloodhoof Brave has Taunt, and 3 more Attack while damaged', () => {
    const s = play(game('WARRIOR'), 'OG_218');
    const brave = s.players[0].board[0];
    expect([brave.taunt, stats(brave)]).toEqual([true, [2, 6]]);
    hit(s, brave.iid, 1);
    expect(stats(get(s, brave))).toEqual([5, 5]);
  });

  it('Malkorok equips any weapon of the pool, and sets off the Deathrattle of the one it replaces', () => {
    const seen = new Set<string>();
    seeds(200, (seed) => {
      const s = game('WARRIOR');
      s.rngState = seed * 7919;
      seen.add(play(s, 'OG_220').players[0].weapon!.cardId);
    });
    const weapons = poolCards('OG').filter((d) => d.type === 'WEAPON').map((d) => d.id);
    expect([...seen].every((id) => weapons.includes(id))).toBe(true);
    expect(seen.size).toBeGreaterThan(20);
    const s = game('WARRIOR');
    equip(s, 0, 'OG_033', 2, 2);
    expect(handIds(play(s, 'OG_220'), 0)).toEqual(['OG_033']);
  });

  it('Blood Warriors copies your damaged minions as new cards', () => {
    const s = game('WARRIOR');
    const [hurt, other] = [putMinion(s, 0, OGRE), putMinion(s, 0, YETI)];
    putMinion(s, 0, RAPTOR);
    putMinion(s, 1, 'VAN_EX1_105').damage = 1;
    Object.assign(hurt, { damage: 2, buffAttack: 3 });
    other.damage = 1;
    const after = play(s, 'OG_276');
    expect(handIds(after, 0)).toEqual([OGRE, YETI]);
    expect(stats(play(after, OGRE).players[0].board.at(-1))).toEqual([6, 7]);
    expect(canPlay(game('WARRIOR'), 'OG_276')).toBe(true); // the launch data asks for nothing
    for (let i = 0; i < 9; i++) giveCard(s, 0, WISP);
    expect(handIds(play(s, 'OG_276'), 0)).toHaveLength(10);
  });

  it('N\'Zoth\'s First Mate equips a 1/3 Rusty Hook', () => {
    expect(weapon(play(game('WARRIOR'), 'OG_312'))).toEqual(['OG_058', 1, 3]);
  });

  it('Blood To Ichor leaves you a 2/2 Slime only if the minion lives', () => {
    const s = game('WARRIOR');
    const [yeti, wisp, shielded] = [putMinion(s, 1, YETI), putMinion(s, 1, WISP), putMinion(s, 1, WISP)];
    shielded.divineShield = true;
    const lives = play(s, 'OG_314', at(yeti));
    expect([get(lives, yeti)!.damage, ids(lives, 0), stats(lives.players[0].board[0])]).toEqual([1, ['OG_314b'], [2, 2]]);
    expect(ids(play(s, 'OG_314', at(wisp)), 0)).toEqual([]);
    expect(ids(play(s, 'OG_314', at(shielded)), 0)).toEqual(['OG_314b']);
    // Acidmaw destroys whatever is hurt, and what it hurts sets off its own triggers first.
    const acolyte = putMinion(s, 0, ACOLYTE);
    putMinion(s, 0, 'AT_063');
    s.players[0].hand = [];
    const after = play(s, 'OG_314', at(acolyte));
    expect([ids(after, 0), handIds(after, 0)]).toEqual([['AT_063'], [YETI]]);
  });

  it('Bloodsail Cultist needs another Pirate and a weapon', () => {
    const s = game('WARRIOR');
    equip(s, 0, AXE, 3, 2);
    putMinion(s, 1, PIRATE);
    expect(weapon(play(s, 'OG_315'))).toEqual([AXE, 3, 2]);
    putMinion(s, 0, PIRATE);
    expect(weapon(play(s, 'OG_315'))).toEqual([AXE, 4, 3]);
    putMinion(s, 0, BRANN);
    expect(weapon(play(s, 'OG_315'))).toEqual([AXE, 5, 4]);
    s.players[0].weapon = null;
    expect(weapon(play(s, 'OG_315'))).toBeNull();
  });
});
