// Adds the Blackrock Mountain cards (April 2015) to data/cards.json. Build 8311 is the oldest served that has them.
// Usage: node data/build-brm.mjs [latest cards.json] [build 8311 cards.json]
import { addSet } from './source.mjs';

// Imp, the two forms of Druid of the Flame, Black Whelp, Ragnaros's hero power and Nefarian's Tail Swipe.
await addSet({ set: 'BRM', build: 8311, tokens: ['BRM_006t', 'BRM_010t', 'BRM_010t2', 'BRM_022t', 'BRM_027p', 'BRM_030t'] });
