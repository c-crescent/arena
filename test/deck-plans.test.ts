import { afterEach, describe, expect, it } from 'vitest';
import { deckPlan } from '../src/ai/decks';
import { chooseMulligan } from '../src/ai/mulligan';
import { evaluate, stanceOf } from '../src/ai/evaluate';
import { misplay, planned } from '../src/ai/plans';
import { TOKEN_DRUID } from '../src/ai/decks/token-druid';
import type { DeckPlan } from '../src/ai/decks/plan';
import { clearHand, giveCard, startGame } from './helpers';

const plan = TOKEN_DRUID as Record<string, unknown>;
const original = { ...plan };
const swap = (next: DeckPlan) => { for (const key of Object.keys(plan)) delete plan[key]; Object.assign(plan, next); };
afterEach(() => swap(original as DeckPlan));

const YETI = 'VAN_CS2_182', CROC = 'VAN_CS2_120';
function table(id: string | null, open = true) {
  const s = startGame('deck', ['DRUID', 'ROGUE']);
  if (open) s.openLists = true;
  s.deckIds = [id, 'midrange-rogue'];
  clearHand(s, 0);
  for (const card of [YETI, CROC]) giveCard(s, 0, card);
  return s;
}

describe('a deck with its own plan', () => {
  it('is found by its id, and only with open lists', () => {
    expect(deckPlan(table('token-druid'), 0)).toBe(TOKEN_DRUID);
    for (const s of [table('dragon-druid'), table(null), table('constructor'), table('token-druid', false)]) expect(deckPlan(s, 0)).toBeUndefined();
  });

  it('decides the stance, the moment of a card, the worth of a position and the opening hand', () => {
    swap({ stance: (_s, _p, general) => ({ ...general, push: 9 }), misplay: () => 7, worth: () => 100, keep: (_s, _p, id) => (id === YETI ? true : undefined) });
    const s = table('token-druid');
    const stance = planned(s, 0, stanceOf(s, 0));
    expect(stance).toMatchObject({ push: 9, plans: true });
    expect(misplay(s, 0, { type: 'END_TURN', player: 0 }, stance)).toBe(7);
    expect(evaluate(s, 0, stance)).toBeCloseTo(evaluate(s, 0, { ...stance, deck: undefined }) + 100);
    expect(chooseMulligan(s, 0)).toEqual([]);
    expect(chooseMulligan(table('dragon-druid'), 0)).toEqual([0]);
  });

  it('leaves alone what it says nothing about', () => {
    swap({});
    const [own, other] = ['token-druid', 'dragon-druid'].map((id) => table(id));
    const { deck, ...stance } = planned(own, 0, stanceOf(own, 0));
    expect(deck).toBe(TOKEN_DRUID);
    expect(stance).toEqual(planned(other, 0, stanceOf(other, 0)));
    expect(chooseMulligan(own, 0)).toEqual(chooseMulligan(other, 0));
  });
});
