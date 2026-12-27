import { describe, expect, it } from 'vitest';
import { cardPool } from '../src/draft/cardPool';
import { allCards, apply, cardDef, effectiveCost, health, HERO_ATTACKER } from '../src/engine/game';
import type { GameState, Minion, PlayerId, Target } from '../src/engine/types';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const YETI = 'VAN_CS2_182';
const WISP = 'VAN_CS2_231';
const RAPTOR = 'VAN_CS2_172';
const OGRE = 'VAN_CS2_200';
const GOLEM = 'VAN_EX1_556';
const LEPER = 'VAN_EX1_029';
const ARCHER = 'VAN_CS2_189';
const FIREBALL = 'VAN_CS2_029';
const MOONFIRE = 'VAN_CS2_008';
const EXPLOSION = 'VAN_CS2_025';
const AXE = 'VAN_CS2_106';
const OOZE = 'VAN_EX1_066';
const COUNTERSPELL = 'VAN_EX1_287';
const VOIDWALKER = 'VAN_CS2_065';
const OWL = 'VAN_CS2_203';

function fresh(): GameState {
  const s = startGame('naxx');
  clearHand(s, 0);
  clearHand(s, 1);
  return s;
}
const at = (m: Minion): Target => ({ kind: 'minion', iid: m.iid });
const face = (p: PlayerId): Target => ({ kind: 'hero', player: p });
function play(s: GameState, id: string, target?: Target, p: PlayerId = 0): GameState {
  setMana(s, p, 10);
  return apply(s, { type: 'PLAY', player: p, iid: giveCard(s, p, id), target }).state;
}
const attack = (s: GameState, m: Minion | null, target: Target, p: PlayerId = 0) =>
  apply(s, { type: 'ATTACK', player: p, attacker: m ? m.iid : HERO_ATTACKER, target }).state;
const endTurn = (s: GameState) => apply(s, { type: 'END_TURN', player: s.active }).state;
const ids = (s: GameState, p: PlayerId) => s.players[p].board.map((m) => m.cardId);
const kill = (s: GameState, m: Minion, p: PlayerId = 0) => play(s, FIREBALL, at(m), p);

describe('Naxxramas data', () => {
  it('has the 30 cards with their July 2014 stats', () => {
    const naxx = allCards().filter((c) => c.set === 'NAXX' && c.collectible);
    expect(naxx).toHaveLength(30);
    expect(cardDef('FP1_012')).toMatchObject({ cost: 5, attack: 3, health: 5 });
    expect(cardDef('FP1_025')).toMatchObject({ cost: 2 });
    expect(cardDef('FP1_021')).toMatchObject({ attack: 4, durability: 2 });
    expect(cardDef('FP1_028').text).toContain('+1/+1');
  });

  it('stays out of Classic drafts', () => {
    expect(cardPool('MAGE').some((c) => c.set === 'NAXX')).toBe(false);
  });
});

describe('Naxxramas neutral minions', () => {
  it('Zombie Chow heals the enemy hero when it dies', () => {
    let s = fresh();
    s.players[1].hp = 20;
    s = kill(s, putMinion(s, 0, 'FP1_001'));
    expect(s.players[1].hp).toBe(25);
  });

  it('Undertaker grows when you summon a Deathrattle minion, not other minions', () => {
    let s = fresh();
    const u = putMinion(s, 0, 'FP1_028');
    s = play(s, LEPER);
    s = play(s, RAPTOR);
    const grown = s.players[0].board.find((m) => m.iid === u.iid)!;
    expect([grown.attack, health(grown)]).toEqual([2, 3]);
  });

  it('Haunted Creeper leaves two Spectral Spiders', () => {
    let s = fresh();
    s = kill(s, putMinion(s, 0, 'FP1_002'));
    expect(ids(s, 0)).toEqual(['FP1_002t', 'FP1_002t']);
  });

  it('Echoing Ooze copies itself, buffs included, at the end of the turn', () => {
    let s = fresh();
    s = play(s, 'FP1_003');
    const ooze = s.players[0].board[0];
    ooze.buffAttack = 2;
    expect(s.players[0].board).toHaveLength(1);
    s = endTurn(s);
    expect(ids(s, 0)).toEqual(['FP1_003', 'FP1_003']);
    expect(s.players[0].board.map((m) => m.attack)).toEqual([3, 3]);
    s = endTurn(endTurn(s));
    expect(s.players[0].board).toHaveLength(2);
  });

  it('Echoing Ooze makes no copy once it has died', () => {
    let s = fresh();
    s = play(s, 'FP1_003');
    s = kill(s, s.players[0].board[0]);
    s = endTurn(s);
    expect(s.players[0].board).toHaveLength(0);
  });

  it('Mad Scientist puts a Secret from the deck into play', () => {
    let s = fresh();
    s.players[0].deck.push({ iid: s.nextIid++, cardId: COUNTERSPELL, costMod: 0 });
    const deck = s.players[0].deck.length;
    s = kill(s, putMinion(s, 0, 'FP1_004'));
    expect(s.players[0].secrets).toEqual([COUNTERSPELL]);
    expect(s.players[0].deck).toHaveLength(deck - 1);
  });

  it('Nerubian Egg hatches a 4/4 Nerubian', () => {
    let s = fresh();
    s = kill(s, putMinion(s, 0, 'FP1_007'));
    expect(ids(s, 0)).toEqual(['FP1_007t']);
    expect(s.players[0].board[0].attack).toBe(4);
  });

  it("Nerub'ar Weblord makes Battlecry minions cost 2 more on both sides", () => {
    const s = fresh();
    putMinion(s, 1, 'FP1_017');
    const archer = giveCard(s, 0, ARCHER);
    const raptor = giveCard(s, 0, RAPTOR);
    const hand = (iid: number) => s.players[0].hand.find((h) => h.iid === iid)!;
    expect(effectiveCost(s, 0, hand(archer))).toBe(3);
    expect(effectiveCost(s, 0, hand(raptor))).toBe(2);
  });

  it('Unstable Ghoul damages every minion when it dies', () => {
    let s = fresh();
    const wisp = putMinion(s, 1, WISP);
    const yeti = putMinion(s, 0, YETI);
    const ghoul = putMinion(s, 1, 'FP1_024');
    expect(ghoul.taunt).toBe(true);
    s = kill(s, ghoul);
    expect(s.players[1].board.some((m) => m.iid === wisp.iid)).toBe(false);
    expect(health(s.players[0].board.find((m) => m.iid === yeti.iid)!)).toBe(4);
  });

  it('Shade of Naxxramas grows at the start of its turns only', () => {
    let s = fresh();
    s = play(s, 'FP1_005');
    expect(s.players[0].board[0].stealth).toBe(true);
    s = endTurn(s);
    expect(s.players[0].board[0].attack).toBe(2);
    s = endTurn(s);
    expect([s.players[0].board[0].attack, health(s.players[0].board[0])]).toEqual([3, 3]);
  });

  it('Deathlord pulls a minion from the opponent deck into play', () => {
    let s = fresh();
    s.players[1].deck = [{ iid: s.nextIid++, cardId: OGRE, costMod: 0 }];
    const dl = putMinion(s, 0, 'FP1_009');
    expect(dl.taunt).toBe(true);
    s = play(s, 'VAN_CS2_022', at(dl));
    expect(ids(s, 1)).toEqual([]);
    const s2 = fresh();
    s2.players[1].deck = [{ iid: s2.nextIid++, cardId: OGRE, costMod: 0 }];
    const dl2 = putMinion(s2, 0, 'FP1_009');
    dl2.damage = 7;
    const r = play(s2, MOONFIRE, at(dl2));
    expect(ids(r, 1)).toEqual([OGRE]);
    expect(r.players[1].deck).toHaveLength(0);
  });

  it('Stoneskin Gargoyle heals itself at the start of its turn', () => {
    let s = fresh();
    const g = putMinion(s, 0, 'FP1_027');
    s = play(s, MOONFIRE, at(g));
    s = play(s, MOONFIRE, at(s.players[0].board[0]));
    expect(health(s.players[0].board[0])).toBe(2);
    s = endTurn(s);
    expect(health(s.players[0].board[0])).toBe(2);
    s = endTurn(s);
    expect(health(s.players[0].board[0])).toBe(4);
  });

  it('Dancing Swords gives the opponent a card when it dies', () => {
    let s = fresh();
    s = kill(s, putMinion(s, 0, 'FP1_029'));
    expect(s.players[1].hand).toHaveLength(1);
  });

  it('Wailing Soul silences your other minions only', () => {
    let s = fresh();
    const mine = putMinion(s, 0, 'FP1_009');
    const theirs = putMinion(s, 1, 'FP1_009');
    s = play(s, 'FP1_016');
    expect(s.players[0].board.find((m) => m.iid === mine.iid)!.silenced).toBe(true);
    expect(s.players[1].board.find((m) => m.iid === theirs.iid)!.silenced).toBe(false);
    expect(s.players[0].board.find((m) => m.cardId === 'FP1_016')!.silenced).toBe(false);
  });

  it('Baron Rivendare doubles your Deathrattles but not the enemy ones', () => {
    let s = fresh();
    putMinion(s, 0, 'FP1_031');
    s = kill(s, putMinion(s, 0, GOLEM));
    expect(ids(s, 0)).toEqual(['FP1_031', 'VAN_skele21', 'VAN_skele21']);
    s = kill(s, putMinion(s, 1, GOLEM));
    expect(ids(s, 1)).toEqual(['VAN_skele21']);
  });

  it('Baron Rivendare dying with the minion doubles nothing', () => {
    let s = fresh();
    for (const m of [putMinion(s, 0, 'FP1_031'), putMinion(s, 0, LEPER)]) m.damage = health(m) - 1;
    s = endTurn(s);
    s = play(s, EXPLOSION, undefined, 1);
    expect(s.players[0].hp).toBe(30);
    expect(s.players[1].hp).toBe(28);
  });

  it('Spectral Knight cannot be targeted by spells', () => {
    const s = fresh();
    putMinion(s, 1, 'FP1_008');
    setMana(s, 0, 4);
    const fb = giveCard(s, 0, FIREBALL);
    const targets = s.players[1].board.map((m) => m.iid);
    expect(() => apply(s, { type: 'PLAY', player: 0, iid: fb, target: { kind: 'minion', iid: targets[0] } })).toThrow();
  });

  it('Sludge Belcher leaves a 1/2 Taunt Slime', () => {
    let s = fresh();
    s = kill(s, putMinion(s, 0, 'FP1_012'));
    expect(ids(s, 0)).toEqual(['FP1_012t']);
    expect(s.players[0].board[0].taunt).toBe(true);
  });

  it('Stalagg and Feugen summon Thaddius once both have died, in either order', () => {
    let s = fresh();
    const fe = putMinion(s, 0, 'FP1_015');
    fe.damage = 1;
    s = kill(s, fe);
    expect(ids(s, 0)).toEqual([]);
    s = kill(s, putMinion(s, 0, 'FP1_014'));
    expect(ids(s, 0)).toEqual(['FP1_014t']);
    expect(s.players[0].board[0].attack).toBe(11);
  });

  it('Loatheb makes enemy spells cost 5 more for one turn', () => {
    let s = fresh();
    s = play(s, 'FP1_030');
    s = endTurn(s);
    const fb = giveCard(s, 1, MOONFIRE);
    expect(effectiveCost(s, 1, s.players[1].hand.find((h) => h.iid === fb)!)).toBe(5);
    s = endTurn(endTurn(s));
    expect(effectiveCost(s, 1, s.players[1].hand.find((h) => h.iid === fb)!)).toBe(0);
  });

  it('Maexxna destroys any minion it damages', () => {
    let s = fresh();
    const mx = putMinion(s, 0, 'FP1_010');
    putMinion(s, 1, OGRE);
    s = attack(s, mx, at(s.players[1].board[0]));
    expect(s.players[1].board).toHaveLength(0);
  });

  it("Kel'Thuzad brings back friendly minions that died this turn", () => {
    let s = fresh();
    putMinion(s, 0, 'FP1_013');
    s = kill(s, putMinion(s, 0, YETI));
    s = kill(s, putMinion(s, 1, RAPTOR));
    s = endTurn(s);
    expect(ids(s, 0)).toEqual(['FP1_013', YETI]);
    expect(ids(s, 1)).toEqual([]);
  });

  it("Kel'Thuzad also works on the opponent's turn", () => {
    let s = fresh();
    putMinion(s, 0, 'FP1_013');
    s = endTurn(s);
    s = kill(s, putMinion(s, 0, YETI), 1);
    s = endTurn(s);
    expect(ids(s, 0)).toEqual(['FP1_013', YETI]);
  });
});

describe('Naxxramas class cards', () => {
  it('Webspinner gives a random Beast card', () => {
    let s = fresh();
    s = kill(s, putMinion(s, 0, 'FP1_011'));
    expect(s.players[0].hand).toHaveLength(1);
    const beast = cardDef(s.players[0].hand[0].cardId);
    expect(beast).toMatchObject({ race: 'BEAST', collectible: true });
  });

  it('Duplicate puts two copies of a dying minion into hand on the opponent turn', () => {
    let s = fresh();
    s.players[1].secrets = ['FP1_018'];
    s = kill(s, putMinion(s, 1, YETI));
    expect(s.players[1].hand.map((h) => h.cardId)).toEqual([YETI, YETI]);
    expect(s.players[1].secrets).toEqual([]);
  });

  it('Poison Seeds turns every minion into a 2/2 Treant, after Deathrattles', () => {
    let s = fresh();
    putMinion(s, 0, YETI);
    putMinion(s, 1, GOLEM);
    putMinion(s, 1, RAPTOR);
    s = play(s, 'FP1_019');
    expect(ids(s, 0)).toEqual(['FP1_019t']);
    expect(ids(s, 1)).toEqual(['VAN_skele21', 'FP1_019t', 'FP1_019t']);
  });

  it('Avenge buffs a surviving friendly minion, and waits when none is left', () => {
    let s = fresh();
    s.players[1].secrets = ['FP1_020'];
    const lone = putMinion(s, 1, WISP);
    s = kill(s, lone);
    expect(s.players[1].secrets).toEqual(['FP1_020']);
    const yeti = putMinion(s, 1, YETI);
    s = kill(s, putMinion(s, 1, WISP));
    const buffed = s.players[1].board.find((m) => m.iid === yeti.iid)!;
    expect([buffed.attack, health(buffed)]).toEqual([7, 7]);
    expect(s.players[1].secrets).toEqual([]);
  });

  it('Death\'s Bite hits every minion when it breaks, and when it is destroyed', () => {
    let s = fresh();
    s = endTurn(s);
    s = play(s, 'FP1_021', undefined, 1);
    s.players[1].weapon!.durability = 1;
    const wisp = putMinion(s, 0, WISP);
    const raptor = putMinion(s, 1, RAPTOR);
    s = attack(s, null, face(0), 1);
    expect(s.players[1].weapon).toBeNull();
    expect(s.players[0].board.some((m) => m.iid === wisp.iid)).toBe(false);
    expect(health(s.players[1].board.find((m) => m.iid === raptor.iid)!)).toBe(1);
    s = play(s, 'FP1_021', undefined, 1);
    s = play(s, AXE, undefined, 1);
    expect(s.players[1].board).toHaveLength(0);
    s = endTurn(s);
    putMinion(s, 1, WISP);
    s.players[1].weapon = { cardId: 'FP1_021', attack: 4, durability: 2 };
    s = play(s, OOZE);
    expect(s.players[1].board).toHaveLength(0);
  });

  it('Voidcaller puts a Demon from hand into play', () => {
    let s = fresh();
    giveCard(s, 0, VOIDWALKER);
    giveCard(s, 0, YETI);
    s = kill(s, putMinion(s, 0, 'FP1_022'));
    expect(ids(s, 0)).toEqual([VOIDWALKER]);
    expect(s.players[0].hand.map((h) => h.cardId)).toEqual([YETI]);
  });

  it('Dark Cultist gives a random friendly minion +3 Health', () => {
    let s = fresh();
    const wisp = putMinion(s, 0, WISP);
    s = kill(s, putMinion(s, 0, 'FP1_023'));
    expect(health(s.players[0].board.find((m) => m.iid === wisp.iid)!)).toBe(4);
  });

  it('Reincarnate returns a minion fresh, without buffs or silence, and runs its Deathrattle', () => {
    let s = fresh();
    const golem = putMinion(s, 1, GOLEM);
    golem.buffAttack = 5;
    golem.damage = 2;
    s = play(s, 'FP1_025', at(golem));
    expect(ids(s, 1)).toEqual(['VAN_skele21', GOLEM]);
    const back = s.players[1].board[1];
    expect([back.attack, health(back)]).toEqual([2, 3]);
    const lord = putMinion(s, 0, 'FP1_009');
    s = play(s, OWL, at(lord));
    s.players[1].deck = [];
    s = play(s, 'FP1_025', at(s.players[0].board.find((m) => m.cardId === 'FP1_009')!));
    const dl = s.players[0].board.find((m) => m.cardId === 'FP1_009')!;
    expect([dl.silenced, dl.taunt]).toEqual([false, true]);
  });

  it("Anub'ar Ambusher returns a random friendly minion to hand", () => {
    let s = fresh();
    putMinion(s, 0, YETI);
    s = kill(s, putMinion(s, 0, 'FP1_026'));
    expect(s.players[0].board).toHaveLength(0);
    expect(s.players[0].hand.map((h) => h.cardId)).toEqual([YETI]);
  });

  it('Avenge and Duplicate are each a secret the engine knows', () => {
    let s = fresh();
    s = endTurn(s);
    s = play(s, 'FP1_020', undefined, 1);
    s = play(s, 'FP1_018', undefined, 1);
    expect(s.players[1].secrets).toEqual(['FP1_020', 'FP1_018']);
    s = endTurn(s);
    putMinion(s, 1, WISP);
    s = kill(s, putMinion(s, 1, RAPTOR));
    expect(s.players[1].secrets).toEqual([]);
    expect(s.players[1].hand.filter((h) => h.cardId === RAPTOR)).toHaveLength(2);
    expect(s.players[1].board[0].attack).toBe(4);
  });
});
