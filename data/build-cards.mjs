import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, 'data', 'cards.json');
const cachePath = join(root, 'data', '.cache', 'cards-full.json');
const API = 'https://api.hearthstonejson.com/v1/latest/enUS/cards.json';

const EXTRA_TOKENS = [
  'EX1_538t', 'EX1_534t', 'CS2_boar', 'EX1_025t', 'EX1_116t', 'NEW1_040t',
  'EX1_131t', 'EX1_383t', 'EX1_398t', 'EX1_409t', 'EX1_317t', 'EX1_014t',
  'EX1_573t', 'EX1_160t', 'CS2_013t', 'hexfrog', 'Mekka1', 'Mekka2', 'Mekka3',
  'Mekka4', 'Mekka4t', 'PRO_001a', 'PRO_001b', 'PRO_001at', 'EX1_323w',
  'EX1_323h', 'TU4e_002t', 'CS2_101t', 'CS2_tk1',
];

const FIELDS = [
  'id', 'dbfId', 'name', 'cardClass', 'rarity', 'type', 'cost', 'attack',
  'health', 'durability', 'armor', 'text', 'mechanics', 'referencedTags',
  'playRequirements', 'overload', 'spellDamage', 'race', 'collectible',
  'elite', 'set',
];

async function loadSource() {
  const arg = process.argv[2];
  if (arg && existsSync(arg)) return JSON.parse(readFileSync(arg, 'utf8'));
  if (existsSync(cachePath)) return JSON.parse(readFileSync(cachePath, 'utf8'));
  console.log('downloading', API);
  const res = await fetch(API);
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  const text = await res.text();
  mkdirSync(dirname(cachePath), { recursive: true });
  writeFileSync(cachePath, text);
  return JSON.parse(text);
}

const all = await loadSource();
const byId = new Map(all.map((c) => [c.id, c]));

const USEFUL_TYPES = new Set(['MINION', 'SPELL', 'WEAPON', 'HERO_POWER', 'HERO']);
const NOISE = /_Puzzle|_puzzle|^Story_|^VAN_DFX_|^VAN_GBL_/;
const picked = new Map();
for (const c of all) {
  if (c.set === 'VANILLA' && USEFUL_TYPES.has(c.type) && !NOISE.test(c.id)) picked.set(c.id, c);
}
for (const id of EXTRA_TOKENS) {
  const c = byId.get(id);
  if (c && USEFUL_TYPES.has(c.type) && !picked.has(id)) picked.set(id, c);
}
const coin = {
  id: 'VAN_GAME_002',
  name: 'The Coin',
  cardClass: 'NEUTRAL',
  type: 'SPELL',
  cost: 0,
  text: 'Gain 1 Mana Crystal this turn only.',
  collectible: false,
  set: 'VANILLA',
};
picked.set(coin.id, coin);

const slim = [...picked.values()]
  .map((c) => Object.fromEntries(FIELDS.filter((f) => c[f] !== undefined).map((f) => [f, c[f]])))
  // The source lists Malygos as Spell Damage +1.
  .map((c) => (c.id === 'VAN_EX1_563' ? { ...c, spellDamage: 5 } : c))
  .sort((a, b) => a.id.localeCompare(b.id));

writeFileSync(outPath, JSON.stringify(slim));

const collectible = slim.filter((c) => c.collectible);
const byType = {};
for (const c of collectible) byType[c.type] = (byType[c.type] ?? 0) + 1;
console.log('total written:', slim.length, '| collectible:', collectible.length, byType);
console.log('hero powers:', slim.filter((c) => c.type === 'HERO_POWER').map((c) => c.id).join(', '));
console.log('coin:', coin?.id, coin?.set);
console.log('tokens:', slim.filter((c) => !c.collectible && c.type !== 'HERO_POWER').map((c) => `${c.id}:${c.name}`).join(', '));
for (const id of ['VAN_EX1_538', 'VAN_EX1_571', 'VAN_CS2_013', 'VAN_EX1_169', 'VAN_NEW1_007']) {
  const c = byId.get(id);
  console.log('---', id, c?.name, c?.cost, JSON.stringify(c?.text));
}
