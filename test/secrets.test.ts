import { describe, expect, it } from 'vitest';
import { apply, health, HERO_ATTACKER } from '../src/engine/game';
import type { CardClass, GameState, Minion, PlayerId, Target } from '../src/engine/types';
import { narrate } from '../src/web/text';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const YETI = 'VAN_CS2_182';
const WISP = 'VAN_CS2_231';
const OGRE = 'VAN_CS2_200';
const RAPTOR = 'VAN_CS2_172';
const FIREBALL = 'VAN_CS2_029';
const S = {
  noble: 'VAN_EX1_130', eye: 'VAN_EX1_132', redemption: 'VAN_EX1_136', counter: 'VAN_EX1_287', barrier: 'VAN_EX1_289',
  mirror: 'VAN_EX1_294', block: 'VAN_EX1_295', repentance: 'VAN_EX1_379', misdirection: 'VAN_EX1_533', snakes: 'VAN_EX1_554',
  vaporize: 'VAN_EX1_594', snipe: 'VAN_EX1_609', explosive: 'VAN_EX1_610', freezing: 'VAN_EX1_611', bender: 'VAN_tt_010',
};

function ready(secrets: string[], cls: CardClass = 'MAGE'): GameState {
  const s = startGame('secrets', [cls, 'WARRIOR']);
  clearHand(s, 0);
  clearHand(s, 1);
  s.players[1].secrets = [...secrets];
  return s;
}
const face = (player: PlayerId): Target => ({ kind: 'hero', player });
const at = (m: Minion): Target => ({ kind: 'minion', iid: m.iid });
const attack = (s: GameState, m: Minion | null, target: Target = face(1)) =>
  apply(s, { type: 'ATTACK', player: 0, attacker: m ? m.iid : HERO_ATTACKER, target }).state;
function play(s: GameState, id: string, target?: Target): GameState {
  setMana(s, 0, 10);
  return apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, id), target }).state;
}
const revealed = (s: GameState) => s.log.filter((e) => e.type === 'secretRevealed').map((e) => e.cardId);

describe('several secrets on one attack', () => {
  it('Ice Barrier and Vaporize both trigger', () => {
    const s = ready([S.barrier, S.vaporize]);
    const r = attack(s, putMinion(s, 0, YETI));
    expect(revealed(r)).toEqual([S.barrier, S.vaporize]);
    expect(r.players[1]).toMatchObject({ hp: 30, armor: 8, secrets: [] });
    expect(r.players[0].board).toHaveLength(0);
  });

  it('Explosive Trap that kills the attacker leaves Freezing Trap in place', () => {
    const s = ready([S.explosive, S.freezing]);
    const r = attack(s, putMinion(s, 0, RAPTOR));
    expect(revealed(r)).toEqual([S.explosive]);
    expect(r.players[1].secrets).toEqual([S.freezing]);
    expect(r.players[0].hand).toHaveLength(0);
  });

  it('Explosive Trap still triggers after Freezing Trap removed the attacker', () => {
    const s = ready([S.freezing, S.explosive]);
    const r = attack(s, putMinion(s, 0, RAPTOR));
    expect(revealed(r)).toEqual([S.freezing, S.explosive]);
    expect(r.players[0]).toMatchObject({ hp: 28, board: [] });
    expect(r.players[0].hand).toHaveLength(1);
  });

  it('Misdirection needs an attacker that is still there', () => {
    const s = ready([S.freezing, S.misdirection]);
    putMinion(s, 0, WISP);
    expect(attack(s, putMinion(s, 0, YETI)).players[1].secrets).toEqual([S.misdirection]);
  });

  it('Noble Sacrifice makes a new defender, which sets off Snake Trap', () => {
    const s = ready([S.snakes, S.noble]);
    const r = attack(s, putMinion(s, 0, YETI));
    expect(revealed(r)).toEqual([S.noble, S.snakes]);
    expect(r.players[1].hp).toBe(30);
    expect(r.players[1].board).toHaveLength(3);
  });

  it('Explosive Trap still triggers when the attack was redirected first', () => {
    const s = ready([S.noble, S.explosive]);
    expect(revealed(attack(s, putMinion(s, 0, YETI)))).toEqual([S.noble, S.explosive]);
  });

  it('a secret for hero attacks ignores an attack on a minion', () => {
    const s = ready([S.barrier, S.vaporize, S.snakes]);
    const d = putMinion(s, 1, YETI);
    expect(revealed(attack(s, putMinion(s, 0, YETI), at(d)))).toEqual([S.snakes]);
  });

  it('Snake Trap stays hidden on a full board', () => {
    const s = ready([S.snakes]);
    const ds = Array.from({ length: 7 }, () => putMinion(s, 1, YETI));
    expect(attack(s, putMinion(s, 0, YETI), at(ds[0])).players[1].secrets).toEqual([S.snakes]);
  });

  it('Misdirection never picks the defending hero or the attacker', () => {
    for (let i = 0; i < 30; i++) {
      const s = ready([S.misdirection]);
      s.rngState += i;
      putMinion(s, 0, YETI);
      const r = attack(s, putMinion(s, 0, OGRE));
      expect(r.players[1].hp).toBe(30);
      expect(revealed(r)).toEqual([S.misdirection]);
    }
  });

  it('a hero killed by Explosive Trap never finishes its attack', () => {
    const s = ready([S.explosive]);
    s.players[0].hp = 2;
    s.players[1].hp = 2;
    const r = attack(s, putMinion(s, 0, OGRE));
    expect(r).toMatchObject({ phase: 'ENDED', winner: 1 });
    expect(r.players[1].hp).toBe(2);
  });

  it('Truesilver Champion heals before Explosive Trap can kill its hero', () => {
    const s = ready([S.explosive], 'PALADIN');
    s.players[0].hp = 2;
    s.players[0].weapon = { cardId: 'VAN_CS2_097', attack: 4, durability: 2 };
    const r = attack(s, null);
    expect(r.phase).toBe('PLAY');
    expect(r.players.map((p) => p.hp)).toEqual([2, 26]);
  });
});

describe('several secrets on one minion', () => {
  it('Repentance and Snipe both trigger, and Mirror Entity copies what is left', () => {
    const r = play(ready([S.repentance, S.mirror, S.snipe]), OGRE);
    expect(revealed(r)).toEqual([S.repentance, S.mirror, S.snipe]);
    expect(r.players[0].board).toHaveLength(0);
    expect(r.players[1].board.map((m) => [m.cardId, health(m)])).toEqual([[OGRE, 1]]);
  });

  it('a minion killed by Snipe is copied dying, and Repentance stays hidden', () => {
    const r = play(ready([S.snipe, S.mirror, S.repentance]), RAPTOR);
    expect(revealed(r)).toEqual([S.snipe, S.mirror]);
    expect(r.players[1]).toMatchObject({ board: [], secrets: [S.repentance] });
  });

  it('Lord Jaraxxus becomes the hero and Repentance leaves him at 1 Health', () => {
    expect(play(ready([]), 'VAN_EX1_323').players[0].board).toHaveLength(0);
    expect(play(ready([S.repentance]), 'VAN_EX1_323').players[0].hp).toBe(1);
  });

  it('secret damage gains Spell Damage', () => {
    const s = ready([S.snipe]);
    putMinion(s, 1, 'VAN_CS2_142');
    expect(play(s, YETI).players[0].board).toHaveLength(0);
  });
});

describe('spells and other events', () => {
  it('Counterspell stops the spell and its Overload but not "whenever you cast" triggers', () => {
    const s = ready([S.counter, S.bender], 'SHAMAN');
    const wyrm = putMinion(s, 0, 'VAN_NEW1_012');
    const d = putMinion(s, 1, YETI);
    const r = play(s, 'VAN_EX1_238', at(d));
    expect(revealed(r)).toEqual([S.counter]);
    expect(r.players[1].secrets).toEqual([S.bender]);
    expect(r.players[0].overloadPending).toBe(0);
    expect(r.players[0].board.find((m) => m.iid === wyrm.iid)!.attack).toBe(2);
    expect(r.players[1].board[0].damage).toBe(0);
  });

  it('a countered secret does not enter play and is not named to the opponent', () => {
    const s = ready([S.counter]);
    const r = play(s, S.barrier);
    expect(r.players[0].secrets).toEqual([]);
    const text = narrate(r.log.slice(s.log.length), s, r, 1, { type: 'PLAY', player: 0, iid: 0 }).map((l) => l.text).join('\n');
    expect(text).toContain('The secret is countered');
    expect(text).not.toContain('Ice Barrier');
  });

  it('Ice Block and Eye for an Eye do nothing on their owner turn', () => {
    const s = ready([]);
    s.players[0].secrets = [S.block, S.eye];
    s.players[0].hp = 4;
    const r = play(s, FIREBALL, face(0));
    expect(r).toMatchObject({ phase: 'ENDED', winner: 1 });
    expect(r.players[1].hp).toBe(30);
  });

  it('Eye for an Eye can turn a lethal hit into a draw', () => {
    const s = ready([S.eye]);
    s.players.forEach((p) => { p.hp = 5; });
    expect(play(s, FIREBALL, face(1))).toMatchObject({ phase: 'ENDED', winner: null });
  });
});
