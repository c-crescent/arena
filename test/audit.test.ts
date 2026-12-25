import { describe, expect, it } from 'vitest';
import { apply, health, HERO_ATTACKER, legalActions } from '../src/engine/game';
import type { CardClass, GameState, Minion, PlayerId, Target } from '../src/engine/types';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const YETI = 'VAN_CS2_182';
const WISP = 'VAN_CS2_231';
const RAPTOR = 'VAN_CS2_172';
const FIREBALL = 'VAN_CS2_029';
const COIN = 'VAN_GAME_002';

function ready(cls: CardClass = 'MAGE'): GameState {
  const s = startGame('audit', [cls, 'WARRIOR']);
  clearHand(s, 0);
  clearHand(s, 1);
  setMana(s, 0, 10);
  return s;
}
const at = (m: Minion): Target => ({ kind: 'minion', iid: m.iid });
const face = (player: PlayerId): Target => ({ kind: 'hero', player });
function play(s: GameState, id: string, target?: Target, choice?: number): GameState {
  const p = s.active;
  setMana(s, p, 10);
  return apply(s, { type: 'PLAY', player: p, iid: giveCard(s, p, id), target, choice }).state;
}
const end = (s: GameState) => apply(s, { type: 'END_TURN', player: s.active }).state;
const attack = (s: GameState, attacker: number, target: Target) => apply(s, { type: 'ATTACK', player: s.active, attacker, target }).state;
const get = (s: GameState, m: Minion) => [...s.players[0].board, ...s.players[1].board].find((x) => x.iid === m.iid)!;
const stats = (m: Minion) => [m.attack, health(m)];
const equip = (s: GameState, p: PlayerId, cardId: string, attackValue: number, durability: number) => {
  s.players[p].weapon = { cardId, attack: attackValue, durability };
};
function canPlay(s: GameState, id: string): boolean {
  const iid = giveCard(s, 0, id);
  return legalActions(s, 0).some((a) => a.type === 'PLAY' && a.iid === iid);
}

describe('cards that did nothing', () => {
  it('Holy Wrath deals the drawn card cost', () => {
    const s = ready('PALADIN');
    s.players[0].deck[0].cardId = 'VAN_EX1_620';
    const r = play(s, 'VAN_EX1_365', face(1));
    expect(r.players[1].hp).toBe(10);
    expect(r.players[0].hand.map((h) => h.cardId)).toEqual(['VAN_EX1_620']);
  });

  it('Blessing of Wisdom draws for its caster on each attack', () => {
    const s = ready('PALADIN');
    const own = putMinion(s, 0, YETI);
    const r = attack(play(s, 'VAN_EX1_363', at(own)), own.iid, face(1));
    expect(r.players[0].hand).toHaveLength(1);
  });

  it('Alexstrasza sets either hero to 15 and nothing else', () => {
    const s = ready();
    putMinion(s, 1, YETI);
    const iid = giveCard(s, 0, 'VAN_EX1_561');
    const targets = legalActions(s, 0).flatMap((a) => (a.type === 'PLAY' && a.iid === iid ? [a.target] : []));
    expect(targets).toHaveLength(2);
    expect(play(s, 'VAN_EX1_561', face(1)).players[1].hp).toBe(15);
  });

  it('Leokk buffs other friendly minions', () => {
    const s = ready('HUNTER');
    const own = putMinion(s, 0, YETI);
    putMinion(s, 0, 'VAN_NEW1_033');
    expect(own.attack).toBe(5);
  });

  it('Truesilver Champion heals its hero for 2 when attacking', () => {
    const s = ready('PALADIN');
    equip(s, 0, 'VAN_CS2_097', 4, 2);
    s.players[0].hp = 20;
    expect(attack(s, HERO_ATTACKER, face(1)).players[0].hp).toBe(22);
  });

  it('Sword of Justice buffs a summoned minion and loses durability', () => {
    const s = ready('PALADIN');
    equip(s, 0, 'VAN_EX1_366', 1, 5);
    const r = play(s, WISP);
    expect(stats(r.players[0].board[0])).toEqual([2, 2]);
    expect(r.players[0].weapon!.durability).toBe(4);
  });

  it('Eaglehorn Bow gains durability from any revealed secret', () => {
    const s = ready('HUNTER');
    equip(s, 0, 'VAN_EX1_536', 3, 2);
    s.players[1].secrets = ['VAN_EX1_289'];
    const own = putMinion(s, 0, YETI);
    expect(attack(s, own.iid, face(1)).players[0].weapon!.durability).toBe(3);
  });
});

describe('cards with the wrong effect', () => {
  it('Malygos gives +5 spell damage', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_563');
    expect(play(s, FIREBALL, face(1)).players[1].hp).toBe(19);
  });

  it('Coldlight Oracle draws 2 for each player', () => {
    const r = play(ready(), 'VAN_EX1_050');
    expect(r.players.map((p) => p.hand.length)).toEqual([2, 2]);
  });

  it('Crazed Alchemist swaps attack and health', () => {
    for (const [id, want] of [[YETI, [5, 4]], [RAPTOR, [2, 3]], ['VAN_NEW1_021', undefined]] as const) {
      const s = ready();
      const m = putMinion(s, 1, id);
      const after = get(play(s, 'VAN_EX1_059', at(m)), m);
      expect(after && stats(after)).toEqual(want);
      if (after) expect(after.damage).toBe(0);
    }
  });

  it('Young Priestess and Blood Imp each buff one other minion at end of turn', () => {
    for (const id of ['VAN_EX1_004', 'VAN_CS2_059']) {
      const s = ready('PRIEST');
      const src = putMinion(s, 0, id);
      const others = [putMinion(s, 0, YETI), putMinion(s, 0, YETI)];
      expect(others.map(health)).toEqual([5, 5]);
      const r = end(s);
      expect(others.map((m) => health(get(r, m))).sort()).toEqual([5, 6]);
      expect(health(get(r, src))).toBe(1);
    }
  });

  it('Cenarius buffs only other minions and summons Treants with Taunt', () => {
    const s = ready('DRUID');
    const own = putMinion(s, 0, YETI);
    const buffed = play(s, 'VAN_EX1_573', undefined, 0).players[0].board;
    expect(buffed.map(stats)).toEqual([[6, 7], [5, 8]]);
    const trees = play(s, 'VAN_EX1_573', undefined, 1).players[0].board.filter((m) => m.iid !== own.iid && m.attack === 2);
    expect(trees.map((m) => m.taunt)).toEqual([true, true]);
  });

  it('Archmage Antonidas ignores enemy spells', () => {
    const s = ready();
    putMinion(s, 1, 'VAN_EX1_559');
    expect(play(s, COIN).players[1].hand).toHaveLength(0);
  });

  it('Secretkeeper grows from enemy secrets too', () => {
    const s = ready();
    const m = putMinion(s, 1, 'VAN_EX1_080');
    expect(stats(get(play(s, 'VAN_EX1_289'), m))).toEqual([2, 3]);
  });

  it('Illidan summons on every card played, but not on himself', () => {
    let s = play(ready(), 'VAN_EX1_614');
    expect(s.players[0].board).toHaveLength(1);
    s = play(s, WISP);
    expect(s.players[0].board).toHaveLength(3);
  });

  it('minions do not trigger on their own arrival', () => {
    expect(stats(play(ready(), 'VAN_EX1_044').players[0].board[0])).toEqual([2, 2]);
    expect(stats(play(ready(), 'VAN_EX1_509').players[0].board[0])).toEqual([1, 2]);
    expect(play(ready('HUNTER'), 'VAN_CS2_237').players[0].hand).toHaveLength(0);
    expect(play(ready('WARRIOR'), 'VAN_EX1_084').players[0].board[0].charge).toBe(false);
  });

  it('Murloc Warleader buffs ALL other Murlocs', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_EX1_507');
    expect(stats(putMinion(s, 1, 'VAN_CS2_168'))).toEqual([4, 2]);
  });

  it('Tinkmaster can transform a friendly minion', () => {
    const s = ready();
    putMinion(s, 0, YETI);
    expect(play(s, 'VAN_EX1_083').players[0].board[0].cardId).toMatch(/tk2[89]$/);
  });

  it('Faceless Manipulator copies restrictions and enchantments', () => {
    const s = ready();
    const m = putMinion(s, 1, 'VAN_EX1_045');
    const copy = play(s, 'VAN_EX1_564', at(m)).players[0].board[0];
    expect(copy.cannotAttack).toBe(true);
    expect(stats(copy)).toEqual([4, 5]);
  });

  it('Mirror Entity copies the minion as it stands after its battlecry', () => {
    const s = ready();
    s.players[1].secrets = ['VAN_EX1_294'];
    giveCard(s, 0, WISP);
    giveCard(s, 0, WISP);
    const r = play(s, 'VAN_EX1_043');
    expect(stats(r.players[1].board[0])).toEqual([4, 3]);
    expect(r.players[1].board[0].owner).toBe(1);
  });

  it('Lightwell can heal the hero', () => {
    const s = ready('PRIEST');
    putMinion(s, 0, 'VAN_EX1_341');
    s.players[0].hp = 20;
    expect(end(end(s)).players[0].hp).toBe(23);
  });

  it('Wild Growth gives an empty crystal', () => {
    const s = ready('DRUID');
    s.players[0].maxMana = 4;
    s.players[0].mana = 4;
    const r = apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, 'VAN_CS2_013') }).state.players[0];
    expect([r.mana, r.maxMana]).toEqual([2, 5]);
  });

  it('Flare keeps the caster secrets', () => {
    const s = ready('HUNTER');
    s.players[0].secrets = ['VAN_EX1_611'];
    s.players[1].secrets = ['VAN_EX1_289'];
    expect(play(s, 'VAN_EX1_544').players.map((p) => p.secrets.length)).toEqual([1, 0]);
  });

  it('Multi-Shot hits stealthed minions', () => {
    const s = ready('HUNTER');
    const ms = [putMinion(s, 1, YETI), putMinion(s, 1, YETI)];
    ms[0].stealth = true;
    const r = play(s, 'VAN_DS1_183');
    expect(ms.map((m) => get(r, m).damage)).toEqual([3, 3]);
  });

  it('Ice Lance damages a frozen hero', () => {
    const s = ready();
    s.players[1].heroFrozen = true;
    expect(play(s, 'VAN_CS2_031', face(1)).players[1].hp).toBe(26);
  });

  it('Thoughtsteal copies two different cards', () => {
    const s = ready('PRIEST');
    s.players[1].deck = s.players[1].deck.slice(0, 2);
    s.players[1].deck[0].cardId = WISP;
    s.players[1].deck[1].cardId = RAPTOR;
    for (let i = 0; i < 8; i++) {
      s.rngState += 1;
      expect(play(s, 'VAN_EX1_339').players[0].hand.map((h) => h.cardId).filter((c) => c === WISP || c === RAPTOR).sort()).toEqual([RAPTOR, WISP].sort());
    }
  });

  it('Shadowform stays at 3 damage once upgraded', () => {
    let s = ready('PRIEST');
    for (let i = 0; i < 3; i++) s = play(s, 'VAN_EX1_625');
    expect(s.players[0].heroPowerId).toBe('SHADOWFORM_2');
  });

  it('Conceal does not end printed Stealth', () => {
    const s = ready('ROGUE');
    const m = putMinion(s, 0, 'VAN_EX1_010');
    expect(get(end(end(play(s, 'VAN_EX1_128'))), m).stealth).toBe(true);
  });

  it('Lord Jaraxxus drops the old hero armor', () => {
    const s = ready('WARLOCK');
    s.players[0].armor = 5;
    expect(play(s, 'VAN_EX1_323').players[0]).toMatchObject({ hp: 15, armor: 0 });
  });

  it('Nightmare lasts until the caster next turn starts', () => {
    const s = ready();
    const own = putMinion(s, 0, YETI);
    let r = end(play(s, 'VAN_DREAM_05', at(own)));
    expect(stats(get(r, own))).toEqual([9, 10]);
    r = end(r);
    expect(get(r, own)).toBeUndefined();
  });

  it('Bane of Doom summons only the 2014 pool', () => {
    const pool = ['VAN_CS2_059', 'VAN_CS2_064', 'VAN_CS2_065', 'VAN_EX1_301', 'VAN_EX1_306', 'VAN_EX1_319'];
    const s = ready('WARLOCK');
    const m = putMinion(s, 1, WISP);
    for (let i = 0; i < 40; i++) {
      s.rngState += 1;
      expect(pool).toContain(play(s, 'VAN_EX1_320', at(m)).players[0].board[0].cardId);
    }
  });

  it('two Soul of the Forest summon two Treants', () => {
    const s = ready('DRUID');
    const m = putMinion(s, 0, WISP);
    let r = play(play(s, 'VAN_EX1_158'), 'VAN_EX1_158');
    r = play(r, 'VAN_CS2_008', at(m));
    expect(r.players[0].board).toHaveLength(2);
  });
});

describe('targets follow the printed text', () => {
  it('"a minion" and "deal damage" may hit either side', () => {
    const either = ['VAN_CS2_009', 'VAN_EX1_155', 'VAN_CS2_087', 'VAN_CS2_092', 'VAN_EX1_355', 'VAN_EX1_371', 'VAN_EX1_363', 'VAN_CS2_004',
      'VAN_CS2_073', 'VAN_CS2_038', 'VAN_CS2_039', 'VAN_CS2_041', 'VAN_CS2_104', 'VAN_EX1_360', 'VAN_EX1_537', 'VAN_EX1_275', 'VAN_EX1_578',
      'VAN_CS2_057', 'VAN_NEW1_007', 'VAN_EX1_173', 'VAN_CS2_061', 'VAN_EX1_549'];
    for (const id of either) {
      const s = ready();
      const ms = [putMinion(s, 0, 'VAN_CS2_125'), putMinion(s, 1, 'VAN_CS2_125')];
      ms.forEach((m) => { m.damage = 1; });
      const iid = giveCard(s, 0, id);
      const hit = new Set(legalActions(s, 0).flatMap((a) => (a.type === 'PLAY' && a.iid === iid && a.target?.kind === 'minion' ? [a.target.iid] : [])));
      expect([id, ...hit]).toEqual([id, ...ms.map((m) => m.iid)]);
    }
  });

  it('a silenced Faerie Dragon can be targeted', () => {
    const s = ready();
    const m = putMinion(s, 1, 'VAN_NEW1_023');
    m.silenced = true;
    expect(play(s, FIREBALL, at(m)).players[1].board).toHaveLength(0);
  });

  it('summoning and mind control spells need board space', () => {
    for (const id of ['VAN_NEW1_031', 'VAN_CS2_027', 'VAN_EX1_248', 'VAN_EX1_571', 'VAN_EX1_345', 'VAN_EX1_538', 'VAN_CS1_113', 'VAN_EX1_334']) {
      const s = ready();
      putMinion(s, 1, WISP);
      expect([id, canPlay(s, id)]).toEqual([id, true]);
      for (let i = 0; i < 7; i++) putMinion(s, 0, WISP);
      expect([id, canPlay(s, id)]).toEqual([id, false]);
    }
  });
});

describe('shared rules behind card text', () => {
  it('a hero does not strike back with its weapon on the enemy turn', () => {
    const s = ready();
    equip(s, 1, 'VAN_CS2_106', 3, 2);
    const m = putMinion(s, 0, YETI);
    expect(get(attack(s, m.iid, face(1)), m).damage).toBe(0);
  });

  it('spell damage does not boost hero powers', () => {
    const s = ready();
    putMinion(s, 0, 'VAN_CS2_142');
    expect(apply(s, { type: 'POWER', player: 0, target: face(1) }).state.players[1].hp).toBe(29);
  });

  it('secrets count as spells cast', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_NEW1_012');
    expect(get(play(s, 'VAN_EX1_289'), m).attack).toBe(2);
  });

  it('a secret already in play cannot be played again', () => {
    const s = ready();
    expect(canPlay(s, 'VAN_EX1_289')).toBe(true);
    s.players[0].secrets = ['VAN_EX1_289'];
    expect(canPlay(s, 'VAN_EX1_289')).toBe(false);
  });

  it('"this turn" attack on an enemy minion ends with the turn', () => {
    const s = ready();
    const m = putMinion(s, 1, YETI);
    expect(get(end(play(s, 'VAN_CS2_188', at(m))), m).attack).toBe(4);
  });

  it('the Kirin Tor Mage discount ends with the turn', () => {
    expect(end(play(ready(), 'VAN_EX1_612')).players[0].nextSecretCostZero).toBe(false);
  });

  it('a healed Raging Worgen loses Windfury', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_EX1_412');
    m.damage = 2;
    let r = play(s, 'VAN_CS2_117', at(m));
    r = attack(r, m.iid, face(1));
    expect(legalActions(r, 0).some((a) => a.type === 'ATTACK' && a.attacker === m.iid)).toBe(false);
  });

  it('a silenced Southsea Deckhand has no Charge', () => {
    const s = ready('ROGUE');
    equip(s, 0, 'VAN_CS2_082', 1, 2);
    const m = putMinion(s, 0, 'VAN_CS2_146', false);
    m.silenced = true;
    expect(legalActions(s, 0).some((a) => a.type === 'ATTACK' && a.attacker === m.iid)).toBe(false);
  });

  it('losing a health aura or buff never deals damage', () => {
    const s = ready();
    const champ = putMinion(s, 0, 'VAN_CS2_222');
    const m = putMinion(s, 0, YETI);
    m.damage = 1;
    const r = play(s, 'VAN_CS2_022', at(champ));
    expect(health(get(r, m))).toBe(5);
  });

  it('transforming a minion removes its enchantments', () => {
    const s = ready();
    const m = putMinion(s, 1, YETI);
    m.corruption = true;
    m.corruptionBy = 0;
    expect(get(end(end(play(s, 'VAN_CS2_022', at(m)))), m)?.cardId).toBe('VAN_CS2_tk1');
  });

  it('a minion returned from Shadow Madness does not keep Charge', () => {
    const s = ready('PRIEST');
    const m = putMinion(s, 1, RAPTOR);
    let r = play(s, 'VAN_EX1_334', at(m));
    r = attack(r, m.iid, face(1));
    r = end(r);
    expect(get(r, m)).toMatchObject({ owner: 1, charge: false });
  });

  it('a revealed secret is logged once', () => {
    const s = ready();
    s.players[1].secrets = ['VAN_EX1_289'];
    const m = putMinion(s, 0, YETI);
    const events = apply(s, { type: 'ATTACK', player: 0, attacker: m.iid, target: face(1) }).events;
    expect(events.filter((e) => e.type === 'secretRevealed')).toHaveLength(1);
  });
});
