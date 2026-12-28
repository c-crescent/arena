// Adds The Grand Tournament's cards (August 2015) to data/cards.json, replacing any earlier copy of them. Card shape
// (class, rarity, mechanics, ids) comes from the latest data; name, cost, stats, race and wording come from build 9786,
// the oldest served that has them.
// Usage: node data/build-tgt.mjs [latest cards.json] [build 9786 cards.json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, 'data', 'cards.json');
const SOURCES = [
  ['https://api.hearthstonejson.com/v1/latest/enUS/cards.json', join(root, 'data', '.cache', 'cards-full.json')],
  ['https://api.hearthstonejson.com/v1/9786/enUS/cards.json', join(root, 'data', '.cache', 'cards-9786.json')],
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

// The Boar, Ambush, both Nerubian, Sapling, both Druid of the Saber forms, Lightning Jolt, the War Kodo, and Justicar
// Trueheart's hero powers with the dagger and totems they make.
const TOKENS = ['AT_005t', 'AT_035t', 'AT_036t', 'AT_037t', 'AT_042t', 'AT_042t2', 'AT_050t', 'AT_099t',
  ...['DRUID', 'HUNTER', 'MAGE', 'PALADIN', 'PRIEST', 'ROGUE', 'SHAMAN', 'WARLOCK', 'WARRIOR'].map((c) => `AT_132_${c}`),
  'AT_132_ROGUEt', 'AT_132_SHAMANa', 'AT_132_SHAMANb', 'AT_132_SHAMANc', 'AT_132_SHAMANd'];
const ids = [...latest.values()].filter((c) => c.set === 'TGT' && c.collectible).map((c) => c.id).concat(TOKENS);

const SHAPE = ['id', 'dbfId', 'cardClass', 'rarity', 'type', 'mechanics', 'collectible', 'elite', 'overload', 'spellDamage'];
const LAUNCH = ['name', 'cost', 'attack', 'health', 'durability', 'text', 'race'];
// Later keywords, and markers the engine has no use for.
const LATER = ['TRIGGER_VISUAL', 'InvisibleDeathrattle', 'OVERHEAL', 'RECEIVES_DOUBLE_SPELLDAMAGE_BONUS', 'HEROPOWER_DAMAGE', 'FORGETFUL'];

const tgt = ids.map((id) => {
  const then = launch.get(id);
  // The latest data renamed several upgraded hero powers, so those keep their launch shape.
  const now = latest.get(id) ?? (then && { ...then, cardClass: then.playerClass?.toUpperCase() });
  if (!now || !then) throw new Error(`missing ${id}`);
  const c = Object.fromEntries(SHAPE.filter((f) => now[f] !== undefined).map((f) => [f, now[f]]));
  for (const f of LAUNCH) if (then[f] !== undefined) c[f] = then[f];
  c.mechanics = (c.mechanics ?? []).filter((m) => !LATER.includes(m));
  if (id === 'AT_088') c.mechanics.push('MISFIRE'); // Mogor's Champion, as the Ogre Brute
  const locked = /Overload: \((\d+)\)/.exec(then.text ?? ''); // the latest data holds later figures
  if (locked) c.overload = Number(locked[1]);
  if (!c.mechanics.length) delete c.mechanics;
  if (id === 'AT_132_SHAMANd') c.spellDamage = 1; // the upgraded Wrath of Air
  c.set = 'TGT';
  return c;
});

const kept = JSON.parse(readFileSync(outPath, 'utf8')).filter((c) => c.set !== 'TGT' && !ids.includes(c.id));
const all = [...kept, ...tgt].sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(outPath, JSON.stringify(all));

const collectible = tgt.filter((c) => c.collectible);
console.log('tgt cards:', collectible.length, '| tokens:', tgt.length - collectible.length, '| total:', all.length);
