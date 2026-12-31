import { chooseMulligan } from '../ai/mulligan';
import { defaultPolicy } from '../ai/planner';
import { OPPONENTS } from '../decks/opponents';
import type { PlayerId } from '../engine/game';
import { playGame } from './run';
import fs from 'node:fs';
const [part, parts, rounds, seed] = process.argv.slice(2).map((x, i) => i < 3 ? Number(x) : x) as [number, number, number, string];
const L = (...r: [string, number][]) => r.flatMap(([i, n]) => Array<string>(n).fill(i));
const C: Record<string, string[]> = {
 nzoth: L(['VAN_CS2_038',1],['BRM_011',2],['OG_206',2],['AT_051',2],['VAN_CS2_053',2],['AT_048',2],['VAN_EX1_246',2],['VAN_EX1_259',2],['OG_024',2],['VAN_EX1_250',2],['OG_209',1],['VAN_EX1_012',1],['VAN_NEW1_021',2],['VAN_EX1_284',1],['VAN_EX1_564',1],['VAN_EX1_110',1],['VAN_EX1_016',1],['OG_153',1],['AT_123',1],['OG_133',1]),
 reno: 'VAN_EX1_245 VAN_EX1_238 LOE_018 AT_053 OG_026 VAN_EX1_565 VAN_CS2_045 AT_052 AT_046 AT_051 VAN_EX1_248 VAN_EX1_246 VAN_EX1_259 OG_024 OG_328 OG_209 AT_049 VAN_CS2_042 AT_054 OG_028 VAN_NEW1_010 VAN_EX1_008 LOE_029 LOE_077 OG_337 VAN_EX1_093 VAN_EX1_284 VAN_EX1_558 LOE_011 VAN_EX1_016'.split(' '),
 hoej: L(['AT_053',1],['VAN_CS2_038',2],['BRM_011',2],['OG_206',2],['AT_051',2],['VAN_CS2_053',2],['AT_048',2],['VAN_EX1_246',2],['VAN_EX1_259',2],['VAN_EX1_575',1],['OG_024',1],['VAN_EX1_250',2],['OG_209',1],['OG_028',2],['BRM_028',1],['VAN_EX1_564',2],['OG_153',2],['OG_340',1]),
};
let k = 0;
for (const [name, cards] of Object.entries(C)) {
  if (cards.length !== 30) throw new Error(name + cards.length);
  for (let r = 0; r < rounds; r++) for (const foe of OPPONENTS) {
    if (k++ % parts !== part) continue;
    const end = playGame({ seed: `${seed}-${r}-${foe.id}`, pool: 'OG', openLists: true, deckIds: [null, foe.id] as any, firstPlayer: (r % 2) as PlayerId, classes: ['SHAMAN', foe.heroClass], decks: [[...cards], [...foe.cards]] }, [defaultPolicy, defaultPolicy], undefined, chooseMulligan) as any;
    fs.appendFileSync(`/tmp/t/${seed}.jsonl`, JSON.stringify({ name, foe: foe.id, r, w: end.winner, turns: end.turn ?? end.turns }) + '\n');
  }
}
