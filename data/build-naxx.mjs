// Adds the Curse of Naxxramas cards (July 2014) to data/cards.json. Build 6024 (September 2014) is the oldest one
// HearthstoneJSON serves, and still has the launch versions of Sludge Belcher (3/5) and Reincarnate (2 mana, any
// minion). Undead was not a tribe yet.
// Usage: node data/build-naxx.mjs [latest cards.json] [build 6024 cards.json]
import { addSet } from './source.mjs';

await addSet({
  set: 'NAXX', build: 6024, tokens: ['FP1_002t', 'FP1_007t', 'FP1_012t', 'FP1_014t', 'FP1_019t'],
  adjust(c) { if (c.id === 'FP1_012t') c.name = 'Putrid Slime'; }, // its later name; plain Slime at launch
});
