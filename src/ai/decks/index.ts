import type { GameState, PlayerId } from '../../engine/types';
import { AGGRO_PALADIN } from './aggro-paladin';
import { CTHUN_RENOLOCK } from './cthun-renolock';
import { DEMON_HANDLOCK } from './demon-handlock';
import { FACE_HUNTER } from './face-hunter';
import { MECH_SHAMAN } from './mech-shaman';
import { NZOTH_PALADIN } from './nzoth-paladin';
import type { DeckPlan } from './plan';
import { TOKEN_DRUID } from './token-druid';

// By the deck's id in decks/opponents.ts. A deck that is not here is played by the general rules.
const PLANS: Readonly<Record<string, DeckPlan>> = {
  'aggro-paladin': AGGRO_PALADIN, 'cthun-renolock': CTHUN_RENOLOCK, 'demon-handlock': DEMON_HANDLOCK, 'face-hunter': FACE_HUNTER, 'mech-shaman': MECH_SHAMAN, 'nzoth-paladin': NZOTH_PALADIN,
  'token-druid': TOKEN_DRUID,
};

export function deckPlan(state: GameState, p: PlayerId): DeckPlan | undefined {
  const id = state.openLists && state.deckIds?.[p];
  return id && Object.hasOwn(PLANS, id) ? PLANS[id] : undefined;
}
