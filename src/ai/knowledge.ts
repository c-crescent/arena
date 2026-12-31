import { cardPool, DEFAULT_POOL, draftRarity } from '../draft/cardPool';
import { cardWeight, draftWeight, RARITY_MIX } from '../draft/arena';
import { cardDef, POOL_SETS } from '../engine/data';
import type { CardClass, CardDef, PoolId } from '../engine/types';

// What any card in hand is worth.
export const CARD = 1.5;
export const COIN = 'VAN_GAME_002';
// Given to the enemy by Curse of Rafaam: 2 damage at the start of each turn until 2 mana gets rid of it.
export const CURSED = 'LOE_007t';
export const EERIE_STATUE = 'LOE_107', ANIMATED_ARMOR = 'LOE_119', CURSED_BLADE = 'LOE_118', RENO = 'LOE_011', ANYFIN = 'LOE_026';
export const CTHUN = 'OG_280', DOOMSAYER = 'OG_200', NIGHTMARE = 'OG_271', SWARMER = 'OG_034', DRAGONLORD = 'OG_317';
// With all 10 Mana Crystals it gives Excess Mana, a free card draw.
export const WILD_GROWTH = 'VAN_CS2_013';
export const MAX_CRYSTALS = 10;

const CLASS_SECRETS: Partial<Record<CardClass, string[]>> = {
  MAGE: ['FP1_018', 'VAN_EX1_287', 'VAN_EX1_289', 'VAN_EX1_294', 'VAN_EX1_295', 'VAN_tt_010', 'AT_002'],
  HUNTER: ['VAN_EX1_533', 'VAN_EX1_554', 'VAN_EX1_609', 'VAN_EX1_610', 'VAN_EX1_611', 'AT_060', 'LOE_021'],
  PALADIN: ['FP1_020', 'VAN_EX1_130', 'VAN_EX1_132', 'VAN_EX1_136', 'VAN_EX1_379', 'AT_073', 'LOE_027'],
};

export const HARD_REMOVAL = new Set([
  'VAN_CS2_022', 'VAN_EX1_246', 'VAN_CS2_076', 'VAN_EX1_622', 'VAN_CS2_234', 'VAN_CS2_108', 'VAN_EX1_309',
  'VAN_EX1_617', 'VAN_EX1_161', 'VAN_CS1_113', 'VAN_EX1_581', 'GVG_031', 'GVG_052', 'GVG_047',
  'AT_001', 'AT_005', 'AT_025', 'AT_044', 'LOE_104',
  'OG_081', 'OG_086', 'OG_176',
]);

export const AREA_DAMAGE = new Set([
  'VAN_CS2_032', 'VAN_CS2_028', 'VAN_CS2_025', 'VAN_CS2_093', 'VAN_CS1_112', 'VAN_CS2_062', 'VAN_EX1_259',
  'VAN_CS2_012', 'VAN_NEW1_007', 'VAN_EX1_129', 'VAN_EX1_400', 'VAN_CS2_233', 'VAN_EX1_407', 'VAN_EX1_312',
  'VAN_EX1_303', 'VAN_EX1_619', 'VAN_DS1_183', 'VAN_EX1_251', 'VAN_CS2_114', 'FP1_019', 'GVG_008',
  'BRM_005', 'BRM_015', 'AT_051', 'AT_078', 'LOE_111',
  'OG_100', 'OG_116', 'OG_239',
]);

// Spells whose worth is the minions they summon, so an opening hand counts them as minions of their cost.
export const SPELL_BODIES = new Set(['VAN_EX1_160', 'VAN_EX1_248', 'VAN_NEW1_031', 'GVG_061']);

// Buffs for one turn that only pay off with a board ready to attack.
export const TEAM_BUFFS = new Set(['VAN_CS2_011', 'VAN_CS2_046']);

// Cards that wait for something worth their effect, by how much more they are worth in hand than any card.
export const HELD: Record<string, number> = { LOE_017: 1.5, LOE_113: 1.5, LOEA16_3: 2, LOEA16_4: 2, LOEA16_5: 2, OG_086: 3, OG_101: 1.5, OG_104: 1.5, OG_114: 1.5, OG_176: 1.5, OG_198: 2 };

// Cards shuffled into the bot's own deck, by what they are worth until drawn.
export const IN_DECK: Record<string, number> = { LOE_002t: 1.2, LOE_019t: 1.5, LOE_019t2: 2, LOE_110t: -2 };

// Damage a card can put on a hero, straight or through the bot's own hero attacking.
export const BURN: Record<string, number> = {
  VAN_CS2_029: 6, VAN_EX1_279: 10, VAN_CS2_024: 3, VAN_EX1_277: 3, VAN_CS2_031: 4, VAN_DS1_185: 2, VAN_EX1_539: 3,
  VAN_EX1_124: 4, VAN_CS2_075: 3, VAN_EX1_137: 2, VAN_EX1_241: 5, VAN_EX1_238: 3, VAN_CS2_037: 1, VAN_CS2_008: 1,
  VAN_EX1_173: 5, VAN_CS2_012: 4, VAN_CS2_094: 3, VAN_EX1_384: 8, VAN_DS1_233: 5, VAN_CS1_130: 2, VAN_EX1_624: 5,
  VAN_EX1_308: 4, VAN_CS2_061: 2, VAN_EX1_320: 3, VAN_EX1_408: 4, VAN_EX1_278: 1, VAN_CS2_093: 2, VAN_CS1_112: 2,
  VAN_EX1_570: 4, VAN_CS2_105: 4, VAN_CS2_005: 2, VAN_EX1_593: 3, VAN_CS2_150: 2, VAN_CS2_141: 1, VAN_CS2_189: 1, VAN_CS2_042: 3,
  GVG_015: 3, GVG_038: 4, GVG_073: 3, GVG_009: 3, BRM_003: 4, BRM_011: 2, BRM_013: 3, BRM_030t: 4,
  AT_037: 2, AT_064: 3, AT_087: 2,
  LOE_002: 3, LOE_002t: 6, OG_047: 4, OG_061: 1, OG_080f: 2,
};

// Burn with no other target. Nothing is gained by holding it once the mana is there.
export const FACE_ONLY = new Set(['VAN_CS2_075', 'VAN_EX1_137', 'VAN_DS1_233']);

// What each class can plausibly do to a board: the mana it needs and the damage it deals to every minion.
export const CLASS_SWEEPS: Record<string, [mana: number, damage: number][]> = {
  MAGE: [[2, 1], [6, 2], [7, 4]], PALADIN: [[4, 2]], PRIEST: [[5, 2]], WARLOCK: [[4, 3]], DRUID: [[4, 1], [5, 2]],
  SHAMAN: [[3, 2]], ROGUE: [[3, 1]], WARRIOR: [[1, 1]], HUNTER: [],
};

// Damage from hand each class can plausibly aim at a hero: the mana it needs and the damage.
export const CLASS_BURST: Record<string, [mana: number, damage: number][]> = {
  MAGE: [[2, 3], [4, 6]], HUNTER: [[1, 2], [3, 5]], ROGUE: [[1, 3], [2, 4]], SHAMAN: [[1, 3], [3, 5]],
  WARLOCK: [[0, 4]], DRUID: [[3, 4]], WARRIOR: [[2, 3], [5, 5]], PALADIN: [[4, 4]], PRIEST: [[2, 5]],
};

export const POWER_DAMAGE: Record<string, number> = {
  AT_050t: 2, AT_132_DRUID: 2, AT_132_HUNTER: 3, AT_132_MAGE: 2, AT_132_ROGUE: 2,
  BRM_027p: 8, VAN_HERO_03bp: 1, VAN_HERO_05bp: 2, VAN_HERO_06bp: 1, VAN_HERO_08bp: 1, SHADOWFORM_1: 2, SHADOWFORM_2: 3,
};

export const best = (table: [number, number][] | undefined, mana: number): number =>
  Math.max(0, ...(table ?? []).filter(([cost]) => cost <= mana).map(([, n]) => n));

// Minions that grow, or make others grow or pay off, for as long as they live.
export const ENGINES: Record<string, number> = {
  VAN_EX1_565: 3, VAN_EX1_162: 2, VAN_CS2_222: 3, VAN_CS2_122: 3, VAN_NEW1_033: 2, VAN_EX1_507: 3, VAN_DS1_175: 2,
  VAN_NEW1_012: 3, VAN_EX1_044: 3, VAN_CS2_235: 3, VAN_NEW1_019: 3, VAN_EX1_095: 4, VAN_NEW1_026: 4, VAN_EX1_001: 2,
  VAN_EX1_604: 2, VAN_EX1_402: 2, VAN_EX1_575: 4, VAN_EX1_004: 2, VAN_NEW1_037: 2, VAN_EX1_614: 5, VAN_EX1_298: 7,
  VAN_EX1_572: 6, VAN_EX1_559: 6, VAN_EX1_597: 3, VAN_EX1_102: 3, VAN_NEW1_038: 4, VAN_EX1_249: 5, VAN_EX1_509: 2,
  VAN_EX1_531: 2, VAN_tt_004: 2, VAN_CS2_237: 3, VAN_EX1_084: 3, VAN_DS1_178: 3, VAN_EX1_608: 3, VAN_EX1_315: 3,
  VAN_EX1_076: 1, VAN_EX1_055: 1, VAN_EX1_080: 1, VAN_EX1_341: 2, VAN_EX1_557: 3, VAN_NEW1_009: 1, VAN_CS2_051: 0,
  VAN_EX1_350: 5, VAN_EX1_563: 4, VAN_EX1_058: 0, VAN_CS2_059: 2, VAN_EX1_274: 2, VAN_NEW1_040: 4,
  FP1_013: 6, FP1_010: 4, FP1_005: 2, FP1_031: 2, FP1_028: 1, FP1_027: 1, FP1_008: 1,
  GVG_006: 3, GVG_021: 6, GVG_027: 3, GVG_028: 4, GVG_039: 2, GVG_040: 2, GVG_049: 3, GVG_062: 1, GVG_067: 1, GVG_068: 2,
  GVG_072: 1, GVG_075: 2, GVG_087: 2, GVG_089: 1, GVG_094: 1, GVG_103: 2, GVG_104: 2, GVG_106: 2, GVG_111: 3, GVG_116: 4,
  GVG_117: 3, GVG_118: 6, GVG_122: 2,
  BRM_002: 2, BRM_006: 2, BRM_016: 1, BRM_019: 3, BRM_020: 1, BRM_022: 2, BRM_028: 5, BRM_031: 5,
  AT_012: 4, AT_018: 6, AT_029: 1, AT_045: 4, AT_049: 3, AT_063: 3, AT_063t: 3, AT_075: 2, AT_076: 4, AT_080: 2,
  AT_082: 1, AT_085: 3, AT_089: 1, AT_090: 4, AT_099: 4, AT_113: 3, AT_119: 2, AT_127: 3,
  LOE_009: 3, LOE_010: 1, LOE_016: 3, LOE_018: 2, LOE_053: 1, LOE_077: 2, LOE_086: 3, LOE_119: 3,
  AT_003: 1, AT_006: 1, AT_008: 3, AT_014: 2, AT_027: 3, AT_031: 1, AT_039: 1, AT_066: 1, AT_083: 1, AT_100: 3, AT_121: 1,
  OG_042: 8, OG_044: 2, OG_082: 1, OG_085: 3, OG_113: 2, OG_209: 2, OG_229: 4, OG_290: 1, OG_300: 2, OG_303: 1, OG_308: 2, OG_310: 2,
  OG_313: 2, OG_318: 2, OG_322: 1, OG_338: -2,
};

// What a minion leaves its owner when it dies: bodies, cards or buffs, less what it gives the enemy.
export const DEATHRATTLES: Record<string, number> = {
  BRM_027: -3,
  AT_009: 3, AT_019: 3, AT_036: 6, AT_036t: 0, AT_038: -1, AT_050: 2, AT_123: 0, AT_128: 2,
  VAN_EX1_012: 1.5, VAN_EX1_016: 5, VAN_EX1_029: 1, VAN_EX1_096: 1.5, VAN_EX1_097: 1, VAN_EX1_110: 7, VAN_EX1_383: 5,
  VAN_EX1_534: 5, VAN_EX1_556: 2.5, VAN_EX1_577: -2, FP1_024: 0.5, FP1_026: -0.5, GVG_076: 0.5, GVG_078: 0.5,
  FP1_002: 4, FP1_007: 6, FP1_012: 3, FP1_011: 1.5, FP1_023: 2, FP1_022: 2, FP1_004: 1.5, FP1_014: 2, FP1_015: 2,
  FP1_001: -1.5, FP1_029: -1.5, FP1_009: -4,
  GVG_035: 3, GVG_082: 1.5, GVG_096: 3, GVG_105: 5, GVG_110t: 2.5, GVG_114: 7, GVG_115: 1.5,
  LOE_012: 1.5, LOE_046: 0.5, LOE_050: 2, LOE_061: 2, LOE_089: 7, LOE_105: 1.5,
  OG_045: 1.5, OG_080: 1.2, OG_109: 1.5, OG_120: 2, OG_147: -2.5, OG_151: 0.5, OG_158: 0.7, OG_179: 1, OG_216: 4, OG_221: 1, OG_241: 2,
  OG_249: 3, OG_256: 2, OG_267: 1, OG_272: 8, OG_317: 0, OG_323: 1.5, OG_330: 1.5, OG_335: 1.5,
};

// The stats a Deathrattle leaves its owner: bodies, buffs or a weapon. Random minions count as an average one of their cost.
export const DEATHRATTLE_STATS: Record<string, number> = {
  VAN_EX1_110: 9, VAN_EX1_383: 8, VAN_EX1_534: 8, VAN_EX1_556: 3,
  FP1_002: 4, FP1_007: 8, FP1_012: 3, FP1_023: 3,
  GVG_096: 4, GVG_105: 8, GVG_114: 10, AT_019: 2, AT_036: 8,
  LOE_050: 3, LOE_061: 6, LOE_089: 12, OG_158: 2, OG_216: 4, OG_241: 2, OG_249: 4, OG_272: 10,
};

// The same for weapons: a body, or the weapon back in hand.
export const WEAPON_LEAVES: Record<string, number> = { OG_031: 4, OG_033: 1.5 };

// Cards that turn all the Mana left into minions, by the Mana they are worth waiting for.
export const WHOLE_TURN: Record<string, number> = { OG_051: 4, OG_101: 4, OG_114: 4 };

// Spells that fill the board, by how many minions they summon.
export const FILLS: Record<string, number> = { OG_211: 3, OG_273: 5 };

// Minions that react to what is played after them.
export const PLAY_TRIGGERS = new Set([
  'VAN_NEW1_019', 'VAN_EX1_044', 'VAN_NEW1_026', 'VAN_EX1_095', 'VAN_NEW1_012', 'VAN_EX1_614', 'VAN_CS2_237', 'VAN_EX1_084',
  'VAN_EX1_080', 'VAN_EX1_258', 'VAN_EX1_055', 'VAN_EX1_608', 'VAN_EX1_559', 'VAN_EX1_509',
  'GVG_006', 'GVG_025', 'GVG_062', 'GVG_075', 'GVG_104', 'GVG_117', 'BRM_002', 'BRM_020',
  'AT_029', 'AT_045', 'AT_061', 'AT_075', 'AT_121',
  'LOE_016', 'LOE_018', 'LOE_053', 'LOE_077', 'LOE_086',
  'OG_044', 'OG_082', 'OG_085', 'OG_113', 'OG_209', 'OG_303', 'OG_310', 'OG_313', 'OG_322',
]);

// Minions whose place in the line changes what they or their neighbours do.
export const ADJACENCY_AURAS = new Set(['VAN_EX1_162', 'VAN_EX1_565', 'GVG_122']);
export const ADJACENCY_BATTLECRIES = new Set(['VAN_EX1_584', 'VAN_EX1_093', 'VAN_EX1_058', 'VAN_EX1_304']);

export const WEAPON_CLASSES = new Set<CardClass>(['WARRIOR', 'PALADIN', 'ROGUE', 'SHAMAN', 'HUNTER']);
export const FLOOD_CLASSES = new Set<CardClass>(['PALADIN', 'SHAMAN', 'WARLOCK', 'HUNTER']);

const pools = new Map<string, { id: string; upTo: number }[]>();

// The secrets a class could have set, given the pool the game was drafted from.
export function classSecrets(cls: CardClass, pool?: PoolId): string[] {
  const sets = POOL_SETS[pool ?? DEFAULT_POOL] ?? POOL_SETS.CLASSIC;
  return (CLASS_SECRETS[cls] ?? []).filter((id) => sets.includes(cardDef(id).set ?? ''));
}

// A card a member of this class could plausibly hold, drawn with the odds the draft offers it. A deck built for
// Constructed was never drafted, so its cards get no newest-set boost.
export function likelyCard(cls: CardClass, roll: number, from: PoolId = DEFAULT_POOL, drafted = true): string {
  const key = `${cls}:${from}:${drafted}`;
  let pool = pools.get(key);
  if (!pool) {
    const cards = cardPool(cls, from);
    const weight = (c: CardDef) => (drafted ? draftWeight(c, from) : cardWeight(c));
    const perRarity = new Map<string, number>();
    for (const c of cards) perRarity.set(draftRarity(c), (perRarity.get(draftRarity(c)) ?? 0) + weight(c));
    let total = 0;
    pool = cards.map((c) => ({ id: c.id, upTo: (total += weight(c) * RARITY_MIX[draftRarity(c)] / perRarity.get(draftRarity(c))!) }));
    pools.set(key, pool);
  }
  const at = roll * pool[pool.length - 1].upTo;
  return (pool.find((c) => at < c.upTo) ?? pool[pool.length - 1]).id;
}

export const isSecretCard = (id: string): boolean => (cardDef(id).mechanics ?? []).includes('SECRET');

export const hasInspire = (id: string): boolean => (cardDef(id).mechanics ?? []).includes('INSPIRE');

// What a better Hero Power is worth over the one the class starts with.
export const POWER_VALUE: Record<string, number> = {
  AT_050t: 3, AT_132_DRUID: 4, AT_132_HUNTER: 4, AT_132_MAGE: 5, AT_132_PALADIN: 5, AT_132_PRIEST: 4, AT_132_ROGUE: 4,
  AT_132_SHAMAN: 4, AT_132_WARLOCK: 4, AT_132_WARRIOR: 4,
};
