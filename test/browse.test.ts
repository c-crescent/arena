import { describe, expect, it } from 'vitest';
import { browse, NO_FILTERS, pageAt, RARITIES, rarityOf, SETS } from '../src/decks/browse';
import { deckCards } from '../src/decks/deck';
import { cardDef } from '../src/engine/data';

const find = (f: Partial<typeof NO_FILTERS>, hero?: Parameters<typeof browse>[1]) => browse({ ...NO_FILTERS, ...f }, hero);

describe('browsing the cards', () => {
  it('starts with every card, by class, cost and name, with Neutral last', () => {
    const all = find({});
    expect(all).toHaveLength(877);
    expect(all[0].cardClass).toBe('DRUID');
    const neutral = all.findIndex((c) => c.cardClass === 'NEUTRAL');
    expect(all.slice(neutral).every((c) => c.cardClass === 'NEUTRAL')).toBe(true);
    for (let i = 1; i < all.length; i++) {
      const [a, b] = [all[i - 1], all[i]];
      if (a.cardClass === b.cardClass) expect(a.cost < b.cost || (a.cost === b.cost && a.name.localeCompare(b.name) <= 0)).toBe(true);
    }
  });

  it('has every card in exactly one set and one rarity', () => {
    expect(SETS.reduce((n, [set]) => n + find({ set }).length, 0)).toBe(877);
    expect(RARITIES.reduce((n, rarity) => n + find({ rarity }).length, 0)).toBe(877);
    expect(rarityOf(cardDef('VAN_CS2_182'))).toBe('COMMON');
  });

  it('combines filters, and 7 stands for everything above it', () => {
    const cards = find({ cls: 'SHAMAN', costs: [7, 3], set: 'VANILLA' });
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => c.cardClass === 'SHAMAN' && (c.cost === 3 || c.cost >= 7) && c.set === 'VANILLA')).toBe(true);
    expect(cards.map((c) => c.name)).toContain("Al'Akir the Windlord");
  });

  it('searches names, text and minion types, whatever the case', () => {
    expect(find({ search: 'dr. BOOM' }).map((c) => c.id)).toEqual(['GVG_110']);
    expect(find({ search: 'al’akir' })).toHaveLength(1);
    expect(find({ search: 'overload' }).some((c) => c.id === 'VAN_EX1_248')).toBe(true);
    expect(find({ search: 'mech' }).some((c) => c.id === 'GVG_096')).toBe(true);
    expect(find({ search: 'zzz' })).toEqual([]);
  });

  it('offers a deck only what its class can play', () => {
    expect(new Set(find({}, { heroClass: 'MAGE', era: 'TGT' }).map((c) => c.id))).toEqual(new Set(deckCards('MAGE', 'TGT').map((c) => c.id)));
    expect(find({ cls: 'NEUTRAL' }, { heroClass: 'MAGE', era: 'OG' }).every((c) => c.cardClass === 'NEUTRAL')).toBe(true);
  });

  it('keeps the place when the page size changes', () => {
    expect(pageAt(877, 0, 10)).toEqual({ page: 0, pages: 88, from: 0 });
    expect(pageAt(877, 23, 10)).toEqual({ page: 2, pages: 88, from: 20 });
    expect(pageAt(877, 20, 5).page).toBe(4);
    expect(pageAt(3, 400, 10)).toEqual({ page: 0, pages: 1, from: 0 });
    expect(pageAt(0, 0, 10)).toEqual({ page: 0, pages: 1, from: 0 });
  });
});
