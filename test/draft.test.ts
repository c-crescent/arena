import { describe, expect, it } from 'vitest';
import { cardWeight, draftWeight, GUARANTEED_PICKS, NEWEST_SET_WEIGHT, offerCards, offerClasses, RARITY_MIX } from '../src/draft/arena';
import { likelyCard } from '../src/ai/knowledge';
import { ARENA_EXCLUDED, cardPool, draftRarity, type DraftRarity } from '../src/draft/cardPool';
import { choosePick, draftDeck } from '../src/draft/drafter';
import { cardRating, CURVE, curveMisses, deckScore, pickValue } from '../src/draft/judge';
import { cardDef, PLAYABLE_CLASSES } from '../src/engine/data';
import { seedFromString } from '../src/engine/rng';

const rngOf = (s: string) => ({ rngState: seedFromString(s) });

describe('card pool', () => {
  it('holds only neutral and class collectibles, without promo cards', () => {
    const ids = new Set<string>();
    for (const cls of PLAYABLE_CLASSES) {
      for (const c of cardPool(cls)) {
        expect(c.collectible).toBe(true);
        expect(['NEUTRAL', cls]).toContain(c.cardClass);
        ids.add(c.id);
      }
    }
    expect(ids.size).toBe(380);
    for (const id of ARENA_EXCLUDED) {
      expect(cardDef(id).collectible).toBe(true);
      expect(ids.has(id)).toBe(false);
    }
  });
});

describe('arena offers', () => {
  it('offers three distinct classes', () => {
    for (let i = 0; i < 50; i++) expect(new Set(offerClasses(rngOf(`cls${i}`))).size).toBe(3);
  });

  it('offers three distinct cards of one rarity, rare or better on guaranteed picks', () => {
    for (const cls of PLAYABLE_CLASSES) {
      const rng = rngOf(cls);
      for (let i = 0; i < 300; i++) {
        const n = (i % 30) + 1;
        const offer = offerCards(rng, cls, n);
        expect(new Set(offer).size).toBe(3);
        const rarities = new Set(offer.map((id) => draftRarity(cardDef(id))));
        expect(rarities.size).toBe(1);
        if (GUARANTEED_PICKS.has(n)) expect(rarities.has('COMMON')).toBe(false);
      }
    }
  });

  it('matches the target rarity mix over whole drafts', () => {
    const rng = rngOf('mix');
    const counts: Record<DraftRarity, number> = { COMMON: 0, RARE: 0, EPIC: 0, LEGENDARY: 0 };
    const drafts = 1000;
    for (let d = 0; d < drafts; d++) for (let n = 1; n <= 30; n++) counts[draftRarity(cardDef(offerCards(rng, 'MAGE', n)[0]))]++;
    for (const r of Object.keys(RARITY_MIX) as DraftRarity[]) {
      expect(Math.abs(counts[r] / (drafts * 30) - RARITY_MIX[r])).toBeLessThan(0.01);
    }
  });

  it('weights class cards and spells multiplicatively', () => {
    expect(cardWeight(cardDef('VAN_CS2_182'))).toBe(1);
    expect(cardWeight(cardDef('VAN_CS2_029'))).toBe(2.25);
    const rng = rngOf('weights');
    const seen: Record<string, number> = {};
    for (let i = 0; i < 20000; i++) for (const id of offerCards(rng, 'MAGE', 2)) seen[id] = (seen[id] ?? 0) + 1;
    const ratio = seen['VAN_CS2_029'] / seen['VAN_CS2_182'];
    expect(ratio).toBeGreaterThan(1.95);
    expect(ratio).toBeLessThan(2.55);
  });

  it('boosts only minions of the newest set, so no card gets two bonuses beside the class one', () => {
    for (const [pool, newest] of [['CLASSIC', null], ['GVG', 'GVG'], ['TGT', 'TGT']] as const) {
      for (const c of cardPool('MAGE', pool)) {
        expect(draftWeight(c, pool) / cardWeight(c)).toBeCloseTo(c.set === newest && c.type === 'MINION' ? NEWEST_SET_WEIGHT : 1);
      }
    }
  });

  it('offers a newest-set minion about 1.5 times as often as its equals', () => {
    for (const pool of ['GVG', 'TGT'] as const) {
      const rng = rngOf(`newest ${pool}`);
      const seen: Record<string, number> = {};
      for (let i = 0; i < 6000; i++) for (const id of offerCards(rng, 'MAGE', 2, pool)) seen[id] = (seen[id] ?? 0) + 1;
      const alike = cardPool('MAGE', pool).filter((c) => c.cardClass === 'NEUTRAL' && c.type === 'MINION' && draftRarity(c) === 'COMMON');
      const mean = (newest: boolean) => {
        const cards = alike.filter((c) => (c.set === pool) === newest);
        return cards.reduce((sum, c) => sum + (seen[c.id] ?? 0), 0) / cards.length;
      };
      expect(mean(true) / mean(false)).toBeGreaterThan(1.35);
      expect(mean(true) / mean(false)).toBeLessThan(1.65);
    }
  });

  it('guesses drafted hands with the boost and Constructed hands without it', () => {
    const share = (drafted: boolean) => {
      let hits = 0;
      for (let i = 0; i < 2000; i++) hits += cardDef(likelyCard('MAGE', (i + 0.5) / 2000, 'TGT', drafted)).set === 'TGT' ? 1 : 0;
      return hits / 2000;
    };
    expect(share(true)).toBeGreaterThan(share(false) + 0.04);
  });
});

const YETI = 'VAN_CS2_182';
const RAPTOR = 'VAN_CS2_172';
const WISP = 'VAN_CS2_231';

describe('deck judge', () => {
  it('rates every card a deck can hold', () => {
    for (const cls of PLAYABLE_CLASSES) {
      for (const c of cardPool(cls)) {
        for (const held of [[], [c.id]]) expect([1, 2, 3, 4, 5]).toContain(cardRating(c.id, held));
      }
    }
  });

  it('has a curve that a 30 card deck can meet', () => {
    expect(CURVE.reduce((sum, s) => sum + (s.min + s.max) / 2, 0)).toBe(30);
  });

  it('counts each card off the curve once', () => {
    const fits = [1, 8, 7, 6, 3, 3, 2].flatMap((n, i) => {
      const card = cardPool('MAGE').find((c) => c.cost === i + 1)!;
      return Array<string>(n).fill(card.id);
    });
    expect(curveMisses(fits)).toBe(0);
    expect(curveMisses(Array<string>(30).fill(RAPTOR))).toBe(22);
    expect(deckScore(Array<string>(30).fill(RAPTOR))).toBe(30 * cardRating(RAPTOR) - 22);
  });

  it('passes on a cost the deck already has enough of', () => {
    expect(pickValue(YETI, Array<string>(6).fill(YETI))).toBeLessThan(pickValue(YETI, []));
  });
});

describe('drafter', () => {
  it('takes the most valuable card at full skill', () => {
    const offer = [WISP, YETI, RAPTOR];
    expect(offer[choosePick(rngOf('x'), offer, [], 1)]).toBe(YETI);
  });

  it('takes the least valuable card at skill -1', () => {
    const offer = [YETI, WISP, RAPTOR];
    expect(offer[choosePick(rngOf('x'), offer, [], -1)]).toBe(WISP);
  });

  it('drafts better decks as skill rises', () => {
    const avg = (skill: number) => {
      let sum = 0;
      for (let i = 0; i < 40; i++) sum += deckScore(draftDeck(rngOf(`d${i}`), 'WARRIOR', skill));
      return sum / 40;
    };
    expect(avg(0)).toBeGreaterThan(avg(-0.5));
    expect(avg(0.5)).toBeGreaterThan(avg(0));
    expect(avg(1)).toBeGreaterThan(avg(0.5));
  });
});

describe('synergy and second-weapon ratings', () => {
  it('rates a second weapon one lower, unless the sheet says otherwise', () => {
    expect(cardRating('VAN_CS2_106', ['VAN_CS2_106'])).toBe(cardRating('VAN_CS2_106') - 1);
    expect(cardRating('VAN_EX1_411', ['VAN_EX1_411'])).toBe(3);
    expect(cardRating('VAN_CS2_182', ['VAN_CS2_182'])).toBe(cardRating('VAN_CS2_182'));
  });

  it('adds to a card the deck supports, up to 5', () => {
    const mech = 'GVG_044', beast = 'VAN_CS2_172';
    expect([0, 2, 3, 5].map((n) => cardRating('GVG_080', Array<string>(n).fill(beast)))).toEqual([2, 2, 3, 4]);
    expect(cardRating('GVG_036', Array<string>(9).fill(mech))).toBe(5);
    // Tunnel Trogg with Lightning Bolts, Summoning Stone with Flamestrikes.
    expect([1, 2, 4].map((n) => cardRating('LOE_018', Array<string>(n).fill('VAN_EX1_238')))).toEqual([3, 4, 5]);
    expect([2, 3, 5].map((n) => cardRating('LOE_086', Array<string>(n).fill('VAN_CS2_032')))).toEqual([1, 2, 3]);
    // Fandral Staghelm with Wraths but not with himself, N'Zoth with Loot Hoarders, Silithid Swarmer in a Rogue's deck and with weapons.
    expect([cardRating('OG_044', Array<string>(5).fill('OG_044')), cardRating('OG_044', Array<string>(3).fill('VAN_EX1_154'))]).toEqual([4, 5]);
    expect([2, 3, 5].map((n) => cardRating('OG_133', Array<string>(n).fill('VAN_EX1_096')))).toEqual([2, 4, 5]);
    const axe = 'VAN_CS2_106', backstab = 'VAN_CS2_072';
    expect([[], [axe, axe], [backstab], [backstab, axe, axe]].map((deck) => cardRating('OG_034', deck))).toEqual([1, 2, 3, 4]);
    // The bonus counts the whole deck, so the order the cards were taken in makes no difference.
    expect(deckScore(['GVG_080', beast, beast, beast])).toBe(deckScore([beast, beast, beast, 'GVG_080']));
  });
});
