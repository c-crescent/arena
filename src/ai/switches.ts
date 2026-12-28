// Experiments under test, by name with a short description. Empty between tuning cycles.
export const SWITCHES: Readonly<Record<string, string>> = {};

export type Switches = Partial<Record<string, boolean>>;

export function parseSwitches(spec: string): Switches {
  const on: Switches = {};
  for (const name of spec.split('+').filter((n) => n && n !== 'baseline')) {
    if (!Object.hasOwn(SWITCHES, name)) throw new Error(`unknown switch: ${name} (known: ${Object.keys(SWITCHES).join(', ') || 'none'})`);
    on[name] = true;
  }
  return on;
}
