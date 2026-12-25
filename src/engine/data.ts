import raw from '../../data/cards.json';
import type { CardDef } from './types';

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
