import { registerDeathrattleLookup, registerHandTriggerLookup, registerTriggerLookup, registerWeaponDeathrattleLookup } from '../events';
import type { CardScript, Ctx } from './cards';
import { SCRIPTS } from './cards';
import './cards2';
import './cards3';
import './naxx';
import './gvg';
import './brm';
import './tgt';

export { SCRIPTS };
export { HERO_POWER_TARGETS } from './cards3';

export function getScript(cardId: string): CardScript | undefined {
  return SCRIPTS[cardId];
}

registerTriggerLookup((cardId, event) => {
  const fn = SCRIPTS[cardId]?.triggers?.[event];
  if (!fn) return null;
  return (state, ev, owner, src) => {
    const c: Ctx = { state, player: owner, source: src, sd: state.players[owner].spellDamageTotal };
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

registerWeaponDeathrattleLookup((cardId) => {
  const fn = SCRIPTS[cardId]?.deathrattle;
  if (!fn) return null;
  return (state, owner) => fn({ state, player: owner, sd: 0 });
});

registerHandTriggerLookup((cardId, event) => {
  const fn = SCRIPTS[cardId]?.handTriggers?.[event];
  if (!fn) return null;
  return (state, ev, owner, card) => fn({ state, player: owner, sd: state.players[owner].spellDamageTotal }, ev, card);
});
