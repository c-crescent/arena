// Adds the Goblins vs Gnomes cards (December 2014) to data/cards.json, and marks the Classic cards that became Mechs
// with it. Build 7234 is the launch build.
// Usage: node data/build-gvg.mjs [latest cards.json] [build 7234 cards.json]
import { addSet } from './source.mjs';

const TOKENS = [
  'GVG_028t', 'GVG_045t', 'GVG_056t', 'GVG_080t', 'GVG_092t', 'GVG_110t', 'GVG_111t',
  'PART_001', 'PART_002', 'PART_003', 'PART_004', 'PART_005', 'PART_006', 'PART_007',
];
// Later patches reworded or reworked these; the engine needs the launch behaviour.
const DROP = { GVG_056: ['DEATHRATTLE'], GVG_123: ['BATTLECRY'] };
const ADD = {
  GVG_046: ['BATTLECRY'], GVG_054: ['MISFIRE'], GVG_065: ['MISFIRE'], GVG_066: ['MISFIRE'], GVG_088: ['MISFIRE'],
  GVG_111t: ['MEGA_WINDFURY'],
};
// Classic cards that are Mechs in the launch build. Nothing in the Classic or Naxxramas pools reads it.
const MECHS = ['VAN_EX1_556', 'VAN_skele21', 'VAN_EX1_025t', 'VAN_EX1_102', 'VAN_EX1_006', 'VAN_Mekka1', 'VAN_Mekka2', 'VAN_Mekka3', 'VAN_Mekka4'];
const bare = (id) => id.replace(/^VAN_/, '');

await addSet({
  set: 'GVG', build: 7234, tokens: TOKENS, later: ['RUSH', 'LIFESTEAL', 'FORGETFUL'],
  adjust(c) { c.mechanics = c.mechanics.filter((m) => !DROP[c.id]?.includes(m)).concat(ADD[c.id] ?? []); },
  others(kept, launch) {
    for (const c of kept) {
      if (MECHS.some((m) => m === c.id || bare(m) === c.id) && launch.get(bare(c.id))?.race === 'MECHANICAL') c.race = 'MECHANICAL';
    }
  },
});
