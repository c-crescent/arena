import type { GameState, PlayerId } from '../../engine/types';
import { AGGRO_PALADIN } from './aggro-paladin';
import { DEMON_HANDLOCK } from './demon-handlock';
import { FACE_HUNTER } from './face-hunter';
import { MECH_SHAMAN } from './mech-shaman';
import { NZOTH_HUNTER } from './nzoth-hunter';
import type { DeckPlan } from './plan';
import { TOKEN_DRUID } from './token-druid';

// By the deck's id in decks/opponents.ts. A deck that is not here is played by the general rules.
const PLANS: Readonly<Record<string, DeckPlan>> = {
  'aggro-paladin': AGGRO_PALADIN, 'demon-handlock': DEMON_HANDLOCK, 'face-hunter': FACE_HUNTER, 'mech-shaman': MECH_SHAMAN, 'nzoth-hunter': NZOTH_HUNTER, 'token-druid': TOKEN_DRUID,
};

export function deckPlan(state: GameState, p: PlayerId): DeckPlan | undefined {
  const id = state.openLists && state.deckIds?.[p];
  return id && Object.hasOwn(PLANS, id) ? PLANS[id] : undefined;
}
