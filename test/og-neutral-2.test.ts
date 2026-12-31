import { describe, expect, it } from 'vitest';
import { silence, steal } from '../src/engine/effects/primitives';
import { legalActions } from '../src/engine/game';
import type { CardClass, GameState } from '../src/engine/types';
import { at, attack, AXE, canAttack, costIn, end, FIREBALL, get, giveCard, handIds, hit, ids, MOONFIRE, OGRE, play, putMinion, RAPTOR, ready, stats, targetsOf, WISP, YETI } from './cardkit';

const game = (cls: CardClass = 'MAGE', foe: CardClass = 'WARRIOR'): GameState => { const s = ready(cls, foe); s.pool = 'OG'; return s; };
const last = (s: GameState, p: 0 | 1 = 0) => s.players[p].board.at(-1)!;
const deckOf = (s: GameState, p: 0 | 1, ...cards: string[]) => { s.players[p].deck = cards.map((cardId) => ({ iid: s.nextIid++, cardId, costMod: 0 })); };
/** To the start of player 0's next turn. */
const round = (s: GameState) => end(end(s));
const DRAKE = 'OG_320', WHELP = 'BRM_004'; // Midnight Drake, Twilight Whelp

describe('Plain bodies', () => {
  it.each([["Am'gam Rager", 'OG_248', [1, 5]], ['Duskboar', 'OG_326', [4, 1]]])('%s has its launch stats', (_, id, want) => {
    expect(stats(last(play(game(), id)))).toEqual(want);
  });

  it('Twisted Worgen cannot be chosen by the enemy until it attacks', () => {
    let s = game();
    const w = putMinion(s, 1, 'OG_247');
    expect([stats(w), targetsOf(s, FIREBALL)]).toEqual([[3, 1], expect.not.arrayContaining([at(w)])]);
    s = end(s);
    s = attack(s, w, { kind: 'hero', player: 0 });
    expect(get(s, w)!.stealth).toBe(false);
  });

  it('Squirming Tentacle has Taunt', () => {
    const s = game();
    const t = putMinion(s, 1, 'OG_327'), yeti = putMinion(s, 0, YETI);
    putMinion(s, 1, WISP);
    const targets = legalActions(s, 0).flatMap((a) => (a.type === 'ATTACK' && a.attacker === yeti.iid ? [a.target] : []));
    expect([stats(t), targets]).toEqual([[2, 4], [at(t)]]);
  });

  it('Soggoth has Taunt, and neither spells nor Hero Powers can target it', () => {
    const s = game();
    const sog = putMinion(s, 1, 'OG_340'), wisp = putMinion(s, 1, WISP);
    expect([stats(sog), sog.taunt]).toEqual([[5, 9], true]);
    expect(targetsOf(s, FIREBALL)).toContainEqual(at(wisp));
    expect(targetsOf(s, FIREBALL)).not.toContainEqual(at(sog));
    const power = legalActions(s, 0).flatMap((a) => (a.type === 'POWER' ? [a.target] : []));
    expect(power).toContainEqual(at(wisp));
    expect(power).not.toContainEqual(at(sog));
    expect(targetsOf(s, 'VAN_EX1_002')).toContainEqual(at(sog)); // The Black Knight
  });
});

describe('Battlecries', () => {
  it('Eater of Secrets destroys every enemy Secret, sets none off, and grows for each', () => {
    let s = game('MAGE', 'MAGE');
    s.players[0].secrets = ['VAN_EX1_289'];
    s.players[1].secrets = ['VAN_EX1_294', 'VAN_EX1_295']; // Mirror Entity, Ice Block
    s.players[1].ruledOut = [['VAN_EX1_287'], []];
    s = play(s, 'OG_254');
    expect(stats(last(s))).toEqual([4, 6]);
    expect([s.players[0].secrets.length, s.players[1].secrets, s.players[1].board, s.players[1].ruledOut]).toEqual([1, [], [], undefined]);
    expect(stats(last(play(s, 'OG_254')))).toEqual([2, 4]);
  });

  it('Cult Apothecary restores 2 Health for each enemy minion, all at once', () => {
    let s = game();
    s.players[0].hp = 20;
    putMinion(s, 0, YETI);
    for (let i = 0; i < 3; i++) putMinion(s, 1, WISP);
    s = play(s, 'OG_295');
    expect([s.players[0].hp, s.log.filter((e) => e.type === 'heal').length]).toEqual([26, 1]);
    const alone = game();
    alone.players[0].hp = 20;
    expect(play(alone, 'OG_295').players[0].hp).toBe(20);
  });

  it('Midnight Drake counts the other cards in hand', () => {
    const s = game();
    for (let i = 0; i < 4; i++) giveCard(s, 0, YETI);
    expect(stats(last(play(s, DRAKE)))).toEqual([5, 4]);
    expect(stats(last(play(game(), DRAKE)))).toEqual([1, 4]);
  });

  it('Cyclopian Horror gains Health for enemy minions only', () => {
    const s = game();
    putMinion(s, 0, YETI);
    putMinion(s, 1, WISP);
    putMinion(s, 1, WISP);
    const m = last(play(s, 'OG_337'));
    expect([stats(m), m.taunt]).toEqual([[3, 5], true]);
  });
});

describe('Deathrattles', () => {
  it('Infested Tauren has Taunt and leaves a 2/2 Slime', () => {
    const s = game();
    const t = putMinion(s, 0, 'OG_249');
    expect([stats(t), t.taunt]).toEqual([[2, 3], true]);
    hit(s, t.iid, 3);
    expect([ids(s, 0), stats(last(s))]).toEqual([['OG_249a'], [2, 2]]);
  });

  it('Twilight Summoner leaves a 5/5, unless silenced', () => {
    const s = game();
    const a = putMinion(s, 1, 'OG_272'), b = putMinion(s, 0, 'OG_272');
    silence(s, b);
    hit(s, a.iid, 1);
    hit(s, b.iid, 1);
    expect([ids(s, 1), stats(last(s, 1)), ids(s, 0)]).toEqual([['OG_272t'], [5, 5], []]);
  });

  it('Polluted Hoarder draws a card for its owner', () => {
    const s = game();
    hit(s, putMinion(s, 1, 'OG_323').iid, 2);
    expect([s.players[0].hand.length, s.players[1].hand.length]).toEqual([0, 1]);
  });

  it("Spawn of N'Zoth gives its own side +1/+1", () => {
    const s = game();
    const spawn = putMinion(s, 0, 'OG_256'), wisp = putMinion(s, 0, WISP), foe = putMinion(s, 1, WISP);
    hit(s, spawn.iid, 2);
    expect([stats(wisp), stats(foe)]).toEqual([[2, 2], [1, 1]]);
  });

  it("Spawn of N'Zoth saves a minion that an older Deathrattle brought to 0 Health", () => {
    const s = game();
    const ghoul = putMinion(s, 0, 'FP1_024'), spawn = putMinion(s, 0, 'OG_256'); // Unstable Ghoul
    const wisp = putMinion(s, 0, WISP);
    // Both die together, the Ghoul's 1 damage first.
    spawn.damage = 2;
    hit(s, ghoul.iid, 3);
    expect([ids(s, 0), stats(get(s, wisp))]).toEqual([[WISP], [2, 1]]);
  });

  it('Deathwing puts the Dragons in hand into play, with what they gained and without Battlecries', () => {
    const s = game();
    const dw = putMinion(s, 0, 'OG_317');
    for (const id of [WHELP, YETI, DRAKE]) giveCard(s, 0, id);
    s.players[0].hand[0].handAttack = 3;
    s.players[0].hand[0].handHealth = 3;
    giveCard(s, 1, DRAKE);
    hit(s, dw.iid, 12);
    expect([ids(s, 0), handIds(s, 0), handIds(s, 1)]).toEqual([[WHELP, DRAKE], [YETI], [DRAKE]]);
    expect(s.players[0].board.map(stats)).toEqual([[5, 4], [1, 4]]);
  });

  it('Deathwing keeps the Dragons that find no room in hand', () => {
    const s = game();
    const dw = putMinion(s, 0, 'OG_317');
    for (let i = 0; i < 5; i++) putMinion(s, 0, WISP);
    for (let i = 0; i < 3; i++) giveCard(s, 0, DRAKE);
    hit(s, dw.iid, 12);
    expect([s.players[0].board.length, handIds(s, 0)]).toEqual([7, [DRAKE]]);
  });
});

describe('Start of turn', () => {
  it('Scaled Nightmare doubles its Attack, buffs included, on its own turn only', () => {
    let s = game();
    const m = putMinion(s, 0, 'OG_271');
    s = end(s);
    expect(stats(get(s, m))).toEqual([2, 8]);
    s = play(end(s), 'VAN_CS2_087', at(m)); // Blessing of Might
    expect(stats(get(s, m))).toEqual([7, 8]);
    expect(stats(get(round(s), m))).toEqual([14, 8]);
  });

  it('Ancient Harbinger fetches a minion that is printed at 10 Mana', () => {
    let s = game();
    putMinion(s, 0, 'OG_290');
    deckOf(s, 0, YETI, YETI, 'VAN_EX1_105', 'OG_317', YETI); // Mountain Giant is printed at 12
    s = round(s);
    expect([handIds(s, 0).sort(), s.players[0].deck.length]).toEqual([['OG_317', YETI].sort(), 3]);
    s = round(s);
    expect(handIds(s, 0)).toHaveLength(3);
  });

  it('Ancient Harbinger loses the card if the hand is full', () => {
    let s = game();
    putMinion(s, 0, 'OG_290');
    for (let i = 0; i < 10; i++) giveCard(s, 0, WISP);
    deckOf(s, 0, YETI, 'OG_317', YETI);
    s = round(s);
    expect([handIds(s, 0), s.players[0].deck.map((c) => c.cardId)]).toEqual([Array(10).fill(WISP), [YETI]]);
    expect(s.log.filter((e) => e.type === 'burn').map((e) => e.cardId)).toEqual(['OG_317', YETI]);
  });

  it('Nat, the Darkfisher gives the opponent an extra card about half the time, and his owner none', () => {
    const drawn = Array.from({ length: 60 }, (_, i) => {
      let s = game();
      s.rngState = 1000 + i * 7919;
      putMinion(s, 0, 'OG_338');
      s = end(s);
      const n = s.players[1].hand.length;
      expect(end(s).players[0].hand.length).toBe(1);
      return n;
    });
    const extra = drawn.filter((n) => n === 2).length;
    expect(drawn.every((n) => n === 1 || n === 2)).toBe(true);
    expect(extra).toBeGreaterThan(15);
    expect(extra).toBeLessThan(45);
  });
});

describe('Hogger, Doom of Elwynn', () => {
  it('summons a Gnoll with Taunt beside him each time he is hurt, the last time too', () => {
    let s = game();
    const h = putMinion(s, 0, 'OG_318'), yeti = putMinion(s, 0, YETI);
    s = play(s, MOONFIRE, at(h));
    expect([ids(s, 0), s.players[0].board[1].taunt, stats(s.players[0].board[1])]).toEqual([['OG_318', 'OG_318t', YETI], true, [2, 2]]);
    hit(s, h.iid, 9);
    expect(ids(s, 0)).toEqual(['OG_318t', 'OG_318t', YETI]);
    hit(s, yeti.iid, 1);
    expect(s.players[0].board).toHaveLength(3);
  });

  it('gets a Gnoll in a fight that kills him, for whoever owns him, but none when shielded or silenced', () => {
    let s = game();
    const h = putMinion(s, 1, 'OG_318'), ogre = putMinion(s, 0, OGRE);
    s = attack(s, ogre, at(h));
    expect(ids(s, 1)).toEqual(['OG_318t']);
    const t = game();
    const mine = putMinion(t, 1, 'OG_318');
    steal(t, mine, 0);
    mine.divineShield = true;
    hit(t, mine.iid, 1);
    expect(ids(t, 0)).toEqual(['OG_318']);
    hit(t, mine.iid, 1);
    expect(ids(t, 0)).toEqual(['OG_318', 'OG_318t']);
    silence(t, mine);
    hit(t, mine.iid, 1);
    expect(t.players[0].board).toHaveLength(2);
  });
});

describe('Blackwater Pirate', () => {
  it('makes your weapons cost 2 less, each of them, but never less than 0', () => {
    const s = game('WARRIOR');
    expect(costIn(s, 0, AXE)).toBe(2);
    const p = putMinion(s, 0, 'OG_322');
    expect([costIn(s, 0, AXE), costIn(s, 0, 'VAN_EX1_411'), costIn(s, 0, RAPTOR), costIn(s, 1, AXE)]).toEqual([0, 5, 2, 2]);
    putMinion(s, 0, 'OG_322');
    expect([costIn(s, 0, AXE), costIn(s, 0, 'VAN_EX1_411')]).toEqual([0, 3]);
    silence(s, p);
    expect(costIn(s, 0, 'VAN_EX1_411')).toBe(5);
    expect(canAttack(s, p)).toBe(true);
  });
});
