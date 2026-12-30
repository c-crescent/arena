// Writes data/schools.json: the official spell school of each classic spell. Classic cards carry none, so it comes
// from the modern version of the same card. Usage: node data/build-schools.mjs [path to a full HearthstoneJSON cards.json]
import { writeFileSync } from 'node:fs';
import { load, readCards } from './source.mjs';

const all = await load('latest', process.argv[2]);
const schools = {};
for (const { id, name, type } of readCards()) {
  if (type !== 'SPELL' || !id.startsWith('VAN_')) continue;
  const base = id.slice(4);
  const modern = [all.find((c) => c.id === base), all.find((c) => c.id === `CORE_${base}`), ...all.filter((c) => c.name === name && c.type === 'SPELL')];
  const school = modern.find((c) => c?.spellSchool)?.spellSchool;
  if (school) (schools[school] ??= []).push(id);
}
writeFileSync(new URL('./schools.json', import.meta.url), `${JSON.stringify(schools, null, 1)}\n`);
console.log(Object.entries(schools).map(([school, ids]) => `${school} ${ids.length}`).join(', '));
