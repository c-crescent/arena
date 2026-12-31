// Pure. Which cards have an animation of their own, by name; spectacle.ts draws them. Every other card looks like its magic (looks.ts).
// A card's id may stand in more than one table: Holy Nova's damage and a Battlecry, say.

const table = <Move extends string>(moves: Record<Move, string>): Map<string, Move> => {
  const found = new Map<string, Move>();
  for (const [move, ids] of Object.entries(moves) as [Move, string][]) for (const id of ids.split(' ')) {
    if (found.has(id)) throw new Error(`${id} has two animations, ${found.get(id)} and ${move}`);
    found.set(id, move);
  }
  return found;
};

// On its way to one target, which it hurts or destroys.
export type StrikeMove = 'fireball' | 'pyroblast' | 'meteor' | 'lava' | 'dragonfire' | 'lance' | 'drain' | 'coil' | 'soulfire' | 'doomRune' | 'holyFire' | 'hammer' | 'wings'
  | 'mindBlast' | 'moonfire' | 'star' | 'claws' | 'jaws' | 'rocks' | 'snipe' | 'backstab' | 'assassinate' | 'eviscerate' | 'axe' | 'shieldSlam' | 'mortalStrike'
  | 'crush' | 'skull' | 'pain' | 'eyeBeam' | 'bomb' | 'boulder' | 'cannonball' | 'tentacle' | 'sawblade' | 'stampede' | 'vaporize';
export const STRIKES = table<StrikeMove>({
  fireball: 'VAN_CS2_029 LOE_002 LOE_002t',
  pyroblast: 'VAN_EX1_279',
  meteor: 'VAN_EX1_298 BRM_027p',
  lava: 'VAN_EX1_241 BRM_011 OG_086 VAN_CS2_042',
  dragonfire: 'VAN_EX1_561 BRM_003 BRM_034 BRM_029',
  lance: 'VAN_CS2_031 AT_001 OG_081',
  drain: 'VAN_CS2_061 VAN_EX1_309 VAN_NEW1_003 AT_025',
  coil: 'VAN_EX1_302',
  soulfire: 'VAN_EX1_308 AT_022',
  doomRune: 'VAN_EX1_320 VAN_EX1_596 GVG_019 AT_023',
  holyFire: 'VAN_EX1_624 VAN_EX1_365',
  hammer: 'VAN_CS2_094',
  wings: 'VAN_EX1_384',
  mindBlast: 'VAN_DS1_233',
  moonfire: 'VAN_CS2_008 VAN_EX1_166',
  star: 'VAN_EX1_173',
  claws: 'VAN_CS2_012 VAN_EX1_578',
  jaws: 'VAN_EX1_539 VAN_NEW1_017 AT_044',
  rocks: 'VAN_EX1_245',
  snipe: 'VAN_EX1_609 VAN_EX1_617 VAN_EX1_005 GVG_120',
  backstab: 'VAN_CS2_072 VAN_EX1_134 AT_030',
  assassinate: 'VAN_CS2_076 GVG_047 OG_176',
  eviscerate: 'VAN_EX1_124 VAN_CS2_075',
  axe: 'VAN_CS2_108 VAN_EX1_002',
  shieldSlam: 'VAN_EX1_410 AT_064',
  mortalStrike: 'VAN_EX1_408',
  crush: 'GVG_052 VAN_EX1_391 VAN_EX1_603 VAN_EX1_607',
  skull: 'VAN_EX1_622',
  pain: 'VAN_CS2_234',
  eyeBeam: 'OG_280 OG_162 OG_282',
  bomb: 'VAN_EX1_082 GVG_090 GVG_099 GVG_110t GVG_004',
  boulder: 'VAN_EX1_102',
  cannonball: 'GVG_075',
  tentacle: 'AT_103',
  sawblade: 'GVG_050',
  stampede: 'VAN_NEW1_041',
  vaporize: 'VAN_EX1_594',
});

// Everything it hurts or destroys at once.
export type AreaMove = 'flamestrike' | 'blizzard' | 'arcaneExplosion' | 'holyNova' | 'hellfire' | 'knives' | 'bladeFlurry' | 'whirlwind' | 'fireBlast' | 'shadowBlast' | 'arcaneBlast'
  | 'dreamBlast' | 'storm' | 'elements' | 'lightbomb' | 'cataclysm' | 'doomsday' | 'brawl' | 'thorns' | 'horror' | 'starfall' | 'cone' | 'cleave' | 'explosiveShot';
export const AREAS = table<AreaMove>({
  flamestrike: 'VAN_CS2_032',
  blizzard: 'VAN_CS2_028',
  arcaneExplosion: 'VAN_CS2_025',
  holyNova: 'VAN_CS1_112',
  hellfire: 'VAN_CS2_062 VAN_CS2_064 BRM_005',
  knives: 'VAN_EX1_129',
  bladeFlurry: 'VAN_CS2_233',
  whirlwind: 'VAN_EX1_400 BRM_015 FP1_021 OG_149',
  fireBlast: 'VAN_EX1_610 VAN_EX1_249 VAN_NEW1_020 GVG_076 GVG_007 AT_063t OG_083',
  shadowBlast: 'VAN_EX1_097 FP1_024 VAN_EX1_303 AT_123 OG_151 OG_161',
  arcaneBlast: 'OG_120',
  dreamBlast: 'VAN_DREAM_02',
  storm: 'VAN_EX1_259',
  elements: 'AT_051',
  lightbomb: 'GVG_008',
  cataclysm: 'VAN_NEW1_030',
  doomsday: 'VAN_NEW1_021',
  brawl: 'VAN_EX1_407 AT_078',
  thorns: 'FP1_019',
  horror: 'OG_100',
  starfall: 'VAN_NEW1_007',
  cone: 'VAN_EX1_275',
  cleave: 'VAN_CS2_114',
  explosiveShot: 'VAN_EX1_537',
});

// Cards that hurt nothing: spells as they are cast, secrets as they go off, and Battlecries after the shout.
export type CastMove = 'kings' | 'might' | 'wisdom' | 'protection' | 'markOfTheWild' | 'shieldWord' | 'divineSpirit' | 'innerFire' | 'velen' | 'coldBlood' | 'rockbiter' | 'windfury'
  | 'totem' | 'champion' | 'humility' | 'huntersMark' | 'beast' | 'corruption' | 'overwhelming' | 'rage' | 'tentacles' | 'sheep' | 'boar' | 'hex' | 'mindControl' | 'banana' | 'hat'
  | 'handsOn' | 'naturesTouch' | 'bloodlust' | 'roar' | 'shout' | 'forest' | 'evolve' | 'bubbles' | 'smoke' | 'conceal' | 'vanish' | 'nova' | 'chill' | 'equality' | 'dispel' | 'flareUp' | 'dizzy' | 'book'
  | 'sprint' | 'mana' | 'growth' | 'thief' | 'tracks' | 'shieldBlock' | 'bravery' | 'horn' | 'treeOfLife' | 'shadowform' | 'counterspell' | 'iceBlock' | 'iceBarrier' | 'freezingTrap'
  | 'bearTrap' | 'mirror' | 'spores' | 'bananas' | 'acid' | 'rock';
export const CASTS = table<CastMove>({
  kings: 'VAN_CS2_092 AT_074 LOEA16_3',
  might: 'VAN_CS2_087 OG_223',
  wisdom: 'VAN_EX1_363',
  protection: 'VAN_EX1_371',
  markOfTheWild: 'VAN_CS2_009 VAN_EX1_155 OG_048',
  shieldWord: 'VAN_CS2_004 AT_013',
  divineSpirit: 'VAN_CS2_236',
  innerFire: 'VAN_CS1_129',
  velen: 'GVG_010',
  coldBlood: 'VAN_CS2_073',
  rockbiter: 'VAN_CS2_045',
  windfury: 'VAN_CS2_039',
  totem: 'VAN_CS2_038 VAN_CS2_041 OG_023',
  champion: 'VAN_EX1_355',
  humility: 'VAN_EX1_360 VAN_EX1_379',
  huntersMark: 'VAN_CS2_084',
  beast: 'VAN_EX1_549',
  corruption: 'VAN_CS2_063 VAN_DREAM_05',
  overwhelming: 'VAN_EX1_316 AT_024',
  rage: 'VAN_CS2_104 VAN_CS2_103',
  tentacles: 'OG_094',
  sheep: 'VAN_CS2_022',
  boar: 'AT_005',
  hex: 'VAN_EX1_246',
  mindControl: 'VAN_CS1_113 VAN_EX1_334',
  banana: 'EX1_014t',
  hat: 'LOE_105',
  handsOn: 'VAN_EX1_354 VAN_CS2_089 OG_198',
  naturesTouch: 'VAN_CS2_007 AT_048',
  bloodlust: 'VAN_CS2_046',
  roar: 'VAN_CS2_011 OG_047',
  shout: 'VAN_NEW1_036',
  forest: 'VAN_EX1_158 VAN_EX1_160 VAN_EX1_571',
  evolve: 'OG_027',
  bubbles: 'LOE_026 LOE_113',
  smoke: 'VAN_EX1_144 OG_080c',
  conceal: 'VAN_EX1_128',
  vanish: 'VAN_NEW1_004',
  nova: 'VAN_CS2_026',
  chill: 'PART_005',
  equality: 'VAN_EX1_619',
  dispel: 'VAN_EX1_626',
  flareUp: 'VAN_EX1_544',
  dizzy: 'VAN_EX1_581',
  book: 'VAN_CS2_023 OG_090',
  sprint: 'VAN_CS2_077 VAN_EX1_392',
  mana: 'VAN_GAME_002 GVG_028t VAN_EX1_169',
  growth: 'VAN_CS2_013 VAN_EX1_164 AT_043',
  thief: 'VAN_CS2_003 VAN_EX1_339 AT_033 VAN_EX1_345',
  tracks: 'VAN_DS1_184',
  shieldBlock: 'VAN_EX1_606',
  bravery: 'VAN_CS2_105 VAN_CS2_005 VAN_EX1_570',
  horn: 'VAN_NEW1_031 VAN_EX1_538 OG_211',
  treeOfLife: 'GVG_033',
  shadowform: 'VAN_EX1_625 OG_104',
  counterspell: 'VAN_EX1_287 VAN_tt_010',
  iceBlock: 'VAN_EX1_295',
  iceBarrier: 'VAN_EX1_289',
  freezingTrap: 'VAN_EX1_611',
  bearTrap: 'AT_060',
  mirror: 'VAN_EX1_294 VAN_CS2_027 GVG_005',
  spores: 'FP1_030',
  bananas: 'VAN_EX1_014',
  acid: 'VAN_EX1_066 VAN_EX1_558',
  rock: 'VAN_PRO_001',
});
export const ANSWERS_SPELL = new Set(['VAN_EX1_287', 'VAN_tt_010']); // the spell never does what it set out to

// Minions that another card brings, by the minion.
export type ArrivalMove = 'grow' | 'spirit' | 'rush' | 'split' | 'inLight' | 'portal' | 'emerge' | 'splash' | 'swoop' | 'ooze' | 'drift' | 'assemble';
export const ARRIVALS = table<ArrivalMove>({
  grow: 'VAN_EX1_tk9 VAN_EX1_tk9b EX1_573t FP1_019t AT_037t',
  spirit: 'VAN_EX1_tk11',
  rush: 'EX1_538t OG_061t VAN_NEW1_032 VAN_NEW1_033 VAN_NEW1_034 EX1_160t VAN_CS2_boar CS2_boar',
  split: 'VAN_CS2_mirror VAN_tt_010a',
  inLight: 'VAN_CS2_101t CS2_101t VAN_EX1_130a',
  portal: 'VAN_EX1_598 BRM_006t GVG_045t VAN_TU4e_002t TU4e_002t',
  emerge: 'OG_114a AT_036t FP1_007t',
  splash: 'PRO_001at OG_006a',
  swoop: 'EX1_116t BRM_022t',
  ooze: 'OG_202c OG_249a OG_314b FP1_012t OG_156a',
  drift: 'OG_195c',
  assemble: 'GVG_110t EX1_025t VAN_skele21 GVG_111t',
});
