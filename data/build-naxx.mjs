// Adds the Curse of Naxxramas cards (July 2014) to data/cards.json, replacing any earlier copy of them.
// Card shape (class, mechanics, ids) comes from the latest data; cost, stats, race and wording come from build 6024
// (September 2014), the oldest one HearthstoneJSON serves, which still has the launch versions of Sludge Belcher
// (3/5) and Reincarnate (2 mana, any minion). Undead was not a tribe yet.
// Usage: node data/build-naxx.mjs [latest cards.json] [build 6024 cards.json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, 'data', 'cards.json');
const SOURCES = [
  ['https://api.hearthstonejson.com/v1/latest/enUS/cards.json', join(root, 'data', '.cache', 'cards-full.json')],
  ['https://api.hearthstonejson.com/v1/6024/enUS/cards.json', join(root, 'data', '.cache', 'cards-6024.json')],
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

const TOKENS = ['FP1_002t', 'FP1_007t', 'FP1_012t', 'FP1_014t', 'FP1_019t'];
const ids = [...latest.values()].filter((c) => c.set === 'NAXX' && c.collectible).map((c) => c.id).concat(TOKENS);

const SHAPE = ['id', 'dbfId', 'name', 'cardClass', 'rarity', 'type', 'mechanics', 'collectible', 'elite'];
const LAUNCH = ['cost', 'attack', 'health', 'durability', 'text', 'race'];

const naxx = ids.map((id) => {
  const now = latest.get(id);
  const then = launch.get(id);
  if (!now || !then) throw new Error(`missing ${id}`);
  const c = Object.fromEntries(SHAPE.filter((f) => now[f] !== undefined).map((f) => [f, now[f]]));
  for (const f of LAUNCH) if (then[f] !== undefined) c[f] = then[f];
  c.mechanics = (c.mechanics ?? []).filter((m) => m !== 'TRIGGER_VISUAL');
  if (!c.mechanics.length) delete c.mechanics;
  c.set = 'NAXX';
  return c;
});

const kept = JSON.parse(readFileSync(outPath, 'utf8')).filter((c) => c.set !== 'NAXX' && !ids.includes(c.id));
const all = [...kept, ...naxx].sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(outPath, JSON.stringify(all));

const collectible = naxx.filter((c) => c.collectible);
console.log('naxx cards:', collectible.length, '| tokens:', naxx.length - collectible.length, '| total:', all.length);
for (const c of naxx) console.log(c.id, c.name, c.cost, c.attack ?? '', c.health ?? c.durability ?? '', JSON.stringify(c.text ?? ''));
