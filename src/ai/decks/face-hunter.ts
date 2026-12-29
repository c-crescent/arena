import { overrun } from '../plans';
import type { DeckPlan } from './plan';

// Goes for the face from the first turn, where other Hunters wait until turn 6. It still turns to the board when it is about to lose it.
export const FACE_HUNTER: DeckPlan = {
  stance: (state, p, general, usual) => ({ ...usual, aggressor: !overrun(state, p, general) && general.pressure < 0.6 }),
};
