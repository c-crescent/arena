import { describe, expect, it } from 'vitest';
import { imagine } from '../src/ai/imagine';
import { createPolicy } from '../src/ai/planner';
import { randomPolicy } from '../src/ai/policy';
import { PLAYABLE_CLASSES, poolCards } from '../src/engine/data';
import { choosingAtRandom, discoverable } from '../src/engine/discover';
import { getScript } from '../src/engine/effects/index';
import { apply, cardDef, legalActions } from '../src/engine/game';
import type { CardClass, GameState } from '../src/engine/types';
import { at, face, giveCard, handIds, ids, play, putMinion, ready, RAPTOR, stats, WISP, YETI } from './cardkit';
import { breathe, setMana } from './helpers';

const SCARAB = 'LOE_029', FINLEY = 'LOE_076', BRANN = 'LOE_077', RAFAAM = 'LOE_092';
const explorers = (cls: CardClass = 'MAGE'): GameState => { const s = ready(cls); s.pool = 'LOE'; return s; };
const choose = (s: GameState, index: number) => apply(s, { type: 'DISCOVER', player: s.active, index });
const offered = (s: GameState) => s.discovery!.options;

describe('Discover', () => {
  it('stops the play at the choice, then adds the chosen card', () => {
    const s = explorers();
    setMana(s, 0, 10);
    const first = apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, SCARAB) });
    const mid = first.state;
    expect(offered(mid)).toHaveLength(3);
    expect(new Set(offered(mid)).size).toBe(3);
    for (const id of offered(mid)) expect([cardDef(id).cost, ['MAGE', 'NEUTRAL'].includes(cardDef(id).cardClass)]).toEqual([3, true]);
    expect([ids(mid, 0), handIds(mid, 0), mid.players[0].mana]).toEqual([[SCARAB], [], 8]);
    for (let i = 0; i < 3; i++) {
      const { state } = choose(mid, i);
      expect([ids(state, 0), handIds(state, 0), state.players[0].mana, state.discovery]).toEqual([[SCARAB], [offered(mid)[i]], 8, undefined]);
    }
  });

  it('allows nothing but the choice until it is made', () => {
    const s = play(explorers(), SCARAB);
    expect(legalActions(s, 0)).toEqual([0, 1, 2].map((index) => ({ type: 'DISCOVER', player: 0, index })));
    expect(legalActions(s, 1)).toEqual([]);
    expect(() => apply(s, { type: 'END_TURN', player: 0 })).toThrow();
    expect(() => choose(s, 3)).toThrow();
    expect(() => apply(s, { type: 'DISCOVER', player: 1, index: 0 })).toThrow();
    expect(() => choose(explorers(), 0)).toThrow();
  });

  it('survives being saved, and gives every event once, with or without the triggers', () => {
    for (const showTriggers of [false, true]) {
      const s = explorers();
      putMinion(s, 0, 'VAN_EX1_044'); // Questing Adventurer grows before the Battlecry
      putMinion(s, 0, BRANN);
      putMinion(s, 0, 'VAN_NEW1_019'); // Knife Juggler throws after it
      setMana(s, 0, 10);
      const a = apply(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, SCARAB) }, { showTriggers });
      const saved = JSON.parse(JSON.stringify(a.state)) as GameState;
      const b = choose(saved, 1);
      const c = choose(b.state, 1);
      expect(b.events).toEqual([]);
      expect([...a.events, ...b.events, ...c.events]).toEqual(c.state.log.slice(s.log.length));
      expect(c.events.some((e) => e.type === 'damage')).toBe(true);
      expect(a.events.filter((e) => e.type === 'triggered')).toHaveLength(showTriggers ? 1 : 0);
      expect(JSON.stringify(choose(choose(a.state, 1).state, 1).state)).toBe(JSON.stringify(c.state));
    }
  });

  it('asks twice with Brann Bronzebeard, each time with cards of its own', () => {
    let differ = 0;
    for (let i = 0; i < 10; i++) {
      const s = explorers();
      s.rngState = i;
      putMinion(s, 0, BRANN);
      const one = play(s, SCARAB);
      const two = choose(one, 2).state;
      expect([two.discovery!.picks, handIds(two, 0)]).toEqual([[offered(one)[2]], [offered(one)[2]]]);
      if (offered(one).join() !== offered(two).join()) differ++;
      const end = choose(two, 0).state;
      expect([handIds(end, 0), ids(end, 0), end.players[0].mana, end.discovery]).toEqual([[offered(one)[2], offered(two)[0]], [BRANN, SCARAB], 8, undefined]);
    }
    expect(differ).toBeGreaterThan(8);
  });

  it('offers class cards four times as often as neutral ones, and never the card that asks', () => {
    const s = explorers();
    const cost2 = (d: { cost: number }) => d.cost === 2;
    const of = (cls: string) => poolCards('LOE').filter((d) => d.cost === 2 && d.cardClass === cls && d.id !== SCARAB).length;
    let mage = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const [first, ...rest] = discoverable(s, 0, cardDef(SCARAB), cost2);
      if (cardDef(first).cardClass === 'MAGE') mage++;
      expect([first, ...rest]).not.toContain(SCARAB);
    }
    expect(mage / n).toBeCloseTo((4 * of('MAGE')) / (4 * of('MAGE') + of('NEUTRAL')), 1);
  });

  it('offers what there is when there are fewer than three, and nothing for nothing', () => {
    const s = explorers();
    expect(discoverable(s, 0, cardDef(SCARAB), (d) => d.id === YETI)).toEqual([YETI]);
    expect(discoverable(s, 0, cardDef(SCARAB), () => false)).toEqual([]);
  });

  it('goes by the hero a player has become', () => {
    const classes = (power: string) => {
      const s = explorers();
      s.players[0].heroPowerId = power;
      const seen = new Set<string>();
      for (let i = 0; i < 300; i++) for (const id of discoverable(s, 0, cardDef(SCARAB), (d) => d.cost === 3)) seen.add(cardDef(id).cardClass);
      return [...seen].sort();
    };
    expect(classes('VAN_EX1_tk33')).toEqual(['NEUTRAL', 'WARLOCK']);
    expect(classes('BRM_027p')).toEqual(['NEUTRAL', ...PLAYABLE_CLASSES].sort());
  });

  it('is random where nobody can be asked', () => {
    const s = explorers();
    const script = getScript(SCARAB)!.battlecry!;
    choosingAtRandom(() => script({ state: s, player: 0, sd: 0 }));
    script({ state: s, player: 1, sd: 0 });
    expect([s.players[0].hand.length, s.players[1].hand.length, s.discovery]).toEqual([1, 1, undefined]);
  });

  it('adds nothing to a full hand', () => {
    const s = explorers();
    for (let i = 0; i < 9; i++) giveCard(s, 0, WISP);
    putMinion(s, 0, BRANN);
    const end = choose(choose(play(s, SCARAB), 0).state, 0).state;
    expect([end.players[0].hand.length, end.discovery]).toEqual([10, undefined]);
  });
});

describe('choices that are not cards from the pool', () => {
  it('Sir Finley offers three basic Hero Powers of other classes, and the new one is ready', () => {
    for (const [cls, power] of [['MAGE', undefined], ['PRIEST', 'SHADOWFORM_1'], ['MAGE', 'AT_132_MAGE']] as const) {
      const seen = new Set<string>();
      for (let i = 0; i < 40; i++) {
        const s = explorers(cls);
        s.rngState = i * 7919;
        if (power) s.players[0].heroPowerId = power;
        s.players[0].heroPowerUsed = true;
        s.players[0].powerUses = 1;
        const mid = play(s, FINLEY);
        expect(new Set(offered(mid)).size).toBe(3);
        for (const id of offered(mid)) seen.add(cardDef(id).cardClass);
        const end = choose(mid, 1).state;
        expect([end.players[0].heroPowerId, end.players[0].heroPowerUsed]).toEqual([offered(mid)[1], false]);
      }
      expect([...seen].sort()).toEqual(PLAYABLE_CLASSES.filter((c) => c !== cls));
    }
  });

  it('Rafaam offers his three artifacts', () => {
    const s = play(explorers(), RAFAAM);
    expect(offered(s).map((id) => cardDef(id).name)).toEqual(['Lantern of Power', 'Timepiece of Horror', 'Mirror of Doom']);
    expect(handIds(choose(s, 2).state, 0)).toEqual(['LOEA16_5']);
  });
});

describe('the opponent and Discover', () => {
  it('imagines what a play will offer instead of looking', () => {
    const s = explorers();
    const iid = giveCard(s, 0, SCARAB);
    const real = offered(apply(s, { type: 'PLAY', player: 0, iid }).state).join();
    const rng = { rngState: 5 };
    const seen = Array.from({ length: 30 }, () => offered(apply(imagine(s, rng), { type: 'PLAY', player: 0, iid }).state).join());
    expect(new Set(seen).size).toBeGreaterThan(20);
    expect(seen.filter((o) => o === real).length).toBeLessThan(3);
  });

  it('knows the open choice and the cards drawn on the way to it, but not the enemy hand or the deck order', () => {
    const s = explorers('DRUID');
    s.players[1].hand.push({ iid: s.nextIid++, cardId: RAPTOR, costMod: 0 });
    s.players[0].deck.forEach((c, i) => { c.cardId = i % 2 ? WISP : YETI; });
    putMinion(s, 0, BRANN);
    const mid = play(s, SCARAB);
    // As if the play had drawn the third card from the bottom before it stopped.
    const drawn = mid.discovery!.from.players[0].deck.at(-3)!;
    mid.players[0].deck = mid.players[0].deck.filter((c) => c.iid !== drawn.iid);
    const rng = { rngState: 9 };
    const next = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const world = imagine(mid, rng);
      expect(offered(world)).toEqual(offered(mid));
      expect(world.discovery!.from.players[0].deck[0].iid).toBe(drawn.iid);
      expect(world.discovery!.from.players[1].hand[0].iid).toBeLessThan(0);
      expect(handIds(choose(world, 1).state, 0)).toEqual([offered(mid)[1]]);
      next.add(offered(choose(world, 1).state).join());
    }
    expect(next.size).toBeGreaterThan(5);
  });

  it('takes the card that wins the game', () => {
    const bot = createPolicy();
    for (const at of [0, 1, 2]) {
      const s = play(explorers(), SCARAB);
      s.discovery!.options = [WISP, WISP, WISP].map((id, i) => (i === at ? 'VAN_CS2_029' : id));
      s.discovery!.from.players[1].hp = 6;
      s.players[1].hp = 6;
      expect(bot(s, { rngState: 1 })).toEqual({ type: 'DISCOVER', player: 0, index: at });
    }
  });

  it('plays whole games with nothing but Discover, Brann and basic minions', async () => {
    const bot = createPolicy();
    const deck = Array.from({ length: 30 }, (_, i) => [SCARAB, BRANN, FINLEY, YETI, RAFAAM, 'LOE_105', 'LOE_019', 'FP1_002'][i % 8]);
    let choices = 0;
    for (let seed = 0; seed < 12; seed++) {
      let s = explorers('HUNTER');
      s.rngState = seed;
      for (const p of s.players) p.deck = deck.map((cardId) => ({ iid: s.nextIid++, cardId, costMod: 0 }));
      const rng = { rngState: seed };
      for (let step = 0; step < 800 && s.phase === 'PLAY'; step++) {
        if (s.discovery) choices++;
        s = apply(s, seed < 3 ? bot(s, rng) : randomPolicy(s, rng)).state;
      }
      expect(s.phase).toBe('ENDED');
      await breathe();
    }
    expect(choices).toBeGreaterThan(20);
  }, 120_000);
});

describe('Brann Bronzebeard', () => {
  it('repeats a Battlecry on the same target, a weapon\'s too, and not once silenced', () => {
    const cry = (card: string, silenced = false) => {
      const s = explorers();
      putMinion(s, 0, BRANN).silenced = silenced;
      const yeti = putMinion(s, 1, YETI);
      const end = play(s, card, at(yeti));
      return end.players[1].board[0].damage;
    };
    expect([cry('VAN_CS2_189'), cry('VAN_CS2_189', true), cry('VAN_EX1_133')]).toEqual([2, 1, 2]); // Elven Archer, Perdition's Blade
  });

  it('leaves Combo, Choose One and the second transformation alone', () => {
    const s = explorers('ROGUE');
    putMinion(s, 0, BRANN);
    s.players[0].cardsPlayedThisTurn = 1;
    expect(play(s, 'VAN_EX1_134', face(1)).players[1].hp).toBe(28); // SI:7 Agent
    const d = explorers('DRUID');
    putMinion(d, 0, BRANN);
    expect(handIds(play(d, 'VAN_NEW1_008', undefined, 0), 0)).toHaveLength(2); // Ancient of Lore
    const r = explorers();
    const wisp = putMinion(r, 0, WISP);
    putMinion(r, 0, BRANN);
    expect(play(r, 'GVG_108', at(wisp)).log.filter((e) => e.type === 'transform')).toHaveLength(1); // Recombobulator
  });

  it('lets nothing die between the two: Void Terror takes its neighbours\' stats twice', () => {
    const s = explorers('WARLOCK');
    putMinion(s, 0, BRANN);
    putMinion(s, 0, YETI);
    putMinion(s, 0, YETI);
    const end = play(s, 'VAN_EX1_304', undefined, undefined, 2);
    expect([ids(end, 0), stats(end.players[0].board[1])]).toEqual([[BRANN, 'VAN_EX1_304'], [3 + 16, 3 + 20]]);
  });

  it('works with every Battlecry card there is, on every kind of target', () => {
    const cards = poolCards('OG').filter((d) => (d.mechanics ?? []).includes('BATTLECRY') && getScript(d.id)?.battlecry);
    expect(cards.length).toBeGreaterThan(130);
    for (const def of cards) {
      const s = explorers();
      s.pool = 'OG';
      putMinion(s, 0, BRANN);
      for (const id of ['VAN_CS2_171', 'VAN_CS2_168', 'VAN_EX1_029', 'VAN_CS2_065']) { putMinion(s, 0, id); putMinion(s, 1, id); }
      s.players[0].weapon = { cardId: 'VAN_CS2_106', attack: 3, durability: 2 };
      s.players[1].weapon = { cardId: 'VAN_CS2_106', attack: 3, durability: 2 };
      setMana(s, 0, 10);
      const iid = giveCard(s, 0, def.id);
      const card = s.players[0].hand.find((h) => h.iid === iid)!;
      card.costMod = -10;
      for (const a of legalActions(s, 0)) {
        if (a.type !== 'PLAY' || a.iid !== iid) continue;
        let end = apply(s, a).state;
        while (end.discovery) end = choose(end, 0).state;
        for (const pl of end.players) for (const m of pl.board) expect([def.name, m.pendingDestroy, m.maxHealth - m.damage > 0]).toEqual([def.name, false, true]);
      }
    }
  });
});
