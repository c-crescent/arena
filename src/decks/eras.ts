import type { PoolId } from '../engine/types';

// A constructed deck belongs to an era, which says which cards it can hold and which cards random effects can make in its matches.
export type EraId = 'TGT' | 'OG';
export const ERAS: readonly { id: EraId; name: string; pool: PoolId }[] = [
  { id: 'TGT', name: 'The Grand Tournament', pool: 'TGT' },
  { id: 'OG', name: 'Whispers of the Old Gods', pool: 'STANDARD' },
];
export const eraPool = (era: EraId): PoolId => ERAS.find((e) => e.id === era)!.pool;
