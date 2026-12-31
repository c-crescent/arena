import { newBuilding } from '../src/web/building';
import { describe, expect, it } from 'vitest';
import { apply } from '../src/engine/game';
import { cloneState } from '../src/engine/state';
import type { Action, GameState } from '../src/engine/types';
import { lookOf } from '../src/web/looks';
import { applyBeat, toBeats } from '../src/web/playback';
import { render, type View } from '../src/web/render';
import { parseSettings } from '../src/web/settings';
import { narrate } from '../src/web/text';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const [YETI, FIREBALL, WISP] = ['VAN_CS2_182', 'VAN_CS2_029', 'VAN_CS2_231'];
const [DEATHLORD, DEATHS_BITE, GHOUL, LOATHEB, MAD_SCIENTIST, VOIDCALLER, VOIDWALKER] = ['FP1_009', 'FP1_021', 'FP1_024', 'FP1_030', 'FP1_004', 'FP1_022', 'VAN_CS2_065'];
const EXPLOSIVE_TRAP = 'VAN_EX1_610';

function fresh(): GameState {
  const s = startGame('polish', ['HUNTER', 'WARLOCK']);
  clearHand(s, 0);
  clearHand(s, 1);
  setMana(s, 0, 10);
  s.log = [];
  return s;
}
function play(s: GameState, action: Action) {
  const { state, events } = apply(s, action);
  const beats = toBeats(events, action, 0);
  const shown = cloneState(s);
  for (const b of beats) applyBeat(shown, b, state);
  return { state, beats, log: narrate(events, s, state, 0, action).map((l) => l.text) };
}
const fireball = (s: GameState, iid: number) => play(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, FIREBALL), target: { kind: 'minion', iid } });

describe('Naxxramas damage looks', () => {
  it('gives the two spells and the board-wide Deathrattles a look of their own', () => {
    expect(['FP1_019', 'FP1_025', DEATHS_BITE, GHOUL].map(lookOf)).toEqual(['nature', 'shadow', 'shadow', 'shadow']);
  });
  it("credits Unstable Ghoul's damage to the Ghoul, so it sweeps the board", () => {
    const s = fresh();
    const ghoul = putMinion(s, 1, GHOUL);
    putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    const sweep = fireball(s, ghoul.iid).beats.filter((b) => b.kind === 'hits').at(-1)!;
    expect(sweep).toMatchObject({ cause: { cardId: GHOUL, from: `m:${ghoul.iid}` } });
    expect(sweep.kind === 'hits' && sweep.hits.length).toBe(2);
  });
  it("credits Death's Bite's damage to the weapon once it breaks", () => {
    const s = fresh();
    s.players[0].weapon = { cardId: DEATHS_BITE, attack: 4, durability: 1 };
    putMinion(s, 0, YETI);
    const foe = putMinion(s, 1, YETI);
    const r = play(s, { type: 'ATTACK', player: 0, attacker: -1, target: { kind: 'minion', iid: foe.iid } });
    const sweep = r.beats.filter((b) => b.kind === 'hits').at(-1)!;
    expect(sweep).toMatchObject({ cause: { cardId: DEATHS_BITE, from: 'w:0' } });
    expect(sweep.kind === 'hits' && sweep.hits.map((h) => h.amount)).toEqual([1, 1]);
  });
});

describe('Naxxramas in the log', () => {
  it('says which minion Deathlord pulls out of the deck', () => {
    const s = fresh();
    const lord = putMinion(s, 1, DEATHLORD);
    s.players[0].deck = [{ iid: s.nextIid++, cardId: WISP, costMod: 0 }];
    s.players[1].hp = 30;
    lord.damage = 7;
    expect(fireball(s, lord.iid).log).toContain('Wisp comes out of your deck');
  });
  it('says which Demon Voidcaller puts out of the hand', () => {
    const s = fresh();
    const caller = putMinion(s, 1, VOIDCALLER);
    giveCard(s, 1, VOIDWALKER);
    expect(fireball(s, caller.iid).log).toContain("Voidwalker comes out of the opponent's hand");
  });
  it('tells the player when Loatheb makes their spells cost more', () => {
    const s = apply(fresh(), { type: 'END_TURN', player: 0 }).state;
    clearHand(s, 1);
    setMana(s, 1, 10);
    const action = { type: 'PLAY', player: 1, iid: giveCard(s, 1, LOATHEB), position: 0 } as Action;
    const { state, events } = apply(s, action);
    expect(narrate(events, s, state, 0, action).map((l) => l.text)).toContain('Your spells cost 5 more next turn');
  });
  it("names the secret Mad Scientist puts into play for the player, never the opponent's", () => {
    const mine = fresh();
    const scientist = putMinion(mine, 0, MAD_SCIENTIST);
    mine.players[0].deck = [{ iid: mine.nextIid++, cardId: EXPLOSIVE_TRAP, costMod: 0 }];
    expect(fireball(mine, scientist.iid).log).toContain('Explosive Trap goes into play from your deck');
    const theirs = fresh();
    const enemy = putMinion(theirs, 1, MAD_SCIENTIST);
    theirs.players[1].deck = [{ iid: theirs.nextIid++, cardId: EXPLOSIVE_TRAP, costMod: 0 }];
    const log = fireball(theirs, enemy.iid).log;
    expect(log).toContain("A secret goes into play from the opponent's deck");
    expect(log.join('\n')).not.toContain('Explosive Trap');
  });
});

describe('the pool screen', () => {
  const view = (settings: string | null): View => ({ run: null, place: 'arena', duel: null, game: null, sel: null, peek: null, dragging: false, mulligan: [], log: [], logOpen: false, foeOpen: false, building: newBuilding(), reveal: null, hint: '', busy: false, next: null, waiting: [], menu: '', settings: parseSettings(settings) });
  it('remembers the last pool, and ignores one it does not know', () => {
    expect(parseSettings(JSON.stringify({ pool: 'GVG' })).pool).toBe('GVG');
    expect(parseSettings(JSON.stringify({ pool: 'NAXX' })).pool).toBe('GVG');
    expect(parseSettings(JSON.stringify({ pool: 'BRM' })).pool).toBe('TGT');
    expect(parseSettings(JSON.stringify({ pool: 'LOE' })).pool).toBe('OG');
    expect(parseSettings(JSON.stringify({ pool: 'WOG' })).pool).toBeUndefined();
  });
  it('puts the last choice first and marks it, and starts on Classic the first time', () => {
    const first = (html: string) => html.match(/class="pool-pick ([^"]*)" data-act="pool" data-arg="(\w+)"/)!.slice(1);
    expect(first(render(view(null)))).toEqual(['last', 'CLASSIC']);
    expect(first(render(view(JSON.stringify({ pool: 'GVG' }))))).toEqual(['last', 'GVG']);
  });
});
