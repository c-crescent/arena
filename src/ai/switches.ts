// Experiments under test, by name with a short description. Empty between tuning cycles.
export const SWITCHES: Readonly<Record<string, string>> = {
  lists: 'the roles of The Grand Tournament cards that were missing',
  power: 'an upgraded Hero Power is worth something',
  inspire: 'use a Hero Power that draws after playing an Inspire minion',
  hold: 'keep an Inspire minion for the turn it can be played with the Hero Power',
};

export type Switches = Partial<Record<string, boolean>>;

// The switches of the policy that is choosing now.
export const active: { sw: Switches } = { sw: {} };

export function parseSwitches(spec: string): Switches {
  const on: Switches = {};
  for (const name of spec.split('+').filter((n) => n && n !== 'baseline')) {
    if (!Object.hasOwn(SWITCHES, name)) throw new Error(`unknown switch: ${name} (known: ${Object.keys(SWITCHES).join(', ') || 'none'})`);
    on[name] = true;
  }
  return on;
}
