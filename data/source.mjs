// What the build scripts share: card data from HearthstoneJSON, and one expansion's cards as they were at launch.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const CARDS = new URL('./cards.json', import.meta.url);
const CACHE = new URL('./.cache/', import.meta.url);

export const readCards = () => JSON.parse(readFileSync(CARDS, 'utf8'));
export const writeCards = (cards) => writeFileSync(CARDS, JSON.stringify(cards.sort((a, b) => a.id.localeCompare(b.id))));

// One build's cards, or the latest: from the file given on the command line, the cache, or the network.
export async function load(build, file) {
  if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const cache = new URL(`cards-${build === 'latest' ? 'full' : build}.json`, CACHE);
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, 'utf8'));
  const url = `https://api.hearthstonejson.com/v1/${build}/enUS/cards.json`;
  console.log('downloading', url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  const text = await res.text();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(cache, text);
  return JSON.parse(text);
}

const SHAPE = ['id', 'cardClass', 'rarity', 'type', 'mechanics', 'collectible', 'overload', 'spellDamage'];
const LAUNCH = ['name', 'cost', 'attack', 'health', 'durability', 'text', 'race'];

// Puts an expansion's cards into cards.json, replacing any earlier copy of them. Their shape comes from the latest data;
// name, cost, stats, race and wording come from `build`. `later` are mechanics to leave out, `adjust` corrects a card
// and `others` the cards of other sets.
export async function addSet({ set, build, tokens, later = [], adjust = () => {}, others = () => {} }) {
  const byId = async (...from) => new Map((await load(...from)).map((c) => [c.id, c]));
  const latest = await byId('latest', process.argv[2]);
  const launch = await byId(build, process.argv[3]);
  const ids = [...latest.values()].filter((c) => c.set === set && c.collectible).map((c) => c.id).concat(tokens);
  const added = ids.map((id) => {
    const then = launch.get(id);
    // The latest data renamed several upgraded hero powers, so those keep their launch shape.
    const now = latest.get(id) ?? (then && { ...then, cardClass: then.playerClass?.toUpperCase() });
    if (!now || !then) throw new Error(`missing ${id}`);
    const c = Object.fromEntries(SHAPE.filter((f) => now[f] !== undefined).map((f) => [f, now[f]]));
    for (const f of LAUNCH) if (then[f] !== undefined) c[f] = then[f];
    c.mechanics = (c.mechanics ?? []).filter((m) => m !== 'TRIGGER_VISUAL' && !later.includes(m));
    adjust(c);
    if (!c.mechanics.length) delete c.mechanics;
    c.set = set;
    return c;
  });
  const kept = readCards().filter((c) => c.set !== set && !ids.includes(c.id));
  others(kept, launch);
  writeCards([...kept, ...added]);
  const collectible = added.filter((c) => c.collectible).length;
  console.log(`${set} cards:`, collectible, '| tokens:', added.length - collectible, '| total:', kept.length + added.length);
}

// The latest data marks some minions with a Spell Damage they do not have, or another figure than they had.
export function spellDamageAsPrinted(c) {
  const printed = /Spell Damage(?:<\/b>)? \+(\d+)/.exec(c.text ?? '');
  delete c.spellDamage;
  c.mechanics = c.mechanics.filter((m) => m !== 'SPELLPOWER' || printed);
  if (printed) c.spellDamage = Number(printed[1]);
}
