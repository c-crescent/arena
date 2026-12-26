export const SPEEDS = { slow: 1.6, normal: 1, fast: 0.5 } as const;
export type Speed = keyof typeof SPEEDS;

// The player's own animations.
export const MY_SPEEDS = { slow: 1.6, fast: 0.5, 'very fast': 0.25 } as const;
export type MySpeed = keyof typeof MY_SPEEDS;

export const TIPS = ['class', 'draft', 'record', 'match'] as const;
export type Tip = (typeof TIPS)[number];

export interface Settings { speed: Speed; mySpeed: MySpeed; seen: Tip[]; }

export function parseSettings(raw: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> | null = null;
  try { saved = JSON.parse(raw ?? 'null'); } catch { /* damaged settings: use the defaults */ }
  const { speed, mySpeed, seen } = saved ?? {};
  return {
    speed: typeof speed === 'string' && Object.hasOwn(SPEEDS, speed) ? speed as Speed : 'normal',
    mySpeed: typeof mySpeed === 'string' && Object.hasOwn(MY_SPEEDS, mySpeed) ? mySpeed as MySpeed : 'slow',
    seen: Array.isArray(seen) ? TIPS.filter((t) => seen.includes(t)) : [],
  };
}
