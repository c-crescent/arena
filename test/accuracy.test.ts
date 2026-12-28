import { describe, expect, it } from 'vitest';
import { apply, cardDef, legalActions } from '../src/engine/game';
import type { GameState, PlayerId, Target } from '../src/engine/types';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const YETI = 'VAN_CS2_182';
const PACT = 'VAN_NEW1_003';
const JARAXXUS = 'VAN_EX1_323';

function fresh(): GameState {
  const s = startGame('accuracy', ['WARLOCK', 'PRIEST']);
  clearHand(s, 0);
  clearHand(s, 1);
  return s;
}
function play(before: GameState, id: string, target?: Target, p: PlayerId = 0): GameState {
  const s = structuredClone(before);
  setMana(s, p, 10);
  return apply(s, { type: 'PLAY', player: p, iid: giveCard(s, p, id), target }).state;
}
const face = (player: PlayerId): Target => ({ kind: 'hero', player });
const endTurn = (s: GameState) => apply(s, { type: 'END_TURN', player: s.active }).state;
const targetsOf = (s: GameState, cardId: string) => {
  const t = structuredClone(s);
  setMana(t, 0, 10);
  const iid = giveCard(t, 0, cardId);
  return legalActions(t, 0).flatMap((a) => (a.type === 'PLAY' && a.iid === iid && a.target ? [a.target] : []));
};

describe('rule gaps', () => {
  it('lets Sacrificial Pact destroy a hero that is Lord Jaraxxus, and no other', () => {
    expect(targetsOf(fresh(), PACT)).toEqual([]);
    const s = play(fresh(), JARAXXUS);
    expect(targetsOf(s, PACT)).toEqual([face(0)]);
    const dead = play(s, PACT, face(0));
    expect([dead.phase, dead.winner]).toEqual(['ENDED', 1]);
    const t = fresh();
    t.players[1].heroPowerId = 'VAN_EX1_tk33';
    t.players[0].hp = 10;
    const won = play(t, PACT, face(1));
    expect([won.phase, won.winner, won.players[0].hp]).toEqual(['ENDED', 0, 15]);
  });

  it('ties a game at the start of its 90th turn, before the draw', () => {
    const s = fresh();
    s.turn = 88;
    const last = endTurn(s);
    expect([last.phase, last.turn]).toEqual(['PLAY', 89]);
    const next = last.players[1 - last.active];
    const tied = endTurn(last);
    expect([tied.phase, tied.winner]).toEqual(['ENDED', null]);
    expect(tied.players[1 - last.active].hand).toHaveLength(next.hand.length);
    expect(legalActions(tied, tied.active)).toEqual([]);
  });

  it('leaves Life Tap and the fatigue it draws alone under Prophet Velen', () => {
    const s = fresh();
    putMinion(s, 0, 'VAN_EX1_350');
    s.players[0].deck = [];
    setMana(s, 0, 10);
    expect(apply(s, { type: 'POWER', player: 0 }).state.players[0].hp).toBe(30 - 2 - 1);
  });

  it('gives Power of the Horde the six Horde warriors', () => {
    const summoned = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const s = fresh();
      s.rngState = seed * 7919 + 1;
      summoned.add(play(s, 'VAN_PRO_001c').players[0].board[0].cardId);
    }
    expect([...summoned].map((id) => cardDef(id).name).sort()).toEqual(
      ['Cairne Bloodhoof', 'Frostwolf Grunt', "Sen'jin Shieldmasta", 'Silvermoon Guardian', 'Tauren Warrior', 'Thrallmar Farseer']);
  });
});

describe('trigger order', () => {
  it('lets a Battlecry resolve before Knife Juggler answers the summon', () => {
    const s = fresh();
    putMinion(s, 0, 'VAN_NEW1_019');
    const t = play(s, 'VAN_CS2_189', face(1));
    const hits = t.log.filter((e) => e.type === 'damage').map((e) => e.sourceIid);
    const [juggler, archer] = t.players[0].board.map((m) => m.iid);
    expect(hits).toHaveLength(2);
    expect(hits[1]).toBe(juggler);
    expect(hits[0]).not.toBe(juggler);
    expect(archer).not.toBe(juggler);
  });

  it('has Starving Buzzard draw for a played Beast', () => {
    const s = fresh();
    putMinion(s, 0, 'VAN_CS2_237');
    const t = play(s, 'VAN_CS2_171');
    expect(t.players[0].hand).toHaveLength(1);
  });

  it('has Illidan\'s Flame arrive before the Battlecry, in time for Defender of Argus', () => {
    const s = fresh();
    putMinion(s, 0, 'VAN_EX1_614');
    const t = play(s, 'VAN_EX1_093');
    const flame = t.players[0].board.find((m) => m.cardId === 'VAN_TU4e_002t')!;
    expect([flame.attack, flame.taunt]).toEqual([3, true]);
  });
});

describe('draw triggers', () => {
  it('has Chromaggus copy a card before Gnomish Experimenter turns it into a Chicken', () => {
    const s = fresh();
    putMinion(s, 0, 'BRM_031');
    s.players[0].deck.unshift({ iid: 9999, cardId: YETI, costMod: 0 });
    const hand = play(s, 'GVG_092').players[0].hand;
    expect(hand.map((h) => h.cardId)).toEqual(['GVG_092t', YETI]);
  });
});

describe('order of play', () => {
  it('has minions answer oldest first, wherever they stand', () => {
    const after = (totemFirst: boolean) => {
      const s = fresh();
      const [a, b] = totemFirst ? ['VAN_NEW1_009', 'VAN_EX1_249'] : ['VAN_EX1_249', 'VAN_NEW1_009'];
      for (const id of [a, b]) putMinion(s, 0, id).buffHealth = 9;
      putMinion(s, 0, YETI);
      s.players[0].board.reverse();
      return endTurn(s).players[0].board[0].damage;
    };
    expect(after(true)).toBe(2); // healed before the Baron strikes
    expect(after(false)).toBe(1);
  });

  it('brings a minion back with Redemption after its Deathrattle has gone off', () => {
    const s = fresh();
    const abomination = putMinion(s, 1, 'VAN_EX1_097');
    s.players[1].secrets = ['VAN_EX1_136'];
    s.players[1].heroClass = 'PALADIN';
    abomination.damage = 3;
    const t = play(s, 'VAN_CS2_029', { kind: 'minion', iid: abomination.iid });
    expect(t.players[1].board.map((m) => [m.cardId, m.maxHealth - m.damage])).toEqual([['VAN_EX1_097', 1]]);
  });
});

describe('start of turn', () => {
  it('lets start-of-turn effects resolve before the card for the turn is drawn', () => {
    const s = fresh();
    putMinion(s, 1, 'Mekka1'); // Homing Chicken: dies and draws three
    s.players[1].deck.splice(0, 4, ...[YETI, YETI, YETI, 'VAN_CS2_231'].map((cardId, i) => ({ iid: 9900 + i, cardId, costMod: 0 })));
    expect(endTurn(s).players[1].hand.at(-1)!.cardId).toBe('VAN_CS2_231');
  });
});

describe('area damage', () => {
  it('hurts everyone before anything answers', () => {
    const s = fresh();
    putMinion(s, 1, 'VAN_EX1_402'); // Armorsmith
    putMinion(s, 1, YETI);
    const t = play(s, 'VAN_CS2_062'); // Hellfire
    expect([t.players[1].hp, t.players[1].armor]).toEqual([27, 2]);
  });
});

describe('deaths between steps', () => {
  it('removes what a "whenever" effect killed before the spell goes off', () => {
    let hits = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = fresh();
      s.rngState = seed;
      putMinion(s, 0, 'VAN_NEW1_026'); // Violet Teacher
      putMinion(s, 0, 'VAN_NEW1_019'); // Knife Juggler
      putMinion(s, 1, YETI);
      const small = putMinion(s, 1, 'VAN_CS2_231');
      putMinion(s, 1, YETI);
      const t = play(s, 'VAN_EX1_275', { kind: 'minion', iid: small.iid }); // Cone of Cold
      const knife = t.log.slice(s.log.length).find((e) => e.type === 'damage');
      if (knife?.iid !== small.iid) continue; // only the games where the knife found the Wisp
      hits++;
      expect(t.players[1].board.map((m) => m.damage)).toEqual([0, 0]);
    }
    expect(hits).toBeGreaterThan(0);
  });
});

describe('edge cases', () => {
  const thawed = (attacks: number, summonedTurn: number, windfury = false) => {
    const s = fresh();
    const m = putMinion(s, 0, YETI);
    Object.assign(m, { frozen: true, attacksThisTurn: attacks, summonedTurn, windfury });
    return !endTurn(s).players[0].board[0].frozen;
  };

  it('thaws what still had an attack to give up, and keeps the rest frozen', () => {
    const turn = fresh().turn;
    expect(thawed(0, turn - 1)).toBe(true);
    expect(thawed(1, turn - 1)).toBe(false);
    expect(thawed(0, turn)).toBe(false);
    expect(thawed(1, turn - 1, true)).toBe(true);
  });

  it('sends no more random damage at a hero it has already killed', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = fresh();
      s.rngState = seed;
      s.players[1].hp = 1;
      putMinion(s, 1, YETI);
      expect(play(s, 'VAN_EX1_277').players[1].hp).toBeGreaterThanOrEqual(0); // Arcane Missiles
    }
  });

  it('freezes with Blizzard what its own damage brought out', () => {
    const s = fresh();
    putMinion(s, 1, 'BRM_022'); // Dragon Egg
    const t = play(s, 'VAN_CS2_028');
    expect(t.players[1].board.map((m) => [m.cardId, m.frozen])).toEqual([['BRM_022t', true]]);
  });
});

describe('spell triggers', () => {
  it('has Violet Teacher summon before the spell, so Power of the Wild buffs the Apprentice', () => {
    const s = fresh();
    putMinion(s, 0, 'VAN_NEW1_026');
    setMana(s, 0, 10);
    const iid = giveCard(s, 0, 'VAN_EX1_160');
    const buff = legalActions(s, 0).filter((a) => a.type === 'PLAY' && a.iid === iid)
      .map((a) => apply(s, a).state).find((t) => t.players[0].board.length === 2 && t.players[0].board[0].attack > s.players[0].board[0].attack)!;
    expect(buff.players[0].board.map((m) => [m.cardId, m.attack, m.maxHealth])).toContainEqual(['VAN_NEW1_026t', 2, 2]);
  });
});

describe('cards that had no test of their own', () => {
  it('Excess Mana draws a card', () => {
    expect(play(fresh(), 'CS2_013t').players[0].hand).toHaveLength(1);
  });

  it('Fireguard Destroyer gains 1 to 4 Attack and overloads', () => {
    const attacks = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const s = fresh();
      s.rngState = seed * 7919 + 1;
      const t = play(s, 'BRM_012');
      attacks.add(t.players[0].board[0].attack);
      expect(t.players[0].overloadPending).toBe(1);
    }
    expect([...attacks].sort()).toEqual([4, 5, 6, 7]);
  });

  it('Tail Swipe deals 4 damage', () => {
    expect(play(fresh(), 'BRM_030t', face(1)).players[1].hp).toBe(26);
  });

  it('Ysera Awakens damages every character but Ysera', () => {
    const s = fresh();
    putMinion(s, 0, 'VAN_EX1_572');
    putMinion(s, 1, YETI);
    const t = play(s, 'VAN_DREAM_02');
    expect([t.players[0].hp, t.players[1].hp, t.players[1].board.length]).toEqual([25, 25, 0]);
    expect(t.players[0].board[0].damage).toBe(0);
  });

  it('Dream returns a minion to its owner\'s hand', () => {
    const s = fresh();
    const m = putMinion(s, 1, YETI);
    const t = play(s, 'VAN_DREAM_04', { kind: 'minion', iid: m.iid });
    expect([t.players[1].board.length, t.players[1].hand.map((h) => h.cardId)]).toEqual([0, [YETI]]);
  });

  it('I Am Murloc summons three to five Murlocs', () => {
    const n = play(fresh(), 'PRO_001a').players[0].board.length;
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5);
  });

  it('Rogues Do It... deals 4 damage and draws a card', () => {
    const t = play(fresh(), 'PRO_001b', face(1));
    expect([t.players[1].hp, t.players[0].hand.length]).toEqual([26, 1]);
  });

  it('Healing Totem heals your minions at the end of your turn', () => {
    const s = fresh();
    putMinion(s, 0, 'VAN_NEW1_009');
    putMinion(s, 0, YETI).damage = 3;
    expect(endTurn(s).players[0].board[1].damage).toBe(2);
  });
});
