// Writes data/voices.json: for every minion, the names of the wiki.gg files heard when it is played, attacks and dies.
// Only names are stored; the game links to the recordings. They are read off each card's wiki page, since the files are
// named in several ways. Usage: node data/build-voices.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const API = 'https://hearthstone.wiki.gg/api.php';
const KINDS = [/(enter)?play(?!cardstinger)/i, /attack/i, /death/i];
// Music, background layers, hero lines and reprints.
const OTHER_MATTER = /underlay|stinger|hero|boss|error|core /i;

const minions = JSON.parse(readFileSync(new URL('./cards.json', import.meta.url), 'utf8')).filter((c) => c.type === 'MINION');

async function query(params) {
  const res = await fetch(`${API}?${new URLSearchParams({ action: 'query', format: 'json', ...params })}`, { headers: { 'User-Agent': 'classic-arena-build' } });
  if (!res.ok) throw new Error(`wiki query failed: ${res.status}`);
  return res.json();
}

// The audio files on each page, by the name asked for.
async function audioFiles(titles) {
  const found = new Map(titles.map((t) => [t, []]));
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20);
    let more = {};
    do {
      const data = await query({ titles: batch.join('|'), prop: 'images', imlimit: 'max', redirects: '1', ...more });
      const asked = new Map(batch.map((t) => [t, t]));
      for (const step of [data.query.normalized, data.query.redirects]) {
        for (const { from, to } of step ?? []) if (asked.has(from)) asked.set(to, asked.get(from));
      }
      for (const page of Object.values(data.query.pages)) {
        const files = (page.images ?? []).map((f) => f.title.replace(/^File:/, '')).filter((f) => /\.(wav|ogg|mp3)$/i.test(f));
        found.get(asked.get(page.title))?.push(...files);
      }
      more = data.continue;
    } while (more);
  }
  return found;
}

const pages = await audioFiles([...new Set(minions.map((c) => c.name))]);
const voices = {};
const missing = [];
for (const { id, name } of minions) {
  const base = id.replace(/^VAN_/, '');
  // The card's own id, and not a later reprint of it such as CORE_EX1_116.
  const own = new RegExp(`(^|^(VO|SFX|Pegasus|WoW|Felstalker|HarrisonJ) )${base.replace(/_/g, ' ')}(?![0-9a-z])`, 'i');
  const listed = [...(pages.get(name) ?? [])].sort();
  const files = listed.filter((f) => own.test(f));
  // Some are named after the card or a sibling instead: then whatever else its page lists for that moment.
  const others = listed.filter((f) => !OTHER_MATTER.test(f));
  const picked = KINDS.map((kind) => files.find((f) => kind.test(f.replace(own, ''))) ?? others.find((f) => kind.test(f)) ?? '');
  if (picked.some(Boolean)) voices[id] = picked.map((f) => f.replace(/ /g, '_'));
  if (!picked.every(Boolean)) missing.push(`${id} ${name} [${(pages.get(name) ?? []).join(', ')}]`);
}
writeFileSync(new URL('./voices.json', import.meta.url), `{\n${Object.entries(voices).map(([id, f]) => `${JSON.stringify(id)}:${JSON.stringify(f)}`).join(',\n')}\n}\n`);
console.log('minions:', minions.length, '| with sounds:', Object.keys(voices).length, '| incomplete:', missing.length);
for (const line of missing) console.log(line);
