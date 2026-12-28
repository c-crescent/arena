import { newBuilding } from '../src/web/building';
import { describe, expect, it } from 'vitest';
import { randomPolicy } from '../src/ai/policy';
import { draftDeck } from '../src/draft/drafter';
import { apply, HERO_ATTACKER, newGame, PLAYABLE_CLASSES } from '../src/engine/game';
import { seedFromString } from '../src/engine/rng';
import { cloneState } from '../src/engine/state';
import type { Action, GameState, PlayerId } from '../src/engine/types';
import { heft, applyBeat, isSecretCard, toBeats, type Beat } from '../src/web/playback';
import { render, type View } from '../src/web/render';
import { parseSettings } from '../src/web/settings';
import { narrate } from '../src/web/text';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const YETI = 'VAN_CS2_182';
const FIREBALL = 'VAN_CS2_029';
const FREEZING_TRAP = 'VAN_EX1_611';

function foeTurn(): GameState {
  const s = apply(startGame('playback', ['MAGE', 'MAGE']), { type: 'END_TURN', player: 0 }).state;
  clearHand(s, 1);
  setMana(s, 1, 10);
  s.log = [];
  return s;
}

function play(s: GameState, action: Action) {
  const { state, events } = apply(s, action);
  const beats = toBeats(events, action, 0);
  const shown = cloneState(s);
  for (const b of beats) applyBeat(shown, b, state);
  return { state, beats, shown, kinds: beats.map((b) => b.kind), log: narrate(events, s, state, 0, action).map((l) => l.text) };
}

describe('playback order', () => {
  it('shows the card and its target before the damage and death', () => {
    const s = foeTurn();
    const m = putMinion(s, 0, YETI);
    const r = play(s, { type: 'PLAY', player: 1, iid: giveCard(s, 1, FIREBALL), target: { kind: 'minion', iid: m.iid } });
    expect(r.kinds).toEqual(['card', 'hits', 'deaths']);
    expect(r.beats[0]).toMatchObject({ who: 1, cardId: FIREBALL, target: `m:${m.iid}` });
    expect(r.log).toEqual(['Opponent plays Fireball on your Chillwind Yeti', 'Chillwind Yeti dies']);
  });

  it('shows a battlecry minion before its effect', () => {
    const s = foeTurn();
    const r = play(s, { type: 'PLAY', player: 1, iid: giveCard(s, 1, 'VAN_CS2_189'), target: { kind: 'hero', player: 0 } });
    expect(r.kinds).toEqual(['card', 'summon', 'aim', 'hits']);
    expect(r.beats[0]).toMatchObject({ target: undefined });
    expect(r.beats[2]).toMatchObject({ from: `m:${(r.beats[1] as { iid: number }).iid}`, to: 'h:0' });
    expect(r.log[0]).toBe('Opponent plays Elven Archer on your hero');
  });

  it('shows what a minion wins in its Joust only after the Joust', () => {
    const s = foeTurn();
    for (const [p, cardId] of [[0, 'VAN_CS2_231'], [1, 'VAN_EX1_284']] as const) s.players[p].deck = [{ iid: 9000 + p, cardId, costMod: 0 }];
    const [before, action] = [cloneState(s), { type: 'PLAY', player: 1, iid: giveCard(s, 1, 'AT_112') } as const];
    const r = play(s, action);
    expect(r.kinds).toEqual(['card', 'summon', 'joust']);
    before.players[1].hand = s.players[1].hand;
    for (const b of r.beats) applyBeat(before, b, r.state);
    expect(before.players[1].board[0]).toMatchObject({ taunt: false, divineShield: false });
    expect(r.state.players[1].board[0]).toMatchObject({ taunt: true, divineShield: true });
  });

  it('hushes the damage of Life Tap, but not the fatigue it draws', () => {
    const s = foeTurn();
    Object.assign(s.players[1], { heroClass: 'WARLOCK', heroPowerId: 'VAN_HERO_07bp', deck: [] });
    const hits = play(s, { type: 'POWER', player: 1 }).beats.flatMap((b) => (b.kind === 'hits' ? b.hits : []));
    expect(hits.map((h) => [h.amount, h.quiet])).toEqual([[2, true], [1, undefined]]);
  });

  it('lets a minion cry out only when its Battlecry does something', () => {
    const cry = (cardId: string, change: (s: GameState) => void = () => undefined, target?: Extract<Action, { type: 'PLAY' }>['target']) => {
      const s = foeTurn();
      change(s);
      const r = play(s, { type: 'PLAY', player: 1, iid: giveCard(s, 1, cardId), ...(target && { target }) });
      return (r.beats.find((b) => b.kind === 'summon') as Extract<Beat, { kind: 'summon' }>).cry;
    };
    expect(cry(YETI)).toBeUndefined();
    expect(cry('VAN_EX1_015')).toBe('yes'); // Novice Engineer
    expect(cry('VAN_CS2_189', undefined, { kind: 'hero', player: 0 })).toBe('yes'); // Elven Archer
    expect(cry('VAN_CS2_188')).toBeUndefined(); // Abusive Sergeant, with no minion to choose
    expect(cry('BRM_034', undefined)).toBeUndefined(); // Blackwing Corruptor without a Dragon
    expect(cry('AT_010')).toBe('if raised'); // Ram Wrangler without a Beast
    expect(cry('AT_010', (s) => { putMinion(s, 1, 'VAN_CS2_172'); })).toBe('yes');
  });

  it('shows a hero power before its effect', () => {
    const r = play(foeTurn(), { type: 'POWER', player: 1, target: { kind: 'hero', player: 0 } });
    expect(r.kinds).toEqual(['power', 'hits']);
    expect(r.log[0]).toBe('Opponent uses Fireblast on your hero');
  });

  it('reports an attack that a secret stopped', () => {
    const s = foeTurn();
    const m = putMinion(s, 1, YETI);
    s.players[0].secrets = [FREEZING_TRAP];
    const r = play(s, { type: 'ATTACK', player: 1, attacker: m.iid, target: { kind: 'hero', player: 0 } });
    expect(r.kinds).toEqual(['aim', 'secret', 'leave']);
    expect(r.log).toEqual(['Chillwind Yeti attacks your hero', 'Secret revealed: Freezing Trap', 'The enemy Chillwind Yeti returns to hand']);
  });

  it('names the new target when a secret redirects an attack', () => {
    const s = foeTurn();
    const m = putMinion(s, 1, YETI);
    s.players[0].secrets = ['VAN_EX1_130'];
    const r = play(s, { type: 'ATTACK', player: 1, attacker: m.iid, target: { kind: 'hero', player: 0 } });
    expect(r.kinds).toEqual(['aim', 'secret', 'summon', 'attack', 'hits', 'deaths']);
    expect(r.log).toContain('Chillwind Yeti hits your Defender instead');
  });

  it('splits repeated hits on one target', () => {
    const s = foeTurn();
    const r = play(s, { type: 'PLAY', player: 1, iid: giveCard(s, 1, 'VAN_EX1_277') });
    expect(r.beats.filter((b) => b.kind === 'hits')).toHaveLength(3);
  });

  it('shows my hero attack coming from my hero', () => {
    const s = startGame('hero', ['WARRIOR', 'MAGE']);
    s.players[0].weapon = { cardId: 'VAN_CS2_106', attack: 3, durability: 2 };
    const r = play(s, { type: 'ATTACK', player: 0, attacker: HERO_ATTACKER, target: { kind: 'hero', player: 1 } });
    expect(r.beats).toContainEqual({ kind: 'attack', who: 0, from: 'h:0', to: 'h:1', damage: 3 });
  });

  it('strikes only after what the attack sets off first', () => {
    const s = startGame('wisdom', ['PALADIN', 'MAGE']);
    s.players[0].weapon = { cardId: 'VAN_CS2_097', attack: 4, durability: 2 };
    s.players[0].hp = 20;
    const target = putMinion(s, 1, YETI);
    const r = play(s, { type: 'ATTACK', player: 0, attacker: HERO_ATTACKER, target: { kind: 'minion', iid: target.iid } });
    expect(r.kinds.indexOf('attack')).toBe(r.beats.findIndex((b) => b.kind === 'hits' && b.hits.some((h) => h.key === `m:${target.iid}`)) - 1);
    expect(r.beats.find((b) => b.kind === 'attack')).toMatchObject({ damage: 4 });
  });
});

describe('playback over whole games', () => {
  it('ends on the real board and never gives away a hidden card', () => {
    let boards = 0;
    let wrong = 0;
    for (let g = 0; g < 18; g++) {
      const rng = { rngState: seedFromString(`playback-${g}`) };
      const classes = [PLAYABLE_CLASSES[g % 9], PLAYABLE_CLASSES[(g * 2 + 1) % 9]] as const;
      let s = newGame({ seed: `playback-${g}`, classes: [...classes], decks: [draftDeck(rng, classes[0], 0), draftDeck(rng, classes[1], 0)] });
      for (const player of [0, 1] as PlayerId[]) s = apply(s, { type: 'MULLIGAN', player, replace: [] }).state;
      while (s.phase !== 'ENDED') {
        const action = randomPolicy(s, rng);
        const { state, events } = apply(s, action);
        const beats = toBeats(events, action, 0);
        const shown = cloneState(s);
        const view: View = { run: null, place: 'arena', duel: null, game: shown, sel: null, peek: null, dragging: false, mulligan: [], log: [], logOpen: false, foeOpen: false, building: newBuilding(), reveal: null, hint: '', busy: true, next: null, waiting: [], menu: '', settings: parseSettings(null) };
        for (const b of beats) { applyBeat(shown, b, state); render(view); }
        for (const b of beats) if ('who' in b && b.who === 1) expect(leaks(b), JSON.stringify(b)).toBe(false);
        for (const p of [0, 1]) {
          boards++;
          const ids = (x: GameState) => x.players[p].board.map((m) => m.iid).sort().join();
          if (ids(shown) !== ids(state)) wrong++;
        }
        s = { ...state, log: [] };
      }
    }
    expect(boards).toBeGreaterThan(1000);
    expect(wrong / boards).toBeLessThan(0.002);
  }, 20_000);
});

function leaks(b: Beat): boolean {
  if (b.kind === 'draw' || b.kind === 'secretSet') return b.cardId !== null;
  return b.kind === 'card' && b.cardId !== null && isSecretCard(b.cardId);
}

describe('playing ahead of the animations', () => {
  it('chooses from the deck as it will be, not as it is shown', () => {
    const shown = startGame();
    clearHand(shown, 0);
    const iid = giveCard(shown, 0, 'VAN_DS1_184');
    setMana(shown, 0, 10);
    const next = cloneState(shown);
    shown.players[0].deck = ['VAN_CS2_182', 'VAN_CS2_182', 'VAN_CS2_182'].map((cardId) => ({ ...shown.players[0].hand[0], cardId }));
    next.players[0].deck = ['VAN_CS2_200', 'VAN_CS2_200', 'VAN_CS2_200'].map((cardId) => ({ ...shown.players[0].hand[0], cardId }));
    const html = render({ run: null, place: 'arena', duel: null, game: shown, sel: { src: 'card', iid }, peek: null, dragging: false, mulligan: [], log: [], logOpen: false, foeOpen: false, building: newBuilding(), reveal: null, hint: '', busy: true, next, waiting: [], menu: '', settings: parseSettings(null) });
    const offer = html.slice(html.indexOf('class="modal"'));
    expect(offer).toContain('Boulderfist Ogre');
    expect(offer).not.toContain('Chillwind Yeti');
  });
});

describe('weight of a landing minion', () => {
  it('grows with the cost, up to 9', () => {
    const [wisp, yeti, ogre, giant] = ['VAN_CS2_231', 'VAN_CS2_182', 'VAN_CS2_200', 'VAN_EX1_105'].map(heft);
    expect(wisp).toBe(0);
    expect(yeti).toBeCloseTo(3 / 8);
    expect(ogre).toBeGreaterThan(yeti);
    expect(giant).toBe(1);
  });
});
