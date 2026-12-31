import { registerDeathrattleLookup, registerHandTriggerLookup, registerTriggerLookup, registerWeaponDeathrattleLookup } from '../events';
import { cardDef } from '../data';
import type { CardScript, Ctx } from './cards';
import { SCRIPTS } from './cards';
import './cards2';
import './cards3';
import './naxx';
import './gvg';
import './brm';
import './tgt';
import './loe-class';
import './loe-neutral';
import './og-rules';
import './og-druid-hunter-mage';
import './og-paladin-priest-rogue';
import './og-shaman-warlock-warrior';
import './og-neutral-1';
import './og-neutral-2';

export { HERO_POWER_TARGETS } from './cards3';

export function getScript(cardId: string): CardScript | undefined {
  return SCRIPTS[cardId];
}

// Bolf Ramshield's is a hook on the damage his hero takes, and Djinni of Zephyrs' is in `playCard`.
const HOOKED = new Set(['AT_124', 'LOE_053']);
// Whether a minion or weapon in play acts by itself when something happens. "Destroy" and "Freeze any minion damaged by this"
// are written as triggers too, but they are part of how it hits.
const PART_OF_HIT = /(Destroy|Freeze) any (minion|character) damaged by/i;
export const partOfHit = (cardId: string) => PART_OF_HIT.test((cardDef(cardId).text ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' '));
export function hasTrigger(cardId: string): boolean {
  const script = SCRIPTS[cardId];
  return HOOKED.has(cardId) || (!!(script?.triggers || script?.onAttack) && !partOfHit(cardId));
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
