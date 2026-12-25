import { registerDeathrattleLookup, registerTriggerLookup } from '../events';
import type { CardScript, Ctx } from './cards';
import { SCRIPTS } from './cards';
import './cards2';
import './cards3';

export { SCRIPTS };
export { HERO_POWER_TARGETS } from './cards3';

export function getScript(cardId: string): CardScript | undefined {
  return SCRIPTS[cardId];
}

registerTriggerLookup((cardId, event) => {
  const fn = SCRIPTS[cardId]?.triggers?.[event];
  if (!fn) return null;
  return (state, ev, src) => {
    const c: Ctx = { state, player: src.owner, source: src, sd: state.players[src.owner].spellDamageTotal };
    fn(c, ev);
  };
});

registerDeathrattleLookup((cardId) => {
  const fn = SCRIPTS[cardId]?.deathrattle;
  if (!fn) return null;
  return (state, src) => {
    fn({ state, player: src.owner, source: src, sd: 0 });
  };
});
