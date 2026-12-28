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

// Also chosen by the owner, but not offered in the game until the opponent knows how to play them.
export const UPCOMING: readonly Opponent[] = [
  // Rdu's Secrets Paladin of August 2015, hearthstonetopdecks.com/decks/rdus-grand-tournament-secrets-paladin
  { id: 'secrets-paladin', heroClass: 'PALADIN', cards: list(
    ['FP1_020', 2], // Avenge
    ['AT_073', 2], // Competitive Spirit
    ['VAN_EX1_130', 2], // Noble Sacrifice
    ['VAN_EX1_136', 2], // Redemption
    ['VAN_EX1_080', 2], // Secretkeeper
    ['GVG_058', 2], // Shielded Minibot
    ['FP1_002', 2], // Haunted Creeper
    ['VAN_NEW1_019', 2], // Knife Juggler
    ['FP1_004', 2], // Mad Scientist
    ['GVG_061', 2], // Muster for Battle
    ['VAN_CS2_093', 2], // Consecration
    ['VAN_CS2_097', 2], // Truesilver Champion
    ['GVG_096', 2], // Piloted Shredder
    ['FP1_012', 2], // Sludge Belcher
    ['AT_079', 2], // Mysterious Challenger
  ) },
  // Amnesiac's Midrange Druid of August 2015, hearthstonetopdecks.com/decks/amnesiacs-grand-tournament-midrange-fast-druid
  { id: 'fast-druid', heroClass: 'DRUID', cards: list(
    ['VAN_EX1_169', 2], // Innervate
    ['AT_037', 1], // Living Roots
    ['AT_038', 2], // Darnassus Aspirant
    ['VAN_CS2_013', 2], // Wild Growth
    ['VAN_EX1_154', 2], // Wrath
    ['VAN_CS2_011', 2], // Savage Roar
    ['VAN_CS2_012', 2], // Swipe
    ['VAN_EX1_166', 2], // Keeper of the Grove
    ['VAN_CS2_182', 2], // Chillwind Yeti
    ['GVG_096', 2], // Piloted Shredder
    ['VAN_EX1_165', 2], // Druid of the Claw
    ['VAN_EX1_284', 2], // Azure Drake
    ['FP1_030', 1], // Loatheb
    ['VAN_EX1_571', 2], // Force of Nature
    ['BRM_028', 1], // Emperor Thaurissan
    ['VAN_NEW1_008', 2], // Ancient of Lore
    ['GVG_110', 1], // Dr. Boom
  ) },
  // Orange's Midrange Hunter of August 2015, hearthstonetopdecks.com/decks/oranges-grand-tournament-midrange-hunter
  { id: 'midrange-hunter', heroClass: 'HUNTER', cards: list(
    ['VAN_CS2_084', 1], // Hunter's Mark
    ['FP1_011', 2], // Webspinner
    ['AT_060', 1], // Bear Trap
    ['VAN_EX1_611', 2], // Freezing Trap
    ['AT_058', 2], // King's Elekk
    ['BRM_013', 1], // Quick Shot
    ['FP1_002', 2], // Haunted Creeper
    ['FP1_004', 2], // Mad Scientist
    ['VAN_CS2_203', 1], // Ironbeak Owl
    ['VAN_NEW1_031', 2], // Animal Companion
    ['VAN_EX1_536', 2], // Eaglehorn Bow
    ['VAN_EX1_539', 2], // Kill Command
    ['VAN_EX1_538', 1], // Unleash the Hounds
    ['VAN_DS1_070', 2], // Houndmaster
    ['GVG_096', 2], // Piloted Shredder
    ['FP1_030', 1], // Loatheb
    ['VAN_EX1_028', 1], // Stranglethorn Tiger
    ['VAN_EX1_534', 2], // Savannah Highmane
    ['GVG_110', 1], // Dr. Boom
  ) },
  // Amaz's Tempo Mage of August 2015, hearthstonetopdecks.com/decks/amazs-grand-tournament-tempo-mage
  { id: 'tempo-mage', heroClass: 'MAGE', cards: list(
    ['VAN_NEW1_012', 2], // Mana Wyrm
    ['GVG_001', 2], // Flamecannon
    ['VAN_CS2_024', 2], // Frostbolt
    ['VAN_EX1_608', 2], // Sorcerer's Apprentice
    ['GVG_003', 2], // Unstable Portal
    ['FP1_004', 2], // Mad Scientist
    ['VAN_CS2_023', 2], // Arcane Intellect
    ['AT_002', 2], // Effigy
    ['BRM_002', 2], // Flamewaker
    ['VAN_EX1_294', 1], // Mirror Entity
    ['VAN_EX1_005', 1], // Big Game Hunter
    ['VAN_CS2_029', 2], // Fireball
    ['FP1_012', 2], // Sludge Belcher
    ['BRM_028', 1], // Emperor Thaurissan
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['VAN_EX1_559', 1], // Archmage Antonidas
    ['VAN_CS2_032', 2], // Flamestrike
    ['AT_009', 1], // Rhonin
  ) },
  // Firebat's Spider Rogue of August 2015, hearthstonetopdecks.com/decks/firebats-grand-tournament-spider-rogue
  { id: 'spider-rogue', heroClass: 'ROGUE', cards: list(
    ['VAN_CS2_074', 2], // Deadly Poison
    ['VAN_CS2_233', 2], // Blade Flurry
    ['VAN_EX1_124', 2], // Eviscerate
    ['VAN_EX1_581', 1], // Sap
    ['VAN_EX1_012', 1], // Bloodmage Thalnos
    ['VAN_EX1_129', 2], // Fan of Knives
    ['AT_035', 2], // Beneath the Grounds
    ['VAN_EX1_133', 1], // Perdition's Blade
    ['VAN_EX1_134', 2], // SI:7 Agent
    ['VAN_EX1_050', 2], // Coldlight Oracle
    ['VAN_CS2_117', 2], // Earthen Ring Farseer
    ['VAN_EX1_005', 1], // Big Game Hunter
    ['FP1_026', 2], // Anub'ar Ambusher
    ['AT_111', 2], // Refreshment Vendor
    ['VAN_EX1_284', 2], // Azure Drake
    ['FP1_012', 2], // Sludge Belcher
    ['GVG_110', 1], // Dr. Boom
    ['AT_036', 1], // Anub'arak
  ) },
  // Orange's Dragon Warrior of August 2015, hearthstonetopdecks.com/decks/oranges-grand-tournament-dragon-warrior
  { id: 'dragon-warrior', heroClass: 'WARRIOR', cards: list(
    ['VAN_CS2_108', 1], // Execute
    ['VAN_EX1_410', 2], // Shield Slam
    ['AT_071', 2], // Alexstrasza's Champion
    ['VAN_CS2_106', 2], // Fiery War Axe
    ['AT_064', 1], // Bash
    ['VAN_EX1_606', 2], // Shield Block
    ['BRM_033', 2], // Blackwing Technician
    ['VAN_EX1_005', 1], // Big Game Hunter
    ['FP1_021', 2], // Death's Bite
    ['AT_017', 2], // Twilight Guardian
    ['VAN_EX1_284', 2], // Azure Drake
    ['BRM_034', 2], // Blackwing Corruptor
    ['GVG_053', 2], // Shieldmaiden
    ['BRM_028', 1], // Emperor Thaurissan
    ['AT_123', 1], // Chillmaw
    ['GVG_110', 1], // Dr. Boom
    ['VAN_EX1_414', 1], // Grommash Hellscream
    ['VAN_EX1_561', 1], // Alexstrasza
    ['VAN_EX1_572', 1], // Ysera
    ['AT_072', 1], // Varian Wrynn
  ) },
  // Zoo Warlock, the owner's own list
  { id: 'zoolock', heroClass: 'WARLOCK', cards: list(
    ['VAN_EX1_308', 1], // Soulfire
    ['VAN_CS2_188', 2], // Abusive Sergeant
    ['VAN_EX1_319', 2], // Flame Imp
    ['VAN_EX1_316', 2], // Power Overwhelming
    ['VAN_CS2_065', 2], // Voidwalker
    ['VAN_EX1_162', 1], // Dire Wolf Alpha
    ['FP1_002', 2], // Haunted Creeper
    ['VAN_NEW1_019', 2], // Knife Juggler
    ['FP1_007', 2], // Nerubian Egg
    ['VAN_EX1_556', 2], // Harvest Golem
    ['BRM_006', 2], // Imp Gang Boss
    ['VAN_EX1_046', 2], // Dark Iron Dwarf
    ['VAN_EX1_093', 2], // Defender of Argus
    ['GVG_045', 1], // Imp-losion
    ['VAN_EX1_310', 2], // Doomguard
    ['GVG_110', 1], // Dr. Boom
    ['VAN_EX1_586', 2], // Sea Giant
  ) },
];
