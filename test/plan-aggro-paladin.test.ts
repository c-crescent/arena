import { describe, expect, it } from 'vitest';
import { stanceOf } from '../src/ai/evaluate';
import { chooseMulligan } from '../src/ai/mulligan';
import { misplay, planned } from '../src/ai/plans';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const OWL = 'VAN_CS2_203', GOLEM = 'VAN_EX1_089', JUGGLER = 'VAN_NEW1_019', YETI = 'VAN_CS2_182', CROC = 'VAN_CS2_120', SENJIN = 'VAN_CS2_179';

function table(id: string, cards: string[]) {
  const s = startGame('aggro', ['PALADIN', 'PRIEST']);
  s.openLists = true;
  s.deckIds = [id, null];
  clearHand(s, 0);
  for (const card of cards) giveCard(s, 0, card);
  return s;
}

describe('the Aggro Paladin plan', () => {
  it('opens without Ironbeak Owl and Arcane Golem, which Secrets Paladin would keep', () => {
    expect(chooseMulligan(table('aggro-paladin', [OWL, GOLEM, JUGGLER]), 0)).toEqual([0, 1]);
    expect(chooseMulligan(table('secrets-paladin', [OWL, GOLEM, JUGGLER]), 0)).toEqual([]);
  });

  it('goes for the hero from the first turn, and Secrets Paladin does not', () => {
    const stance = (id: string) => { const s = table(id, [JUGGLER]); return planned(s, 0, stanceOf(s, 0)); };
    expect(stance('aggro-paladin')).toMatchObject({ aggressor: true, push: 0.6, plans: true });
    expect(stance('secrets-paladin').aggressor).toBe(false);
  });

  it('saves the Owl for a minion worth silencing, and later plays it as a body too', () => {
    const cost = (foe: string, mana: number) => {
      const s = table('aggro-paladin', [OWL]);
      s.players[0].maxMana = mana;
      const target = { kind: 'minion', iid: putMinion(s, 1, foe).iid } as const;
      return misplay(s, 0, { type: 'PLAY', player: 0, iid: s.players[0].hand[0].iid, target }, planned(s, 0, stanceOf(s, 0)));
    };
    expect(cost(YETI, 2)).toBe(0);
    expect(cost(SENJIN, 2)).toBe(0);
    expect(cost(CROC, 2)).toBe(4);
    expect(cost(CROC, 6)).toBe(1);
  });
});
