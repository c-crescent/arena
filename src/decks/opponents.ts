import type { CardClass } from '../engine/types';

export interface Opponent { id: string; heroClass: CardClass; cards: readonly string[]; }

export const list = (...rows: [id: string, copies: number][]): string[] => rows.flatMap(([id, n]) => Array<string>(n).fill(id));

// Chosen by the owner. The hero's name is the opponent's.
export const OPPONENTS: readonly Opponent[] = [
  // StrifeCro's Totem Shaman of August 2015, hearthstonetopdecks.com/decks/strifecros-grand-tournament-midrange-totem-shaman
  { id: 'totem-shaman', heroClass: 'SHAMAN', cards: list(
    ['VAN_EX1_244', 1], // Totemic Might
    ['VAN_CS2_045', 2], // Rockbiter Weapon
    ['FP1_001', 2], // Zombie Chow
    ['VAN_EX1_565', 2], // Flametongue Totem
    ['AT_052', 2], // Totem Golem
    ['FP1_002', 2], // Haunted Creeper
    ['AT_046', 2], // Tuskarr Totemic
    ['VAN_EX1_248', 2], // Feral Spirit
    ['VAN_EX1_246', 2], // Hex
    ['VAN_EX1_259', 2], // Lightning Storm
    ['VAN_EX1_093', 1], // Defender of Argus
    ['GVG_096', 2], // Piloted Shredder
    ['AT_049', 2], // Thunder Bluff Valiant
    ['VAN_EX1_284', 2], // Azure Drake
    ['VAN_CS2_042', 2], // Fire Elemental
    ['GVG_110', 1], // Dr. Boom
    ['VAN_NEW1_010', 1], // Al'Akir the Windlord
  ) },
  // Reynad's Dragon Priest of August 2015, hearthstonetopdecks.com/decks/reynads-grand-tournament-dragon-priest
  { id: 'dragon-priest', heroClass: 'PRIEST', cards: list(
    ['VAN_CS1_130', 2], // Holy Smite
    ['VAN_CS2_235', 2], // Northshire Cleric
    ['VAN_CS2_004', 2], // Power Word: Shield
    ['BRM_004', 2], // Twilight Whelp
    ['AT_116', 2], // Wyrmrest Agent
    ['VAN_EX1_622', 1], // Shadow Word: Death
    ['FP1_023', 2], // Dark Cultist
    ['GVG_010', 2], // Velen's Chosen
    ['BRM_033', 2], // Blackwing Technician
    ['BRM_020', 1], // Dragonkin Sorcerer
    ['AT_017', 2], // Twilight Guardian
    ['VAN_CS1_112', 2], // Holy Nova
    ['VAN_EX1_284', 2], // Azure Drake
    ['BRM_034', 2], // Blackwing Corruptor
    ['GVG_014', 1], // Vol'jin
    ['AT_123', 1], // Chillmaw
    ['BRM_029', 1], // Rend Blackhand
    ['VAN_EX1_572', 1], // Ysera
  ) },
];
