import { describe, expect, it } from 'vitest';
import { createPolicy } from '../src/ai/planner';
import { apply } from '../src/engine/game';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const PREP = 'VAN_EX1_145', SPRINT = 'VAN_CS2_077', FAN = 'VAN_EX1_129', EVISCERATE = 'VAN_EX1_124', FLURRY = 'VAN_CS2_233', DRAKE = 'VAN_EX1_284';
const YETI = 'VAN_CS2_182';
const bot = createPolicy();

// What the bot plays in one turn, with or without the deck's plan.
function played(deckId: string | null, mana: number, crystals: number, hand: string[], enemies: string[] = []): string[] {
  let s = startGame('oil', ['ROGUE', 'WARRIOR']);
  s.openLists = true;
  s.deckIds = [deckId, null];
  clearHand(s, 0);
  for (const id of hand) giveCard(s, 0, id);
  for (const id of enemies) putMinion(s, 1, id);
  Object.assign(s.players[0], { mana, maxMana: crystals });
  const rng = { rngState: 1 };
  const out: string[] = [];
  for (let i = 0; i < 30 && s.phase === 'PLAY'; i++) {
    const action = bot(s, rng);
    if (action.type === 'END_TURN') break;
    if (action.type === 'PLAY') out.push(s.players[0].hand.find((h) => h.iid === action.iid)!.cardId);
    s = apply(s, action).state;
  }
  return out;
}

describe('Oil Rogue', () => {
  const LATE = [FAN, SPRINT, EVISCERATE, FLURRY, PREP, DRAKE];

  it('keeps Preparation when no mana is left for a spell', () => {
    expect(played('oil-rogue', 0, 6, LATE)).not.toContain(PREP);
  });

  it('leaves the other Rogue deck as it was', () => {
    expect(played('midrange-rogue', 0, 6, LATE)).toEqual(played(null, 0, 6, LATE));
  });

  it('plays Preparation right before a spell that uses it', () => {
    const cards = played('oil-rogue', 4, 4, [PREP, SPRINT], [YETI]);
    expect(cards.slice(0, 2)).toEqual([PREP, SPRINT]);
  });
});
