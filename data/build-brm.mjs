// Adds the Blackrock Mountain cards (April 2015) to data/cards.json, replacing any earlier copy of them. Card shape
// (class, rarity, mechanics, ids) comes from the latest data; name, cost, stats, race and wording come from build 8311,
// the oldest served that has them.
// Usage: node data/build-brm.mjs [latest cards.json] [build 8311 cards.json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, 'data', 'cards.json');
const SOURCES = [
  ['https://api.hearthstonejson.com/v1/latest/enUS/cards.json', join(root, 'data', '.cache', 'cards-full.json')],
  ['https://api.hearthstonejson.com/v1/8311/enUS/cards.json', join(root, 'data', '.cache', 'cards-8311.json')],
];

async function load(i) {
  const arg = process.argv[2 + i];
  if (arg && existsSync(arg)) return JSON.parse(readFileSync(arg, 'utf8'));
  const [url, cache] = SOURCES[i];
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  console.log('downloading', url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  const text = await res.text();
  mkdirSync(dirname(cache), { recursive: true });
  writeFileSync(cache, text);
  return JSON.parse(text);
}

const latest = new Map((await load(0)).map((c) => [c.id, c]));
const launch = new Map((await load(1)).map((c) => [c.id, c]));

// Imp, the two forms of Druid of the Flame, Black Whelp, Ragnaros's hero power and Nefarian's Tail Swipe.
const TOKENS = ['BRM_006t', 'BRM_010t', 'BRM_010t2', 'BRM_022t', 'BRM_027p', 'BRM_030t'];
const ids = [...latest.values()].filter((c) => c.set === 'BRM' && c.collectible).map((c) => c.id).concat(TOKENS);

const SHAPE = ['id', 'dbfId', 'cardClass', 'rarity', 'type', 'mechanics', 'collectible', 'elite', 'overload'];
const LAUNCH = ['name', 'cost', 'attack', 'health', 'text', 'race'];
const LATER = ['TRIGGER_VISUAL'];

const brm = ids.map((id) => {
  const now = latest.get(id);
  const then = launch.get(id);
  if (!now || !then) throw new Error(`missing ${id}`);
  const c = Object.fromEntries(SHAPE.filter((f) => now[f] !== undefined).map((f) => [f, now[f]]));
  for (const f of LAUNCH) if (then[f] !== undefined) c[f] = then[f];
  c.mechanics = (c.mechanics ?? []).filter((m) => !LATER.includes(m));
  if (!c.mechanics.length) delete c.mechanics;
  c.set = 'BRM';
  return c;
});

const kept = JSON.parse(readFileSync(outPath, 'utf8')).filter((c) => c.set !== 'BRM' && !ids.includes(c.id));
const all = [...kept, ...brm].sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(outPath, JSON.stringify(all));

const collectible = brm.filter((c) => c.collectible);
console.log('brm cards:', collectible.length, '| tokens:', brm.length - collectible.length, '| total:', all.length);
