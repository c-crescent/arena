import { afterEach, describe, expect, it } from 'vitest';
import { cardPool } from '../src/draft/cardPool';
import { cardRating } from '../src/draft/judge';
import { allCards, cardDef, PLAYABLE_CLASSES } from '../src/engine/data';
import { apply, effectiveCost, legalActions, newGame } from '../src/engine/game';
import { processDeaths } from '../src/engine/events';
import { damageMinion } from '../src/engine/effects/primitives';
import { health } from '../src/engine/state';
import type { CardClass, GameState, Target } from '../src/engine/types';
import { randomPolicy } from '../src/ai/policy';
import { createPolicy } from '../src/ai/planner';
import { breathe, clearHand, deck30, giveCard, putMinion, setMana, startGame } from './helpers';

afterEach(breathe);

const YETI = 'VAN_CS2_182', DRAKE = 'VAN_EX1_284', WISP = 'VAN_CS2_231', BOAR = 'VAN_CS2_171', RECRUIT = 'VAN_CS2_101t';

function ready(cls: CardClass = 'MAGE', foe: CardClass = 'WARRIOR'): GameState {
  const s = startGame('tgt', [cls, foe]);
  s.pool = 'TGT';
  clearHand(s, 0);
  clearHand(s, 1);
  setMana(s, 0, 10);
  return s;
}
const hero = (player: 0 | 1): Target => ({ kind: 'hero', player });
const at = (m: { iid: number }): Target => ({ kind: 'minion', iid: m.iid });
function play(from: GameState, cardId: string, target?: Target, choice?: number): GameState {
  const s = structuredClone(from);
  const iid = giveCard(s, s.active, cardId);
  return apply(s, { type: 'PLAY', player: s.active, iid, target, choice }).state;
}
const power = (s: GameState, target?: Target, choice?: number) => apply(s, { type: 'POWER', player: s.active, target, choice }).state;
const end = (s: GameState) => apply(s, { type: 'END_TURN', player: s.active }).state;
const attack = (s: GameState, attacker: number, target: Target) => apply(s, { type: 'ATTACK', player: s.active, attacker, target }).state;
const names = (s: GameState, p: 0 | 1 = 0) => s.players[p].board.map((m) => m.cardId);
const hand = (s: GameState, p: 0 | 1 = 0) => s.players[p].hand.map((h) => h.cardId);
const stats = (s: GameState, i = 0, p: 0 | 1 = 0) => { const m = s.players[p].board[i]; return [m.attack, health(m)]; };
const hit = (s: GameState, iid: number, n: number) => { damageMinion(s, s.players.flatMap((p) => p.board).find((m) => m.iid === iid)!, n); processDeaths(s); };
const stack = (s: GameState, p: 0 | 1, ...ids: string[]) => { s.players[p].deck = ids.map((cardId, i) => ({ iid: 5000 + p * 100 + i, cardId, costMod: 0 })); };
// A Joust is won with an expensive minion against a cheap one, and lost the other way round.
const jousting = (s: GameState, won: boolean) => { stack(s, 0, won ? DRAKE : WISP); stack(s, 1, won ? WISP : DRAKE); return s; };
// The minion is on the board, ready, when the Hero Power is used.
function inspired(cardId: string, cls: CardClass = 'PALADIN', prepare: (s: GameState) => void = () => {}): GameState {
  const s = ready(cls);
  putMinion(s, 0, cardId);
  prepare(s);
  return power(s, cls === 'MAGE' ? hero(1) : undefined);
}

describe('The Grand Tournament', () => {
  it('has 132 cards at their launch stats, all rated', () => {
    expect(allCards().filter((c) => c.set === 'TGT' && c.collectible)).toHaveLength(132);
    expect(cardDef('AT_075')).toMatchObject({ cost: 3, attack: 2, health: 4 });
    expect(cardDef('AT_034')).toMatchObject({ cost: 4, durability: 3 });
    expect(cardDef('AT_093').spellDamage).toBe(1);
    for (const cls of PLAYABLE_CLASSES) for (const c of cardPool(cls, 'TGT')) expect(() => cardRating(c.id)).not.toThrow();
  });

  it('rates its cards higher in the decks the sheet names', () => {
    const held = (id: string, n: number) => Array<string>(n).fill(id);
    expect([0, 7, 9].map((n) => cardRating('AT_112', held('VAN_EX1_563', n)))).toEqual([3, 4, 5]);
    expect([0, 2, 4].map((n) => cardRating('AT_079', held('VAN_EX1_130', n)))).toEqual([3, 4, 5]);
    expect([0, 3, 5].map((n) => cardRating('AT_068', held('VAN_CS2_179', n)))).toEqual([1, 2, 3]);
    expect([0, 2, 4].map((n) => cardRating('AT_131', held('VAN_CS2_087', n)))).toEqual([4, 5, 5]);
    expect([0, 8, 10].map((n) => cardRating('AT_121', held('VAN_EX1_015', n)))).toEqual([2, 3, 4]);
    expect([0, 4, 6].map((n) => cardRating('AT_061', held('VAN_DS1_185', n)))).toEqual([1, 2, 3]);
    expect([0, 4, 6].map((n) => cardRating('AT_093', held('VAN_CS2_029', n)))).toEqual([2, 3, 4]);
  });

  it('jousts by cost, and keeps both cards in their decks', () => {
    const won = play(jousting(ready(), true), 'AT_133');
    expect([stats(won), won.players[0].deck.length]).toEqual([[2, 3], 1]);
    expect(stats(play(jousting(ready(), false), 'AT_133'))).toEqual([1, 2]);
    const tie = ready();
    stack(tie, 0, YETI);
    stack(tie, 1, YETI);
    expect(stats(play(tie, 'AT_133'))).toEqual([1, 2]);
    expect(play(jousting(ready(), true), 'AT_108').players[0].board[0].charge).toBe(true);
    const jouster = play(jousting(ready(), true), 'AT_112').players[0].board[0];
    expect([jouster.taunt, jouster.divineShield]).toEqual([true, true]);
  });

  it('jousts for its class cards', () => {
    const hurt = jousting(ready('PALADIN'), true);
    hurt.players[0].hp = 10;
    expect(play(hurt, 'AT_104').players[0].hp).toBe(17);
    expect(play(jousting(ready('PALADIN'), true), 'AT_077').players[0].weapon!.durability).toBe(3);
    expect(hand(play(jousting(ready('HUNTER'), true), 'AT_058'))).toEqual([DRAKE]);
    expect(hand(play(jousting(ready('HUNTER'), false), 'AT_058'))).toEqual([]);
    const s = jousting(ready('SHAMAN'), true);
    s.players[0].hp = 10;
    expect(play(s, 'AT_048', hero(0)).players[0].hp).toBe(24);
    const k = ready();
    const skeleton = putMinion(k, 0, 'AT_128');
    jousting(k, true);
    hit(k, skeleton.iid, 9);
    expect(hand(k)).toEqual(['AT_128']);
  });

  it('inspires only its owner, after the Hero Power', () => {
    expect(stats(inspired('AT_082'))).toEqual([2, 2]);
    expect(stats(inspired('AT_089'))).toEqual([3, 3]);
    expect(stats(inspired('AT_119'))).toEqual([6, 6]);
    expect(inspired('AT_083').players[0].board[0].windfury).toBe(true);
    expect(end(inspired('AT_083')).players[0].board[0].windfury).toBe(false);
    expect(hand(inspired('AT_110'))).toEqual(['AT_110']);
    expect(inspired('AT_099').players[0].board.map((m) => m.cardId)).toContain('AT_099t');
    expect(stats(inspired('AT_090'), 1)).toEqual([2, 2]);
    expect(cardDef(hand(inspired('AT_127'))[0]).type).toBe('SPELL');
    expect(hand(inspired('AT_113'))).toEqual(['VAN_CS2_152']);
    expect(names(inspired('AT_100')).filter((id) => id === RECRUIT)).toHaveLength(2); // one is the Hero Power's own
    expect(inspired('AT_091', 'PALADIN', (s) => { s.players[0].hp = 10; }).players[0].hp).toBe(12);
    const theirs = ready('PALADIN');
    putMinion(theirs, 1, 'AT_082');
    expect(stats(power(theirs), 0, 1)).toEqual([1, 2]);
  });

  it('lets Argent Watchman attack only on a turn it was inspired', () => {
    const s = ready('PALADIN');
    const watchman = putMinion(s, 0, 'AT_109');
    const can = (g: GameState) => legalActions(g, 0).some((a) => a.type === 'ATTACK' && a.attacker === watchman.iid);
    expect(can(s)).toBe(false);
    const after = power(s);
    expect(can(after)).toBe(true);
    expect(end(after).players[0].board[0].cannotAttack).toBe(true);
  });

  it('inspires class cards', () => {
    expect(inspired('AT_039', 'PALADIN').players[0].heroAttack).toBe(2);
    expect(inspired('AT_059').players[1].hp).toBe(28);
    expect(inspired('AT_006').players[0].spellDamageTotal).toBe(1);
    expect(cardDef(names(inspired('AT_076')).at(-1)!).race).toBe('MURLOC');
    const spawn = inspired('AT_012');
    expect([spawn.players[0].hp, spawn.players[1].hp]).toEqual([26, 26]);
    expect(cardDef(names(inspired('AT_018')).at(-1)!).rarity).toBe('LEGENDARY');
    expect(stats(inspired('AT_049', 'PALADIN', (s) => { putMinion(s, 0, 'VAN_CS2_051'); }), 1)).toEqual([2, 2]);
    const crusher = inspired('AT_023', 'PALADIN', (s) => { putMinion(s, 1, YETI); });
    expect([crusher.players[0].board.length, crusher.players[1].board.length]).toEqual([1, 0]);
    expect(inspired('AT_066', 'PALADIN', (s) => { s.players[0].weapon = { cardId: 'VAN_CS2_106', attack: 3, durability: 2 }; }).players[0].weapon!.attack).toBe(4);
  });

  it('upgrades each basic Hero Power with Justicar Trueheart', () => {
    const upgraded = (cls: CardClass) => { const s = play(ready(cls), 'AT_132'); setMana(s, 0, 10); return s; };
    expect(power(upgraded('WARRIOR')).players[0].armor).toBe(4);
    expect(names(power(upgraded('PALADIN')))).toEqual(['AT_132', RECRUIT, RECRUIT]);
    const druid = power(upgraded('DRUID'));
    expect([druid.players[0].armor, druid.players[0].heroAttack]).toEqual([2, 2]);
    expect(power(upgraded('HUNTER')).players[1].hp).toBe(27);
    expect(power(upgraded('MAGE'), hero(1)).players[1].hp).toBe(28);
    const priest = upgraded('PRIEST');
    priest.players[0].hp = 10;
    expect(power(priest, hero(0)).players[0].hp).toBe(14);
    expect(power(upgraded('ROGUE')).players[0].weapon).toMatchObject({ cardId: 'AT_132_ROGUEt', attack: 2, durability: 2 });
    const lock = power(upgraded('WARLOCK'));
    expect([lock.players[0].hp, lock.players[0].hand.length]).toEqual([30, 1]);
    const shaman = upgraded('SHAMAN');
    expect(legalActions(shaman, 0).filter((a) => a.type === 'POWER')).toHaveLength(4);
    expect(power(shaman, undefined, 3).players[0].spellDamageTotal).toBe(1);
    const healing = power(shaman, undefined, 0);
    healing.players[0].board[0].damage = 2;
    expect(health(end(healing).players[0].board[0])).toBe(2);
    const replaced = ready();
    replaced.players[0].heroPowerId = 'BRM_027p';
    expect(play(replaced, 'AT_132').players[0].heroPowerId).toBe('BRM_027p');
  });

  it('changes what the Hero Power costs', () => {
    const maiden = ready('PALADIN');
    putMinion(maiden, 0, 'AT_085');
    expect(power(maiden).players[0].mana).toBe(9);
    const coach = power(play(ready('PALADIN'), 'AT_115'));
    expect([coach.players[0].mana, coach.players[0].powerDiscount]).toEqual([7, undefined]);
    const sabotaged = end(play(ready('PALADIN'), 'AT_086'));
    setMana(sabotaged, 1, 10);
    expect(power(sabotaged).players[1].mana).toBe(3);
    const later = end(sabotaged);
    expect(later.players[1].powerTax).toBeUndefined();
  });

  it('changes how often the Hero Power can be used, and what it does', () => {
    const garrison = ready('PALADIN');
    putMinion(garrison, 0, 'AT_080');
    const twice = power(power(garrison));
    expect([names(twice).length, twice.players[0].heroPowerUsed]).toEqual([3, true]);
    const used = power(ready('PALADIN'));
    expect(play(used, 'AT_080').players[0].heroPowerUsed).toBe(false);
    const drake = ready('PALADIN');
    putMinion(drake, 0, 'AT_008');
    expect(power(power(power(drake))).players[0].heroPowerUsed).toBe(false);
    const fallen = ready();
    putMinion(fallen, 0, 'AT_003');
    expect(power(fallen, hero(1)).players[1].hp).toBe(28);
    const free = ready('WARLOCK');
    putMinion(free, 0, 'AT_027');
    const tapped = power(free);
    expect(effectiveCost(tapped, 0, tapped.players[0].hand[0])).toBe(0);
    const hammer = ready('SHAMAN');
    hammer.players[0].weapon = { cardId: 'AT_050', attack: 2, durability: 1 };
    const broken = attack(hammer, -1, hero(1));
    expect(broken.players[0].heroPowerId).toBe('AT_050t');
    expect(power(broken, hero(1)).players[1].hp).toBe(26);
    expect(play(ready('MAGE', 'PALADIN'), 'AT_098').players[0].heroPowerId).toBe('VAN_HERO_04bp');
  });

  it('keeps Poisoned Blade when Rogue daggers again', () => {
    const s = ready('ROGUE');
    s.players[0].weapon = { cardId: 'AT_034', attack: 1, durability: 3 };
    expect(power(s).players[0].weapon).toMatchObject({ cardId: 'AT_034', attack: 2, durability: 3 });
  });

  it('plays its neutral Battlecries', () => {
    expect(stats(play(ready(), 'AT_105'))).toEqual([2, 1]);
    expect(play(ready(), 'AT_094').players[1].hp).toBe(29);
    const s = ready();
    const yeti = putMinion(s, 0, YETI);
    expect(stats(play(s, 'AT_084', at(yeti)))).toEqual([6, 5]);
    const demon = ready();
    const guard = putMinion(demon, 1, 'VAN_EX1_301');
    expect(play(demon, 'AT_106', at(guard)).players[1].board[0].silenced).toBe(true);
    const spells = ready();
    putMinion(spells, 0, 'VAN_CS2_142');
    expect(stats(play(spells, 'AT_117'), 1)).toEqual([6, 4]);
    const dragon = ready();
    giveCard(dragon, 0, DRAKE);
    const twilight = play(dragon, 'AT_017').players[0].board[0];
    expect([twilight.attack, twilight.taunt]).toEqual([3, true]);
    const mech = ready();
    const dummy = putMinion(mech, 0, 'GVG_093');
    expect(stats(play(mech, 'AT_096', at(dummy)))).toEqual([1, 3]);
    const vendor = ready();
    vendor.players[0].hp = 20;
    vendor.players[1].hp = 20;
    const fed = play(vendor, 'AT_111');
    expect([fed.players[0].hp, fed.players[1].hp]).toEqual([24, 24]);
    expect(cardDef(hand(play(ready(), 'AT_118'))[0]).cardClass).toBe('PALADIN');
    expect(play(ready(), 'AT_103', hero(1)).players[1].hp).toBe(26);
    const crowd = ready();
    for (let i = 0; i < 4; i++) putMinion(crowd, 0, WISP);
    expect(play(crowd, 'AT_122', hero(1)).players[1].hp).toBe(26);
    const few = ready();
    expect(() => play(few, 'AT_122', hero(1))).toThrow();
  });

  it('answers spells, Battlecries and damage with its neutrals', () => {
    for (const [id, check] of [
      ['AT_131', (t: GameState) => t.players[1].hp === 27],
      ['AT_129', (t: GameState) => t.players[0].board[0].divineShield],
    ] as const) {
      const s = ready();
      const m = putMinion(s, 0, id);
      expect(check(play(s, 'VAN_CS2_087', at(m)))).toBe(true); // Blessing of Might
    }
    const crowd = ready();
    putMinion(crowd, 0, 'AT_121');
    expect(stats(play(crowd, 'AT_105'))).toEqual([5, 5]);
    const bolf = ready();
    const ram = putMinion(bolf, 1, 'AT_124');
    const bolted = play(bolf, 'VAN_CS2_029', hero(1));
    expect([bolted.players[1].hp, health(bolted.players[1].board[0])]).toEqual([30, 3]);
    expect(ram.cardId).toBe('AT_124');
  });

  it('fires its neutral Deathrattle only with a Dragon, and never sends Icehowl at a hero', () => {
    const s = ready();
    giveCard(s, 0, DRAKE);
    const chillmaw = putMinion(s, 0, 'AT_123');
    putMinion(s, 1, YETI);
    hit(s, chillmaw.iid, 9);
    expect(health(s.players[1].board[0])).toBe(2);
    const i = ready();
    const howl = putMinion(i, 0, 'AT_125');
    expect(legalActions(i, 0).some((a) => a.type === 'ATTACK' && a.attacker === howl.iid)).toBe(false);
    expect(() => attack(i, howl.iid, hero(1))).toThrow();
  });

  it('discounts Frost Giant and Skycap\'n Kragg', () => {
    const s = power(power(ready('PALADIN')).players[0].heroPowerUsed ? end(end(power(ready('PALADIN')))) : ready('PALADIN'));
    const giant = giveCard(s, 0, 'AT_120');
    expect(effectiveCost(s, 0, s.players[0].hand.find((h) => h.iid === giant)!)).toBe(8);
    putMinion(s, 0, 'VAN_CS2_146');
    const kragg = giveCard(s, 0, 'AT_070');
    expect(effectiveCost(s, 0, s.players[0].hand.find((h) => h.iid === kragg)!)).toBe(6);
  });

  it('gives Mogor\'s Champion a chance of the wrong target', () => {
    const missed = Array.from({ length: 20 }, (_, i) => {
      const s = ready();
      s.rngState = i + 1;
      const champion = putMinion(s, 0, 'AT_088');
      const yeti = putMinion(s, 1, YETI);
      return attack(s, champion.iid, at(yeti)).players[1].hp < 30;
    });
    expect(missed).toContain(true);
    expect(missed).toContain(false);
  });

  it('plays its Druid cards', () => {
    expect(play(ready('DRUID'), 'AT_037', hero(1), 0).players[1].hp).toBe(28);
    expect(names(play(ready('DRUID'), 'AT_037', undefined, 1))).toEqual(['AT_037t', 'AT_037t']);
    const s = ready('DRUID');
    s.players[0].maxMana = s.players[0].mana = 5;
    const aspirant = play(s, 'AT_038');
    expect(aspirant.players[0].maxMana).toBe(6);
    hit(aspirant, aspirant.players[0].board[0].iid, 9);
    expect(aspirant.players[0].maxMana).toBe(5);
    expect(names(play(ready('DRUID'), 'AT_042', undefined, 0))).toEqual(['AT_042t']);
    expect(play(ready('DRUID'), 'AT_042', undefined, 1).players[0].board[0].stealth).toBe(true);
    const beast = ready('DRUID');
    const boar = putMinion(beast, 0, BOAR);
    expect(stats(play(beast, 'AT_040', at(boar)))).toEqual([1, 4]);
    const knight = ready('DRUID');
    const held = giveCard(knight, 0, 'AT_041');
    const after = play(knight, BOAR);
    expect(effectiveCost(after, 0, after.players[0].hand.find((h) => h.iid === held)!)).toBe(6);
    const queen = ready('DRUID');
    putMinion(queen, 0, 'AT_045');
    expect(effectiveCost(queen, 0, queen.players[0].hand[queen.players[0].hand.push({ iid: 999, cardId: DRAKE, costMod: 0 }) - 1])).toBe(1);
  });

  it('trades a hand for ten crystals, and a minion for a card', () => {
    const s = ready('DRUID');
    s.players[0].maxMana = 4;
    giveCard(s, 0, YETI);
    const up = play(s, 'AT_043');
    expect([up.players[0].maxMana, up.players[0].hand]).toEqual([10, []]);
    const full = ready('DRUID');
    full.players[0].maxMana = 10;
    expect(hand(play(full, 'AT_043'))).toEqual(['CS2_013t']);
    const m = ready('DRUID');
    const yeti = putMinion(m, 1, YETI);
    const mulched = play(m, 'AT_044', at(yeti));
    expect([names(mulched, 1), cardDef(hand(mulched, 1)[0]).type]).toEqual([[], 'MINION']);
  });

  it('plays its Hunter cards', () => {
    const s = ready('HUNTER');
    const a = putMinion(s, 1, YETI), b = putMinion(s, 1, YETI), c = putMinion(s, 1, YETI);
    expect(play(s, 'AT_056', at(b)).players[1].board.map((m) => health(m))).toEqual([3, 3, 3]);
    expect([a.cardId, c.cardId]).toEqual([YETI, YETI]);
    const beast = ready('HUNTER');
    const boar = putMinion(beast, 0, BOAR);
    expect(play(beast, 'AT_057', at(boar)).players[0].board[0].immune).toBe(true);
    expect(end(play(beast, 'AT_057', at(boar))).players[0].board[0].immune).toBe(false);
    expect(play(beast, 'AT_010').players[0].board).toHaveLength(3);
    expect(play(ready('HUNTER'), 'AT_010').players[0].board).toHaveLength(1);
    expect(names(play(ready('HUNTER'), 'AT_062'))).toEqual(['FP1_011', 'FP1_011', 'FP1_011']);
    const scale = ready('HUNTER');
    putMinion(scale, 0, 'AT_063t');
    putMinion(scale, 1, YETI);
    expect(health(end(scale).players[1].board[0])).toBe(4);
    const maw = ready('HUNTER');
    putMinion(maw, 0, 'AT_063');
    const yeti = putMinion(maw, 1, YETI);
    hit(maw, yeti.iid, 1);
    expect(names(maw, 1)).toEqual([]);
    const loaded = play(play(ready('HUNTER'), 'AT_061'), 'VAN_DS1_185', hero(1));
    expect(cardDef(hand(loaded)[0]).cardClass).toBe('HUNTER');
  });

  it('plays its Mage cards', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_CS2_142');
    const yeti = putMinion(s, 1, YETI);
    expect(health(play(s, 'AT_004', at(yeti)).players[1].board[0])).toBe(1);
    expect(names(play(s, 'AT_001', at(yeti)), 1)).toEqual([]);
    expect(names(play(s, 'AT_005', at(yeti)), 1)).toEqual(['AT_005t']);
    const spoken = play(ready(), 'AT_007');
    expect([hand(spoken).length, hand(spoken, 1).length]).toEqual([1, 1]);
    const r = ready();
    const rhonin = putMinion(r, 0, 'AT_009');
    hit(r, rhonin.iid, 9);
    expect(hand(r)).toEqual(['VAN_EX1_277', 'VAN_EX1_277', 'VAN_EX1_277']);
  });

  it('springs the new secrets on the opponent\'s turn', () => {
    const effigy = end(play(ready(), 'AT_002'));
    const mine = putMinion(effigy, 0, YETI);
    hit(effigy, mine.iid, 9);
    expect([cardDef(names(effigy)[0]).cost, effigy.players[0].secrets]).toEqual([4, []]);
    const trap = end(play(ready('HUNTER'), 'AT_060'));
    const wolf = putMinion(trap, 1, YETI);
    expect(names(attack(trap, wolf.iid, hero(0)))).toEqual(['VAN_CS2_125']);
    const spirit = ready('PALADIN');
    putMinion(spirit, 0, YETI);
    expect(stats(end(end(play(spirit, 'AT_073'))))).toEqual([5, 6]);
  });

  it('plays its Paladin cards', () => {
    const s = ready('PALADIN');
    const yeti = putMinion(s, 0, YETI);
    const sealed = play(s, 'AT_074', at(yeti));
    expect([stats(sealed), sealed.players[0].board[0].divineShield]).toEqual([[7, 5], true]);
    const trainer = ready('PALADIN');
    putMinion(trainer, 0, 'AT_075');
    expect(stats(power(trainer), 1)).toEqual([2, 1]);
    const coliseum = ready('PALADIN');
    for (const id of [WISP, YETI]) putMinion(coliseum, 0, id);
    for (const id of [DRAKE, WISP]) putMinion(coliseum, 1, id);
    const cleared = play(coliseum, 'AT_078');
    expect([names(cleared), names(cleared, 1)]).toEqual([[YETI], [DRAKE]]);
    const challenger = ready('PALADIN');
    stack(challenger, 0, 'AT_073', 'AT_073', 'VAN_EX1_130');
    const out = play(challenger, 'AT_079');
    expect([[...out.players[0].secrets].sort(), out.players[0].deck.length]).toEqual([['AT_073', 'VAN_EX1_130'], 1]);
    const eadric = ready('PALADIN');
    putMinion(eadric, 1, DRAKE);
    expect(play(eadric, 'AT_081').players[1].board[0].attack).toBe(1);
  });

  it('plays its Priest cards', () => {
    const s = ready('PRIEST');
    s.players[0].hp = 10;
    expect(play(s, 'AT_055', hero(0)).players[0].hp).toBe(15);
    const g = ready('PRIEST');
    g.players[0].hp = 10;
    const yeti = putMinion(g, 0, YETI);
    expect(attack(play(g, 'AT_013', at(yeti)), yeti.iid, hero(1)).players[0].hp).toBe(14);
    const c = ready('PRIEST');
    putMinion(c, 0, 'VAN_CS2_121');
    putMinion(c, 0, WISP);
    expect(stats(play(c, 'AT_016'))).toEqual([2, 2]);
    const theirs = ready('PRIEST');
    const drake = putMinion(theirs, 1, DRAKE);
    expect(hand(play(theirs, 'AT_015', at(drake)))).toEqual([DRAKE]);
    const dragon = ready('PRIEST');
    giveCard(dragon, 0, DRAKE);
    expect(play(dragon, 'AT_116').players[0].board[0].taunt).toBe(true);
    const fiend = ready('PRIEST');
    putMinion(fiend, 0, 'AT_014');
    stack(fiend, 0, YETI);
    const drawn = play(fiend, 'VAN_CS2_023');
    expect(drawn.players[0].hand[0].costMod).toBe(-1);
    const champion = ready('PRIEST');
    putMinion(champion, 0, 'AT_011');
    champion.players[0].hp = 20;
    expect(play(champion, 'AT_055', hero(0)).players[0].board[0].attack).toBe(5);
  });

  it('plays its Rogue cards', () => {
    const s = ready('ROGUE');
    putMinion(s, 0, 'AT_029');
    expect(power(s).players[0].weapon!.attack).toBe(2);
    const c = ready('ROGUE');
    const purse = putMinion(c, 0, 'AT_031');
    expect(hand(attack(c, purse.iid, hero(1)))).toEqual(['VAN_GAME_002']);
    const combo = play(ready('ROGUE'), WISP);
    expect(play(combo, 'AT_030', hero(1)).players[1].hp).toBe(29);
    expect(stats(play(combo, 'AT_028'), 1)).toEqual([6, 7]);
    const pirate = ready('ROGUE');
    putMinion(pirate, 0, 'VAN_CS2_146');
    expect(stats(play(pirate, 'AT_032'), 1)).toEqual([5, 4]);
    const burgled = play(ready('ROGUE', 'MAGE'), 'AT_033');
    expect(hand(burgled).map((id) => cardDef(id).cardClass)).toEqual(['MAGE', 'MAGE']);
    const king = ready('ROGUE');
    const anub = putMinion(king, 0, 'AT_036');
    hit(king, anub.iid, 9);
    expect([hand(king), names(king)]).toEqual([['AT_036'], ['AT_036t']]);
  });

  it('casts an Ambush as it is drawn, for whoever shuffled it in', () => {
    const s = ready('ROGUE');
    stack(s, 1, YETI);
    const buried = play(s, 'AT_035');
    expect(buried.players[1].deck.filter((h) => h.cardId === 'AT_035t')).toHaveLength(3);
    stack(buried, 1, 'AT_035t', YETI);
    const drawn = end(buried);
    expect([names(drawn), hand(drawn, 1)]).toEqual([['AT_036t'], [YETI]]);
  });

  it('plays its Shaman cards', () => {
    expect(play(ready('SHAMAN'), 'AT_053').players[0]).toMatchObject({ overloadPending: 2 });
    expect(play(ready('SHAMAN'), 'AT_052').players[0]).toMatchObject({ overloadPending: 1, board: [{ attack: 3, maxHealth: 4 }] });
    const s = ready('SHAMAN');
    putMinion(s, 1, 'VAN_EX1_563');
    expect([8, 7]).toContain(health(play(s, 'AT_051').players[1].board[0])); // Malygos, at 12
    const summoned = names(play(ready('SHAMAN'), 'AT_046'));
    expect(summoned).toHaveLength(2);
    const totems = ready('SHAMAN');
    putMinion(totems, 0, 'VAN_CS2_051');
    putMinion(totems, 0, 'VAN_CS2_052');
    expect(stats(play(totems, 'AT_047'), 2)).toEqual([6, 6]);
    const m = ready('SHAMAN');
    giveCard(m, 0, YETI);
    stack(m, 0, WISP);
    const misted = play(m, 'AT_054');
    expect([misted.players[0].hand[0].handAttack, misted.players[0].deck[0].handHealth]).toEqual([1, 1]);
  });

  it('plays its Warlock cards', () => {
    const s = ready('WARLOCK');
    const demon = putMinion(s, 0, 'VAN_EX1_301');
    s.players[1].maxMana = 3;
    const fused = play(s, 'AT_024', at(demon));
    expect([stats(fused), fused.players[1].maxMana]).toEqual([[6, 8], 4]);
    const g = ready('WARLOCK');
    putMinion(g, 0, 'AT_026');
    expect(hit(g, g.players[0].board[0].iid, 2) ?? g.players[0].hp).toBe(28);
    const d = ready('WARLOCK');
    const steed = putMinion(d, 0, 'AT_019');
    hit(d, steed.iid, 9);
    expect(names(d)).toEqual(['AT_019']);
    expect(play(ready('WARLOCK'), 'AT_022').players[1].hp).toBe(26);
    const soul = ready('WARLOCK');
    putMinion(soul, 0, 'AT_021');
    giveCard(soul, 0, 'AT_022');
    const burnt = play(soul, 'VAN_EX1_308', hero(1)); // Soulfire discards the Fist
    expect([burnt.players[1].hp, stats(burnt)]).toEqual([22, [4, 3]]);
    const dark = ready('WARLOCK');
    for (let i = 0; i < 3; i++) putMinion(dark, 1, YETI);
    for (let i = 0; i < 3; i++) giveCard(dark, 0, WISP);
    const bargain = play(dark, 'AT_025');
    expect([names(bargain, 1).length, hand(bargain).length]).toEqual([1, 1]);
  });

  it('plays its Warrior cards', () => {
    const d = ready('WARRIOR');
    giveCard(d, 0, DRAKE);
    const champion = play(d, 'AT_071').players[0].board[0];
    expect([champion.attack, champion.charge]).toEqual([3, true]);
    const s = ready('WARRIOR');
    const guard = putMinion(s, 0, 'VAN_CS1_042');
    expect(stats(play(s, 'AT_068'))).toEqual([3, 4]);
    const yeti = putMinion(s, 0, YETI);
    expect(play(s, 'AT_069', at(yeti)).players[0].board[1].taunt).toBe(true);
    const bashed = play(s, 'AT_064', hero(1));
    expect([bashed.players[1].hp, bashed.players[0].armor, guard.cardId]).toEqual([27, 3, 'VAN_CS1_042']);
    const k = ready('WARRIOR');
    putMinion(k, 0, 'VAN_CS1_042');
    expect(play(k, 'AT_065').players[0].weapon!.durability).toBe(3);
    const alpha = ready('WARRIOR');
    const magnataur = putMinion(alpha, 0, 'AT_067');
    const [, middle] = [putMinion(alpha, 1, YETI), putMinion(alpha, 1, YETI), putMinion(alpha, 1, YETI)];
    expect(attack(alpha, magnataur.iid, at(middle)).players[1].board).toEqual([]);
    const reaver = ready('WARRIOR');
    putMinion(reaver, 0, YETI);
    stack(reaver, 0, 'AT_130', WISP);
    expect(health(play(reaver, 'VAN_CS2_023').players[0].board[0])).toBe(4);
    const varian = ready('WARRIOR');
    stack(varian, 0, YETI, 'VAN_CS2_108', DRAKE);
    const king = play(varian, 'AT_072');
    expect([names(king), hand(king)]).toEqual([['AT_072', YETI, DRAKE], ['VAN_CS2_108']]);
  });

  it('plays games through with the whole pool, by random moves', async () => {
    for (let seed = 0; seed < 30; seed++) {
      const classes = [PLAYABLE_CLASSES[seed % 9], PLAYABLE_CLASSES[(seed * 5 + 3) % 9]] as [CardClass, CardClass];
      const decks = classes.map((cls, p) => {
        const pool = cardPool(cls, 'TGT').filter((c) => c.set === 'TGT');
        return Array.from({ length: 30 }, (_, i) => pool[(seed * 31 + i * 7 + p) % pool.length].id);
      }) as [string[], string[]];
      let s = newGame({ seed: `tgt${seed}`, classes, decks, pool: 'TGT' });
      const rng = { rngState: seed + 1 };
      for (const player of [0, 1] as const) s = apply(s, { type: 'MULLIGAN', player, replace: [] }).state;
      for (let i = 0; i < 600 && s.phase !== 'ENDED'; i++) s = apply(s, randomPolicy(s, rng)).state;
      expect(s.players[0].board.length).toBeLessThanOrEqual(7);
      await breathe();
    }
  }, 60_000);

  it('can be played by the opponent', () => {
    let s = newGame({ seed: 'tgt-bot', classes: ['PALADIN', 'SHAMAN'], decks: [deck30('AT_100'), deck30('AT_046')], pool: 'TGT' });
    const policy = createPolicy();
    const rng = { rngState: 7 };
    for (const player of [0, 1] as const) s = apply(s, { type: 'MULLIGAN', player, replace: [] }).state;
    for (let i = 0; i < 60 && s.phase !== 'ENDED'; i++) s = apply(s, policy(s, rng)).state;
    expect(s.turn).toBeGreaterThan(1);
  }, 60_000);
});
