// Adds The League of Explorers' cards (November 2015) to data/cards.json. Build 10784 is the oldest served that has them.
// Usage: node data/build-loe.mjs [latest cards.json] [build 10784 cards.json]
import { addSet, spellDamageAsPrinted } from './source.mjs';

// Roaring Torch, Cursed!, the Scarab, the Map and the Golden Monkey, the three Runts, Ancient Curse, both halves of Raven
// Idol, and Rafaam's artifacts with their Mummy Zombie.
const TOKENS = ['LOE_002t', 'LOE_007t', 'LOE_009t', 'LOE_019t', 'LOE_019t2', 'LOE_089t', 'LOE_089t2', 'LOE_089t3', 'LOE_110t',
  'LOE_115a', 'LOE_115b', 'LOEA16_3', 'LOEA16_4', 'LOEA16_5', 'LOEA16_5t'];

await addSet({
  set: 'LOE', build: 10784, tokens: TOKENS, later: ['EVIL_GLOW'],
  adjust: spellDamageAsPrinted, // Jungle Moonkin's +2; the enemy's half of it is a rule of its own
});
