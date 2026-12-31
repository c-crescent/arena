import { describe, expect, it } from 'vitest';
import { addCard, CONSTRUCTED_CARDS, deckCards, defaultName, isLegal, isPlayable, newDeck, recordOf, refusal, removeCard, renameDeck, withResult, type Deck } from '../src/decks/deck';
import type { EraId } from '../src/decks/eras';
import { opponentName, tierOf } from '../src/decks/opponents';
import { cardPool } from '../src/draft/cardPool';
import { PLAYABLE_CLASSES, poolCards } from '../src/engine/data';
import { DAMAGED_KEY, DECKS_KEY, deleteDeck, loadDecks, saveDeck } from '../src/web/deckStore';

const YETI = 'VAN_CS2_182';
const FIREBALL = 'VAN_CS2_029';
const HEX = 'VAN_EX1_246';
const BOOM = 'GVG_110';
const PROMOS = ['VAN_PRO_001', 'VAN_EX1_112'];

const mage = (cards: string[] = [], id = 'a'): Deck => ({ ...newDeck(id, 'MAGE', 'TGT'), cards });
// Two each of the first commons a Mage can use.
const plain = deckCards('MAGE', 'TGT').filter((c) => c.rarity !== 'LEGENDARY' && ![YETI, FIREBALL].includes(c.id)).map((c) => c.id);
const pairs = (n: number) => plain.slice(0, n).flatMap((id) => [id, id]);
const full = () => pairs(15);

it('starts a new tier every 5 points down from 55%', () => {
  expect([58, 55, 54.9, 50, 49.9, 45, 44.9, 40, 39.9].map(tierOf).join('')).toBe('SSAABBCCD');
});

it('names an opponent\'s deck after its id', () => {
  expect(['totem-shaman', 'zoolock', 'cthun-druid', 'nzoth-paladin'].map(opponentName)).toEqual(['Totem Shaman', 'Zoolock', "C'Thun Druid", "N'Zoth Paladin"]);
});

describe('deck rules', () => {
  it('offers 698 cards in one era and 720 in the other, each class its own and the neutral ones', () => {
    expect(CONSTRUCTED_CARDS).toHaveLength(877);
    const seen = (era: EraId) => new Set(PLAYABLE_CLASSES.flatMap((cls) => deckCards(cls, era).map((c) => c.id))).size;
    expect([seen('TGT'), seen('OG')]).toEqual([698, 720]);
    for (const cls of PLAYABLE_CLASSES) for (const era of ['TGT', 'OG'] as const) expect(deckCards(cls, era).every((c) => c.cardClass === cls || c.cardClass === 'NEUTRAL')).toBe(true);
  });

  it('allows the two promo Legendaries, which Arena and random effects still leave out', () => {
    for (const id of PROMOS) {
      expect(refusal(mage(), id)).toBeNull();
      expect(refusal(mage([id]), id)).toBe('legendary');
      expect(cardPool('MAGE', 'TGT').some((c) => c.id === id)).toBe(false);
      expect(poolCards('TGT').some((c) => c.id === id)).toBe(false);
    }
  });

  it('holds a deck to the cards of its era', () => {
    const old = { ...mage(), era: 'OG' as const };
    const [RENO, PARROT] = ['LOE_011', 'VAN_NEW1_016'];
    expect(refusal(old, RENO)).toBeNull();
    for (const id of [BOOM, PARROT, ...PROMOS]) expect(() => refusal(old, id)).toThrow();
    expect(() => refusal(mage(), RENO)).toThrow();
    expect([isLegal({ ...old, cards: [BOOM] }), isLegal(mage([BOOM])), isLegal(mage([RENO]))]).toEqual([false, true, false]);
  });

  it('takes two copies of a card and one of a Legendary', () => {
    expect(refusal(mage([YETI]), YETI)).toBeNull();
    expect(refusal(mage([YETI, YETI]), YETI)).toBe('copies');
    expect(refusal(mage(), BOOM)).toBeNull();
    expect(refusal(mage([BOOM]), BOOM)).toBe('legendary');
  });

  it('refuses another class and a thirty-first card, and says a card is used up before saying the deck is full', () => {
    expect(refusal(mage(), HEX)).toBe('class');
    expect(refusal(mage(full()), YETI)).toBe('full');
    expect(refusal(mage(full()), full()[0])).toBe('copies');
  });

  it('refuses cards that only appear during matches', () => {
    expect(() => refusal(mage(), 'VAN_GAME_002')).toThrow();
    expect(isLegal(mage(['VAN_GAME_002']))).toBe(false);
    expect(isLegal(mage(['no such card']))).toBe(false);
  });

  it('adds and removes one copy without changing the deck it was given', () => {
    const one = mage([YETI]);
    const two = addCard(one, YETI);
    expect(one.cards).toEqual([YETI]);
    expect(two.cards).toEqual([YETI, YETI]);
    expect(removeCard(two, YETI).cards).toEqual([YETI]);
    expect(() => addCard(two, YETI)).toThrow();
    expect(() => removeCard(one, FIREBALL)).toThrow();
  });

  it('plays only a legal deck of 30, though an unfinished one is legal', () => {
    expect(isPlayable(mage(full()))).toBe(true);
    expect(isLegal(mage(pairs(14)))).toBe(true);
    expect(isPlayable(mage(pairs(14)))).toBe(false);
    expect(isPlayable(mage([...pairs(14), YETI, HEX]))).toBe(false);
    expect(isPlayable(mage([...full(), YETI]))).toBe(false);
    expect(isPlayable({ ...mage(full()), cards: Array(30).fill(YETI) })).toBe(false);
  });

  it('names decks after their class and counts up', () => {
    const first = newDeck('a', 'MAGE', 'TGT');
    expect(first.name).toBe('Mage deck');
    expect(newDeck('b', 'MAGE', 'OG', [first]).name).toBe('Mage deck 2');
    expect(defaultName('PRIEST', [first])).toBe('Priest deck');
    expect(() => newDeck('c', 'NEUTRAL', 'TGT')).toThrow();
  });

  it('tidies a new name, cuts it at 24 characters and ignores an empty one', () => {
    expect(renameDeck(mage(), '  Frost   Mage ').name).toBe('Frost Mage');
    expect(renameDeck(mage(), 'x'.repeat(40)).name).toBe('x'.repeat(24));
    expect(renameDeck(mage(), '   ').name).toBe('Mage deck');
  });
});

describe('deck records', () => {
  const won = () => withResult(mage(full()), full(), 0, 0);

  it('counts wins, losses and ties', () => {
    expect(recordOf(mage())).toEqual({ wins: 0, losses: 0, ties: 0 });
    let deck = won();
    deck = withResult(deck, full(), 0, 1);
    deck = withResult(deck, full(), 0, null);
    expect(recordOf(deck)).toEqual({ wins: 1, losses: 1, ties: 1 });
  });

  it('resets when the cards change, but not for a new name, another order or a change taken back', () => {
    const deck = won();
    const cut = removeCard(deck, deck.cards[0]);
    expect(recordOf(addCard(cut, YETI)).wins).toBe(0);
    expect(recordOf(addCard(cut, deck.cards[0])).wins).toBe(1);
    expect(recordOf({ ...deck, cards: [...deck.cards].reverse() }).wins).toBe(1);
    expect(recordOf(renameDeck(deck, 'Other')).wins).toBe(1);
  });

  it('starts a fresh record after a change, and drops the result of a list the deck no longer has', () => {
    const changed = addCard(removeCard(won(), full()[0]), YETI);
    expect(recordOf(withResult(changed, changed.cards, 0, 1))).toEqual({ wins: 0, losses: 1, ties: 0 });
    expect(withResult(changed, full(), 0, 0)).toBe(changed);
  });
});

describe('saved decks', () => {
  function memory(start: Record<string, string> = {}) {
    const data = new Map(Object.entries(start));
    return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, value: string) => { data.set(k, value); } };
  }
  const stored = (...decks: unknown[]) => JSON.stringify({ version: 1, decks });
  const ids = (store: ReturnType<typeof memory>) => loadDecks(store).map((d) => d.id);

  it('come back as they were, unfinished ones and records included', () => {
    const store = memory();
    const done = withResult(mage(full(), 'done'), full(), 0, 0);
    const part = renameDeck(mage([YETI], 'part'), 'Früh & <b>');
    expect(loadDecks(store)).toEqual([]);
    expect(saveDeck(done, store) && saveDeck(part, store)).toBe(true);
    expect(loadDecks(store)).toEqual([part, done]);
  });

  it('give a deck from before the eras to The Grand Tournament, and keep the era of a newer one', () => {
    const { era, ...before } = mage([BOOM], 'before');
    const store = memory({ [DECKS_KEY]: stored(before) });
    expect(loadDecks(store)).toEqual([{ ...before, era }]);
    saveDeck({ ...mage(['LOE_011'], 'new'), era: 'OG' }, store);
    expect(loadDecks(store).map((d) => [d.id, d.era])).toEqual([['new', 'OG'], ['before', 'TGT']]);
    expect(store.data.has(DAMAGED_KEY)).toBe(false);
  });

  it('put the deck changed last first, and delete only the one asked for', () => {
    const store = memory();
    for (const id of ['a', 'b', 'c']) saveDeck(mage([], id), store);
    saveDeck(mage([YETI], 'a'), store);
    expect(ids(store)).toEqual(['a', 'c', 'b']);
    deleteDeck('c', store);
    expect(ids(store)).toEqual(['a', 'b']);
  });

  it('leave the Arena save alone', () => {
    const store = memory({ 'classic-arena:v2': 'run', 'classic-arena:settings': 'settings' });
    saveDeck(mage(), store);
    deleteDeck('a', store);
    expect([store.data.get('classic-arena:v2'), store.data.get('classic-arena:settings')]).toEqual(['run', 'settings']);
  });

  it('keep the good decks when one is damaged, and set the original aside before writing', () => {
    const bad = [
      null, 'text', { ...mage([], '') }, { ...mage([], 'x'), name: 5 }, { ...mage([], 'x'), heroClass: 'NEUTRAL' }, { ...mage([], 'x'), cards: 'none' },
      mage([HEX], 'x'), mage(['gone'], 'x'), mage([BOOM, BOOM], 'x'), { ...mage([], 'x'), era: 'XYZ' }, { ...mage([BOOM], 'x'), era: 'OG' }, { ...mage([], 'x'), record: { list: '', wins: -1, losses: 0, ties: 0 } }, mage([YETI], 'good'),
    ];
    for (const entry of bad) {
      const raw = stored(mage([], 'good'), entry);
      const store = memory({ [DECKS_KEY]: raw });
      expect(ids(store)).toEqual(['good']);
      expect(store.data.get(DECKS_KEY)).toBe(raw);
      expect(saveDeck(mage([], 'new'), store)).toBe(true);
      expect(ids(store)).toEqual(['new', 'good']);
      expect(JSON.parse(store.data.get(DAMAGED_KEY)!)).toEqual([raw]);
    }
  });

  it('set aside every damaged save, each once', () => {
    const store = memory();
    for (const raw of ['{broken', '[]', '{broken', stored('bad')]) {
      store.data.set(DECKS_KEY, raw);
      saveDeck(mage(), store);
    }
    expect(JSON.parse(store.data.get(DAMAGED_KEY)!)).toEqual(['{broken', '[]', stored('bad')]);
  });

  it('are not overwritten when a newer version of the game wrote them', () => {
    const raw = JSON.stringify({ version: 3, decks: { new: 'shape' } });
    const store = memory({ [DECKS_KEY]: raw });
    expect(loadDecks(store)).toEqual([]);
    expect(saveDeck(mage(), store)).toBe(false);
    expect(deleteDeck('a', store)).toBe(false);
    expect([...store.data]).toEqual([[DECKS_KEY, raw]]);
  });

  it('report a save that failed, and keep what was there', () => {
    const store = memory();
    saveDeck(mage([], 'kept'), store);
    const no = () => { throw new Error('QuotaExceededError'); };
    expect(saveDeck(mage([], 'new'), { ...store, setItem: no })).toBe(false);
    expect(deleteDeck('kept', { ...store, setItem: no })).toBe(false);
    expect(ids(store)).toEqual(['kept']);
    expect(loadDecks({ ...store, getItem: no })).toEqual([]);
    expect(saveDeck(mage([], 'new'), { ...store, getItem: no })).toBe(false);
  });

  it('are not overwritten if damaged data cannot be set aside', () => {
    const store = memory({ [DECKS_KEY]: '{broken' });
    const setItem = (k: string, value: string) => { if (k === DAMAGED_KEY) throw new Error('full'); store.setItem(k, value); };
    expect(saveDeck(mage(), { ...store, setItem })).toBe(false);
    expect(store.data.get(DECKS_KEY)).toBe('{broken');
  });
});
