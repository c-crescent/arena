import { describe, expect, it } from 'vitest';
import { cardWeight, GUARANTEED_PICKS, offerCards, offerClasses, RARITY_MIX } from '../src/draft/arena';
import { ARENA_EXCLUDED, cardPool, draftRarity, type DraftRarity } from '../src/draft/cardPool';
import { choosePick, draftDeck, rateCard } from '../src/draft/drafter';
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
});

describe('drafter', () => {
  it('takes the best rated card at full skill', () => {
    const offer = ['VAN_CS2_182', 'VAN_EX1_045', 'VAN_CS2_231'];
    const best = [...offer].sort((a, b) => rateCard(cardDef(b)) - rateCard(cardDef(a)))[0];
    expect(offer[choosePick(rngOf('x'), offer, 1)]).toBe(best);
  });

  it('drafts better rated decks as skill rises', () => {
    const avg = (skill: number) => {
      let sum = 0;
      for (let i = 0; i < 40; i++) for (const id of draftDeck(rngOf(`d${i}`), 'WARRIOR', skill)) sum += rateCard(cardDef(id));
      return sum / 1200;
    };
    expect(avg(0.5)).toBeGreaterThan(avg(0));
    expect(avg(1)).toBeGreaterThan(avg(0.5));
  });
});
