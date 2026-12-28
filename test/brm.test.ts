import { afterEach, describe, expect, it } from 'vitest';
import { cardPool, poolInfo } from '../src/draft/cardPool';
import { cardRating } from '../src/draft/judge';
import { allCards, cardDef, PLAYABLE_CLASSES } from '../src/engine/data';
import { apply, effectiveCost, legalActions, newGame } from '../src/engine/game';
import { processDeaths } from '../src/engine/events';
import { damageMinion } from '../src/engine/effects/primitives';
import { health } from '../src/engine/state';
import type { Action, CardClass, GameState, Target } from '../src/engine/types';
import { randomPolicy } from '../src/ai/policy';
import { createPolicy } from '../src/ai/planner';
import { clearHand, giveCard, putMinion, setMana, startGame, breathe } from './helpers';

afterEach(breathe);

const YETI = 'VAN_CS2_182', DRAKE = 'VAN_EX1_284';

function ready(cls: CardClass = 'MAGE'): GameState {
  const s = startGame('brm', [cls, 'WARRIOR']);
  s.pool = 'TGT';
  clearHand(s, 0);
  clearHand(s, 1);
  setMana(s, 0, 10);
  return s;
}
const hero = (player: 0 | 1): Target => ({ kind: 'hero', player });
const at = (iid: number): Target => ({ kind: 'minion', iid });
function play(from: GameState, cardId: string, target?: Target, choice?: number): GameState {
  const s = structuredClone(from);
  const iid = giveCard(s, 0, cardId);
  return apply(s, { type: 'PLAY', player: 0, iid, target, choice }).state;
}
const names = (s: GameState, p: 0 | 1) => s.players[p].board.map((m) => m.cardId);
const stats = (s: GameState, i = 0) => { const m = s.players[0].board[i]; return [m.attack, health(m)]; };
const hit = (s: GameState, iid: number, n: number) => { damageMinion(s, s.players.flatMap((p) => p.board).find((m) => m.iid === iid)!, n); processDeaths(s); };

describe('Blackrock Mountain', () => {
  it('has 31 cards at their launch stats, all rated', () => {
    expect(allCards().filter((c) => c.set === 'BRM' && c.collectible)).toHaveLength(31);
    expect(cardDef('BRM_028')).toMatchObject({ cost: 6, attack: 5, health: 5 });
    expect(cardDef('BRM_016').health).toBe(5);
    expect(cardPool('MAGE', 'GVG').some((c) => c.set === 'TGT')).toBe(false);
    expect(poolInfo('TGT').ready).toBe(true);
    for (const c of cardPool('NEUTRAL', 'TGT')) expect(() => cardRating(c.id)).not.toThrow();
  });

  it('rates its cards higher in the decks the sheet names', () => {
    const held = (id: string, n: number) => Array<string>(n).fill(id);
    expect([0, 2, 4].map((n) => cardRating('BRM_034', held(DRAKE, n)))).toEqual([3, 5, 5]);
    expect([0, 1, 2, 3].map((n) => cardRating('BRM_019', held('VAN_EX1_400', n)))).toEqual([1, 3, 4, 5]);
    expect([5, 6, 9].map((n) => cardRating('BRM_002', held('VAN_CS2_029', n)))).toEqual([3, 4, 5]);
  });

  it('discounts cards for each minion that died this turn, on either side', () => {
    const s = ready();
    const a = putMinion(s, 0, YETI), b = putMinion(s, 1, YETI);
    const held = ['BRM_001', 'BRM_003', 'BRM_009', 'BRM_025'].map((id) => giveCard(s, 0, id));
    const costs = () => held.map((iid) => effectiveCost(s, 0, s.players[0].hand.find((h) => h.iid === iid)!));
    const full = costs();
    hit(s, a.iid, 9);
    hit(s, b.iid, 9);
    expect(costs()).toEqual(full.map((c) => c - 2));
  });

  it('pays off for holding a Dragon', () => {
    for (const holding of [false, true]) {
      const s = ready();
      const boss = putMinion(s, 1, 'VAN_EX1_562');
      if (holding) giveCard(s, 0, DRAKE);
      expect(stats(play(s, 'BRM_033'))).toEqual(holding ? [3, 5] : [2, 4]);
      expect(stats(play(s, 'BRM_004'))).toEqual(holding ? [2, 3] : [2, 1]);
      const iid = giveCard(s, 0, 'BRM_029');
      const targets = legalActions(s, 0).flatMap((a) => (a.type === 'PLAY' && a.iid === iid ? [a.target] : []));
      expect(targets).toEqual(holding ? [at(boss.iid)] : [undefined]);
      expect(names(apply(s, { type: 'PLAY', player: 0, iid, target: targets[0] }).state, 1)).toHaveLength(holding ? 0 : 1);
      if (holding) expect(play(s, 'BRM_034', hero(1)).players[1].hp).toBe(27);
    }
  });

  it('takes 2 off only the next Dragon after Dragon Consort', () => {
    let s = play(ready(), 'BRM_018');
    const drake = giveCard(s, 0, DRAKE);
    const cost = () => effectiveCost(s, 0, s.players[0].hand.find((h) => h.iid === drake)!);
    expect(cost()).toBe(cardDef(DRAKE).cost - 2);
    s = play(s, 'BRM_024');
    expect(cost()).toBe(cardDef(DRAKE).cost);
  });

  it('reacts to damage', () => {
    const s = ready();
    const patron = putMinion(s, 0, 'BRM_019'), egg = putMinion(s, 0, 'BRM_022'), boss = putMinion(s, 0, 'BRM_006'), flinger = putMinion(s, 0, 'BRM_016');
    for (const m of [patron, egg, boss, flinger]) hit(s, m.iid, 1);
    expect(names(s, 0)).toEqual(['BRM_019', 'BRM_019', 'BRM_022', 'BRM_022t', 'BRM_006', 'BRM_006t', 'BRM_016']);
    expect(s.players[1].hp).toBe(28);
    hit(s, patron.iid, 9);
    expect(names(s, 0).filter((id) => id === 'BRM_019')).toHaveLength(1);
  });

  it('answers spells with Flamewaker and Dragonkin Sorcerer', () => {
    const s = ready();
    putMinion(s, 0, 'BRM_002');
    const sorcerer = putMinion(s, 0, 'BRM_020');
    const after = play(s, 'BRM_003', at(sorcerer.iid));
    expect(after.players[0].board[1]).toMatchObject({ attack: 4, maxHealth: 6, damage: 4 });
    expect(after.players[1].hp).toBe(28);
  });

  it('cheapens the hand with Emperor Thaurissan and doubles draws with Chromaggus', () => {
    const s = ready();
    putMinion(s, 0, 'BRM_028');
    putMinion(s, 0, 'BRM_031');
    const iid = giveCard(s, 0, YETI);
    const after = apply(s, { type: 'END_TURN', player: 0 }).state;
    expect(after.players[0].hand.find((h) => h.iid === iid)!.costMod).toBe(-1);
    const next = apply(after, { type: 'END_TURN', player: 1 }).state;
    expect(next.players[0].hand).toHaveLength(3);
  });

  it('replaces the hero with Ragnaros when Majordomo dies', () => {
    const s = ready();
    const m = putMinion(s, 0, 'BRM_027');
    hit(s, m.iid, 9);
    expect(s.players[0]).toMatchObject({ hp: 8, maxHp: 8, heroPowerId: 'BRM_027p' });
    expect(apply(s, { type: 'POWER', player: 0 }).state.players[1].hp).toBe(22);
  });

  it('plays the class spells', () => {
    let s = ready('DRUID');
    expect(stats(play(s, 'BRM_010', undefined, 0))).toEqual([5, 2]);
    expect(stats(play(s, 'BRM_010', undefined, 1))).toEqual([2, 5]);

    expect(play(s, 'BRM_013', hero(1)).players[0].hand).toHaveLength(1);
    expect(stats(play(s, 'BRM_014'))).toEqual([7, 7]);

    s = ready('PRIEST');
    const dead = putMinion(s, 0, YETI);
    hit(s, dead.iid, 9);
    expect(names(play(s, 'BRM_017'), 0)).toEqual([YETI]);

    s = ready('ROGUE');
    const theirs = putMinion(s, 1, YETI);
    expect(play(s, 'BRM_007', at(theirs.iid)).players[0].deck.filter((c) => c.cardId === YETI).length - s.players[0].deck.filter((c) => c.cardId === YETI).length).toBe(3);
    expect(play(s, 'BRM_008').players[1].board[0].damage).toBe(2);

    s = ready('SHAMAN');
    setMana(s, 0, 5);
    s.players[0].overloadLocked = 3;
    const shocked = play(s, 'BRM_011', hero(1));
    expect([shocked.players[1].hp, shocked.players[0].mana, shocked.players[0].overloadLocked]).toEqual([28, 6, 0]);

    s = ready('WARLOCK');
    putMinion(s, 0, 'BRM_006');
    putMinion(s, 1, YETI);
    const wrath = play(s, 'BRM_005');
    expect([wrath.players[0].board[0].damage, wrath.players[1].board[0].damage]).toEqual([0, 2]);

    s = ready('WARRIOR');
    putMinion(s, 1, YETI);
    expect(play(s, 'BRM_015').players[1].board[0].damage).toBe(1);
    s.players[0].hp = 12;
    expect(play(s, 'BRM_015').players[1].board[0].damage).toBe(3);
  });

  it('brings minions and spells from outside the deck', () => {
    const s = ready();
    expect(cardDef(names(play(s, 'BRM_026'), 1)[0]).cost).toBe(1);
    const spells = play(s, 'BRM_030').players[0].hand.map((h) => cardDef(h.cardId));
    expect(spells.map((d) => [d.type, d.cardClass])).toEqual([['SPELL', 'WARRIOR'], ['SPELL', 'WARRIOR']]);
    s.players[1].hp = 15;
    expect(stats(play(s, 'BRM_024'))).toEqual([9, 9]);
  });

  it('plays whole games from the pool without breaking', async () => {
    const bot = createPolicy();
    for (let seed = 0; seed < 60; seed++) {
      const classes: [CardClass, CardClass] = [PLAYABLE_CLASSES[seed % 9], PLAYABLE_CLASSES[(seed + 4) % 9]];
      const deck = (cls: CardClass) => {
        const pool = cardPool(cls, 'TGT');
        const fresh = pool.filter((c) => c.set === 'TGT');
        return Array.from({ length: 30 }, (_, i) => (i % 2 ? fresh[(seed + i) % fresh.length] : pool[(seed * 31 + i * 7) % pool.length]).id);
      };
      let s = newGame({ seed: `brm${seed}`, classes, decks: [deck(classes[0]), deck(classes[1])], pool: 'TGT' });
      const rng = { rngState: seed };
      for (const player of [0, 1] as const) s = apply(s, { type: 'MULLIGAN', player, replace: [] }).state;
      for (let step = 0; step < 600 && s.phase === 'PLAY'; step++) {
        const a: Action = seed < 4 ? bot(s, rng) : randomPolicy(s, rng);
        s = apply(s, a).state;
      }
      expect(s.phase).toBe('ENDED');
      await breathe();
    }
  }, 120_000);
});
