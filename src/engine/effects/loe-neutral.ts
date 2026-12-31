// The League of Explorers, neutral cards. Brann Bronzebeard is in `resolve.ts`.
import { cardDef, hasDef, HERO_POWER_BY_CLASS } from '../data';
import { discover } from '../discover';
import { setPower } from '../power';
import { shuffle } from '../rng';
import { discoverCard, reg } from './cards';
import * as P from './primitives';

// Jeweled Scarab
reg('LOE_029', { battlecry: (c) => discoverCard(c, 'LOE_029', (d) => d.cost === 3) });

// Sir Finley Mrrgglton: three basic Hero Powers, never of the class whose power is there now.
reg('LOE_076', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  const now = hasDef(pl.heroPowerId) ? cardDef(pl.heroPowerId).cardClass : 'PRIEST'; // Shadowform's powers have no card
  const others = Object.keys(HERO_POWER_BY_CLASS).filter((cls) => cls !== now).map((cls) => HERO_POWER_BY_CLASS[cls]);
  const power = discover(c.state, c.player, shuffle(c.state, others).slice(0, 3));
  if (power) setPower(pl, power);
} });

// Arch-Thief Rafaam: always the same three.
reg('LOE_092', { battlecry: (c) => {
  const artifact = discover(c.state, c.player, ['LOEA16_3', 'LOEA16_4', 'LOEA16_5']);
  if (artifact) P.addCardToHand(c.state, c.player, artifact);
} });
