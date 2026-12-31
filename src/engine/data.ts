import raw from '../../data/cards.json';
import type { CardDef, PoolId } from './types';

const EXTRA_DEFS: CardDef[] = [
  { id: 'hexfrog', name: 'Frog', cardClass: 'NEUTRAL', type: 'MINION', cost: 1, attack: 0, health: 1, mechanics: ['TAUNT'], collectible: false, set: 'VANILLA' },
];

const defs = (raw as unknown as CardDef[])
  .map((c) => (c.type === 'WEAPON' && !c.durability ? { ...c, durability: c.health } : c))
  .concat(EXTRA_DEFS);
const byId = new Map<string, CardDef>(defs.map((c) => [c.id, c]));

export function cardDef(id: string): CardDef {
  const d = byId.get(id);
  if (!d) throw new Error(`unknown card id: ${id}`);
  return d;
}

export function hasDef(id: string): boolean {
  return byId.has(id);
}

export function allCards(): CardDef[] {
  return defs;
}

export const HERO_POWER_BY_CLASS: Record<string, string> = {
  WARRIOR: 'VAN_HERO_01bp',
  SHAMAN: 'VAN_HERO_02bp',
  ROGUE: 'VAN_HERO_03bp',
  PALADIN: 'VAN_HERO_04bp',
  HUNTER: 'VAN_HERO_05bp',
  DRUID: 'VAN_HERO_06bp',
  WARLOCK: 'VAN_HERO_07bp',
  MAGE: 'VAN_HERO_08bp',
  PRIEST: 'VAN_HERO_09bp',
};

export const PLAYABLE_CLASSES = [
  'DRUID', 'HUNTER', 'MAGE', 'PALADIN', 'PRIEST', 'ROGUE', 'SHAMAN', 'WARLOCK', 'WARRIOR',
] as const;

// The sets each pool draws from. Random cards in a match come from its pool too. Arena's pools each build on the last; STANDARD is the format
// that Constructed got with Whispers of the Old Gods, which left out Naxxramas and Goblins vs Gnomes.
export const POOL_SETS: Record<PoolId, readonly string[]> = {
  CLASSIC: ['VANILLA'],
  GVG: ['VANILLA', 'NAXX', 'GVG'],
  TGT: ['VANILLA', 'NAXX', 'GVG', 'BRM', 'TGT'],
  LOE: ['VANILLA', 'NAXX', 'GVG', 'BRM', 'TGT', 'LOE'],
  OG: ['VANILLA', 'NAXX', 'GVG', 'BRM', 'TGT', 'LOE', 'OG'],
  STANDARD: ['VANILLA', 'BRM', 'TGT', 'LOE', 'OG'],
};

// Promo set: the only cards excluded from Arena before 2016 (hearthstone.wiki.gg/wiki/Arena).
export const ARENA_EXCLUDED = new Set(['VAN_PRO_001', 'VAN_EX1_112']);

// Old Murk-Eye and Captain's Parrot count as Classic here, but were reward cards, which Standard left out from May 2016.
const NOT_STANDARD = new Set(['VAN_EX1_062', 'VAN_NEW1_016']);

// C'Thun and the cards that name him. Drafts never offered them, but random effects can make them.
export const undraftable = (c: CardDef): boolean => c.set === 'OG' && /C'Thun/.test(`${c.name} ${c.text}`);

const poolCache = new Map<PoolId, CardDef[]>();
// Every collectible card a match's pool can hold, of any class, in a stable order.
export function poolCards(pool: PoolId = 'CLASSIC'): CardDef[] {
  let cards = poolCache.get(pool);
  if (!cards) {
    const sets = POOL_SETS[pool] ?? POOL_SETS.CLASSIC;
    cards = defs.filter((c) => c.collectible && !ARENA_EXCLUDED.has(c.id) && !(pool === 'STANDARD' && NOT_STANDARD.has(c.id)) && sets.includes(c.set ?? '')).sort((a, b) => a.id.localeCompare(b.id));
    poolCache.set(pool, cards);
  }
  return cards;
}
