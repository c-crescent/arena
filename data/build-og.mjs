// Adds the Whispers of the Old Gods cards (April 2016) to data/cards.json. Build 12574 is the launch build. The Classic
// cards that patch changed keep their 2014 versions.
// Usage: node data/build-og.mjs [latest cards.json] [build 12574 cards.json]
import { addSet, spellDamageAsPrinted } from './source.mjs';

const TOKENS = [
  'OG_006a', 'OG_006b', 'OG_031a', 'OG_044a', 'OG_044b', 'OG_044c', 'OG_058', 'OG_061t', 'OG_080b', 'OG_080c', 'OG_080d', 'OG_080e',
  'OG_080f', 'OG_114a', 'OG_156a', 'OG_173a', 'OG_195a', 'OG_195b', 'OG_195c', 'OG_202a', 'OG_202b', 'OG_202c', 'OG_216a', 'OG_241a',
  'OG_249a', 'OG_272t', 'OG_314b', 'OG_318t', 'OG_319',
];
// Keywords later patches added or changed.
const DROP = { OG_188: ['TAUNT'], OG_334: ['TAUNT'] };

await addSet({
  set: 'OG', build: 12574, tokens: TOKENS, later: ['RUSH'],
  adjust(c) {
    c.mechanics = c.mechanics.filter((m) => !DROP[c.id]?.includes(m));
    if (c.id === 'OG_044a') c.mechanics.push('CHARGE'); // Druid of the Claw with both forms
    spellDamageAsPrinted(c);
  },
});
