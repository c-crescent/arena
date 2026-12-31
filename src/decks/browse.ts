import { cardDef, PLAYABLE_CLASSES, POOL_SETS } from '../engine/data';
import type { CardClass, CardDef, Rarity } from '../engine/types';
import { CONSTRUCTED_CARDS, deckCards, type Deck } from './deck';
import { eraPool, type EraId } from './eras';

export const SETS: readonly [id: string, name: string][] = [
  ['VANILLA', 'Classic'], ['NAXX', 'Naxxramas'], ['GVG', 'Goblins vs Gnomes'], ['BRM', 'Blackrock Mountain'], ['TGT', 'The Grand Tournament'],
  ['LOE', 'The League of Explorers'], ['OG', 'Whispers of the Old Gods'],
];
export const setsOf = (era: EraId) => SETS.filter(([id]) => POOL_SETS[eraPool(era)].includes(id));
export const RARITIES: readonly Exclude<Rarity, 'FREE'>[] = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'];
export const TOP_COST = 7; // and everything above

export interface Filters {
  cls: CardClass | '';
  costs: number[];
  set: string;
  rarity: string;
  search: string;
}
export const NO_FILTERS: Filters = { cls: '', costs: [], set: '', rarity: '', search: '' };

export const rarityOf = (def: CardDef) => (!def.rarity || def.rarity === 'FREE' ? 'COMMON' : def.rarity);

const TRIBES: Record<string, string> = { MECHANICAL: 'mech', BEAST: 'beast', DEMON: 'demon', DRAGON: 'dragon', MURLOC: 'murloc', PIRATE: 'pirate', TOTEM: 'totem' };
const words = new Map<string, string>();
// Everything a search looks in.
function wordsOf(def: CardDef): string {
  let text = words.get(def.id);
  if (text === undefined) {
    text = `${def.name} ${(def.text ?? '').replace(/<[^>]+>|\[x\]|[$#]/g, '')} ${TRIBES[def.race ?? ''] ?? ''}`.replace(/\s+/g, ' ').replace(/’/g, "'").toLowerCase();
    words.set(def.id, text);
  }
  return text;
}

const place = new Map<string, number>([...PLAYABLE_CLASSES, 'NEUTRAL'].map((c, i) => [c, i]));
const inOrder = (a: CardDef, b: CardDef) => place.get(a.cardClass)! - place.get(b.cardClass)! || a.cost - b.cost || a.name.localeCompare(b.name);
const ORDERED = [...CONSTRUCTED_CARDS].sort(inOrder);
const orderedFor = new Map<string, CardDef[]>();

// Every card that passes all the filters, by class, cost and name, with Neutral last. `deck` leaves only what its class can play in its era.
export function browse(f: Filters, deck?: Pick<Deck, 'heroClass' | 'era'>): CardDef[] {
  const key = deck && `${deck.heroClass}:${deck.era}`;
  if (key && !orderedFor.has(key)) orderedFor.set(key, deckCards(deck.heroClass, deck.era).sort(inOrder));
  const terms = f.search.toLowerCase().replace(/’/g, "'").split(/\s+/).filter(Boolean);
  return (key ? orderedFor.get(key)! : ORDERED).filter((c) => (!f.cls || c.cardClass === f.cls)
    && (!f.costs.length || f.costs.includes(Math.min(TOP_COST, c.cost)))
    && (!f.set || c.set === f.set)
    && (!f.rarity || rarityOf(c) === f.rarity)
    && terms.every((t) => wordsOf(c).includes(t)));
}

export const setName = (id: string): string => SETS.find(([set]) => set === cardDef(id).set)?.[1] ?? '';

// The page that holds the card at `at`, so another page size keeps the place.
export function pageAt(count: number, at: number, size: number): { page: number; pages: number; from: number } {
  const pages = Math.max(1, Math.ceil(count / size));
  const page = Math.max(0, Math.min(pages - 1, Math.floor(at / size)));
  return { page, pages, from: page * size };
}
