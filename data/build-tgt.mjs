// Adds The Grand Tournament's cards (August 2015) to data/cards.json. Build 9786 is the oldest served that has them.
// Usage: node data/build-tgt.mjs [latest cards.json] [build 9786 cards.json]
import { addSet } from './source.mjs';

// The Boar, Ambush, both Nerubian, Sapling, both Druid of the Saber forms, Lightning Jolt, the War Kodo, and Justicar
// Trueheart's hero powers with the dagger and totems they make.
const TOKENS = ['AT_005t', 'AT_035t', 'AT_036t', 'AT_037t', 'AT_042t', 'AT_042t2', 'AT_050t', 'AT_099t',
  ...['DRUID', 'HUNTER', 'MAGE', 'PALADIN', 'PRIEST', 'ROGUE', 'SHAMAN', 'WARLOCK', 'WARRIOR'].map((c) => `AT_132_${c}`),
  'AT_132_ROGUEt', 'AT_132_SHAMANa', 'AT_132_SHAMANb', 'AT_132_SHAMANc', 'AT_132_SHAMANd'];

await addSet({
  set: 'TGT', build: 9786, tokens: TOKENS,
  // Later keywords, and markers the engine has no use for.
  later: ['InvisibleDeathrattle', 'OVERHEAL', 'RECEIVES_DOUBLE_SPELLDAMAGE_BONUS', 'HEROPOWER_DAMAGE', 'FORGETFUL'],
  adjust(c) {
    if (c.id === 'AT_088') c.mechanics.push('MISFIRE'); // Mogor's Champion, as the Ogre Brute
    const locked = /Overload: \((\d+)\)/.exec(c.text ?? ''); // the latest data holds later figures
    if (locked) c.overload = Number(locked[1]);
    if (c.id === 'AT_132_SHAMANd') c.spellDamage = 1; // the upgraded Wrath of Air
  },
});
