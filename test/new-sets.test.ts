import { describe, expect, it } from 'vitest';
import { SETS } from '../src/decks/browse';
import { CONSTRUCTED_CARDS, CONSTRUCTED_POOL } from '../src/decks/deck';
import { cardPool, POOLS } from '../src/draft/cardPool';
import { draftDeck } from '../src/draft/drafter';
import { cardRating, isRated } from '../src/draft/judge';
import { newRun } from '../src/draft/run';
import { allCards, cardDef, PLAYABLE_CLASSES, poolCards, undraftable } from '../src/engine/data';
import { parseSettings } from '../src/web/settings';

const of = (set: string) => allCards().filter((c) => c.set === set && c.collectible);

describe('League of Explorers and Whispers of the Old Gods', () => {
  it('hold every card with its launch values', () => {
    expect([of('LOE').length, of('OG').length]).toEqual([45, 134]);
    const looks = (id: string) => { const c = cardDef(id); return [c.name, c.cost, c.attack, c.health]; };
    expect(looks('LOE_092')).toEqual(['Arch-Thief Rafaam', 9, 7, 8]);
    expect(looks('OG_293')).toEqual(['Dark Arakkoa', 6, 5, 7]);
    expect(looks('OG_286')).toEqual(['Twilight Elder', 3, 3, 4]);
    expect([cardDef('LOE_051').spellDamage, cardDef('OG_082').spellDamage, cardDef('OG_209').spellDamage]).toEqual([2, 2, undefined]);
    expect([cardDef('LOE_118').durability, cardDef('OG_024').overload]).toEqual([3, 2]);
    expect([cardDef('OG_188').mechanics, cardDef('OG_334').mechanics]).toEqual([['BATTLECRY'], undefined]);
  });

  it('reach the player one format at a time: The League of Explorers is open, Whispers of the Old Gods not yet', () => {
    expect(POOLS.filter((p) => p.ready).map((p) => p.id)).toEqual(['CLASSIC', 'GVG', 'TGT', 'LOE']);
    for (const p of POOLS.filter((x) => x.ready)) {
      expect([p.id, poolCards(p.id).some((c) => c.set === 'LOE'), poolCards(p.id).some((c) => c.set === 'OG')]).toEqual([p.id, p.id === 'LOE', false]);
    }
    expect(newRun('x', 'LOE').pool).toBe('LOE');
    expect(() => newRun('x', 'OG')).toThrow();
    expect([parseSettings(JSON.stringify({ pool: 'LOE' })).pool, parseSettings(JSON.stringify({ pool: 'OG' })).pool]).toEqual(['LOE', undefined]);
  });

  it('come to Constructed by one switch', () => {
    expect(CONSTRUCTED_POOL).toBe('TGT');
    expect(CONSTRUCTED_CARDS).toHaveLength(poolCards(CONSTRUCTED_POOL).length + 2);
    expect(SETS.map(([id]) => id)).toEqual(['VANILLA', 'NAXX', 'GVG', 'BRM', 'TGT']);
  });

  it('need the owner\'s ratings before their format is ready', () => {
    for (const p of POOLS.filter((x) => x.ready)) for (const cls of PLAYABLE_CLASSES) for (const c of cardPool(cls, p.id)) expect([c.id, isRated(c.id)]).toEqual([c.id, true]);
    expect([isRated('OG_293'), cardRating('OG_293')]).toEqual([false, 3]);
  });

  it('can be drafted already, for testing', () => {
    for (const pool of ['LOE', 'OG'] as const) {
      const deck = draftDeck({ rngState: 3 }, 'PALADIN', 0.5, pool);
      expect(deck).toHaveLength(30);
    }
    expect(cardPool('MAGE', 'LOE').some((c) => c.set === 'OG')).toBe(false);
  });

  it('keep C\'Thun and the 17 cards that name him out of drafts, but not out of random effects', () => {
    const cult = of('OG').filter(undraftable);
    expect(cult).toHaveLength(18);
    for (const cls of PLAYABLE_CLASSES) expect(cardPool(cls, 'OG').some(undraftable)).toBe(false);
    const random = new Set(poolCards('OG').map((c) => c.id));
    expect(cult.every((c) => random.has(c.id))).toBe(true);
    expect(PLAYABLE_CLASSES.flatMap((cls) => cardPool(cls, 'OG')).filter((c) => c.set === 'OG' && c.cardClass !== 'NEUTRAL').length
      + cardPool('NEUTRAL', 'OG').filter((c) => c.set === 'OG').length).toBe(116);
  });
});
