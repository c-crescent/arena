// Writes data/schools.json: the official spell school of each classic spell. Classic cards carry none, so it comes
// from the modern version of the same card. Usage: node data/build-schools.mjs [path to a full HearthstoneJSON cards.json]
import { readFileSync, writeFileSync } from 'node:fs';

const API = 'https://api.hearthstonejson.com/v1/latest/enUS/cards.json';
const all = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : await (await fetch(API)).json();
const cards = JSON.parse(readFileSync(new URL('./cards.json', import.meta.url), 'utf8'));
const schools = {};
for (const { id, name, type } of cards) {
  if (type !== 'SPELL' || !id.startsWith('VAN_')) continue;
  const base = id.slice(4);
  const modern = [all.find((c) => c.id === base), all.find((c) => c.id === `CORE_${base}`), ...all.filter((c) => c.name === name && c.type === 'SPELL')];
  const school = modern.find((c) => c?.spellSchool)?.spellSchool;
  if (school) (schools[school] ??= []).push(id);
}
writeFileSync(new URL('./schools.json', import.meta.url), `${JSON.stringify(schools, null, 1)}\n`);
console.log(Object.entries(schools).map(([school, ids]) => `${school} ${ids.length}`).join(', '));
