import type { CardClass } from '../engine/types';
import type { EraId } from './eras';

// `winRate` is the percentage of games won against the other decks of the era, 50 games each, bot against bot (commit c468ed6 for
// The Grand Tournament, 570f164 for Whispers of the Old Gods).
// It belongs to these exact lists: leave it out when a list changes, until the decks have played again.
export interface Opponent { id: string; heroClass: CardClass; era: EraId; winRate?: number; cards: readonly string[]; }

export type Tier = 'S' | 'A' | 'B' | 'C' | 'D';
// S from 55%, then a tier for every 5 points down.
export const tierOf = (winRate: number): Tier => (winRate >= 55 ? 'S' : winRate >= 50 ? 'A' : winRate >= 45 ? 'B' : winRate >= 40 ? 'C' : 'D');

const SPELLED: Record<string, string> = { cthun: "C'Thun", nzoth: "N'Zoth", yogg: 'Yogg' };
// "totem-shaman" is the Totem Shaman.
export const opponentName = (id: string): string => id.split('-').map((word) => SPELLED[word] ?? word[0].toUpperCase() + word.slice(1)).join(' ');

const list = (...rows: [id: string, copies: number][]): string[] => rows.flatMap(([id, n]) => Array<string>(n).fill(id));

// Three per class: two for The Grand Tournament, the first chosen by the owner, and one for Whispers of the Old Gods. The hero's name is the opponent's.
export const OPPONENTS: readonly Opponent[] = [
  // StrifeCro's Totem Shaman of August 2015, hearthstonetopdecks.com/decks/strifecros-grand-tournament-midrange-totem-shaman
  { id: 'totem-shaman', heroClass: 'SHAMAN', era: 'TGT', winRate: 54.2, cards: list(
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
  // Xixo's Mech Shaman of August 2015, hearthstonetopdecks.com/decks/xixos-archon-league-w-5-aggro-mech-shaman
  { id: 'mech-shaman', heroClass: 'SHAMAN', era: 'TGT', winRate: 39.3, cards: list(
    ['VAN_EX1_245', 1], // Earth Shock
    ['VAN_EX1_238', 2], // Lightning Bolt
    ['VAN_CS2_045', 2], // Rockbiter Weapon
    ['GVG_013', 2], // Cogmaster
    ['GVG_038', 2], // Crackle
    ['GVG_085', 2], // Annoy-o-Tron
    ['GVG_006', 2], // Mechwarper
    ['GVG_037', 2], // Whirling Zap-o-matic
    ['VAN_EX1_241', 2], // Lava Burst
    ['GVG_036', 2], // Powermace
    ['GVG_044', 2], // Spider Tank
    ['BRM_012', 2], // Fireguard Destroyer
    ['GVG_078', 1], // Mechanical Yeti
    ['GVG_096', 2], // Piloted Shredder
    ['VAN_EX1_567', 2], // Doomhammer
    ['FP1_030', 1], // Loatheb
    ['VAN_EX1_116', 1], // Leeroy Jenkins
  ) },
  // Hoej's Control Shaman of August 2016, hearthstonetopdecks.com/decks/hoejs-control-shaman-hearthstone-eu-summer-prelims-2016
  { id: 'control-shaman', heroClass: 'SHAMAN', era: 'OG', winRate: 41.5, cards: list(
    ['AT_053', 1], // Ancestral Knowledge
    ['VAN_CS2_038', 2], // Ancestral Spirit
    ['BRM_011', 2], // Lava Shock
    ['OG_206', 2], // Stormcrack
    ['AT_051', 2], // Elemental Destruction
    ['VAN_CS2_053', 2], // Far Sight
    ['AT_048', 2], // Healing Wave
    ['VAN_EX1_246', 2], // Hex
    ['VAN_EX1_259', 2], // Lightning Storm
    ['VAN_EX1_575', 1], // Mana Tide Totem
    ['OG_024', 1], // Flamewreathed Faceless
    ['VAN_EX1_250', 2], // Earth Elemental
    ['OG_209', 1], // Hallazeal the Ascended
    ['VAN_EX1_564', 2], // Faceless Manipulator
    ['BRM_028', 1], // Emperor Thaurissan
    ['OG_028', 2], // Thing from Below
    ['OG_153', 2], // Bog Creeper
    ['OG_340', 1], // Soggoth the Slitherer
  ) },
  // Reynad's Dragon Priest of August 2015, hearthstonetopdecks.com/decks/reynads-grand-tournament-dragon-priest
  { id: 'dragon-priest', heroClass: 'PRIEST', era: 'TGT', winRate: 59.9, cards: list(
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
  // Trump's Control Priest of August 2015, hearthstonetopdecks.com/decks/trumps-season-17-control-priest
  { id: 'control-priest', heroClass: 'PRIEST', era: 'TGT', winRate: 53.2, cards: list(
    ['VAN_EX1_621', 2], // Circle of Healing
    ['GVG_012', 1], // Light of the Naaru
    ['VAN_CS2_235', 2], // Northshire Cleric
    ['VAN_CS2_004', 2], // Power Word: Shield
    ['FP1_001', 2], // Zombie Chow
    ['VAN_NEW1_020', 2], // Wild Pyromancer
    ['VAN_EX1_622', 1], // Shadow Word: Death
    ['VAN_EX1_339', 1], // Thoughtsteal
    ['FP1_023', 2], // Dark Cultist
    ['FP1_009', 2], // Deathlord
    ['VAN_CS2_181', 2], // Injured Blademaster
    ['VAN_EX1_334', 1], // Shadow Madness
    ['VAN_EX1_591', 2], // Auchenai Soulpriest
    ['VAN_CS1_112', 1], // Holy Nova
    ['FP1_012', 2], // Sludge Belcher
    ['VAN_EX1_091', 2], // Cabal Shadow Priest
    ['GVG_008', 1], // Lightbomb
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['VAN_EX1_572', 1], // Ysera
  ) },
  // FlepS's C'Thun Priest of May 2016, hearthstonetopdecks.com/decks/flepss-season-26-wotog-standard-priest-cthun
  { id: 'cthun-priest', heroClass: 'PRIEST', era: 'OG', winRate: 47.3, cards: list(
    ['VAN_EX1_621', 2], // Circle of Healing
    ['AT_055', 2], // Flash Heal
    ['VAN_CS2_235', 2], // Northshire Cleric
    ['VAN_CS2_004', 2], // Power Word: Shield
    ['OG_281', 2], // Beckoner of Evil
    ['VAN_EX1_622', 1], // Shadow Word: Death
    ['LOE_077', 1], // Brann Bronzebeard
    ['OG_162', 1], // Disciple of C'Thun
    ['OG_286', 2], // Twilight Elder
    ['VAN_EX1_591', 2], // Auchenai Soulpriest
    ['OG_283', 2], // C'Thun's Chosen
    ['OG_334', 1], // Hooded Acolyte
    ['VAN_CS1_112', 2], // Holy Nova
    ['OG_096', 1], // Twilight Darkmender
    ['VAN_EX1_091', 1], // Cabal Shadow Priest
    ['LOE_104', 2], // Entomb
    ['AT_132', 1], // Justicar Trueheart
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['OG_131', 1], // Twin Emperor Vek'lor
    ['OG_280', 1], // C'Thun
  ) },
  // Rdu's Secrets Paladin of August 2015, hearthstonetopdecks.com/decks/rdus-grand-tournament-secrets-paladin
  { id: 'secrets-paladin', heroClass: 'PALADIN', era: 'TGT', winRate: 61.9, cards: list(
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
  // Chakki's Aggro Paladin of August 2015, hearthstonetopdecks.com/decks/chakkis-archon-league-w-5-aggro-paladin
  { id: 'aggro-paladin', heroClass: 'PALADIN', era: 'TGT', winRate: 43.6, cards: list(
    ['VAN_CS2_087', 2], // Blessing of Might
    ['VAN_CS2_188', 2], // Abusive Sergeant
    ['VAN_EX1_008', 2], // Argent Squire
    ['VAN_EX1_029', 2], // Leper Gnome
    ['VAN_CS2_146', 2], // Southsea Deckhand
    ['VAN_EX1_010', 2], // Worgen Infiltrator
    ['GVG_058', 2], // Shielded Minibot
    ['VAN_NEW1_019', 2], // Knife Juggler
    ['VAN_CS2_203', 2], // Ironbeak Owl
    ['VAN_EX1_349', 2], // Divine Favor
    ['GVG_061', 2], // Muster for Battle
    ['VAN_EX1_089', 2], // Arcane Golem
    ['VAN_CS2_092', 2], // Blessing of Kings
    ['VAN_CS2_093', 2], // Consecration
    ['VAN_CS2_097', 2], // Truesilver Champion
  ) },
  // Turna's N'Zoth Paladin of May 2016, hearthstonetopdecks.com/decks/turnas-nzoth-paladin-hearthstone-eu-spring-prelims-2016
  { id: 'nzoth-paladin', heroClass: 'PALADIN', era: 'OG', winRate: 53, cards: list(
    ['OG_198', 2], // Forbidden Healing
    ['VAN_EX1_619', 2], // Equality
    ['VAN_EX1_066', 1], // Acidic Swamp Ooze
    ['VAN_NEW1_021', 2], // Doomsayer
    ['VAN_NEW1_020', 2], // Wild Pyromancer
    ['VAN_EX1_382', 2], // Aldor Peacekeeper
    ['VAN_EX1_007', 2], // Acolyte of Pain
    ['VAN_EX1_556', 1], // Harvest Golem
    ['VAN_CS2_093', 2], // Consecration
    ['LOE_017', 2], // Keeper of Uldaman
    ['VAN_CS2_097', 2], // Truesilver Champion
    ['OG_272', 2], // Twilight Summoner
    ['BRM_001', 2], // Solemn Vigil
    ['VAN_EX1_110', 1], // Cairne Bloodhoof
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['VAN_EX1_354', 1], // Lay on Hands
    ['OG_229', 1], // Ragnaros, Lightlord
    ['VAN_EX1_383', 1], // Tirion Fordring
    ['OG_133', 1], // N'Zoth, the Corruptor
  ) },
  // Eloise's Dragon Druid of August 2015, hearthstonetopdecks.com/decks/eloises-grand-tournament-dragon-druid
  { id: 'dragon-druid', heroClass: 'DRUID', era: 'TGT', winRate: 55.2, cards: list(
    ['VAN_EX1_169', 2], // Innervate
    ['VAN_CS2_013', 2], // Wild Growth
    ['VAN_EX1_154', 2], // Wrath
    ['AT_038', 2], // Darnassus Aspirant
    ['AT_044', 1], // Mulch
    ['VAN_EX1_005', 1], // Big Game Hunter
    ['VAN_CS2_012', 2], // Swipe
    ['VAN_EX1_166', 2], // Keeper of the Grove
    ['AT_017', 2], // Twilight Guardian
    ['VAN_EX1_165', 2], // Druid of the Claw
    ['VAN_EX1_284', 2], // Azure Drake
    ['BRM_034', 2], // Blackwing Corruptor
    ['AT_112', 2], // Master Jouster
    ['VAN_EX1_178', 2], // Ancient of War
    ['AT_123', 1], // Chillmaw
    ['AT_045', 1], // Aviana
    ['VAN_EX1_561', 1], // Alexstrasza
    ['VAN_EX1_572', 1], // Ysera
  ) },
  // Varranis' Token Druid of August 2015, hearthstonetopdecks.com/decks/varranis-grand-tournament-token-druid
  { id: 'token-druid', heroClass: 'DRUID', era: 'TGT', winRate: 48.4, cards: list(
    ['VAN_EX1_169', 2], // Innervate
    ['AT_037', 2], // Living Roots
    ['AT_038', 2], // Darnassus Aspirant
    ['AT_042', 2], // Druid of the Saber
    ['VAN_EX1_160', 2], // Power of the Wild
    ['FP1_002', 2], // Haunted Creeper
    ['VAN_NEW1_019', 2], // Knife Juggler
    ['VAN_CS2_011', 2], // Savage Roar
    ['VAN_CS2_012', 2], // Swipe
    ['VAN_EX1_166', 2], // Keeper of the Grove
    ['VAN_NEW1_026', 2], // Violet Teacher
    ['VAN_EX1_165', 2], // Druid of the Claw
    ['VAN_EX1_571', 2], // Force of Nature
    ['VAN_NEW1_008', 2], // Ancient of Lore
    ['GVG_110', 1], // Dr. Boom
    ['VAN_EX1_573', 1], // Cenarius
  ) },
  // Caster's C'Thun Druid of June 2016, hearthstonetopdecks.com/decks/casters-cthun-druid-hct-asia-pacific-spring-championship-2016
  { id: 'cthun-druid', heroClass: 'DRUID', era: 'OG', winRate: 54, cards: list(
    ['VAN_EX1_169', 2], // Innervate
    ['AT_037', 2], // Living Roots
    ['VAN_CS2_013', 2], // Wild Growth
    ['VAN_EX1_154', 2], // Wrath
    ['OG_281', 1], // Beckoner of Evil
    ['LOE_077', 1], // Brann Bronzebeard
    ['OG_162', 2], // Disciple of C'Thun
    ['OG_286', 2], // Twilight Elder
    ['VAN_CS2_012', 2], // Swipe
    ['OG_044', 1], // Fandral Staghelm
    ['OG_188', 2], // Klaxxi Amber-Weaver
    ['OG_202', 1], // Mire Keeper
    ['VAN_EX1_164', 2], // Nourish
    ['VAN_EX1_284', 2], // Azure Drake
    ['OG_293', 2], // Dark Arakkoa
    ['VAN_EX1_178', 2], // Ancient of War
    ['OG_131', 1], // Twin Emperor Vek'lor
    ['OG_280', 1], // C'Thun
  ) },
  // Orange's Midrange Hunter of August 2015, hearthstonetopdecks.com/decks/oranges-grand-tournament-midrange-hunter
  { id: 'midrange-hunter', heroClass: 'HUNTER', era: 'TGT', winRate: 45.3, cards: list(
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
  // Jab's Face Hunter of September 2015, hearthstonetopdecks.com/decks/jabs-season-18-tgt-face-hunter
  { id: 'face-hunter', heroClass: 'HUNTER', era: 'TGT', winRate: 43.2, cards: list(
    ['VAN_CS2_188', 2], // Abusive Sergeant
    ['VAN_EX1_008', 1], // Argent Squire
    ['VAN_EX1_029', 2], // Leper Gnome
    ['VAN_EX1_610', 2], // Explosive Trap
    ['GVG_043', 1], // Glaivezooka
    ['BRM_013', 2], // Quick Shot
    ['FP1_002', 2], // Haunted Creeper
    ['VAN_NEW1_019', 2], // Knife Juggler
    ['AT_084', 2], // Lance Carrier
    ['FP1_004', 2], // Mad Scientist
    ['VAN_CS2_203', 1], // Ironbeak Owl
    ['VAN_NEW1_031', 2], // Animal Companion
    ['VAN_EX1_536', 2], // Eaglehorn Bow
    ['VAN_EX1_539', 2], // Kill Command
    ['VAN_EX1_538', 2], // Unleash the Hounds
    ['VAN_EX1_089', 1], // Arcane Golem
    ['AT_087', 2], // Argent Horserider
  ) },
  // J4CKIECHAN's N'Zoth Hunter of August 2016, hearthstonetopdecks.com/decks/j4ckiechans-nzoth-hunter-august-2016-season-29
  { id: 'nzoth-hunter', heroClass: 'HUNTER', era: 'OG', winRate: 52.8, cards: list(
    ['OG_179', 2], // Fiery Bat
    ['VAN_EX1_012', 1], // Bloodmage Thalnos
    ['VAN_NEW1_021', 2], // Doomsayer
    ['AT_058', 2], // King's Elekk
    ['BRM_013', 2], // Quick Shot
    ['VAN_EX1_609', 2], // Snipe
    ['VAN_NEW1_031', 2], // Animal Companion
    ['VAN_EX1_617', 2], // Deadly Shot
    ['AT_056', 2], // Powershot
    ['OG_216', 2], // Infested Wolf
    ['VAN_DS1_183', 2], // Multi-Shot
    ['VAN_EX1_284', 2], // Azure Drake
    ['OG_309', 1], // Princess Huhuran
    ['VAN_EX1_534', 2], // Savannah Highmane
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['OG_211', 2], // Call of the Wild
    ['OG_133', 1], // N'Zoth, the Corruptor
  ) },
  // Amaz's Tempo Mage of August 2015, hearthstonetopdecks.com/decks/amazs-grand-tournament-tempo-mage
  { id: 'tempo-mage', heroClass: 'MAGE', era: 'TGT', winRate: 53.4, cards: list(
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
  // Zalae's Mech Mage of February 2015, hearthstonetopdecks.com/decks/zalaes-esl-grand-final-mech-mage
  { id: 'mech-mage', heroClass: 'MAGE', era: 'TGT', winRate: 59.2, cards: list(
    ['GVG_082', 2], // Clockwork Gnome
    ['GVG_013', 2], // Cogmaster
    ['VAN_CS2_024', 2], // Frostbolt
    ['GVG_085', 2], // Annoy-o-Tron
    ['FP1_004', 2], // Mad Scientist
    ['GVG_006', 2], // Mechwarper
    ['GVG_002', 2], // Snowchugger
    ['VAN_EX1_556', 1], // Harvest Golem
    ['VAN_EX1_294', 2], // Mirror Entity
    ['GVG_044', 2], // Spider Tank
    ['GVG_102', 1], // Tinkertown Technician
    ['VAN_CS2_029', 2], // Fireball
    ['GVG_004', 2], // Goblin Blastmage
    ['GVG_078', 1], // Mechanical Yeti
    ['GVG_096', 2], // Piloted Shredder
    ['FP1_030', 1], // Loatheb
    ['VAN_EX1_559', 1], // Archmage Antonidas
    ['GVG_110', 1], // Dr. Boom
  ) },
  // Abar's Reno Mage, rank 1 Legend in May 2016, hearthstonetopdecks.com/decks/abars-rank-1-legend-reno-mage-decklist-guide-standard-may-2016-season-26
  { id: 'reno-mage', heroClass: 'MAGE', era: 'OG', winRate: 51.5, cards: list(
    ['OG_086', 1], // Forbidden Flame
    ['AT_004', 1], // Arcane Blast
    ['VAN_CS2_024', 1], // Frostbolt
    ['VAN_EX1_066', 1], // Acidic Swamp Ooze
    ['VAN_EX1_012', 1], // Bloodmage Thalnos
    ['VAN_NEW1_021', 1], // Doomsayer
    ['VAN_EX1_096', 1], // Loot Hoarder
    ['VAN_CS2_023', 1], // Arcane Intellect
    ['LOE_002', 1], // Forgotten Torch
    ['VAN_CS2_026', 1], // Frost Nova
    ['VAN_EX1_295', 1], // Ice Block
    ['VAN_EX1_007', 1], // Acolyte of Pain
    ['VAN_EX1_085', 1], // Mind Control Tech
    ['VAN_CS2_029', 1], // Fireball
    ['VAN_CS2_022', 1], // Polymorph
    ['VAN_CS2_033', 1], // Water Elemental
    ['VAN_EX1_043', 1], // Twilight Drake
    ['LOE_003', 1], // Ethereal Conjurer
    ['AT_001', 1], // Flame Lance
    ['VAN_EX1_284', 1], // Azure Drake
    ['VAN_EX1_558', 1], // Harrison Jones
    ['VAN_NEW1_041', 1], // Stampeding Kodo
    ['VAN_CS2_028', 1], // Blizzard
    ['BRM_028', 1], // Emperor Thaurissan
    ['LOE_011', 1], // Reno Jackson
    ['VAN_EX1_559', 1], // Archmage Antonidas
    ['VAN_CS2_032', 1], // Flamestrike
    ['VAN_EX1_249', 1], // Baron Geddon
    ['VAN_EX1_298', 1], // Ragnaros the Firelord
    ['VAN_EX1_561', 1], // Alexstrasza
  ) },
  // Hyped's Midrange Rogue of March 2015, hearthstonetopdecks.com/decks/hypeds-kpl-w-4-midrange-rogue
  { id: 'midrange-rogue', heroClass: 'ROGUE', era: 'TGT', winRate: 46.1, cards: list(
    ['VAN_CS2_072', 2], // Backstab
    ['VAN_EX1_145', 1], // Preparation
    ['VAN_EX1_131', 1], // Defias Ringleader
    ['VAN_EX1_124', 2], // Eviscerate
    ['VAN_EX1_581', 2], // Sap
    ['VAN_EX1_012', 1], // Bloodmage Thalnos
    ['VAN_EX1_129', 2], // Fan of Knives
    ['VAN_EX1_613', 1], // Edwin VanCleef
    ['VAN_EX1_134', 2], // SI:7 Agent
    ['VAN_CS2_117', 2], // Earthen Ring Farseer
    ['VAN_EX1_005', 1], // Big Game Hunter
    ['GVG_096', 2], // Piloted Shredder
    ['VAN_CS2_179', 1], // Sen'jin Shieldmasta
    ['GVG_069', 1], // Antique Healbot
    ['VAN_EX1_284', 2], // Azure Drake
    ['FP1_030', 1], // Loatheb
    ['FP1_012', 1], // Sludge Belcher
    ['GVG_028', 1], // Trade Prince Gallywix
    ['VAN_EX1_002', 1], // The Black Knight
    ['VAN_CS2_077', 1], // Sprint
    ['GVG_110', 1], // Dr. Boom
    ['FP1_013', 1], // Kel'Thuzad
  ) },
  // Kolento's Oil Rogue of June 2015, hearthstonetopdecks.com/decks/kolentos-season-15-oil-rogue
  { id: 'oil-rogue', heroClass: 'ROGUE', era: 'TGT', winRate: 36.4, cards: list(
    ['VAN_CS2_072', 2], // Backstab
    ['VAN_EX1_145', 2], // Preparation
    ['VAN_CS2_074', 2], // Deadly Poison
    ['VAN_CS2_146', 1], // Southsea Deckhand
    ['VAN_CS2_233', 2], // Blade Flurry
    ['VAN_EX1_012', 1], // Bloodmage Thalnos
    ['VAN_EX1_124', 2], // Eviscerate
    ['VAN_EX1_581', 2], // Sap
    ['VAN_CS2_117', 2], // Earthen Ring Farseer
    ['VAN_EX1_129', 2], // Fan of Knives
    ['VAN_EX1_134', 2], // SI:7 Agent
    ['GVG_096', 2], // Piloted Shredder
    ['GVG_022', 2], // Tinker's Sharpsword Oil
    ['VAN_NEW1_026', 1], // Violet Teacher
    ['VAN_EX1_284', 2], // Azure Drake
    ['FP1_030', 1], // Loatheb
    ['VAN_CS2_077', 2], // Sprint
  ) },
  // Fyrzabre's N'Zoth and C'Thun Rogue of the Americas Spring Prelims, May 2016, hearthstonetopdecks.com/decks/fyrzabres-nzothcthun-rogue-hearthstone-americas-spring-prelims-2016
  { id: 'deathrattle-rogue', heroClass: 'ROGUE', era: 'OG', winRate: 38.3, cards: list(
    ['VAN_CS2_072', 2], // Backstab
    ['VAN_EX1_144', 1], // Shadowstep
    ['VAN_CS2_074', 2], // Deadly Poison
    ['VAN_EX1_124', 2], // Eviscerate
    ['VAN_EX1_581', 1], // Sap
    ['LOE_046', 2], // Huge Toad
    ['OG_330', 2], // Undercity Huckster
    ['VAN_EX1_129', 1], // Fan of Knives
    ['OG_176', 2], // Shadow Strike
    ['VAN_CS2_117', 1], // Earthen Ring Farseer
    ['VAN_EX1_134', 2], // SI:7 Agent
    ['LOE_019', 2], // Unearthed Raptor
    ['OG_249', 1], // Infested Tauren
    ['LOE_012', 2], // Tomb Pillager
    ['VAN_EX1_284', 1], // Azure Drake
    ['OG_295', 1], // Cult Apothecary
    ['OG_291', 1], // Shadowcaster
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['OG_282', 1], // Blade of C'Thun
    ['OG_280', 1], // C'Thun
    ['OG_133', 1], // N'Zoth, the Corruptor
  ) },
  // Orange's Dragon Warrior of August 2015, hearthstonetopdecks.com/decks/oranges-grand-tournament-dragon-warrior
  { id: 'dragon-warrior', heroClass: 'WARRIOR', era: 'TGT', winRate: 58.6, cards: list(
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
  // Kitkatz's Control Warrior of August 2015, hearthstonetopdecks.com/decks/kitkatzs-tgt-season-17-control-warrior
  { id: 'control-warrior', heroClass: 'WARRIOR', era: 'TGT', winRate: 45.5, cards: list(
    ['VAN_CS2_108', 2], // Execute
    ['VAN_EX1_410', 2], // Shield Slam
    ['VAN_EX1_402', 2], // Armorsmith
    ['VAN_EX1_603', 2], // Cruel Taskmaster
    ['VAN_CS2_106', 2], // Fiery War Axe
    ['AT_064', 1], // Bash
    ['VAN_EX1_606', 1], // Shield Block
    ['VAN_EX1_005', 1], // Big Game Hunter
    ['VAN_EX1_007', 2], // Acolyte of Pain
    ['FP1_021', 2], // Death's Bite
    ['VAN_EX1_407', 1], // Brawl
    ['VAN_EX1_558', 1], // Harrison Jones
    ['FP1_012', 2], // Sludge Belcher
    ['GVG_053', 2], // Shieldmaiden
    ['BRM_028', 1], // Emperor Thaurissan
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['AT_132', 1], // Justicar Trueheart
    ['GVG_110', 1], // Dr. Boom
    ['VAN_EX1_414', 1], // Grommash Hellscream
    ['VAN_EX1_561', 1], // Alexstrasza
    ['VAN_EX1_572', 1], // Ysera
  ) },
  // Nostam's Pirate Warrior of the Americas Spring Preliminaries, May 2016, hearthstonetopdecks.com/decks/nostams-aggro-pirate-warrior-hearthstone-americas-spring-prelims-2016
  { id: 'pirate-warrior', heroClass: 'WARRIOR', era: 'OG', winRate: 51.2, cards: list(
    ['LOE_076', 1], // Sir Finley Mrrgglton
    ['OG_312', 2], // N'Zoth's First Mate
    ['VAN_CS2_146', 2], // Southsea Deckhand
    ['VAN_EX1_409', 2], // Upgrade!
    ['VAN_CS2_105', 2], // Heroic Strike
    ['VAN_CS2_106', 2], // Fiery War Axe
    ['VAN_NEW1_018', 2], // Bloodsail Raider
    ['VAN_NEW1_023', 2], // Faerie Dragon
    ['OG_315', 2], // Bloodsail Cultist
    ['VAN_EX1_604', 2], // Frothing Berserker
    ['AT_087', 2], // Argent Horserider
    ['VAN_EX1_408', 2], // Mortal Strike
    ['VAN_NEW1_022', 2], // Dread Corsair
    ['VAN_NEW1_011', 2], // Kor'kron Elite
    ['VAN_EX1_116', 1], // Leeroy Jenkins
    ['VAN_CS2_112', 2], // Arcanite Reaper
  ) },
  // Zoo Warlock, the owner's own list
  { id: 'zoolock', heroClass: 'WARLOCK', era: 'TGT', winRate: 54.8, cards: list(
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
  // Trump's Demon Handlock of August 2015, hearthstonetopdecks.com/decks/trumps-onog-tgt-demon-handlock
  { id: 'demon-handlock', heroClass: 'WARLOCK', era: 'TGT', winRate: 41.9, cards: list(
    ['VAN_EX1_302', 2], // Mortal Coil
    ['VAN_EX1_045', 2], // Ancient Watcher
    ['GVG_015', 2], // Darkbomb
    ['VAN_EX1_058', 2], // Sunfury Protector
    ['VAN_CS2_203', 1], // Ironbeak Owl
    ['VAN_EX1_005', 1], // Big Game Hunter
    ['VAN_EX1_093', 2], // Defender of Argus
    ['VAN_CS2_062', 1], // Hellfire
    ['VAN_EX1_303', 1], // Shadowflame
    ['VAN_EX1_043', 2], // Twilight Drake
    ['FP1_022', 2], // Voidcaller
    ['GVG_069', 2], // Antique Healbot
    ['VAN_EX1_310', 1], // Doomguard
    ['BRM_028', 1], // Emperor Thaurissan
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['GVG_110', 1], // Dr. Boom
    ['VAN_EX1_323', 1], // Lord Jaraxxus
    ['GVG_021', 1], // Mal'Ganis
    ['VAN_EX1_105', 2], // Mountain Giant
    ['VAN_EX1_620', 2], // Molten Giant
  ) },
  // AKAWonder's C'Thun Renolock of May 2016, hearthstonetopdecks.com/decks/akawonders-cthun-renolock-hearthstone-eu-spring-prelims-2016
  { id: 'cthun-renolock', heroClass: 'WARLOCK', era: 'OG', winRate: 60.5, cards: list(
    ['VAN_EX1_302', 1], // Mortal Coil
    ['VAN_EX1_066', 1], // Acidic Swamp Ooze
    ['OG_281', 1], // Beckoner of Evil
    ['LOE_023', 1], // Dark Peddler
    ['VAN_NEW1_021', 1], // Doomsayer
    ['VAN_EX1_005', 1], // Big Game Hunter
    ['LOE_077', 1], // Brann Bronzebeard
    ['BRM_005', 1], // Demonwrath
    ['OG_162', 1], // Disciple of C'Thun
    ['VAN_CS2_117', 1], // Earthen Ring Farseer
    ['BRM_006', 1], // Imp Gang Boss
    ['VAN_CS2_057', 1], // Shadow Bolt
    ['OG_286', 1], // Twilight Elder
    ['OG_283', 1], // C'Thun's Chosen
    ['VAN_EX1_093', 1], // Defender of Argus
    ['VAN_CS2_062', 1], // Hellfire
    ['VAN_EX1_303', 1], // Shadowflame
    ['VAN_EX1_048', 1], // Spellbreaker
    ['VAN_EX1_043', 1], // Twilight Drake
    ['OG_321', 1], // Crazed Worshipper
    ['OG_295', 1], // Cult Apothecary
    ['BRM_028', 1], // Emperor Thaurissan
    ['LOE_011', 1], // Reno Jackson
    ['VAN_EX1_309', 1], // Siphon Soul
    ['VAN_EX1_016', 1], // Sylvanas Windrunner
    ['OG_131', 1], // Twin Emperor Vek'lor
    ['OG_255', 1], // Doomcaller
    ['VAN_EX1_312', 1], // Twisting Nether
    ['VAN_EX1_323', 1], // Lord Jaraxxus
    ['OG_280', 1], // C'Thun
  ) },
];
