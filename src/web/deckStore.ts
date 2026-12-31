import { isLegal, trimName, type Deck } from '../decks/deck';
import { isEra } from '../decks/eras';
import { PLAYABLE_CLASSES } from '../engine/data';

// Apart from the run and match, so that resetting those never touches a deck.
export const DECKS_KEY = 'classic-arena:decks';
// Whatever could not be read, kept as it was found.
export const DAMAGED_KEY = 'classic-arena:decks-damaged';
// 2 gave each deck its era. A deck from before belongs to The Grand Tournament.
const VERSION = 2;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
interface Contents { decks: Deck[]; damaged: boolean; newer: boolean; }

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;

function parseDeck(x: unknown): Deck | null {
  if (!isObject(x)) return null;
  const { id, name, heroClass, cards, record, era = 'TGT' } = x;
  if (typeof id !== 'string' || !id || typeof name !== 'string' || !trimName(name)) return null;
  if (!(PLAYABLE_CLASSES as readonly unknown[]).includes(heroClass)) return null;
  if (!isEra(era)) return null;
  if (!Array.isArray(cards) || !cards.every((c) => typeof c === 'string')) return null;
  const deck: Deck = { id, name: trimName(name), heroClass: heroClass as Deck['heroClass'], era, cards };
  if (!isLegal(deck)) return null;
  if (record === undefined) return deck;
  if (!isObject(record) || typeof record.list !== 'string' || !isCount(record.wins) || !isCount(record.losses) || !isCount(record.ties)) return null;
  return { ...deck, record: { list: record.list, wins: record.wins, losses: record.losses, ties: record.ties } };
}

function parse(raw: string | null): Contents {
  if (raw === null) return { decks: [], damaged: false, newer: false };
  let saved: unknown;
  try { saved = JSON.parse(raw); } catch { /* handled as damaged below */ }
  if (isObject(saved) && typeof saved.version === 'number' && saved.version > VERSION) return { decks: [], damaged: false, newer: true };
  if (!isObject(saved) || (saved.version !== 1 && saved.version !== VERSION) || !Array.isArray(saved.decks)) return { decks: [], damaged: true, newer: false };
  const decks: Deck[] = [];
  let damaged = false;
  for (const entry of saved.decks) {
    const deck = parseDeck(entry);
    if (deck && !decks.some((d) => d.id === deck.id)) decks.push(deck);
    else damaged = true;
  }
  return { decks, damaged, newer: false };
}

function setAside(store: Store, raw: string): void {
  let kept: unknown;
  const before = store.getItem(DAMAGED_KEY);
  try { kept = JSON.parse(before ?? '[]'); } catch { /* keep it as text */ }
  const all: unknown[] = Array.isArray(kept) ? kept : [before];
  if (!all.includes(raw)) store.setItem(DAMAGED_KEY, JSON.stringify([...all, raw]));
}

// Reads what is stored now and changes only one deck in it, so two open tabs never undo each other's decks. False means
// nothing was saved: the store is full, blocked, or written by a newer version of the game.
function change(edit: (decks: Deck[]) => Deck[], store?: Store): boolean {
  try {
    const at = store ?? localStorage;
    const raw = at.getItem(DECKS_KEY);
    const { decks, damaged, newer } = parse(raw);
    if (newer) return false;
    if (damaged) setAside(at, raw!);
    at.setItem(DECKS_KEY, JSON.stringify({ version: VERSION, decks: edit(decks) }));
    return true;
  } catch { return false; }
}

// The deck changed last comes first.
export function loadDecks(store?: Store): Deck[] {
  try { return parse((store ?? localStorage).getItem(DECKS_KEY)).decks; } catch { return []; }
}

export const saveDeck = (deck: Deck, store?: Store): boolean => change((decks) => [deck, ...decks.filter((d) => d.id !== deck.id)], store);

export const deleteDeck = (id: string, store?: Store): boolean => change((decks) => decks.filter((d) => d.id !== id), store);

// Changes a deck where it stands, for a match's result. A deck deleted since stays deleted.
export const updateDeck = (id: string, edit: (deck: Deck) => Deck, store?: Store): boolean => change((decks) => decks.map((d) => (d.id === id ? edit(d) : d)), store);
