import { describe, expect, it } from 'vitest';
import { CONTROL, evaluate, handValue, reach, secretWorth } from '../src/ai/evaluate';
import { imagine } from '../src/ai/imagine';
import { classSecrets } from '../src/ai/knowledge';
import { offerWorth } from '../src/ai/offers';
import { createPolicy } from '../src/ai/planner';
import { misplay } from '../src/ai/plans';
import { apply } from '../src/engine/game';
import type { CardClass, GameState } from '../src/engine/types';
import { equip, FIREBALL, giveCard, handIds, ids, MURLOC, OGRE, play, putMinion, RAPTOR, ready, WISP, YETI } from './cardkit';

const LANTERN = 'LOEA16_3', TIMEPIECE = 'LOEA16_4', MIRROR = 'LOEA16_5', CURSED = 'LOE_007t', RENO = 'LOE_011';
const explorers = (cls: CardClass = 'MAGE', foe: CardClass = 'WARRIOR'): GameState => { const s = ready(cls, foe); s.pool = 'LOE'; return s; };
const favorite = (s: GameState, options: string[]) => options.reduce((a, b) => (offerWorth(s, 0, b) > offerWorth(s, 0, a) ? b : a));

describe('what the opponent takes from a Discover', () => {
  it('goes by the owner\'s ratings when nothing on the table speaks for a card', () => {
    const s = play(explorers(), 'LOE_029');
    for (const at of [0, 1, 2]) {
      s.discovery!.options = [WISP, WISP, WISP].map((id, i) => (i === at ? YETI : id));
      expect(createPolicy()(s, { rngState: at })).toEqual({ type: 'DISCOVER', player: 0, index: at });
    }
  });

  it('looks for burn when the enemy is almost dead, and for area damage when overrun', () => {
    const s = explorers();
    s.players[0].mana = 0;
    const calm = [offerWorth(s, 0, FIREBALL), offerWorth(s, 0, 'VAN_CS2_032')];
    s.players[1].hp = 8;
    for (let i = 0; i < 4; i++) putMinion(s, 1, RAPTOR);
    expect(offerWorth(s, 0, FIREBALL)).toBeGreaterThan(calm[0]);
    expect(offerWorth(s, 0, 'VAN_CS2_032')).toBeGreaterThan(calm[1]);
  });

  it('fits Rafaam\'s artifact to the table', () => {
    const all = [LANTERN, TIMEPIECE, MIRROR];
    const s = explorers();
    putMinion(s, 0, OGRE);
    expect(favorite(s, all)).toBe(MIRROR);
    for (let i = 0; i < 4; i++) putMinion(s, 0, YETI);
    expect(favorite(s, all)).toBe(LANTERN);
    for (let i = 0; i < 3; i++) putMinion(s, 1, RAPTOR);
    expect(favorite(s, all)).toBe(TIMEPIECE);
  });

  it('leaves Life Tap alone when low on life', () => {
    const s = explorers('PRIEST');
    const powers = ['VAN_HERO_07bp', 'VAN_HERO_03bp', 'VAN_HERO_01bp'];
    expect(favorite(s, powers)).toBe('VAN_HERO_07bp');
    s.players[0].hp = 7;
    expect(favorite(s, powers)).toBe('VAN_HERO_01bp');
  });
});

describe('what the opponent knows of the League of Explorers', () => {
  it('a Cursed! card hurts the side that holds it, and stays known in the enemy hand', () => {
    const s = explorers();
    const before = evaluate(s, 0, CONTROL);
    giveCard(s, 1, CURSED);
    expect(evaluate(s, 0, CONTROL)).toBeGreaterThan(before);
    giveCard(s, 1, OGRE);
    expect(handIds(imagine(s, { rngState: 4 }), 1).filter((id) => id === CURSED)).toHaveLength(1);
    const mine = explorers();
    giveCard(mine, 0, CURSED);
    expect(evaluate(mine, 0, CONTROL)).toBeLessThan(before);
  });

  it('counts Animated Armor, Cursed Blade and Eerie Statue in the damage a board can do', () => {
    const s = explorers();
    for (let i = 0; i < 3; i++) putMinion(s, 1, YETI);
    const [me, foe] = s.players;
    expect(reach(foe, me)).toBe(12);
    equip(s, 0, 'LOE_118', 2, 3);
    expect(reach(foe, me)).toBe(24);
    me.weapon = null;
    putMinion(s, 0, 'LOE_119');
    expect(reach(foe, me)).toBe(8); // 4 of the 12 kill the Armor first
    putMinion(s, 1, 'LOE_107');
    expect(reach(foe, me)).toBe(8);
    const lone = explorers();
    putMinion(lone, 1, 'LOE_107');
    expect(reach(lone.players[1], lone.players[0])).toBe(7);
  });

  it('holds Reno Jackson only while his heal would work', () => {
    const s = explorers();
    const reno = { iid: 1, cardId: RENO, costMod: 0 };
    const off = handValue(s, 0, reno);
    s.players[0].deck = [WISP, YETI, OGRE].map((cardId, i) => ({ iid: 900 + i, cardId, costMod: 0 }));
    expect(handValue(s, 0, reno)).toBeGreaterThan(off);
  });

  it('waits with Anyfin Can Happen for three dead Murlocs, on either side', () => {
    const s = explorers('PALADIN');
    const action = { type: 'PLAY', player: 0, iid: giveCard(s, 0, 'LOE_026') } as const;
    expect(misplay(s, 0, action, CONTROL)).toBe(10);
    s.players[0].graveyard = [MURLOC, YETI];
    s.players[1].graveyard = [MURLOC, MURLOC];
    expect(misplay(s, 0, action, CONTROL)).toBe(0);
  });

  it('suspects the two new secrets, in this format only', () => {
    expect([classSecrets('HUNTER', 'LOE').includes('LOE_021'), classSecrets('PALADIN', 'LOE').includes('LOE_027')]).toEqual([true, true]);
    expect([classSecrets('HUNTER', 'TGT').includes('LOE_021'), classSecrets('PALADIN', 'TGT').includes('LOE_027')]).toEqual([false, false]);
    const s = explorers('PALADIN');
    const early = secretWorth(s, 0, 'LOE_027');
    for (let i = 0; i < 3; i++) putMinion(s, 1, WISP);
    expect(secretWorth(s, 0, 'LOE_027')).toBeGreaterThan(early);
  });
});

describe('whole turns with the new cards', () => {
  const bot = createPolicy();
  // Plays the turn with this hand, and says which cards were played.
  const turn = (s: GameState, mana: number, hand: string[]) => {
    Object.assign(s.players[0], { mana, maxMana: mana });
    for (const id of hand) giveCard(s, 0, id);
    const rng = { rngState: 1 };
    const played: string[] = [];
    for (let i = 0; i < 20 && s.phase === 'PLAY'; i++) {
      const a = bot(s, rng);
      if (a.type === 'END_TURN') break;
      if (a.type === 'PLAY') played.push(s.players[0].hand.find((h) => h.iid === a.iid)!.cardId);
      s = apply(s, a).state;
    }
    return { played, s };
  };

  it('plays Reno Jackson when hurt, and something else when not', () => {
    const singles = (hp: number) => {
      const s = explorers();
      s.players[0].hp = hp;
      s.players[0].deck = [WISP, YETI, OGRE].map((cardId, i) => ({ iid: 900 + i, cardId, costMod: 0 }));
      return turn(s, 6, [RENO, OGRE]);
    };
    expect(singles(9).s.players[0].hp).toBe(30);
    expect(singles(30).played).toEqual([OGRE]);
  });

  it('spends Entomb and Keeper of Uldaman on big minions', () => {
    const small = explorers('PRIEST');
    putMinion(small, 1, WISP);
    expect(turn(small, 6, ['LOE_104', OGRE]).played).toEqual([OGRE]);
    const big = explorers('PRIEST');
    putMinion(big, 1, OGRE);
    putMinion(big, 1, WISP);
    expect(ids(turn(big, 6, ['LOE_104', YETI]).s, 1)).toEqual([WISP]);
    const shrunk = explorers('PALADIN');
    putMinion(shrunk, 1, OGRE);
    expect(turn(shrunk, 4, ['LOE_017', YETI]).s.players[1].board[0].attack).toBe(3);
  });

  it('gets rid of a Cursed! with spare mana', () => {
    expect(turn(explorers(), 6, [CURSED, YETI]).played.sort()).toEqual([CURSED, YETI].sort());
  });

  it('plays Tunnel Trogg before it Overloads', () => {
    expect(turn(explorers('SHAMAN'), 5, ['VAN_EX1_248', 'LOE_018']).played).toEqual(['LOE_018', 'VAN_EX1_248']);
  });
});
