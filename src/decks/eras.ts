import type { PoolId } from '../engine/types';

// A constructed deck belongs to an era, which says which cards it can hold and which cards random effects can make in its matches.
export type EraId = 'TGT' | 'OG';
export const ERAS: readonly { id: EraId; name: string; pool: PoolId; about: string }[] = [
  { id: 'TGT', name: 'The Grand Tournament', pool: 'TGT', about: 'every card up to The Grand Tournament' },
  { id: 'OG', name: 'Whispers of the Old Gods', pool: 'STANDARD', about: 'the Standard cards of 2016: Classic, Blackrock Mountain, The Grand Tournament, The League of Explorers and Whispers of the Old Gods' },
];
export const eraInfo = (id: EraId) => ERAS.find((e) => e.id === id)!;
export const eraPool = (id: EraId): PoolId => eraInfo(id).pool;
export const isEra = (id: unknown): id is EraId => ERAS.some((e) => e.id === id);
