import { ARENA_EXCLUDED, cardDef, hasDef, PLAYABLE_CLASSES, poolCards } from '../engine/data';
import type { CardClass, CardDef, PlayerId } from '../engine/types';
import { ERAS, type EraId } from './eras';

export const DECK_SIZE = 30;
export const NAME_LENGTH = 24;

export interface Tally { wins: number; losses: number; ties: number; }

export interface Deck {
  id: string;
  name: string;
  heroClass: CardClass;
  era: EraId;
  cards: string[];
  // Results count for the exact cards they were won with, so changing the cards resets them and undoing the change does not.
  record?: Tally & { list: string };
}

// Why a card cannot join a deck.
export type Refusal = 'class' | 'legendary' | 'copies' | 'full';

const byId = (a: CardDef, b: CardDef) => a.id.localeCompare(b.id);
// The two promo cards, which Arena leaves out. They were never in Standard.
const promos = [...ARENA_EXCLUDED].map(cardDef);
// Every card of any era, for the Collection.
export const CONSTRUCTED_CARDS: readonly CardDef[] = [...poolCards('OG'), ...promos].sort(byId);
const cardsIn = Object.fromEntries(ERAS.map(({ id, pool }) => [id, [...poolCards(pool), ...(pool === 'STANDARD' ? [] : promos)].sort(byId)])) as Record<EraId, CardDef[]>;
const allowed = Object.fromEntries(ERAS.map(({ id }) => [id, new Set(cardsIn[id].map((c) => c.id))])) as Record<EraId, Set<string>>;

export const deckCards = (cls: CardClass, era: EraId): CardDef[] => cardsIn[era].filter((c) => c.cardClass === cls || c.cardClass === 'NEUTRAL');

export const copyLimit = (id: string): number => (cardDef(id).rarity === 'LEGENDARY' ? 1 : 2);

type Contents = Pick<Deck, 'heroClass' | 'era' | 'cards'>;

export function refusal({ heroClass, era, cards }: Contents, id: string): Refusal | null {
  if (!allowed[era].has(id)) throw new Error(`not a card of this era: ${id}`);
  const cls = cardDef(id).cardClass;
  if (cls !== heroClass && cls !== 'NEUTRAL') return 'class';
  const limit = copyLimit(id);
  if (cards.filter((c) => c === id).length >= limit) return limit === 1 ? 'legendary' : 'copies';
  return cards.length >= DECK_SIZE ? 'full' : null;
}

// Within the rules, though maybe not finished.
export function isLegal({ heroClass, era, cards }: Contents): boolean {
  return cards.every((id, i) => hasDef(id) && allowed[era].has(id) && refusal({ heroClass, era, cards: cards.slice(0, i) }, id) === null);
}

export const isPlayable = (deck: Contents): boolean => deck.cards.length === DECK_SIZE && isLegal(deck);

export function addCard(deck: Deck, id: string): Deck {
  const reason = refusal(deck, id);
  if (reason) throw new Error(`cannot add ${id}: ${reason}`);
  return { ...deck, cards: [...deck.cards, id] };
}

export function removeCard(deck: Deck, id: string): Deck {
  const at = deck.cards.lastIndexOf(id);
  if (at < 0) throw new Error(`not in the deck: ${id}`);
  return { ...deck, cards: deck.cards.filter((_, i) => i !== at) };
}

export const trimName = (name: string): string => [...name.trim().replace(/\s+/g, ' ')].slice(0, NAME_LENGTH).join('').trim();

// "Mage deck", then "Mage deck 2" and so on.
export function defaultName(cls: CardClass, decks: readonly Deck[]): string {
  const base = `${cls[0]}${cls.slice(1).toLowerCase()} deck`;
  const taken = new Set(decks.map((d) => d.name));
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
  return name;
}

export function newDeck(id: string, heroClass: CardClass, era: EraId, decks: readonly Deck[] = []): Deck {
  if (!(PLAYABLE_CLASSES as readonly CardClass[]).includes(heroClass)) throw new Error(`not a playable class: ${heroClass}`);
  return { id, name: defaultName(heroClass, decks), heroClass, era, cards: [] };
}

// An empty name keeps the old one.
export const renameDeck = (deck: Deck, name: string): Deck => ({ ...deck, name: trimName(name) || deck.name });

const listOf = (cards: readonly string[]): string => [...cards].sort().join(',');

export function recordOf({ cards, record }: Deck): Tally {
  return record?.list === listOf(cards) ? { wins: record.wins, losses: record.losses, ties: record.ties } : { wins: 0, losses: 0, ties: 0 };
}

// `played` is the list the match started with. If the deck has changed since, the result has no record to go to.
export function withResult(deck: Deck, played: readonly string[], human: PlayerId, winner: PlayerId | null): Deck {
  const list = listOf(deck.cards);
  if (listOf(played) !== list) return deck;
  const tally = recordOf(deck);
  tally[winner === null ? 'ties' : winner === human ? 'wins' : 'losses']++;
  return { ...deck, record: { ...tally, list } };
}
