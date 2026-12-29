import { describe, expect, it } from 'vitest';
import { CONTROL, evaluate, minionValue, exposure, handValue, secretWorth, stanceOf, tempo } from '../src/ai/evaluate';
import { imagine } from '../src/ai/imagine';
import { chooseMulligan } from '../src/ai/mulligan';
import { createPolicy, reply } from '../src/ai/planner';
import { apply, HERO_ATTACKER } from '../src/engine/game';
import type { Action, CardClass, GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const YETI = 'VAN_CS2_182', CROC = 'VAN_CS2_120', RAIDER = 'VAN_CS2_168', WISP = 'VAN_CS2_231', OGRE = 'VAN_CS2_200';
const FIREBALL = 'VAN_CS2_029', POLYMORPH = 'VAN_CS2_022', FLAMESTRIKE = 'VAN_CS2_032', COIN = 'VAN_GAME_002';
const bot = createPolicy();

function table(me: CardClass = 'MAGE', enemy: CardClass = 'WARRIOR', mana = 0, seed = 'bot'): GameState {
  const s = startGame(seed, [me, enemy]);
  clearHand(s, 0);
  Object.assign(s.players[0], { mana, maxMana: mana });
  return s;
}

// The bot's whole turn, up to but not including ending it.
function turn(s: GameState, seed = 1): { actions: Action[]; after: GameState } {
  const rng = { rngState: seed };
  const actions: Action[] = [];
  let after = s;
  while (after.phase === 'PLAY' && actions.length < 30) {
    const action = bot(after, rng);
    if (action.type === 'END_TURN') break;
    actions.push(action);
    after = apply(after, action).state;
  }
  return { actions, after };
}

const played = (s: GameState, actions: Action[]) => actions.flatMap((a) => (a.type === 'PLAY' ? [s.players[0].hand.find((h) => h.iid === a.iid)?.cardId] : []));
const faceAttack = (a: Action) => a.type === 'ATTACK' && a.target.kind === 'hero';

describe('rule 1 and 2: win now, otherwise do not die', () => {
  it('takes a win over a fine trade', () => {
    const s = table('MAGE', 'WARRIOR', 4);
    giveCard(s, 0, FIREBALL);
    putMinion(s, 0, YETI);
    putMinion(s, 1, CROC);
    s.players[1].hp = 10;
    expect(turn(s).after.winner).toBe(0);
  });

  it('removes the attacker that would kill it next turn', () => {
    const s = table();
    s.players[0].hp = 4;
    putMinion(s, 0, YETI);
    putMinion(s, 1, YETI).damage = 1;
    expect(turn(s).after.players[1].board).toHaveLength(0);
  });

  it('allows for the enemy hero power', () => {
    const s = table('WARRIOR', 'HUNTER', 2);
    s.players[0].hp = 2;
    giveCard(s, 0, CROC);
    expect(turn(s).actions).toContainEqual({ type: 'POWER', player: 0 });
  });
});

describe('rule 2: lethal', () => {
  it('finds a long line through a taunt that a turn-by-turn score would drop', () => {
    const s = table('WARRIOR', 'MAGE', 3);
    giveCard(s, 0, 'VAN_EX1_607');
    giveCard(s, 0, 'VAN_CS2_103');
    putMinion(s, 0, YETI);
    putMinion(s, 0, CROC);
    putMinion(s, 1, 'VAN_CS2_121');
    s.players[1].hp = 6;
    expect(turn(s).after.winner).toBe(0);
  });

  it('prefers the sure win to a gamble', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = table('MAGE', 'WARRIOR', 4, `sure${seed}`);
      giveCard(s, 0, FIREBALL);
      giveCard(s, 0, 'VAN_EX1_277');
      putMinion(s, 1, CROC);
      s.players[1].hp = 6;
      expect(turn(s, seed).after.winner).toBe(0);
    }
  });

  it('takes a gamble when it is the only way out', () => {
    const s = table('MAGE', 'WARRIOR', 1);
    giveCard(s, 0, 'VAN_EX1_277');
    putMinion(s, 1, OGRE);
    putMinion(s, 1, RAIDER);
    s.players[0].hp = 3;
    s.players[1].hp = 2;
    expect(played(s, turn(s).actions)).toContain('VAN_EX1_277');
  });
});

describe('rule 3: mulligan', () => {
  const kept = (cards: string[], enemy: CardClass = 'WARRIOR') => {
    const s = table('MAGE', enemy);
    for (const c of cards) giveCard(s, 0, c);
    const out = chooseMulligan(s, 0);
    return cards.filter((_, i) => !out.includes(i));
  };

  it('keeps early minions and weapons, and throws back expensive cards', () => {
    expect(kept([RAIDER, CROC, OGRE])).toEqual([RAIDER, CROC]);
    expect(kept(['VAN_CS2_106', FIREBALL])).toEqual(['VAN_CS2_106']);
  });

  it('throws back cards that do nothing early', () => {
    expect(kept(['VAN_CS2_087', 'VAN_CS2_076', 'VAN_EX1_005'])).toEqual([]);
  });

  it('keeps a 4 drop only behind a curve, more readily going second', () => {
    const ironfur = 'VAN_CS2_125';
    expect(kept([YETI, CROC])).toEqual([CROC]);
    expect(kept([YETI, CROC, ironfur])).toEqual([YETI, CROC, ironfur]);
    expect(kept([YETI, CROC, COIN])).toEqual([YETI, CROC, COIN]);
  });

  it('keeps cheap area damage against classes that flood the board', () => {
    expect(kept(['VAN_CS2_025'], 'PALADIN')).toEqual(['VAN_CS2_025']);
    expect(kept(['VAN_CS2_025'], 'PRIEST')).toEqual([]);
  });
});

describe('rule 4: mana and tempo', () => {
  it('prefers a minion to the hero power early', () => {
    const s = table('WARRIOR', 'MAGE', 2);
    giveCard(s, 0, CROC);
    expect(played(s, turn(s).actions)).toEqual([CROC]);
  });

  it('uses all its mana when it can', () => {
    const s = table('WARRIOR', 'MAGE', 5);
    giveCard(s, 0, 'VAN_CS2_125');
    giveCard(s, 0, CROC);
    giveCard(s, 0, YETI);
    expect(turn(s).after.players[0].mana).toBe(0);
  });

  it('scores a hand that fits next turn above one that does not', () => {
    const fits = table('MAGE', 'WARRIOR', 3);
    giveCard(fits, 0, YETI);
    const stuck = table('MAGE', 'WARRIOR', 3);
    giveCard(stuck, 0, OGRE);
    fits.players[0].mana = stuck.players[0].mana = 0;
    expect(tempo(fits, 0)).toBeGreaterThan(tempo(stuck, 0));
  });

  it('counts overload as lost mana', () => {
    const s = table('SHAMAN', 'MAGE', 3);
    const clean = tempo(s, 0);
    s.players[0].overloadPending = 2;
    expect(tempo(s, 0)).toBeLessThan(clean);
  });

  it('spends the Coin to get ahead, not to use a spare mana', () => {
    const ahead = table('WARRIOR', 'MAGE', 1);
    giveCard(ahead, 0, COIN);
    giveCard(ahead, 0, CROC);
    expect(played(ahead, turn(ahead).actions)).toEqual([COIN, CROC]);
    const spare = table('WARRIOR', 'MAGE', 1);
    giveCard(spare, 0, COIN);
    expect(turn(spare).actions).toEqual([]);
  });
});

describe('rule 5: trade or face', () => {
  it('is the aggressor when ahead on board with the weaker late game', () => {
    const s = table('HUNTER', 'PRIEST', 3);
    s.players[0].deck = s.players[0].deck.map((c) => ({ ...c, cardId: CROC }));
    putMinion(s, 0, YETI);
    expect(stanceOf(s, 0).aggressor).toBe(true);
    for (let i = 0; i < 8; i++) giveCard(s, 0, OGRE);
    expect(stanceOf(s, 0).aggressor).toBe(false);
  });

  it('takes a trade that kills more than it costs', () => {
    const s = table('MAGE', 'WARRIOR');
    for (let i = 0; i < 6; i++) giveCard(s, 0, OGRE);
    putMinion(s, 0, YETI);
    const croc = putMinion(s, 1, CROC);
    expect(turn(s).actions[0]).toMatchObject({ type: 'ATTACK', target: { kind: 'minion', iid: croc.iid } });
  });

  it('goes face as the aggressor past a minion not worth the attack', () => {
    const s = table('HUNTER', 'PRIEST');
    s.players[0].deck = s.players[0].deck.map((c) => ({ ...c, cardId: CROC }));
    putMinion(s, 0, OGRE);
    putMinion(s, 1, WISP);
    expect(turn(s).actions.every(faceAttack)).toBe(true);
  });

  it('removes a minion that powers up others', () => {
    for (const engine of ['VAN_EX1_575', 'VAN_EX1_565', 'VAN_CS2_235']) {
      const s = table('WARRIOR', 'SHAMAN');
      putMinion(s, 0, YETI);
      putMinion(s, 1, engine);
      expect(turn(s).after.players[1].board).toHaveLength(0);
    }
  });

  it('counts a kill it can set up over two turns', () => {
    const s = table('MAGE', 'WARRIOR', 4);
    giveCard(s, 0, FIREBALL);
    putMinion(s, 0, CROC);
    putMinion(s, 1, RAIDER);
    s.players[1].hp = 10;
    const { actions, after } = turn(s);
    expect(actions.some(faceAttack)).toBe(true);
    expect(after.players[1].hp).toBeLessThan(10);
  });
});

describe('rule 6: playing minions', () => {
  it('puts Defender of Argus between two minions', () => {
    const s = table('WARRIOR', 'MAGE', 4);
    giveCard(s, 0, 'VAN_EX1_093');
    putMinion(s, 0, CROC);
    putMinion(s, 0, YETI);
    expect(turn(s).after.players[0].board[1].cardId).toBe('VAN_EX1_093');
  });

  it('places a new minion next to Flametongue Totem', () => {
    const s = table('SHAMAN', 'MAGE', 2);
    giveCard(s, 0, CROC);
    putMinion(s, 0, 'VAN_EX1_565');
    putMinion(s, 0, WISP);
    const board = turn(s).after.players[0].board;
    const at = board.findIndex((m) => m.cardId === 'VAN_EX1_565');
    expect([board[at - 1]?.cardId, board[at + 1]?.cardId]).toContain(CROC);
  });

  it('plays the summon trigger before what it triggers on', () => {
    const s = table('MAGE', 'WARRIOR', 3);
    giveCard(s, 0, RAIDER);
    giveCard(s, 0, 'VAN_NEW1_019');
    expect(played(s, turn(s).actions)).toEqual(['VAN_NEW1_019', RAIDER]);
  });

  it('holds back minions from area damage when already far ahead', () => {
    const s = table('WARRIOR', 'MAGE', 2);
    giveCard(s, 0, CROC);
    for (let i = 0; i < 4; i++) putMinion(s, 0, CROC);
    s.players[1].maxMana = 6;
    expect(played(s, turn(s).actions)).toEqual([]);
    const thin = table('WARRIOR', 'MAGE', 2);
    giveCard(thin, 0, CROC);
    thin.players[1].maxMana = 6;
    expect(exposure(thin, 0)).toBe(0);
    expect(played(thin, turn(thin).actions)).toEqual([CROC]);
  });
});

describe('rule 7: removal and area damage', () => {
  const holding = (card: string, mana: number, targets: string[]) => {
    const s = table('MAGE', 'WARRIOR', mana);
    giveCard(s, 0, card);
    for (const t of targets) putMinion(s, 1, t);
    return played(s, turn(s).actions);
  };

  it('saves hard removal from a small target and uses it on a big one', () => {
    expect(holding(POLYMORPH, 4, [RAIDER])).toEqual([]);
    expect(holding(POLYMORPH, 4, [OGRE])).toEqual([POLYMORPH]);
  });

  it('uses it early on a small minion that is snowballing', () => {
    expect(holding(POLYMORPH, 4, ['VAN_EX1_095'])).toEqual([POLYMORPH]);
  });

  it('spends area damage on two or more minions, not on one small one', () => {
    expect(holding(FLAMESTRIKE, 7, [RAIDER])).toEqual([]);
    expect(holding(FLAMESTRIKE, 7, [CROC, CROC, YETI])).toEqual([FLAMESTRIKE]);
  });

  it('keeps burn for the face when a kill is coming into reach', () => {
    const s = table('MAGE', 'WARRIOR', 4);
    giveCard(s, 0, FIREBALL);
    giveCard(s, 0, FIREBALL);
    putMinion(s, 1, YETI);
    s.players[1].hp = 12;
    expect(turn(s).after.players[1].board).toHaveLength(1);
  });
});

describe('rule 8: hero power and weapons', () => {
  it('uses the hero power with spare mana', () => {
    const s = table('MAGE', 'WARRIOR', 2);
    expect(turn(s).actions).toContainEqual(expect.objectContaining({ type: 'POWER' }));
  });

  it('does not Life Tap when it cannot afford to', () => {
    const s = table('WARLOCK', 'MAGE', 2);
    s.players[0].hp = 3;
    expect(turn(s).actions).toEqual([]);
  });

  it('does not heal in a way that feeds the enemy Lightwarden', () => {
    const s = table('PRIEST', 'PRIEST', 2);
    putMinion(s, 1, 'VAN_EX1_001');
    s.players[0].hp = 30;
    putMinion(s, 0, 'VAN_CS2_119').damage = 1;
    expect(turn(s).after.players[1].board.every((m) => m.attack <= 1)).toBe(true);
  });

  it('counts the health a weapon attack costs', () => {
    const s = table('WARRIOR', 'MAGE');
    s.players[0].weapon = { cardId: 'VAN_CS2_106', attack: 3, durability: 2 };
    s.players[0].hp = 6;
    putMinion(s, 1, OGRE);
    expect(turn(s).actions.filter((a) => a.type === 'ATTACK' && a.attacker === HERO_ATTACKER && a.target.kind === 'minion')).toEqual([]);
  });

  it('keeps a better weapon that still has swings', () => {
    const s = table('ROGUE', 'WARRIOR', 2);
    s.players[0].weapon = { cardId: 'VAN_CS2_080', attack: 3, durability: 4 };
    s.players[0].heroAttacksThisTurn = 1;
    expect(turn(s).actions).toEqual([]);
  });
});

describe('rule 9: secrets', () => {
  const secrets = (s: GameState) => imagine(s, { rngState: 5 }).players[1].secrets;

  it('assumes a secret its class could have', () => {
    const s = table('WARRIOR', 'MAGE');
    s.players[1].secrets = ['VAN_EX1_289'];
    for (let seed = 1; seed < 30; seed++) {
      const [guess] = imagine(s, { rngState: seed }).players[1].secrets;
      expect(['VAN_EX1_287', 'VAN_EX1_289', 'VAN_EX1_294', 'VAN_EX1_295', 'VAN_tt_010']).toContain(guess);
    }
  });

  it('rules out what did not trigger', () => {
    let s = table('WARRIOR', 'MAGE');
    s.players[1].secrets = ['VAN_EX1_295'];
    const mine = putMinion(s, 0, YETI);
    s = apply(s, { type: 'ATTACK', player: 0, attacker: mine.iid, target: { kind: 'hero', player: 1 } }).state;
    expect(s.players[1].ruledOut?.[0]).toContain('VAN_EX1_289');
    for (let seed = 1; seed < 30; seed++) {
      expect(imagine(s, { rngState: seed }).players[1].secrets).not.toContain('VAN_EX1_289');
    }
    expect(secrets(s)).toHaveLength(1);
  });

  it('springs a trap with the smallest minion first', () => {
    const s = table('WARRIOR', 'HUNTER');
    s.players[1].secrets = ['VAN_EX1_611'];
    putMinion(s, 0, OGRE);
    const small = putMinion(s, 0, RAIDER);
    expect(bot(s, { rngState: 1 })).toMatchObject({ type: 'ATTACK', attacker: small.iid });
  });

  it('plays its own secret when the enemy cannot test it cheaply', () => {
    const open = table('MAGE', 'WARRIOR', 3);
    putMinion(open, 1, OGRE);
    const probed = table('MAGE', 'WARRIOR', 3);
    putMinion(probed, 1, OGRE);
    putMinion(probed, 1, WISP);
    expect(secretWorth(open, 0, 'VAN_EX1_594')).toBeGreaterThan(secretWorth(probed, 0, 'VAN_EX1_594'));
    giveCard(open, 0, 'VAN_EX1_594');
    giveCard(probed, 0, 'VAN_EX1_594');
    expect(played(open, turn(open).actions)).toEqual(['VAN_EX1_594']);
    expect(played(probed, turn(probed).actions)).toEqual([]);
  });
});

describe('rule 10: the enemy turn', () => {
  const answer = (enemy: CardClass, card: string, mana: number) => {
    const s = table('WARRIOR', enemy);
    putMinion(s, 0, CROC);
    s.players[1].hand = [];
    giveCard(s, 1, card);
    s.players[1].maxMana = mana - 1;
    return reply(apply(s, { type: 'END_TURN', player: 0 }).state);
  };

  it('expects area damage', () => {
    expect(answer('MAGE', FLAMESTRIKE, 7).players[0].board).toHaveLength(0);
  });

  it('expects burn and charge', () => {
    expect(answer('MAGE', FIREBALL, 4).players[0].board.length + answer('MAGE', FIREBALL, 4).players[0].hp).toBeLessThan(31);
    expect(answer('WARRIOR', 'VAN_CS2_124', 3).players[0].board).toHaveLength(0);
  });

  it('expects the hero power', () => {
    expect(answer('HUNTER', OGRE, 2).players[0].hp).toBe(28);
  });
});

describe('rule 11: cards and fatigue', () => {
  it('does not draw into a full hand', () => {
    const s = table('WARLOCK', 'MAGE', 2);
    for (let i = 0; i < 10; i++) giveCard(s, 0, OGRE);
    expect(turn(s).actions).toEqual([]);
  });

  it('stops drawing when the deck is empty', () => {
    const s = table('WARLOCK', 'MAGE', 2);
    s.players[0].deck = [];
    s.players[0].fatigue = 2;
    expect(turn(s).actions).toEqual([]);
  });

  it('values a card by what it can still do', () => {
    const s = table('WARLOCK', 'MAGE');
    giveCard(s, 0, 'VAN_NEW1_003');
    giveCard(s, 0, CROC);
    const [pact, croc] = s.players[0].hand;
    expect(handValue(s, 0, pact)).toBeLessThan(handValue(s, 0, croc));
    s.players[1].heroClass = 'WARLOCK';
    expect(handValue(s, 0, pact)).toBeGreaterThanOrEqual(handValue(s, 0, croc));
  });
});

describe('rule 12: fair play', () => {
  function game(): GameState {
    const s = table('MAGE', 'HUNTER', 4);
    giveCard(s, 0, FIREBALL);
    putMinion(s, 0, YETI);
    putMinion(s, 1, CROC);
    s.players[1].secrets = ['VAN_EX1_610'];
    return s;
  }

  it('cannot see the enemy hand, deck or secrets', () => {
    const other = game();
    other.players[1].hand = other.players[1].hand.map((c) => (c.cardId === COIN ? c : { ...c, cardId: FIREBALL }));
    other.players[1].deck = other.players[1].deck.map((c) => ({ ...c, cardId: WISP }));
    other.players[1].secrets = ['VAN_EX1_611'];
    expect(imagine(other, { rngState: 9 })).toEqual(imagine(game(), { rngState: 9 }));
    expect(turn(other, 4).actions[0]).toEqual(turn(game(), 4).actions[0]);
  });

  it('cannot see its own draws or the coming dice', () => {
    const other = game();
    other.players[0].deck.reverse();
    other.rngState ^= 12345;
    expect(imagine(other, { rngState: 9 })).toEqual(imagine(game(), { rngState: 9 }));
  });
});

// Each of these was seen in a full game watched turn by turn.
describe('misplays seen in play', () => {
  it('plays Wild Growth on turn 2 when there is nothing else to play', () => {
    const s = table('DRUID', 'ROGUE', 2);
    giveCard(s, 0, 'VAN_CS2_013');
    giveCard(s, 0, OGRE);
    expect(played(s, turn(s).actions)).toEqual(['VAN_CS2_013']);
  });

  it('saves Wild Growth at 9 crystals', () => {
    for (const hand of [[], [YETI], ['VAN_EX1_178']]) {
      const s = table('DRUID', 'ROGUE', 9);
      for (const id of ['VAN_CS2_013', ...hand]) giveCard(s, 0, id);
      expect(played(s, turn(s).actions)).toEqual(hand);
    }
  });

  it('draws with Wild Growth at 10 crystals before anything else, but not in place of a full turn', () => {
    const card = (hand: string[]) => {
      const s = table('DRUID', 'ROGUE', 10);
      for (const id of ['VAN_CS2_013', ...hand]) giveCard(s, 0, id);
      return played(s, turn(s).actions);
    };
    expect(card([OGRE])[0]).toBe('VAN_CS2_013');
    expect(card(['VAN_EX1_178'])[0]).toBe('VAN_CS2_013'); // and not the hero power with the last 3 mana
    expect(card([OGRE, YETI])).not.toContain('VAN_CS2_013');
  });

  it('swings a weapon it could otherwise leave idle', () => {
    for (const [cardId, attack] of [['VAN_CS2_082', 1], ['VAN_CS2_106', 3]] as const) {
      const s = table('ROGUE', 'PRIEST');
      s.players[0].weapon = { cardId, attack, durability: 2 };
      expect(turn(s).actions.some(faceAttack)).toBe(true);
    }
  });

  it('plays a secret on curve instead of the hero power', () => {
    const s = table('MAGE', 'WARRIOR', 3);
    giveCard(s, 0, 'VAN_EX1_294');
    giveCard(s, 0, OGRE);
    s.players[1].maxMana = 2;
    expect(played(s, turn(s).actions)).toEqual(['VAN_EX1_294']);
  });

  it('spends spare mana on burn that can only go face', () => {
    const s = table('ROGUE', 'WARRIOR', 7);
    s.players[0].maxMana = 7;
    giveCard(s, 0, 'VAN_CS2_075');
    giveCard(s, 0, OGRE);
    expect(played(s, turn(s).actions).sort()).toEqual([OGRE, 'VAN_CS2_075'].sort());
  });

  it('does not spend a big burn spell on a small minion', () => {
    const s = table('MAGE', 'WARRIOR', 4);
    giveCard(s, 0, FIREBALL);
    giveCard(s, 0, YETI);
    putMinion(s, 1, RAIDER);
    expect(played(s, turn(s).actions)).toEqual([YETI]);
  });

  it('plays a two drop rather than pinging', () => {
    const s = table('MAGE', 'SHAMAN', 2);
    giveCard(s, 0, CROC);
    putMinion(s, 1, 'VAN_EX1_082');
    expect(played(s, turn(s).actions)).toEqual([CROC]);
  });

  it('keeps the Coin early rather than cashing it in for a hero power', () => {
    const s = table('SHAMAN', 'HUNTER', 3);
    giveCard(s, 0, COIN);
    giveCard(s, 0, CROC);
    giveCard(s, 0, OGRE);
    expect(played(s, turn(s).actions)).toEqual([CROC]);
  });

  it('spends the Coin later on when it fits a second play into the turn', () => {
    const s = table('WARRIOR', 'PALADIN', 5);
    giveCard(s, 0, COIN);
    giveCard(s, 0, YETI);
    giveCard(s, 0, CROC);
    expect(played(s, turn(s).actions).sort()).toEqual([COIN, YETI, CROC].sort());
  });

  it('knows a corrupted minion is already dead', () => {
    const s = table('WARLOCK', 'ROGUE', 1);
    giveCard(s, 0, 'VAN_CS2_063');
    putMinion(s, 1, 'VAN_CS2_201');
    expect(played(s, turn(s).actions)).toEqual(['VAN_CS2_063']);
  });

  it('does not throw away its own minion when it is losing anyway', () => {
    const s = table('WARLOCK', 'PRIEST', 5);
    s.players[0].hp = 6;
    giveCard(s, 0, 'VAN_CS2_197');
    giveCard(s, 0, 'VAN_EX1_316');
    for (let i = 0; i < 4; i++) putMinion(s, 1, OGRE);
    expect(played(s, turn(s).actions)).not.toContain('VAN_EX1_316');
  });

  it('develops with all its mana when under pressure', () => {
    const s = table('SHAMAN', 'ROGUE', 9);
    giveCard(s, 0, 'VAN_EX1_396');
    giveCard(s, 0, 'VAN_DS1_055');
    putMinion(s, 1, 'VAN_CS1_069');
    putMinion(s, 1, 'VAN_CS2_186');
    putMinion(s, 1, 'VAN_CS2_186');
    expect(turn(s).after.players[0].mana).toBe(0);
  });

  it('does not use an area spell on a single minion it cannot kill', () => {
    const s = table('MAGE', 'WARRIOR', 6);
    giveCard(s, 0, 'VAN_CS2_028');
    giveCard(s, 0, YETI);
    putMinion(s, 1, 'VAN_EX1_028');
    expect(played(s, turn(s).actions)).toEqual([YETI]);
  });

  it('plays the minion that reacts before the one it reacts to', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = table('ROGUE', 'DRUID', 7, `order${seed}`);
      giveCard(s, 0, 'VAN_CS2_221');
      giveCard(s, 0, 'VAN_NEW1_019');
      putMinion(s, 1, OGRE);
      expect(played(s, turn(s, seed).actions)).toEqual(['VAN_NEW1_019', 'VAN_CS2_221']);
    }
  });
});

describe('draw first, then plan again', () => {
  const INTELLECT = 'VAN_CS2_023', ENGINEER = 'VAN_EX1_015';

  it('taps first, then plays the card it drew', () => {
    const s = table('WARLOCK', 'PRIEST', 3);
    for (const c of s.players[0].deck) c.cardId = RAIDER;
    const { actions, after } = turn(s);
    expect(actions[0]).toEqual({ type: 'POWER', player: 0 });
    expect(after.players[0].board.map((m) => m.cardId)).toEqual([RAIDER]);
  });

  it('still taps with mana left over after other plays', () => {
    const s = table('WARLOCK', 'PRIEST', 4);
    s.players[0].mana = 2;
    expect(turn(s).actions).toEqual([{ type: 'POWER', player: 0 }]);
  });

  // The match it was reported from: the Priest's board and a burst spell could then have killed the Warlock.
  const behind = (hp: number) => {
    const s = table('WARLOCK', 'PRIEST', 10);
    s.openLists = true;
    s.pool = 'TGT';
    s.players[0].mana = 9;
    s.players[0].hp = hp;
    Object.assign(s.players[1], { hp: 11, maxMana: 10 });
    s.turn = 20;
    for (const id of ['FP1_002t', 'FP1_002t', 'BRM_006t', 'VAN_EX1_556']) putMinion(s, 0, id).attacksThisTurn = 1;
    putMinion(s, 0, 'VAN_CS2_065', false);
    putMinion(s, 1, OGRE);
    putMinion(s, 1, YETI);
    putMinion(s, 1, 'FP1_023');
    return s;
  };

  it('taps with spare mana even when behind on the board', () => {
    expect(turn(behind(17)).actions[0]).toEqual({ type: 'POWER', player: 0 });
  });

  it('does not tap down to where the enemy board kills it', () => {
    expect(turn(behind(12)).actions).not.toContainEqual({ type: 'POWER', player: 0 });
  });

  it('taps before playing a minion when it has the mana for both', () => {
    for (const [card, mana] of [[CROC, 4], [YETI, 6], [OGRE, 8], [OGRE, 10]] as const) {
      const s = table('WARLOCK', 'PRIEST', mana);
      giveCard(s, 0, card);
      putMinion(s, 1, YETI);
      expect(turn(s).actions[0]).toEqual({ type: 'POWER', player: 0 });
    }
  });

  it('taps before its other card draw', () => {
    const s = table('WARLOCK', 'PRIEST', 7);
    giveCard(s, 0, ENGINEER);
    expect(turn(s).actions[0]).toEqual({ type: 'POWER', player: 0 });
  });

  it('may play the Coin before tapping, since it spends no mana', () => {
    const s = table('WARLOCK', 'PRIEST', 5);
    giveCard(s, 0, COIN);
    const yeti = giveCard(s, 0, YETI);
    const { actions } = turn(s);
    const tap = actions.findIndex((a) => a.type === 'POWER');
    expect(tap).toBeGreaterThanOrEqual(0);
    expect(tap).toBeLessThan(actions.findIndex((a) => a.type === 'PLAY' && a.iid === yeti));
  });



  it('casts its card draw before the rest of the turn', () => {
    for (const [card, mana] of [[INTELLECT, 5], [ENGINEER, 4]] as const) {
      const s = table('MAGE', 'PRIEST', mana);
      giveCard(s, 0, CROC);
      giveCard(s, 0, card);
      const { actions } = turn(s);
      expect(played(s, actions.slice(0, 1))).toEqual([card]);
    }
  });
});

// Tempo and card advantage, after Icy Veins' guides: mana is the unit of tempo, and a card drawn is worth most to a
// short hand and least to a board under attack.
describe('tempo and card advantage', () => {
  const INTELLECT = 'VAN_CS2_023', SENJIN = 'VAN_CS2_179', RAPTOR = 'VAN_CS2_172';

  it('counts the mana a minion cost, so it removes the costlier of two equal bodies', () => {
    const s = table('MAGE', 'WARRIOR', 2);
    giveCard(s, 0, 'VAN_CS2_024');
    const cheap = putMinion(s, 1, CROC);
    const dear = putMinion(s, 1, OGRE);
    for (const m of [cheap, dear]) { m.buffAttack += 3 - m.attack; m.attack = 3; }
    dear.damage = 4;
    const { after } = turn(s);
    expect(after.players[1].board.map((m) => m.cardId)).toEqual([CROC]);
  });

  it('refuels a short hand with card draw when the board is calm', () => {
    const s = table('MAGE', 'WARRIOR', 3);
    s.players[0].maxMana = s.players[1].maxMana = 8;
    giveCard(s, 0, INTELLECT);
    giveCard(s, 0, 'VAN_CS2_013');
    expect(played(s, turn(s).actions)[0]).toBe(INTELLECT);
  });

  it('develops instead of drawing while under attack', () => {
    const s = table('MAGE', 'WARRIOR', 4);
    s.players[0].hp = 12;
    giveCard(s, 0, INTELLECT);
    giveCard(s, 0, SENJIN);
    putMinion(s, 1, YETI);
    putMinion(s, 1, RAPTOR);
    expect(played(s, turn(s).actions)).toEqual([SENJIN]);
  });

  it('plays to take the board back when behind on it and under attack', () => {
    const s = table('MAGE', 'WARRIOR', 4);
    putMinion(s, 1, YETI);
    putMinion(s, 1, CROC);
    s.players[0].hp = 14;
    expect(stanceOf(s, 0).contest).toBe(true);
    s.players[1].board = [];
    expect(stanceOf(s, 0).contest).toBe(false);
  });

  it('spends the Coin early when it has to take the board back', () => {
    const s = table('HUNTER', 'DRUID', 3);
    s.players[0].hp = 20;
    putMinion(s, 1, 'VAN_EX1_085');
    putMinion(s, 1, 'VAN_CS2_117');
    giveCard(s, 0, COIN);
    giveCard(s, 0, YETI);
    giveCard(s, 0, OGRE);
    expect(stanceOf(s, 0).contest).toBe(true);
    expect(played(s, turn(s).actions)).toEqual([COIN, YETI]);
  });

  it('values a drawn card by how short the hand was and how calm the board is', () => {
    const s = table('MAGE', 'WARRIOR', 3);
    for (let i = 0; i < 5; i++) giveCard(s, 0, RAPTOR);
    const perCard = (from: number, pressure = 0) =>
      (evaluate(s, 0, { ...CONTROL, hand: from, pressure }) - evaluate(s, 0, { ...CONTROL, hand: 5, pressure })) / (5 - from);
    expect(perCard(2)).toBeGreaterThan(perCard(3));
    expect(perCard(3, 1)).toBeLessThan(0);
  });
});

describe('Naxxramas minions', () => {
  const CREEPER = 'FP1_002', EGG = 'FP1_007', DEATHLORD = 'FP1_009';

  it('counts what a Deathrattle leaves behind, until it is silenced', () => {
    const s = table();
    const creeper = putMinion(s, 0, CREEPER);
    const before = minionValue(creeper);
    creeper.silenced = true;
    expect(before).toBeGreaterThan(minionValue(creeper));
    const deathlord = putMinion(s, 1, DEATHLORD);
    const giving = minionValue(deathlord);
    deathlord.silenced = true;
    expect(giving).toBeLessThan(minionValue(deathlord));
  });

  it('goes face rather than hatching an enemy egg it gains nothing from killing', () => {
    const s = table('WARRIOR', 'MAGE');
    putMinion(s, 0, 'VAN_CS2_172');
    putMinion(s, 1, EGG);
    expect(turn(s).actions.every(faceAttack)).toBe(true);
  });
});

describe('The Grand Tournament', () => {
  const tgt = (cls: CardClass, mana: number, hand: string[], mine: string[] = [], theirs: string[] = []) => {
    const s = table(cls, 'WARRIOR', mana);
    s.pool = 'TGT';
    for (const id of hand) giveCard(s, 0, id);
    for (const id of mine) putMinion(s, 0, id);
    for (const id of theirs) putMinion(s, 1, id);
    return s;
  };
  const kinds = (s: GameState) => turn(s).actions.map((a) => a.type).filter((t) => t !== 'ATTACK');

  it('taps after an Inspire minion, not only before', () => {
    expect(kinds(tgt('WARLOCK', 7, ['AT_119'], [], [YETI]))).toEqual(['PLAY', 'POWER']);
  });

  it('taps twice with Garrison Commander', () => {
    expect(kinds(tgt('WARLOCK', 4, [], ['AT_080'], [CROC]))).toEqual(['POWER', 'POWER']);
  });

  it('plays Floating Watcher, then taps to grow it', () => {
    const grown = (s: GameState) => {
      const { actions, after } = turn(s);
      const own = (a: Action) => a.type === 'POWER' || (a.type === 'PLAY' && s.players[0].hand.find((h) => h.iid === a.iid)?.cardId === 'GVG_100');
      expect(actions.filter(own).map((a) => a.type)).toEqual(['PLAY', 'POWER']);
      expect(after.players[0].board.find((m) => m.cardId === 'GVG_100')).toMatchObject({ attack: 6, maxHealth: 6 });
    };
    grown(tgt('WARLOCK', 7, ['GVG_100'], [], [YETI]));
    // The match it was reported from.
    const s = tgt('WARLOCK', 7, ['GVG_100', YETI, CROC], ['AT_111', 'AT_095'], ['VAN_EX1_028', 'AT_094']);
    s.players[1].heroClass = 'WARLOCK';
    grown(s);
    // With other cards played before it.
    grown(tgt('WARLOCK', 9, ['GVG_100', CROC], [], [YETI]));
  });

  it('plays Justicar Trueheart for the better Hero Power on an even board', () => {
    const s = tgt('PALADIN', 6, ['AT_132', OGRE], [CROC], [CROC]);
    expect(played(s, turn(s).actions)).toEqual(['AT_132']);
  });

  it('keeps Mulch from a small minion', () => {
    const s = tgt('DRUID', 3, ['AT_044', CROC], [], [CROC]);
    expect(played(s, turn(s).actions)).toEqual([CROC]);
  });
  it('leaves Justicar Trueheart for the sturdier minion when close to dying', () => {
    const s = tgt('PALADIN', 6, ['AT_132', OGRE], [], [YETI]);
    s.players[0].hp = 8;
    expect(played(s, turn(s).actions)).toEqual([OGRE]);
  });

  it('puts the most stats on the board, whatever an Inspire minion might do later', () => {
    const knight = tgt('PALADIN', 5, ['AT_076', YETI], [], [CROC]);
    expect(played(knight, turn(knight).actions)).toEqual([YETI]);
    const regent = tgt('PALADIN', 4, ['AT_100', 'VAN_CS2_189'], [], [CROC]);
    expect(played(regent, turn(regent).actions).sort()).toEqual(['AT_100', 'VAN_CS2_189']);
  });
});
