// Writes data/voices.json: for every minion, the names of the wiki.gg files heard when it is played, attacks and dies,
// and for a legendary a fourth, its entrance music.
// Only names are stored; the game links to the recordings. They are read off each card's wiki page, since the files are
// named in several ways. Usage: node data/build-voices.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const API = 'https://hearthstone.wiki.gg/api.php';
const KINDS = [/(enter)?play(?!cardstinger)/i, /attack/i, /death/i];
// Music, background layers, hero lines and reprints.
const OTHER_MATTER = /underlay|stinger|hero|boss|error|core /i;

// Tokens whose recordings are filed under another card, and Classic Illidan, whose lines are on a page of their own.
const treant = ['EX1_158tTreant_EnterPlay1.wav', 'EX1_158tTreant_Attack2.wav', 'EX1_158tTreant_Death2.wav'];
const BORROWED = {
  EX1_573t: treant, FP1_019t: treant, VAN_EX1_tk9: treant, VAN_EX1_tk9b: treant,
  EX1_116t: ['Ds1_whelptoken_Whelp_EnterPlay1.wav', 'Ds1_whelptoken_Whelp_Attack1.wav', 'Ds1_whelptoken_Whelp_Death2.wav'],
  PRO_001at: ['EX1_506_Murloc_Scout_EnterPlay1.wav', 'EX1_506_Murloc_Scout_Attack2.wav', 'EX1_506_Murloc_Scout_Death2.wav'],
  VAN_skele11: ['', 'NAX4_03_Skeleton_Attack.wav', 'NAX4_03_Skeleton_Death.wav'],
  // Blackrock Mountain's legendaries borrow lines from their boss fights, and its Imp the Goblins vs Gnomes Imp.
  BRM_006t: ['SFX_GVG_045t_Imp_EnterPlay.wav', 'SFX_GVG_045t_Imp_Attack.wav', 'SFX_GVG_045t_Imp_Death.wav'],
  AT_036t: ['VO_FP1_007t_EnterPlay_01.wav', 'VO_FP1_007t_Attack_02.wav', 'VO_FP1_007t_Death_03.wav'],
  BRM_027: ['VO_BRMA06_1_START_01.wav', 'VO_BRMA06_1_TURN1_02_ALT.wav', 'BRM_027_MajordomoExecutus_Death_1.wav'],
  BRM_028: ['VO_BRMA03_1_CARD_04.wav', 'VO_BRMA03_1_HERO_POWER_06.wav', 'VO_BRM_028_Death_08.wav'],
  BRM_029: ['VO_BRMA09_1_START_01.wav', 'VO_BRMA09_1_RESPONSE_04.wav', 'VO_BRM_029_Death_10.wav'],
  BRM_030: ['VO_BRMA13_1_HP_GENERIC_18.wav', 'VO_BRM_030_Attack_20.wav', 'VO_BRM_030_Death_21.wav'],
  LOE_119: ['LOEA16_27_SteelSentinel_Start.wav', 'LOEA14_1_SteelSentinel_Attack.wav', 'LOEA14_1_SteelSentinel_Death.wav'],
  VAN_EX1_614: ['VO_TUTORIAL_05_ILLIDAN_01_02.wav', 'VO_TUTORIAL_05_ILLIDAN_04_05.wav', 'VO_EX1_614_Death_01.wav', 'Pegasus_Stinger_Demon_HumanVillain.wav'],
  // Old Gods tokens whose name is a list of pages, and C'Thun, whose page also has the words he says in play.
  OG_156a: ['Slime_OG_156a_Play.wav', 'Slime_OG_156a_Attack.wav', 'Slime_OG_156a_Death.wav'],
  OG_202c: ['Slime_OG_202c_Play.wav', 'Slime_OG_202c_Attack.wav', 'Slime_OG_202c_Death.wav'],
  OG_249a: ['Slime_OG_249a_Play.wav', 'Slime_OG_249a_Attack.wav', 'Slime_OG_249a_Death.wav'],
  OG_314b: ['Slime_OG_314b_Play.wav', 'Slime_OG_314b_Attack.wav', 'Slime_OG_314b_Death.wav'],
  OG_195c: ['OG_195c_EvilWisp_Play.wav', 'OG_195c_EvilWisp_Attack.wav', 'OG_195c_EvilWisp_Death.wav'],
  OG_216a: ['Spider_OG_216a_Play.wav', 'Spider_OG_216a_Attack.wav', 'Spider_OG_216a_Death.wav'],
  OG_318t: ['OG_318t_InfestedGnoll_Play.wav', 'OG_318t_InfestedGnoll_Attack.wav', 'OG_318t_InfestedGnoll_Death.wav'],
  OG_280: ['VO_OG_280_Male_OldGod_Play_01.wav', 'VO_OG_280_Male_OldGod_Attack_01.wav', 'VO_OG_280_Male_OldGod_Death_01.wav'],
};

const minions = JSON.parse(readFileSync(new URL('./cards.json', import.meta.url), 'utf8')).filter((c) => c.type === 'MINION');

async function query(params) {
  const res = await fetch(`${API}?${new URLSearchParams({ action: 'query', format: 'json', ...params })}`, { headers: { 'User-Agent': 'classic-arena-build' } });
  if (!res.ok) throw new Error(`wiki query failed: ${res.status}`);
  return res.json();
}

// Recordings named exactly after a card, for those its page does not list.
async function searchFiles(base, name) {
  const data = await query({ list: 'search', srnamespace: '6', srlimit: '50', srsearch: base.replace(/_/g, ' ') });
  const exact = new RegExp(`^((VO|SFX|WoW) )?${base.replace(/_/g, ' ')}( ${name.replace(/\W/g, '')})? (EnterPlay|Play|Attack|Death)( \\d+)?\\.(wav|ogg|mp3)$`, 'i');
  return data.query.search.map((hit) => hit.title.replace(/^File:/, '')).filter((f) => exact.test(f)).sort();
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
for (const { id, name, rarity } of minions) {
  const base = id.replace(/^VAN_/, '');
  // The card's own id, and not a later reprint of it such as CORE_EX1_116.
  const own = new RegExp(`(^|^(VO|SFX|Pegasus|WoW|Felstalker|HarrisonJ) )${base.replace(/_/g, ' ')}(?![0-9a-z])`, 'i');
  const listed = [...(pages.get(name) ?? [])].sort();
  const files = listed.filter((f) => own.test(f));
  // Some are named after the card or a sibling instead: then whatever else its page lists for that moment.
  const others = listed.filter((f) => !OTHER_MATTER.test(f));
  let picked = KINDS.map((kind) => files.find((f) => kind.test(f.replace(own, ''))) ?? others.find((f) => kind.test(f)) ?? '');
  if (!picked.every(Boolean)) {
    const found = await searchFiles(base, name);
    picked = picked.map((f, i) => f || (found.find((g) => KINDS[i].test(g.replace(own, ''))) ?? ''));
  }
  picked = BORROWED[id] ?? picked;
  const music = rarity === 'LEGENDARY' ? listed.find((f) => /stinger/i.test(f)) : undefined;
  const all = music ? [...picked, music] : picked;
  if (all.some(Boolean)) voices[id] = all.map((f) => f.replace(/ /g, '_'));
  if (!picked.every(Boolean)) missing.push(`${id} ${name} [${(pages.get(name) ?? []).join(', ')}]`);
}
writeFileSync(new URL('./voices.json', import.meta.url), `{\n${Object.entries(voices).map(([id, f]) => `${JSON.stringify(id)}:${JSON.stringify(f)}`).join(',\n')}\n}\n`);
console.log('minions:', minions.length, '| with sounds:', Object.keys(voices).length, '| incomplete:', missing.length);
for (const line of missing) console.log(line);
