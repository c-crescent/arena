// Experiments under test, by name with a short description. Empty between tuning cycles.
export const SWITCHES: Readonly<Record<string, string>> = {
  'known-cards': 'Constructed: imagines the enemy hand from the cards its open list has left',
  'known-threats': 'Constructed: fears only the area damage and burst the open list has left',
  'might-two': 'Totemic Might waits for two Totems',
};

export type Switches = Partial<Record<string, boolean>>;

export function parseSwitches(spec: string): Switches {
  const on: Switches = {};
  for (const name of spec.split('+').filter((n) => n && n !== 'baseline')) {
    if (!Object.hasOwn(SWITCHES, name)) throw new Error(`unknown switch: ${name} (known: ${Object.keys(SWITCHES).join(', ') || 'none'})`);
    on[name] = true;
  }
  return on;
}
