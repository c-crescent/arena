import { describe, expect, it } from 'vitest';
import { apply } from '../src/engine/game';
import { cloneState } from '../src/engine/state';
import { applyBeat, toBeats } from '../src/web/playback';
import { trackerLines } from '../src/web/tracker';
import { clearHand, giveCard, setMana, startGame } from './helpers';

const YETI = 'VAN_CS2_182';
const FIREBALL = 'VAN_CS2_029';
const RAPTOR = 'VAN_CS2_172';
const deck = (...ids: string[]) => ids.map((cardId) => ({ cardId }));

describe('the deck tracker', () => {
  it('counts what is left and keeps a line for a card that is gone', () => {
    expect(trackerLines([YETI, YETI, RAPTOR, FIREBALL], deck(FIREBALL, YETI))).toEqual([
      { id: RAPTOR, left: 0, added: false }, { id: YETI, left: 1, added: false }, { id: FIREBALL, left: 1, added: false },
    ]);
  });
  it('marks cards put in during the match, and forgets them once they leave', () => {
    expect(trackerLines([YETI], deck(YETI, RAPTOR, YETI))).toEqual([{ id: RAPTOR, left: 1, added: true }, { id: YETI, left: 2, added: true }]);
    expect(trackerLines([YETI], deck(YETI))).toEqual([{ id: YETI, left: 1, added: false }]);
  });
  it('does not depend on the order of the deck', () => {
    expect(trackerLines([YETI, RAPTOR, FIREBALL], deck(FIREBALL, RAPTOR))).toEqual(trackerLines([FIREBALL, YETI, RAPTOR], deck(RAPTOR, FIREBALL)));
  });
  // The effect does not report what it pulls out, so the display must not guess that the top card went.
  it('takes out the card that was drawn, not the one on top', () => {
    const s = startGame();
    clearHand(s, 0);
    setMana(s, 0, 10);
    const iid = giveCard(s, 0, 'VAN_CS2_023');
    s.players[0].deck = [RAPTOR, FIREBALL, YETI].map((cardId, i) => ({ iid: 9500 + i, cardId, costMod: 0 }));
    const action = { type: 'PLAY', player: 0, iid } as const;
    const { state: after, events } = apply(s, action);
    const shown = cloneState(s);
    shown.players[0].deck.reverse();
    const draw = toBeats(events, action, 0).find((b) => b.kind === 'draw')!;
    applyBeat(shown, draw, after);
    expect(shown.players[0].deck.map((c) => c.cardId)).toEqual([YETI, FIREBALL]);
  });
});
