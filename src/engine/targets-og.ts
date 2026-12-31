// Targets of the Whispers of the Old Gods cards, all of them, from the launch build's play requirements.
import { hasDeathrattle } from './keywords';
import type { Domain, TargetSpec } from './targets';
import type { Minion } from './types';

const S = (domain: Domain, filter?: (m: Minion) => boolean): TargetSpec => ({ domain, filter });

export const OG_TARGETS: Record<string, TargetSpec> = {
  OG_023: S('anyMinion'),
  OG_048: S('anyMinion'),
  OG_061: S('anyCharacter'),
  OG_080c: S('friendlyMinion'),
  OG_080d: S('anyMinion'),
  OG_080e: S('friendlyMinion'),
  OG_080f: S('anyCharacter'),
  OG_081: S('anyMinion', (m) => m.frozen),
  OG_086: S('anyMinion'),
  OG_094: S('anyMinion'),
  OG_102: S('friendlyMinion'),
  OG_162: S('anyCharacter'),
  OG_174: S('friendlyMinion'),
  OG_176: { ...S('anyCharacter', (m) => m.damage === 0), heroes: (pl) => pl.hp >= pl.maxHp },
  OG_198: S('anyCharacter'),
  OG_206: S('anyMinion'),
  OG_223: S('anyMinion'),
  OG_234: S('anyCharacter'),
  OG_282: S('anyMinion'),
  OG_291: S('friendlyMinion'),
  OG_309: S('friendlyMinion', hasDeathrattle),
  OG_314: S('anyMinion'),
  OG_328: S('friendlyMinion'),
};
