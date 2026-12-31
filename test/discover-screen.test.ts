import { describe, expect, it } from 'vitest';
import { apply, cardDef, legalActions } from '../src/engine/game';
import type { Action, GameState, PlayerId } from '../src/engine/types';
import { PATCHES } from '../src/web/art';
import { newBuilding } from '../src/web/building';
import { dealsDamage, destroys, hitsAll, lookOf, poisons, splits } from '../src/web/looks';
import { putInPiles } from '../src/web/playback';
import { currentTip, render, type View } from '../src/web/render';
import { parseSettings } from '../src/web/settings';
import { narrate } from '../src/web/text';
import { voiceUrl } from '../src/web/voice';
import { giveCard, putMinion, ready } from './cardkit';
import { setMana } from './helpers';

const [SCARAB, FINLEY, BRANN, RAFAAM] = ['LOE_029', 'LOE_076', 'LOE_077', 'LOE_092'];
const view = (game: GameState, more: Partial<View> = {}): View => ({
  run: null, place: 'arena', game, duel: null, sel: null, peek: null, dragging: false, mulligan: [], log: [], logOpen: false, foeOpen: false,
  reveal: null, hint: '', busy: false, next: null, waiting: [], menu: '', settings: parseSettings(null), building: newBuilding(), ...more,
});
// A card with a Discover, played by either side up to its choice.
function asked(cardId: string, player: PlayerId = 0, brann = false): { state: GameState; before: GameState; action: Action } {
  const s = ready('MAGE');
  s.pool = 'LOE';
  s.active = player;
  setMana(s, player, 10);
  if (brann) putMinion(s, player, BRANN);
  const action: Action = { type: 'PLAY', player, iid: giveCard(s, player, cardId) };
  return { state: apply(s, action).state, before: s, action };
}
const choose = (s: GameState, index: number) => {
  const action: Action = { type: 'DISCOVER', player: s.active, index };
  const { state, events } = apply(s, action);
  return { state, log: (human: PlayerId) => narrate(events, s, state, human, action).map((l) => l.text) };
};

describe('the Discover screen', () => {
  it('offers its cards to the player who chooses, and nothing else can be done', () => {
    const { state } = asked(SCARAB);
    const html = render(view(state));
    expect(html.match(/data-act="discover"/g)).toHaveLength(3);
    for (const id of state.discovery!.options) expect(html).toContain(`data-id="${id}"`);
    expect(html).toContain('Jeweled Scarab: choose one');
    expect(html).not.toContain('data-act="cancel"');
    expect(html).toMatch(/class="end-turn"[^>]*disabled/);
    expect(currentTip(view(state))).toBeNull();
  });

  it('waits until the play has been shown', () => {
    const { state } = asked(SCARAB);
    expect(render(view(state, { busy: true }))).not.toContain('data-act="discover"');
  });

  it('steps aside for a look at the board, and leads back', () => {
    const html = render(view(asked(SCARAB).state, { looking: true }));
    expect(html).not.toContain('data-act="discover"');
    expect(html).toContain('Choose a card');
    expect(html).toMatch(/class="end-turn"[^>]*disabled/);
    expect(html).not.toMatch(/class="hand-card playable/);
  });

  it('never puts the options of the opponent on the page', () => {
    for (const card of [SCARAB, FINLEY, RAFAAM]) {
      const { state } = asked(card, 1);
      for (const v of [{}, { busy: true }, { looking: true }]) {
        const html = render(view(state, v));
        for (const id of state.discovery!.options) if (id !== state.players[0].heroPowerId) expect(html).not.toContain(id);
        expect(html).not.toContain('data-act="discover"');
        expect(html).toContain('Opponent chooses');
      }
    }
  });

  it('says a second choice is another one', () => {
    const { state } = asked(SCARAB, 0, true);
    expect(render(view(choose(state, 0).state))).toContain('Jeweled Scarab: choose another');
  });
});

describe('the log of a Discover', () => {
  it('names your card, but not the opponent\'s', () => {
    const mine = asked(SCARAB).state;
    expect(choose(mine, 1).log(0)).toEqual([`You discover ${cardDef(mine.discovery!.options[1]).name}`]);
    const theirs = asked(SCARAB, 1).state;
    expect(choose(theirs, 1).log(0)).toEqual(['Opponent discovers a card']);
  });
  it('names a new Hero Power to both', () => {
    const { state } = asked(FINLEY, 1);
    const { name } = cardDef(state.discovery!.options[2]);
    expect(choose(state, 2).log(0)).toEqual([`The opponent's Hero Power becomes ${name}`]);
    expect(choose(state, 2).log(1)).toEqual([`Your Hero Power becomes ${name}`]);
  });
  it('says when the hand has no room', () => {
    const s = ready('MAGE');
    setMana(s, 0, 10);
    const iid = giveCard(s, 0, SCARAB);
    const action: Action = { type: 'PLAY', player: 0, iid };
    const { state } = apply(s, action);
    for (let i = 0; i < 10; i++) giveCard(state.discovery!.from, 0, SCARAB);
    state.players[0].hand = state.discovery!.from.players[0].hand.filter((h) => h.iid !== iid);
    expect(choose(state, 0).log(0)[0]).toMatch(/^You discover .*, but the hand is full$/);
  });
});

describe('cards put into a deck or hand', () => {
  // The effects are written elsewhere, so the result is made by hand.
  const after = (played: string, change: (s: GameState) => void) => {
    const s = ready('MAGE');
    const iid = giveCard(s, 0, played);
    const t = structuredClone(s);
    t.players[0].hand = [];
    change(t);
    return { put: putInPiles(played, s, t), log: narrate([], s, t, 0, { type: 'PLAY', player: 0, iid }).map((l) => l.text) };
  };
  const card = (cardId: string, iid: number) => ({ cardId, iid, costMod: 0 });
  it('are logged and shown', () => {
    const map = after('LOE_079', (t) => t.players[0].deck.push(card('LOE_019t', 9001), card('LOE_019t', 9002)));
    expect(map.put).toMatchObject([{ who: 0, pile: 'deck', cards: [{ iid: 9001 }, { iid: 9002 }] }]);
    expect(map.log).toEqual(['2 copies of Map to the Golden Monkey go into your deck']);
    expect(after('LOE_007', (t) => t.players[1].hand.push(card('LOE_007t', 9001))).log).toEqual(["Cursed! goes into the opponent's hand"]);
    expect(after('LOE_111', (t) => t.players[1].deck.push(card('LOE_111', 9001))).log).toEqual(["Excavated Evil goes into the opponent's deck"]);
    expect(after('LOE_019t2', () => undefined).log).toEqual(['Golden Monkey turns your hand and deck into Legendary minions']);
  });
  it('stay unmentioned when any other card did it', () => {
    expect(after(SCARAB, (t) => t.players[1].hand.push(card('LOE_007t', 9001))).log).toEqual([]);
  });
});

describe('The League of Explorers on screen', () => {
  it('gives damage its look', () => {
    expect(['LOE_002', 'LOE_111', 'LOE_021', 'LOE_027', 'LOE_046', 'LOEA16_4'].map(lookOf)).toEqual(['fire', 'shadow', 'arrow', 'holy', 'nature', 'arcane']);
    expect([hitsAll('LOE_111'), splits('LOEA16_4'), destroys('LOE_027'), poisons('LOE_010')]).toEqual([true, true, true, true]);
    expect(['LOE_002', 'LOE_118', 'LOE_119'].map(dealsDamage)).toEqual([true, false, false]);
  });
  it('gives every minion a voice', () => {
    const minions = ['LOE_003', 'LOE_009t', 'LOE_011', 'LOE_092', 'LOE_119', 'LOEA10_3', 'LOEA16_5t'];
    for (const id of minions) for (const kind of ['play', 'attack', 'death'] as const) expect([id, voiceUrl(id, kind) !== undefined]).toEqual([id, true]);
    expect(['LOE_011', 'LOE_076', 'LOE_077', 'LOE_079', 'LOE_092'].every((id) => voiceUrl(id, 'music'))).toBe(true);
  });
  it('paints launch numbers over changed pictures', () => {
    expect([PATCHES.LOE_003, PATCHES.LOE_038]).toEqual([{ health: true }, { cost: true }]);
  });
  it('leaves the choice to the engine alone', () => {
    const { state } = asked(SCARAB);
    expect(legalActions(state, 0).every((a) => a.type === 'DISCOVER')).toBe(true);
  });
});
