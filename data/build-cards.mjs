// Writes data/cards.json with only the Classic cards. Run the build script of every expansion again after it.
// Usage: node data/build-cards.mjs [latest cards.json]
import { load, writeCards } from './source.mjs';

const EXTRA_TOKENS = [
  'EX1_538t', 'EX1_534t', 'CS2_boar', 'EX1_025t', 'EX1_116t', 'NEW1_040t',
  'EX1_131t', 'EX1_383t', 'EX1_398t', 'EX1_409t', 'EX1_317t', 'EX1_014t',
  'EX1_573t', 'EX1_160t', 'CS2_013t', 'hexfrog', 'Mekka1', 'Mekka2', 'Mekka3',
  'Mekka4', 'Mekka4t', 'PRO_001a', 'PRO_001b', 'PRO_001at', 'EX1_323w',
  'EX1_323h', 'TU4e_002t', 'CS2_101t', 'CS2_tk1',
];

const FIELDS = [
  'id', 'name', 'cardClass', 'rarity', 'type', 'cost', 'attack', 'health', 'durability', 'text', 'mechanics',
  'overload', 'spellDamage', 'race', 'collectible', 'set',
];

const all = await load('latest', process.argv[2]);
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
  .map((c) => (c.id === 'VAN_EX1_563' ? { ...c, spellDamage: 5 } : c));
writeCards(slim);
console.log('total written:', slim.length, '| collectible:', slim.filter((c) => c.collectible).length);
