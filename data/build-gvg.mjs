// Adds the Goblins vs Gnomes cards (December 2014) to data/cards.json, replacing any earlier copy of them, and marks the
// Classic cards that became Mechs with it. Card shape (class, rarity, mechanics, ids) comes from the latest data; name,
// cost, stats, race and wording come from build 7234, the launch build.
// Usage: node data/build-gvg.mjs [latest cards.json] [build 7234 cards.json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, 'data', 'cards.json');
const SOURCES = [
  ['https://api.hearthstonejson.com/v1/latest/enUS/cards.json', join(root, 'data', '.cache', 'cards-full.json')],
  ['https://api.hearthstonejson.com/v1/7234/enUS/cards.json', join(root, 'data', '.cache', 'cards-7234.json')],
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

const TOKENS = [
  'GVG_028t', 'GVG_045t', 'GVG_056t', 'GVG_080t', 'GVG_092t', 'GVG_110t', 'GVG_111t',
  'PART_001', 'PART_002', 'PART_003', 'PART_004', 'PART_005', 'PART_006', 'PART_007',
];
const ids = [...latest.values()].filter((c) => c.set === 'GVG' && c.collectible).map((c) => c.id).concat(TOKENS);

const SHAPE = ['id', 'dbfId', 'cardClass', 'rarity', 'type', 'mechanics', 'collectible', 'elite', 'overload', 'spellDamage'];
const LAUNCH = ['name', 'cost', 'attack', 'health', 'durability', 'text', 'race'];

// Later patches reworded or reworked these; the engine needs the launch behaviour.
const LATER = ['TRIGGER_VISUAL', 'RUSH', 'LIFESTEAL', 'FORGETFUL'];
const DROP = { GVG_056: ['DEATHRATTLE'], GVG_123: ['BATTLECRY'] };
const ADD = {
  GVG_046: ['BATTLECRY'], GVG_054: ['MISFIRE'], GVG_065: ['MISFIRE'], GVG_066: ['MISFIRE'], GVG_088: ['MISFIRE'],
  GVG_111t: ['MEGA_WINDFURY'],
};

const gvg = ids.map((id) => {
  const now = latest.get(id);
  const then = launch.get(id);
  if (!now || !then) throw new Error(`missing ${id}`);
  const c = Object.fromEntries(SHAPE.filter((f) => now[f] !== undefined).map((f) => [f, now[f]]));
  for (const f of LAUNCH) if (then[f] !== undefined) c[f] = then[f];
  c.mechanics = (c.mechanics ?? []).filter((m) => !LATER.includes(m) && !DROP[id]?.includes(m)).concat(ADD[id] ?? []);
  if (!c.mechanics.length) delete c.mechanics;
  c.set = 'GVG';
  return c;
});

// Classic cards that are Mechs in the launch build. Nothing in the Classic or Naxxramas pools reads it.
const MECHS = ['VAN_EX1_556', 'VAN_skele21', 'VAN_EX1_025t', 'VAN_EX1_102', 'VAN_EX1_006', 'VAN_Mekka1', 'VAN_Mekka2', 'VAN_Mekka3', 'VAN_Mekka4'];
const bare = (id) => id.replace(/^VAN_/, '');

const kept = JSON.parse(readFileSync(outPath, 'utf8')).filter((c) => c.set !== 'GVG' && !ids.includes(c.id));
let mechs = 0;
for (const c of kept) {
  if (MECHS.some((m) => m === c.id || bare(m) === c.id) && launch.get(bare(c.id))?.race === 'MECHANICAL') { c.race = 'MECHANICAL'; mechs++; }
}
const all = [...kept, ...gvg].sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(outPath, JSON.stringify(all));

const collectible = gvg.filter((c) => c.collectible);
console.log('gvg cards:', collectible.length, '| tokens:', gvg.length - collectible.length, '| classic mechs:', mechs, '| total:', all.length);
