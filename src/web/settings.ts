import { POOLS, upgradePool } from '../draft/cardPool';
import { ERAS, isEra, type EraId } from '../decks/eras';
import type { PoolId } from '../engine/types';

// How long animations take, for the player's own and the opponent's alike.
export const SPEEDS = { normal: 1.6, fast: 1, 'very fast': 0.5 } as const;
export type Speed = keyof typeof SPEEDS;

// Browser tests set this hidden number to run animations faster. Players never see or change it.
const TEST_PACE = ((n) => (n > 0 && n < 1 ? n : 1))(Number(globalThis.localStorage?.getItem('classic-arena:test-pace')));

// How long animations take at a speed: 1 is the default, lower is quicker.
export const paceOf = (speed: Speed): number => SPEEDS[speed] * TEST_PACE;

export const VOLUMES: readonly number[] = [0, 25, 50, 75, 100];

const TIPS = ['class', 'draft', 'record', 'match', 'constructed'] as const;
export type Tip = (typeof TIPS)[number];

// `scale` marks settings saved since both speeds share these names. Older ones are translated to the same pace.
// `pool` is the card pool chosen last, which the pool screen offers first next time, `era` the era of Constructed chosen last,
// `duels` the deck played last in each era and the one chosen last for the opponent, `tracker` whether the deck tracker is open,
// and `life` what both heroes start the next match with: 40 is an experiment.
export interface Settings { scale: 2; speed: Speed; mySpeed: Speed; volume: number; seen: Tip[]; tracker: boolean; life: 30 | 40; pool?: PoolId; era: EraId; duels: Partial<Record<EraId, Picks>>; }
export interface Picks { deck?: string; opponent?: string; }
const POOL_IDS: readonly PoolId[] = POOLS.filter((p) => p.ready).map((p) => p.id);
const OLD_SPEED: Record<string, Speed> = { slow: 'normal', normal: 'fast', fast: 'very fast' };
const OLD_MINE: Record<string, Speed> = { slow: 'normal', fast: 'very fast', 'very fast': 'very fast' };

const picksOf = (x: unknown): Picks => {
  const { deck, opponent } = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
  return { ...(typeof deck === 'string' && { deck }), ...(typeof opponent === 'string' && { opponent }) };
};

export function parseSettings(raw: string | null): Settings {
  let saved: Partial<Record<keyof Settings | keyof Picks, unknown>> | null = null;
  try { saved = JSON.parse(raw ?? 'null'); } catch { /* damaged settings: use the defaults */ }
  const { scale, speed, mySpeed, volume, seen } = saved ?? {};
  const pool = typeof saved?.pool === 'string' ? upgradePool(saved.pool) : undefined;
  const read = (value: unknown, old: Record<string, Speed>, otherwise: Speed): Speed => {
    if (typeof value !== 'string') return otherwise;
    if (scale !== 2) return Object.hasOwn(old, value) ? old[value] : otherwise;
    return Object.hasOwn(SPEEDS, value) ? value as Speed : otherwise;
  };
  return {
    scale: 2,
    speed: read(speed, OLD_SPEED, 'fast'),
    mySpeed: read(mySpeed, OLD_MINE, 'normal'),
    volume: typeof volume === 'number' && VOLUMES.includes(volume) ? volume : 75,
    seen: Array.isArray(seen) ? TIPS.filter((t) => seen.includes(t)) : [],
    tracker: saved?.tracker === true,
    era: isEra(saved?.era) ? saved.era : 'TGT',
    // Settings from before the eras hold the two choices themselves.
    duels: Object.fromEntries(ERAS.map(({ id }) => [id, picksOf(((saved?.duels ?? { TGT: saved }) as Record<string, unknown>)[id])])),
    life: saved?.life === 40 ? 40 : 30,
    ...(POOL_IDS.includes(pool as PoolId) && { pool: pool as PoolId }),
  };
}
