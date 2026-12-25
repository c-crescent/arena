export const SWITCHES = {
  moreReplies: 'check twice as many plans against the enemy reply',
} as const;

export type SwitchName = keyof typeof SWITCHES;
export type Switches = Partial<Record<SwitchName, boolean>>;

export function parseSwitches(spec: string): Switches {
  const on: Switches = {};
  for (const name of spec.split('+').filter((n) => n && n !== 'baseline')) {
    if (!Object.hasOwn(SWITCHES, name)) throw new Error(`unknown switch: ${name} (known: ${Object.keys(SWITCHES).join(', ')})`);
    on[name as SwitchName] = true;
  }
  return on;
}
