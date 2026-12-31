import { cardDef } from './data';
import { hasDeathrattle } from './keywords';
import { other } from './state';
import { OG_TARGETS } from './targets-og';
import type { GameState, Minion, PlayerId, PlayerState, Target } from './types';

export type Domain =
  | 'anyMinion' | 'enemyMinion' | 'friendlyMinion'
  | 'anyCharacter' | 'enemyCharacter' | 'friendlyCharacter';

export interface TargetSpec {
  domain: Domain;
  filter?: (m: Minion) => boolean;
  choices?: Record<number, TargetSpec | null>;
  heroes?: (pl: PlayerState) => boolean;
  demonHeroes?: boolean; // Lord Jaraxxus, once he has become a hero
  comboOnly?: boolean;
  // Offered only while this holds, such as holding a Dragon.
  when?: (state: GameState, p: PlayerId) => boolean;
}

const S = (domain: Domain, filter?: (m: Minion) => boolean): TargetSpec => ({ domain, filter });
const undamaged = (m: Minion) => m.damage === 0;
const damaged = (m: Minion) => m.damage > 0;
const atkAtMost = (n: number) => (m: Minion) => m.attack <= n;
const atkAtLeast = (n: number) => (m: Minion) => m.attack >= n;
const race = (r: string) => (m: Minion) => cardDef(m.cardId).race === r;
export const holdsDragon = (s: GameState, p: PlayerId) => s.players[p].hand.some((c) => cardDef(c.cardId).race === 'DRAGON');
const hasTaunt = (m: Minion) => m.taunt;

const TARGET_SPECS: Record<string, TargetSpec> = {
  ...OG_TARGETS,
  VAN_CS2_189: S('anyCharacter'),
  VAN_CS2_141: S('anyCharacter'),
  VAN_CS2_150: S('anyCharacter'),
  VAN_EX1_019: S('friendlyMinion'),
  VAN_CS2_188: S('anyMinion'),
  VAN_EX1_046: S('anyMinion'),
  VAN_EX1_059: S('anyMinion'),
  VAN_NEW1_017: S('anyMinion', race('MURLOC')),
  VAN_EX1_561: S('anyCharacter', () => false),
  VAN_EX1_564: S('anyMinion'),
  VAN_EX1_091: S('enemyMinion', atkAtMost(2)),
  VAN_EX1_057: S('friendlyMinion'),
  VAN_EX1_049: S('friendlyMinion'),
  VAN_EX1_005: S('anyMinion', atkAtLeast(7)),
  VAN_EX1_002: S('enemyMinion', hasTaunt),
  VAN_EX1_623: S('friendlyMinion'),
  VAN_CS2_117: S('anyCharacter'),
  VAN_EX1_011: S('anyCharacter'),
  VAN_CS2_203: S('anyMinion'),
  VAN_EX1_048: S('anyMinion'),
  VAN_DS1_070: S('friendlyMinion', race('BEAST')),
  VAN_EX1_283: S('anyCharacter'),
  VAN_EX1_166: { domain: 'anyCharacter', choices: { 0: S('anyCharacter'), 1: S('anyMinion') } },
  VAN_EX1_603: S('anyMinion'),
  VAN_EX1_382: S('enemyMinion'),
  VAN_EX1_362: S('friendlyMinion'),
  VAN_NEW1_014: S('friendlyMinion'),
  VAN_EX1_587: S('friendlyMinion'),
  VAN_CS2_042: S('anyCharacter'),
  VAN_EX1_133: S('anyCharacter'),
  VAN_EX1_134: { ...S('anyCharacter'), comboOnly: true },
  VAN_NEW1_005: { ...S('anyMinion'), comboOnly: true },

  VAN_CS2_008: S('anyCharacter'),
  VAN_CS2_009: S('anyMinion'),
  VAN_CS2_007: S('anyCharacter'),
  VAN_CS2_012: S('enemyCharacter'),
  VAN_EX1_173: S('anyCharacter'),
  VAN_EX1_161: S('anyMinion'),
  VAN_EX1_154: S('anyMinion'),
  VAN_EX1_155: S('anyMinion'),
  VAN_NEW1_007: { domain: 'anyMinion', choices: { 0: S('anyMinion'), 1: null } },
  VAN_EX1_578: S('anyMinion'),

  VAN_CS2_084: S('anyMinion'),
  VAN_DS1_185: S('anyCharacter'),
  VAN_EX1_539: S('anyCharacter'),
  VAN_EX1_537: S('anyMinion'),
  VAN_EX1_549: S('anyMinion', race('BEAST')),

  VAN_CS2_024: S('anyCharacter'),
  VAN_CS2_029: S('anyCharacter'),
  VAN_CS2_022: S('anyMinion'),
  VAN_CS2_031: S('anyCharacter'),
  VAN_EX1_275: S('anyMinion'),
  VAN_EX1_279: S('anyCharacter'),

  VAN_CS2_087: S('anyMinion'),
  VAN_EX1_371: S('anyMinion'),
  VAN_EX1_363: S('anyMinion'),
  VAN_EX1_365: S('anyCharacter'),
  VAN_EX1_360: S('anyMinion'),
  VAN_CS2_089: S('anyCharacter'),
  VAN_CS2_092: S('anyMinion'),
  VAN_CS2_094: S('anyCharacter'),
  VAN_EX1_355: S('anyMinion'),
  VAN_EX1_354: S('anyCharacter'),

  VAN_CS1_130: S('anyCharacter'),
  VAN_CS2_004: S('anyMinion'),
  VAN_CS2_234: S('anyMinion', atkAtMost(3)),
  VAN_EX1_622: S('anyMinion', atkAtLeast(5)),
  VAN_CS1_113: S('enemyMinion'),
  VAN_EX1_332: S('anyMinion'),
  VAN_CS1_129: S('anyMinion'),
  VAN_CS2_236: S('anyMinion'),
  VAN_EX1_334: S('enemyMinion', atkAtMost(3)),
  VAN_EX1_624: S('anyCharacter'),

  VAN_CS2_072: S('anyMinion', undamaged),
  VAN_CS2_073: S('anyMinion'),
  VAN_CS2_076: S('enemyMinion'),
  VAN_EX1_124: S('anyCharacter'),
  VAN_EX1_126: S('enemyMinion'),
  VAN_EX1_144: S('friendlyMinion'),
  VAN_EX1_278: S('anyCharacter'),
  VAN_EX1_581: S('enemyMinion'),

  VAN_CS2_037: S('enemyCharacter'),
  VAN_CS2_038: S('anyMinion'),
  VAN_CS2_039: S('anyMinion'),
  VAN_CS2_041: S('anyMinion'),
  VAN_CS2_045: S('friendlyCharacter'),
  VAN_EX1_238: S('anyCharacter'),
  VAN_EX1_241: S('anyCharacter'),
  VAN_EX1_245: S('anyMinion'),
  VAN_EX1_246: S('anyMinion'),

  VAN_CS2_057: S('anyMinion'),
  VAN_CS2_061: S('anyCharacter'),
  VAN_CS2_063: S('enemyMinion'),
  VAN_EX1_302: S('anyMinion'),
  VAN_EX1_303: S('friendlyMinion'),
  VAN_EX1_308: S('anyCharacter'),
  VAN_EX1_309: S('anyMinion'),
  VAN_EX1_316: S('friendlyMinion'),
  VAN_EX1_320: S('anyCharacter'),
  VAN_EX1_596: S('anyMinion'),
  VAN_NEW1_003: { ...S('anyMinion', race('DEMON')), demonHeroes: true },

  VAN_CS2_103: S('friendlyMinion'),
  VAN_CS2_104: S('anyMinion', damaged),
  VAN_CS2_108: S('enemyMinion', damaged),
  VAN_EX1_391: S('anyMinion'),
  VAN_EX1_408: S('anyCharacter'),
  VAN_EX1_410: S('anyMinion'),
  VAN_EX1_607: S('anyMinion'),

  FP1_025: S('anyMinion'),

  GVG_010: S('anyMinion'),
  GVG_011: S('anyMinion'),
  GVG_012: S('anyCharacter'),
  GVG_014: S('anyMinion'),
  GVG_015: S('anyCharacter'),
  GVG_019: S('anyMinion'),
  GVG_030: { domain: 'anyMinion', choices: { 0: null, 1: null } },
  GVG_031: S('enemyMinion'),
  GVG_038: S('anyCharacter'),
  GVG_041: { domain: 'anyMinion', choices: { 0: null, 1: S('anyMinion') } },
  GVG_045: S('anyMinion'),
  GVG_052: S('anyMinion'),
  GVG_055: S('friendlyMinion', race('MECHANICAL')),
  GVG_073: S('anyMinion'),
  GVG_083: S('friendlyMinion', race('MECHANICAL')),
  GVG_108: S('friendlyMinion'),
  GVG_120: S('anyMinion', race('BEAST')),
  AT_037: { domain: 'anyCharacter', choices: { 0: S('anyCharacter'), 1: null } },
  AT_001: S('anyMinion'),
  AT_004: S('anyMinion'),
  AT_005: S('anyMinion'),
  AT_013: S('anyMinion'),
  AT_015: S('enemyMinion'),
  AT_024: S('anyMinion', race('DEMON')),
  AT_030: { ...S('anyCharacter'), comboOnly: true },
  AT_040: S('friendlyMinion', race('BEAST')),
  AT_044: S('anyMinion'),
  AT_048: S('anyCharacter'),
  AT_055: S('anyCharacter'),
  AT_056: S('anyMinion'),
  AT_057: S('friendlyMinion', race('BEAST')),
  AT_064: S('anyCharacter'),
  AT_069: S('anyMinion'),
  AT_074: S('anyMinion'),
  AT_084: S('friendlyMinion'),
  AT_096: S('friendlyMinion', race('MECHANICAL')),
  AT_103: S('anyCharacter'),
  AT_106: S('anyMinion', race('DEMON')),
  // Gormok needs four other minions on your side.
  AT_122: { domain: 'anyCharacter', when: (s, p) => s.players[p].board.length >= 4 },
  BRM_003: S('anyCharacter'),
  BRM_007: S('anyMinion'),
  BRM_011: S('anyCharacter'),
  BRM_013: S('anyCharacter'),
  BRM_029: { domain: 'anyMinion', filter: (m) => cardDef(m.cardId).rarity === 'LEGENDARY', when: holdsDragon },
  BRM_030t: S('anyCharacter'),
  BRM_034: { domain: 'anyCharacter', when: holdsDragon },
  PART_001: S('anyMinion'),
  PART_002: S('friendlyMinion'),
  PART_003: S('anyMinion'),
  PART_004: S('friendlyMinion'),
  PART_005: S('anyMinion'),
  PART_006: S('anyMinion'),
  PART_007: S('anyMinion'),

  EX1_014t: S('anyMinion'),
  VAN_DREAM_04: S('anyMinion'),
  VAN_DREAM_05: S('anyMinion'),
  PRO_001b: S('anyCharacter'),

  LOE_019: S('friendlyMinion', hasDeathrattle),
  LOE_105: S('anyMinion'),
  // The League of Explorers, class cards
  LOE_002: S('anyCharacter'),
  LOE_002t: S('anyCharacter'),
  LOE_017: S('anyMinion'),
  LOE_104: S('enemyMinion'),

  // Rafaam's artifact
  LOEA16_3: S('anyMinion'),
};

const hasRoom = (s: GameState, p: PlayerId) => s.players[p].board.length < 7;

export const PLAY_REQUIREMENTS: Record<string, (state: GameState, p: PlayerId) => boolean> = {
  VAN_CS2_074: (s, p) => s.players[p].weapon !== null,
  VAN_CS2_233: (s, p) => s.players[p].weapon !== null,
  VAN_CS2_114: (s, p) => s.players[other(p)].board.length >= 2,
  VAN_DS1_183: (s, p) => s.players[other(p)].board.length >= 2,
  VAN_EX1_251: (s, p) => s.players[other(p)].board.length >= 2,
  VAN_EX1_407: (s) => s.players[0].board.length + s.players[1].board.length >= 2,
  VAN_EX1_538: (s, p) => hasRoom(s, p) && s.players[other(p)].board.length >= 1,
  VAN_NEW1_031: hasRoom,
  VAN_CS2_027: hasRoom,
  VAN_EX1_248: hasRoom,
  VAN_EX1_571: hasRoom,
  VAN_EX1_345: hasRoom,
  VAN_CS1_113: hasRoom,
  VAN_EX1_334: hasRoom,
  VAN_EX1_617: (s, p) => s.players[other(p)].board.length >= 1,
  VAN_DS1_184: (s, p) => s.players[p].deck.length >= 1,
  GVG_001: (s, p) => s.players[other(p)].board.length >= 1,
  GVG_005: (s, p) => s.players[p].board.length >= 1,
  GVG_022: (s, p) => s.players[p].weapon !== null,
  GVG_026: (s, p) => s.players[p].board.length >= 1,
  GVG_029: hasRoom,
  GVG_047: (s, p) => s.players[other(p)].board.length >= 1,
  GVG_050: (s) => s.players[0].board.length + s.players[1].board.length >= 1,
  GVG_061: hasRoom,
  AT_025: (s, p) => s.players[other(p)].board.length >= 1,
  AT_062: hasRoom,
  BRM_017: (s, p) => hasRoom(s, p) && !!s.players[p].graveyard?.length,

  LOEA16_5: hasRoom,
};

export function isElusive(m: Minion): boolean {
  return m.auraElusive === true || (!m.silenced && (cardDef(m.cardId).mechanics ?? []).includes('ELUSIVE'));
}

export function specForChoice(cardId: string, choice?: number): TargetSpec | null {
  const spec = TARGET_SPECS[cardId];
  if (!spec) return null;
  // Without a choice both effects happen (Fandral Staghelm) and share one target.
  if (spec.choices) return (choice === undefined ? spec.choices[0] ?? spec.choices[1] : spec.choices[choice]) ?? null;
  return spec;
}

export function validTargets(
  state: GameState, player: PlayerId, cardId: string,
  opts: { choice?: number; combo?: boolean; spell?: boolean } = {},
): Target[] {
  const spec = specForChoice(cardId, opts.choice);
  if (!spec) return [];
  if (spec.comboOnly && !opts.combo) return [];
  if (spec.when && !spec.when(state, player)) return [];
  const boards: Minion[][] =
    spec.domain === 'anyMinion' || spec.domain === 'anyCharacter'
      ? [state.players[0].board, state.players[1].board]
      : spec.domain === 'enemyMinion' || spec.domain === 'enemyCharacter'
        ? [state.players[other(player)].board]
        : [state.players[player].board];
  const ts: Target[] = [];
  for (const b of boards) {
    for (const m of b) {
      if (m.pendingDestroy) continue;
      if (m.stealth && m.owner !== player) continue;
      if (opts.spell && isElusive(m)) continue;
      if (spec.filter && !spec.filter(m)) continue;
      ts.push({ kind: 'minion', iid: m.iid });
    }
  }
  if (spec.domain.endsWith('Character')) {
    const open = (p: PlayerId) => !spec.heroes || spec.heroes(state.players[p]);
    if (spec.domain !== 'friendlyCharacter' && open(other(player))) ts.push({ kind: 'hero', player: other(player) });
    if (spec.domain !== 'enemyCharacter' && open(player)) ts.push({ kind: 'hero', player });
  }
  if (spec.demonHeroes) for (const p of [0, 1] as PlayerId[]) if (state.players[p].heroPowerId === 'VAN_EX1_tk33') ts.push({ kind: 'hero', player: p });
  return ts;
}
