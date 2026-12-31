import schools from '../../data/schools.json';
import { cardDef, hasDef } from '../engine/data';

// How a card's damage looks. Spells follow their official school, and those without one are physical.
export type Look = 'fire' | 'frost' | 'arcane' | 'holy' | 'shadow' | 'nature' | 'lightning' | 'fel' | 'arrow' | 'knife' | 'slash';

const LOOKS = new Map<string, Look>();
for (const [school, ids] of Object.entries(schools)) for (const id of ids) LOOKS.set(id, school.toLowerCase() as Look);

// Lightning is part of Nature. Minions, weapons and hero powers have no school, so theirs follow their theme.
const OWN: Partial<Record<Look, string>> = {
  lightning: 'EX1_238 EX1_251 EX1_259',
  arrow: 'DS1_183 EX1_539 EX1_609 EX1_617 HERO_05bp HERO_05bp2 CS2_141 CS2_150 CS2_189 EX1_102 EX1_005',
  knife: 'EX1_129 EX1_278 EX1_134 EX1_029 EX1_593 NEW1_019',
  fire: 'HERO_08bp HERO_08bp2 CS2_042 EX1_082 EX1_133 EX1_249 EX1_298 EX1_561 NEW1_020 NEW1_030',
  fel: 'CS2_064 EX1_313 EX1_319',
  frost: 'EX1_283 CS2_033',
  nature: 'EX1_166',
  shadow: 'EX1_097 EX1_304 NEW1_021',
};
for (const [look, ids] of Object.entries(OWN)) for (const id of ids.split(' ')) LOOKS.set(`VAN_${id}`, look as Look);
// Curse of Naxxramas ids carry no prefix. Its two spells have no school in the data either: seeds grow, and the dead return in shadow.
const NAXX: Partial<Record<Look, string>> = { nature: 'FP1_019', shadow: 'FP1_025 FP1_021 FP1_024' };
for (const [look, ids] of Object.entries(NAXX)) for (const id of ids.split(' ')) LOOKS.set(id, look as Look);

// Blackrock Mountain. Its spells follow their official school.
const BRM: Partial<Record<Look, string>> = { fire: '002 003 011 027p 034', fel: '005', arrow: '013', knife: '016' };
for (const [look, ids] of Object.entries(BRM)) for (const id of ids.split(' ')) LOOKS.set(`BRM_${id}`, look as Look);

const GVG: Partial<Record<Look, string>> = {
  fire: '001 004 007 056t 075 076 090 099 110t', shadow: '009 015 072', fel: '019 020 045', holy: '008 101', lightning: '038', arrow: '073',
};
for (const [look, ids] of Object.entries(GVG)) for (const id of ids.split(' ')) LOOKS.set(`GVG_${id}`, look as Look);

const TGT: Partial<Record<Look, string>> = {
  fire: '001 094 132_MAGE', frost: '123', arcane: '004', nature: '037 044 063 063t', lightning: '050t 051', fel: '022', shadow: '012 023 025 131',
  arrow: '056 059 132_HUNTER', knife: '030',
};
for (const [look, ids] of Object.entries(TGT)) for (const id of ids.split(' ')) LOOKS.set(`AT_${id}`, look as Look);

const LOE: Partial<Record<Look, string>> = {
  fire: 'LOE_002 LOE_002t', shadow: 'LOE_007 LOE_007t LOE_104 LOE_110t LOE_111', holy: 'LOE_027', arrow: 'LOE_021', nature: 'LOE_046', arcane: 'LOEA16_4',
};
for (const [look, ids] of Object.entries(LOE)) for (const id of ids.split(' ')) LOOKS.set(id, look as Look);

const OG: Partial<Record<Look, string>> = {
  fire: '080f 083 086 179', frost: '081', arcane: '120', nature: '314', lightning: '162 206', arrow: '061', knife: '282',
  shadow: '100 116 151 161 176 239 280',
};
for (const [look, ids] of Object.entries(OG)) for (const id of ids.split(' ')) LOOKS.set(`OG_${id}`, look as Look);
// Their text speaks of damage, but they deal none: Cursed Blade, Animated Armor and eight of the Old Gods.
const ONLY_CHANGE_DAMAGE = new Set(['LOE_118', 'LOE_119', 'OG_082', 'OG_104', 'OG_209', 'OG_229', 'OG_276', 'OG_303', 'OG_318', 'OG_321']);

const text = (id: string) => (hasDef(id) ? cardDef(id).text ?? '' : '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
export const LIFE_TAP = 'VAN_HERO_07bp';

export const lookOf = (id: string): Look => LOOKS.get(id) ?? (id.startsWith('SHADOWFORM') ? 'shadow' : 'slash');
export const dealsDamage = (id: string) => id.startsWith('SHADOWFORM') || (id !== LIFE_TAP && !ONLY_CHANGE_DAMAGE.has(id) && /damage/i.test(text(id)));
export const destroys = (id: string) => /destroy/i.test(text(id));
export const poisons = (id: string) => /destroy any minion damaged by/i.test(text(id));
export const hitsAll = (id: string) => /damage to all/i.test(text(id));
// Arcane Missiles and the like, and Bouncing Blade: every missile is seen on its own.
export const splits = (id: string) => /randomly split|repeat until/i.test(text(id));
