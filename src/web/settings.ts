export const SPEEDS = { slow: 1.6, normal: 1, fast: 0.5 } as const;
export type Speed = keyof typeof SPEEDS;

export const TIPS = ['class', 'draft', 'record', 'match'] as const;
export type Tip = (typeof TIPS)[number];

export interface Settings { speed: Speed; seen: Tip[]; }

export function parseSettings(raw: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> | null = null;
  try { saved = JSON.parse(raw ?? 'null'); } catch { /* damaged settings: use the defaults */ }
  const { speed, seen } = saved ?? {};
  return {
    speed: typeof speed === 'string' && Object.hasOwn(SPEEDS, speed) ? speed as Speed : 'normal',
    seen: Array.isArray(seen) ? TIPS.filter((t) => seen.includes(t)) : [],
  };
}
