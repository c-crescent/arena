import { allCards } from '../engine/data';
import { nextRandom, pick, randInt } from '../engine/rng';
import { ARENA_EXCLUDED, draftRarity, type DraftRarity } from './cardPool';

export type Reward =
  | { type: 'gold' | 'dust'; amount: number }
  | { type: 'pack' }
  | { type: 'card'; cardId: string; golden: boolean };

type Rng = { rngState: number };
type Entry =
  | { kind: 'gold' | 'dust'; min: number; max: number; weight?: number }
  | { kind: 'pack'; weight?: number }
  | { kind: 'card'; rarity: DraftRarity; golden?: boolean; weight?: number };

interface Tier { key: string; gold: [number, number][]; pools: Entry[][]; }

const gold = (min: number, max: number, weight?: number): Entry => ({ kind: 'gold', min, max, weight });
const dust = (min: number, max: number): Entry => ({ kind: 'dust', min, max });
const card = (rarity: DraftRarity, weight?: number, golden = false): Entry => ({ kind: 'card', rarity, golden, weight });

const lowPool = [gold(20, 25), dust(10, 25), card('RARE')];
const midPool = [gold(45, 60), dust(45, 60), card('RARE')];
const highPool = [gold(65, 95), dust(65, 95), card('RARE')];
const bonusPool = (min: number, max: number): Entry[] => [
  gold(min, max, 47.27), card('EPIC', 12.54), card('LEGENDARY', 0.97), card('COMMON', 18.97, true), card('RARE', 20.25, true),
];

// Approximation: 2014 tables are unpublished. Ranges are the Dec 2018 player-collected table on
// hearthstone.wiki.gg/wiki/Arena. Odds are only known at 12 wins; bonusPool reuses them for 8-11 and
// the other pools are uniform.
export const REWARD_TIERS: readonly Tier[] = [
  { key: 'Novice', gold: [], pools: [[gold(25, 30), dust(25, 30), card('COMMON')]] },
  { key: 'Apprentice', gold: [], pools: [[gold(30, 35), dust(30, 35), card('COMMON')]] },
  { key: 'Journeyman', gold: [], pools: [[gold(40, 50), dust(40, 50), card('COMMON'), card('RARE')]] },
  { key: 'Copper', gold: [[25, 35]], pools: [lowPool] },
  { key: 'Silver', gold: [[50, 60]], pools: [lowPool] },
  { key: 'Gold', gold: [[50, 60]], pools: [midPool] },
  { key: 'Platinum', gold: [[75, 85]], pools: [midPool] },
  { key: 'Diamond', gold: [[150, 160]], pools: [lowPool] },
  { key: 'Champion', gold: [[150, 160]], pools: [lowPool, bonusPool(35, 50)] },
  { key: 'Ruby', gold: [[150, 160]], pools: [lowPool, bonusPool(85, 125)] },
  { key: 'Frostborn', gold: [[170, 180]], pools: [highPool, bonusPool(85, 125)] },
  { key: 'Molten', gold: [[195, 205]], pools: [highPool, bonusPool(140, 180)] },
  {
    key: 'Lightforge', gold: [[215, 225], [25, 35]], pools: [
      [gold(70, 100, 33.12), { kind: 'pack', weight: 35.37 }, card('RARE', 31.19, true), card('EPIC', 0.32, true), card('LEGENDARY', 0.16, true)],
      bonusPool(140, 180),
    ],
  },
];

const between = (rng: Rng, min: number, max: number): number => min + randInt(rng, max - min + 1);

function rollEntry(rng: Rng, pool: Entry[]): Entry {
  let roll = nextRandom(rng) * pool.reduce((sum, e) => sum + (e.weight ?? 1), 0);
  return pool.find((e) => (roll -= e.weight ?? 1) < 0) ?? pool[pool.length - 1];
}

function toReward(rng: Rng, e: Entry): Reward {
  if (e.kind === 'pack') return { type: 'pack' };
  if (e.kind !== 'card') return { type: e.kind, amount: between(rng, e.min, e.max) };
  const cards = allCards().filter((c) => c.collectible && c.rarity !== 'FREE' && !ARENA_EXCLUDED.has(c.id) && draftRarity(c) === e.rarity);
  return { type: 'card', cardId: pick(rng, cards).id, golden: e.golden ?? false };
}

export function rollRewards(rng: Rng, wins: number): Reward[] {
  const tier = REWARD_TIERS[wins];
  return [
    { type: 'pack' },
    ...tier.gold.map(([min, max]): Reward => ({ type: 'gold', amount: between(rng, min, max) })),
    ...tier.pools.map((pool) => toReward(rng, rollEntry(rng, pool))),
  ];
}
