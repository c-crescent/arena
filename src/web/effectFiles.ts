// Blizzard's interface and spell sounds, as file names on hearthstone.wiki.gg, each picked by hand.
// The wiki does not list them on the card pages, so there is no build script for these.
import type { Sound } from './sound';

// What an interface sound is replaced by; one of several is picked at random. The others keep their own recording.
export const INTERFACE: Partial<Record<Sound, string[]>> = {
  hover: ['Card mouse over'],
  select: ['Collection manager place card in deck'],
  unselect: ['Collection manager pick up card'],
  draw: ['FX GameStart20 CardDealSingle'],
  shuffle: ['FX GameStart30 CardReplaceSingle'],
  coin: ['FX MulliganCoin03 CoinFlip'],
  mana: ['Mana crystal add'],
  refill: ['Mana crystal refresh'],
  overload: ['Card limit lock'],
  burn: ['PopUp Burns Away'],
  light: ['FX MinionSummon Drop'],
  medium: ['FX MinionSummonMedium Drop'],
  heavy: ['FX MinionSummonLarge Drop'],
  hit: ['FX Minion AttackImpact'],
  smash: ['FX Minion AttackImpactLarge'],
  slash: ['Shared ClawSlash Impact 1', 'Shared ClawSlash Impact 2'],
  break: ['Weapon Destruction 01'],
  death: ['Minion Death 01', 'Minion Death 02', 'Minion Death 03', 'Minion Death 04'],
  taunt: ['Taunt shield up'],
  bubble: ['Spell DivineShield target 1'],
  equip: ['Hero weapon draw'],
  armor: ['Shared Armor Equip 1'],
  secret: ['FX Secret Birth'],
  reveal: ['FX Secret Trigger'],
  fire: ['Shared Fire Impact'],
  frost: ['Shared Frost Impact 1'],
  frozen: ['Ice FrozenMinion Impact Sound'],
  arcane: ['Mage ArcaneMissiles Impact 1', 'Mage ArcaneMissiles Impact 2'],
  shadow: ['Warlock ShadowBolt Impact 1'],
  storm: ['Shared Lightning Impact 1'],
  fel: ['Shared FireblastImpactGreen 1'],
  arrow: ['Arrow Targeted Impact 01', 'Arrow Targeted Impact 02', 'Arrow Targeted Impact 03'],
  holy: ['Spell holy damage heavy impact 1'],
  heal: ['Holy Heal Cast 01'],
  nature: ['Nature Impact Leaves 01 Sound'],
  turn: ['ALERT YourTurn 0v2'],
  victory: ['Victory jingle'],
  defeat: ['Defeat jingle'],
  shatter: ['Hero portrait explode 1'],
  button: ['Tiny button press 1'],
  end: ['FX EndTurn Down'], // also confirms the mulligan, as in Hearthstone
};

// Heard after an interface sound, this many milliseconds later: the button turning over after its click.
export const THEN: Partial<Record<Sound, { file: string; after: number }>> = { end: { file: 'FX EndTurnFlip', after: 100 } };

// Moments with no recording of their own here. When the wiki does not answer they use the one named by `instead`, or are silent.
// One of several files is picked at random. The files of a `screen` are fetched only once it is open, as they are large.
// A `soft` one is left out where a page cannot set how loud it is, as on iPhones.
interface Moment { file: string | string[]; volume: number; instead?: Sound; screen?: Screen; soft?: true; }
export type Screen = 'collection' | 'draft';
const table = <Name extends string>(moments: Record<Name, Moment>): Record<Name, Moment> => moments;
export const MOMENTS = table({
  buttonHover: { file: 'Small Mouseover', volume: 0.5 },
  enemyPass: { file: 'FX EndTurn Enemy', volume: 0.7 }, // the opponent handing the turn back
  battlecry: { file: 'Battlecry 1', volume: 0.6 }, // only when it does something
  joustWon: { file: 'Joust win stinger', volume: 0.8 }, // whoever plays it
  tauntLost: { file: 'Taunt shield break', volume: 0.6 }, // by Silence, for one
  weaponWorn: { file: 'Weapon Durability Hit 01', volume: 0.6 }, // loses durability without breaking
  discover: { file: 'Choice Discover FX Gears Sound', volume: 0.7 }, // the cards to choose from open
  reno: { file: 'RenoJackson Battlecry Start Short Sound', volume: 0.8 }, // heals his hero
  runts: { file: 'WobblingRunts CustomSpawn Sound', volume: 0.7 }, // fall apart into three
  cthun: { file: 'Cthun Ritual Sound', volume: 0.7 }, // grows, wherever he is
  yogg: { file: 'Yogg Saron CustomSummon Sound', volume: 0.8 }, // begins to cast
  tasty: { file: 'Boogeymonster Tasty Impact Sound', volume: 0.8 }, // has eaten a minion
  bananas: { file: 'Banana Impact Sound', volume: 0.7 },
  fandral: { file: 'Fandral CustomSummon Sound', volume: 0.7 },
  veknilash: { file: 'Veknilash CustomSpawn Sound', volume: 0.7 }, // joins his twin
  ancientOne: { file: 'AncientOne CustomSpawn Sound', volume: 0.8 }, // two Bloods become one
  gnoll: { file: 'CorruptedHogger CustomSpawn Sound', volume: 0.7 },
  slime: { file: 'SwampMuck CustomSpawn Sound', volume: 0.6 },
  portraitCracks: { file: 'Hero portrait crack 1', volume: 0.9 }, // a defeated hero, before the explosion

  // What you do in a match.
  refused: { file: 'UI no can do', volume: 0.6, instead: 'unselect' }, // an action the rules do not allow now
  pickUp: { file: 'FX MinionSummon01 DrawFromHand 01', volume: 0.5, instead: 'hover' }, // a card leaves the hand with the pointer
  putBack: { file: 'Card mouse away', volume: 0.5, instead: 'hover' }, // it returns, or aiming ends without a target
  playCard: { file: ['Play card from hand 1', 'Play card from hand 2', 'Play card from hand 3'], volume: 0.5 },
  spendMana: { file: 'Mana crystal expend', volume: 0.25, soft: true },
  lunge: { file: 'FX Minion AttackLaunch', volume: 0.5 },
  powerUsed: { file: 'Hero power icon flip off', volume: 0.4 },
  powerReady: { file: 'Hero power icon flip on', volume: 0.4 },
  fatigue: { file: ['Fatigue ReaperStrike 01', 'Fatigue ReaperStrike 02', 'Fatigue ReaperStrike 03'], volume: 0.8, instead: 'hit' },

  // Menus and panels.
  windowOpens: { file: 'Pop up dialogue window open', volume: 0.6, instead: 'button' },
  windowCloses: { file: 'Pop up dialogue window close', volume: 0.6, instead: 'button' },
  panelIn: { file: 'Hero panel slide on', volume: 0.5, instead: 'button' }, // the log, the enemy deck and the deck tracker
  panelOut: { file: 'Hero panel slide off', volume: 0.5, instead: 'button' },
  back: { file: 'Back Click', volume: 0.6, instead: 'button' },
  option: { file: 'UI MouseClick 01', volume: 0.6, instead: 'button' }, // a setting or filter changes

  // The Collection and Deck Building. The book opens as its screen does, so its sound is fetched with the rest.
  bookOpens: { file: 'Collection manager book open', volume: 0.6, instead: 'button' },
  bookCloses: { file: 'Collection manager book close', volume: 0.6, instead: 'button', screen: 'collection' },
  pageForward: { file: ['', ' 2', ' 3', ' 4'].map((n) => `Collection manager book page flip forward${n}`), volume: 0.6, instead: 'hover', screen: 'collection' },
  pageBack: { file: ['', ' 2', ' 3', ' 4'].map((n) => `Collection manager book page flip back${n}`), volume: 0.6, instead: 'hover', screen: 'collection' },
  deckDeleted: { file: 'Collection manager delete deck', volume: 0.6, instead: 'button', screen: 'collection' },
  deckHero: { file: 'Collection manager select hero', volume: 0.6, instead: 'select', screen: 'collection' },

  // The draft.
  draftHero: { file: 'Collection manager select hero', volume: 0.6, instead: 'select', screen: 'draft' },
  offer: { file: 'Forge normal card appears', volume: 0.4, screen: 'draft' }, // three cards to choose from
  draftPick: { file: ['Forge select card 1', 'Forge select card 2', 'Forge select card 3'], volume: 0.6, instead: 'select', screen: 'draft' },
  deckReady: { file: 'Forge commit deck', volume: 0.7, screen: 'draft' }, // the 30th card is in
});

// Minions heard as they appear, besides their own voice.
export const SUMMONED: Record<string, keyof typeof MOMENTS> = {
  LOE_089t: 'runts', OG_044: 'fandral', OG_319: 'veknilash', OG_173a: 'ancientOne', OG_318t: 'gnoll', OG_202c: 'slime', OG_249a: 'slime', OG_314b: 'slime',
};

// By card or hero power name: `cast` is heard as it is used, `hit` as it lands on what it hurts.
export const SPELLS: Record<string, { cast?: string; hit?: string }> = {
  'Ancestral Healing': { cast: 'Shaman AncestralHealing Impact' },
  'Animal Companion': { cast: 'Hunter Animal Companion' },
  'Arcane Explosion': { cast: 'Mage ArcaneExplosion AE 1' },
  'Arcane Intellect': { cast: 'Mage ArcaneIntellect Cast 1' },
  'Arcane Missiles': { hit: 'Mage ArcaneMissiles Impact 1' },
  'Armor Plating': { cast: 'Mech1 Minion ArmorPlating Sound 01' },
  'Ashbringer': { cast: 'Spell AshbringerImpact 1' },
  'Assassinate': { cast: 'Rogue Assassinate Impact 1' },
  'Astral Communion': { cast: 'AstralCommunion AoE Sound' },
  'Avenging Wrath': { cast: 'AvengingWrath cast' },
  'Blade Flurry': { cast: 'Rogue BladeFlurry Cast 1', hit: 'Rogue BladeFlurry Impact 1' },
  'Blessed Champion': { cast: 'Spell BlessedChampion target 1' },
  'Blessing of Kings': { cast: 'Spell BlessingOfKings target 1' },
  'Blessing of Might': { cast: 'Spell BlessingOfMight target 1' },
  'Blessing of Wisdom': { cast: 'Spell BlessingOfWisdom target 1' },
  'Bloodlust': { cast: 'Shaman Bloodlust Impact' },
  'Bouncing Blade': { hit: 'BouncingBlade FinalImpact Sound 01' },
  'Brawl': { cast: 'Brawl Start 01' },
  'Circle of Healing': { cast: 'CircleOfHealing cast' },
  'Commanding Shout': { cast: 'Rage CommandingShout Cast Horn Sound' },
  'Cone of Cold': { cast: 'Mage ConeOfCold Cast 1' },
  'Confuse': { cast: 'Confuse FX Sound' },
  'Consecration': { hit: 'Spell Consecration impact 1' },
  'Counterspell': { cast: 'Mage CounterSpell Cast 1' },
  'Dark Bargain': { cast: 'DarkBargain CustomDeath Sound 01' },
  'Dark Wispers': { cast: 'DarkWispers Summon cast' },
  'Darkbomb': { cast: 'Warlock Darkbomb Missile Sound 01', hit: 'Warlock Darkbomb Impact Sound 01' },
  'Deadly Poison': { cast: 'Rogue DeadlyPoison Impact 1' },
  'Drain Life': { cast: 'Warlock DrainLife Cast 1' },
  'Earth Shock': { hit: 'Shaman EarthShock Impact' },
  'Elemental Destruction': { cast: 'Lightning AE Idle ElementalDestruction Sound' },
  'Enter the Coliseum': { cast: 'EnterTheColiseum FX Sound' },
  'Equality': { cast: 'Spell Equality target 1' },
  'Eviscerate': { cast: 'Rogue Eviscerate Cast 1', hit: 'Rogue Eviscerate Impact 1' },
  'Explosive Shot': { hit: 'Arrow Explosive Shot Explode 01' },
  'Fan of Knives': { cast: 'Rogue FanOfKnives Cast 1', hit: 'Rogue FanOfKnives Impact 1' },
  'Far Sight': { cast: 'Shaman FarSight PreCast' },
  'Feign Death': { cast: 'FeignDeath trigger 1' },
  'Feral Spirit': { cast: 'FeralSpirit CustomSpawn 1' },
  'Fireball': { cast: 'FX FireballEvent01 BirthStart 01', hit: 'FX FireballEvent04 SpellImpact 01' },
  'Fireblast': { cast: 'Fireblast Missile Blue', hit: 'Fireblast Impact Blue' },
  'Fist of Jaraxxus': { hit: 'FistOfJaraxxus FX Impact Sound' },
  'Flame Lance': { cast: 'FlameLance Missile Sound' },
  'Flare': { cast: 'Hunter Flare Launch' },
  'Frost Nova': { cast: 'Mage FrostNova Cast 1' },
  'Hellfire': { cast: 'Warlock Hellfire Cast 1' },
  'Holy Fire': { hit: 'Spell holyfire target' },
  'Holy Light': { cast: 'Spell HolyLight cast 1' },
  'Holy Nova': { cast: 'Holy Nova cast' },
  'Holy Smite': { cast: 'Holy Smite Cast 01', hit: 'Holy Smite Impact 01' },
  'Humility': { cast: 'Spell Humility target 1' },
  "Hunter's Mark": { cast: 'Hunters Mark cast' },
  'Ice Barrier': { cast: 'Mage IceBarrier Impact 1' },
  'Ice Block': { cast: 'Mage IceBlock Impact 1' },
  'Inner Rage': { cast: 'Shared Rage InnerRage Impact 1' },
  'Innervate': { cast: 'Innervate Untargeted AE Sound' },
  'Lay on Hands': { cast: 'Spell LayOnHands target 1' },
  'Life Tap': { cast: 'Warlock LifeTap Cast 1' },
  'Lightbomb': { hit: 'Holy AE Lightbomb Sound 01' },
  'Mind Control': { cast: 'Priest MindControl Impact 1' },
  'Mirror Entity': { cast: 'Mirror entity cast' },
  'Misdirection': { cast: 'Misdirection cast 01' },
  'Poison Seeds': { cast: 'PoisonSeeds Launch Sound 01' },
  'Polymorph': { cast: 'Shared PolymorphHex Impact' },
  'Power Overwhelming': { cast: 'Warlock PowerOverwhelming Impact 1' },
  'Redemption': { cast: 'Spell Redemption target 1' },
  'Rusty Horn': { cast: 'Mech1 Minion RustyHorn Sound 01' },
  'Shadow Bolt': { cast: 'Warlock ShadowBolt Cast 1', hit: 'Warlock ShadowBolt Impact 1' },
  'Shadow Word: Pain': { cast: 'Priest ShadowWordPain Impact 1' },
  'Shadowform': { cast: 'Priest Shadowform Cast 1' },
  'Shapeshift': { cast: 'Druid Shapeshift Cast 1' },
  'Silence': { cast: 'Silence target 1' },
  'Siphon Soul': { cast: 'Warlock SiphonSoul Cast 1', hit: 'Warlock SiphonSoul TargetImpact 1' },
  'Snake Trap': { cast: 'Snake trap spread' },
  'Steady Shot': { cast: 'Card Play HeroPower SteadyShotCanTarget Sound' },
  'Totemic Call': { cast: 'Shaman TotemicCall Cast 1' },
  'Totemic Might': { cast: 'Shaman TotemicMight Impact' },
  'Tree of Life': { cast: 'TreeOfLife AE FX Sound 01' },
  'Twisting Nether': { cast: 'Warlock TwistingNether Impact 1' },
  'Unstable Portal': { cast: 'UnstablePortal Untargetted Sound 01' },
  'Vanish': { cast: 'Rogue Vanish Impact 1' },
  'Whirling Blades': { cast: 'Mech1 Minion WhirlingBlades Sound 01' },
  'Windfury': { cast: 'Shaman Windfury Impact' },

  // Blackrock Mountain. The wiki has a recording only for Dragon's Breath, and Ragnaros's own words for his hero power;
  // the rest borrow a related card's (Lava Shock sounds like Fireblast, as the owner asked).
  "Dragon's Breath": { cast: 'DragonBreath DragonRoars Generic Sound01' },
  'DIE, INSECT!': { cast: 'VO EX1 298 Attack 02' },
  'Demonwrath': { cast: 'Warlock Hellfire Cast 1' },
  'Gang Up': { cast: 'Rogue Vanish Impact 1' },
  'Lava Shock': { cast: 'Fireblast Missile Blue', hit: 'Fireblast Impact Blue' },
  'Quick Shot': { cast: 'Card Play HeroPower SteadyShotCanTarget Sound' },
  'Resurrect': { cast: 'Spell Redemption target 1' },
  'Revenge': { cast: 'Shared Rage InnerRage Impact 1' },
  'Solemn Vigil': { cast: 'Spell HolyLight cast 1' },
  'Tail Swipe': { cast: 'DragonBreath DragonRoars Generic Sound02' },

  // The Grand Tournament. Its own recordings are above, with Lock and Load's, the Nerubian's and Fireblast's here; the rest
  // borrow a related card's.
  'Lock and Load': { cast: 'Lock And Load Start Sound' },
  'Ambush!': { cast: 'Nerubian custom spawn' },
  'Fireblast Rank 2': { cast: 'Fireblast Missile Blue', hit: 'Fireblast Impact Blue' },
  'Ancestral Knowledge': { cast: 'Shaman FarSight PreCast' },
  'Arcane Blast': { hit: 'Mage ArcaneMissiles Impact 2' },
  'Ball of Spiders': { cast: 'Hunter Animal Companion' },
  'Ballista Shot': { cast: 'Card Play HeroPower SteadyShotCanTarget Sound' },
  'Bash': { hit: 'Shared Physical Impact 01' },
  'Bear Trap': { cast: 'Snake trap spread' },
  'Beneath the Grounds': { cast: 'Rogue Vanish Impact 1' },
  'Bolster': { cast: 'Rage CommandingShout Cast Horn Sound' },
  'Burgle': { cast: 'GadgetzanAuctioneer card spawn coins No Delay' },
  'Competitive Spirit': { cast: 'Spell BlessingOfKings target 1' },
  'Convert': { cast: 'Priest MindControl Impact 1' },
  'Demonfuse': { cast: 'Warlock PowerOverwhelming Impact 1' },
  'Dire Shapeshift': { cast: 'Druid Shapeshift Cast 1' },
  'Effigy': { cast: 'Mirror entity cast' },
  'Flash Heal': { cast: 'Holy Heal Cast 01' },
  'Healing Wave': { cast: 'Shaman AncestralHealing Impact' },
  'Lightning Jolt': { cast: 'Lightning Targeted Whoosh 01', hit: 'Shared Lightning Impact 1' },
  'Living Roots': { cast: 'Nature Impact Leaves 01 Sound' },
  'Mulch': { cast: 'Nature Impact Assasinate Sound' },
  'Polymorph: Boar': { cast: 'Shared PolymorphHex Impact' },
  'Power Word: Glory': { cast: 'Spell BlessingOfWisdom target 1' },
  'Powershot': { cast: 'Arrow Targeted Fire 01', hit: 'Arrow Targeted Impact 01' },
  'Seal of Champions': { cast: 'Spell BlessingOfMight target 1' },
  'Soul Tap': { cast: 'Warlock LifeTap Cast 1' },
  'Totemic Slam': { cast: 'Shaman TotemicCall Cast 1' },

  // The League of Explorers. The wiki has Dart Trap's, Sacred Trial's and two of Rafaam's artifacts; the rest borrow a related card's.
  'Dart Trap': { cast: 'LOE Jewel Trap Tripwire DartTrap Sound', hit: 'Arrow Targeted Impact 01' },
  'Sacred Trial': { cast: 'Spell SacredTrial cast', hit: 'Spell SacredTrial impact' },
  'Lantern of Power': { cast: 'LanternOfPower Birth Sound' },
  'Timepiece of Horror': { cast: 'TimepieceOfHorror Start Sound', hit: 'Mage ArcaneMissiles Impact 1' },
  'Mirror of Doom': { cast: 'Mirror entity cast' },
  'Ancient Curse': { cast: 'Warlock ShadowBolt Cast 1', hit: 'Warlock ShadowBolt Impact 1' },
  'Anyfin Can Happen': { cast: 'Spell Redemption target 1' },
  'Curse of Rafaam': { cast: 'Priest ShadowWordPain Impact 1' },
  'Cursed!': { cast: 'Warlock ShadowBolt Impact 1' },
  'Entomb': { cast: 'Warlock TwistingNether Impact 1' },
  'Everyfin is Awesome': { cast: 'Shaman Bloodlust Impact' },
  'Excavated Evil': { cast: 'Warlock Hellfire Cast 1', hit: 'Warlock ShadowBolt Impact 1' },
  "Explorer's Hat": { cast: 'Spell BlessingOfMight target 1' },
  'Forgotten Torch': { cast: 'FX FireballEvent01 BirthStart 01', hit: 'FX FireballEvent04 SpellImpact 01' },
  'Map to the Golden Monkey': { cast: 'LOE2 Library MapBowl BigMove Sound 01' },
  'Raven Idol': { cast: 'Innervate Untargeted AE Sound' },
  'Roaring Torch': { cast: 'FX FireballEvent01 BirthStart 01', hit: 'FX FireballEvent04 SpellImpact 01' },

  // Whispers of the Old Gods. The wiki has Evolve's, Embrace the Shadow's and the Hammer of Twilight's; the rest borrow a
  // related card's.
  'Evolve': { cast: 'Evolve Impact Sound' },
  'Embrace the Shadow': { cast: 'EmbraceShadow FX On Sound' },
  'Hammer of Twilight': { cast: 'Hammertwilight Impact Sound' },
  'A Light in the Darkness': { cast: 'Spell HolyLight cast 1' },
  'Blood To Ichor': { cast: 'Shared Rage InnerRage Impact 1', hit: 'Splash Impact Sound' },
  'Blood Warriors': { cast: 'Rage CommandingShout Cast Horn Sound' },
  'Bloodthistle Toxin': { cast: 'Rogue Vanish Impact 1' },
  'Briarthorn Toxin': { cast: 'Rogue DeadlyPoison Impact 1' },
  "Cabalist's Tome": { cast: 'Mage ArcaneIntellect Cast 1' },
  'Call of the Wild': { cast: 'Hunter Animal Companion' },
  'DOOM!': { cast: 'Warlock TwistingNether Impact 1' },
  'Divine Strength': { cast: 'Spell BlessingOfMight target 1' },
  'Fadeleaf Toxin': { cast: 'Rogue Vanish Impact 1' },
  'Feral Rage': { cast: 'Druid Shapeshift Cast 1' },
  'Firebloom Toxin': { cast: 'Fireblast Missile Blue', hit: 'Fireblast Impact Blue' },
  'Forbidden Flame': { cast: 'FX FireballEvent01 BirthStart 01', hit: 'FX FireballEvent04 SpellImpact 01' },
  'Forbidden Healing': { cast: 'Spell LayOnHands target 1' },
  'Forbidden Ritual': { cast: 'GroundTentacles CustomSpawn Sound' },
  'Forbidden Shaping': { cast: 'UnstablePortal Untargetted Sound 01' },
  'Infest': { cast: 'Corrupt Impact Sound' },
  'Journey Below': { cast: 'Priest ShadowWordPain Impact 1' },
  'Kingsblood Toxin': { cast: 'Rogue DeadlyPoison Impact 1' },
  "Mark of Y'Shaarj": { cast: 'Shadowbuff Impact Sound' },
  'On the Hunt': { cast: 'Hunter Animal Companion', hit: 'Arrow Targeted Impact 01' },
  'Power Word: Tentacles': { cast: 'STWOG Tentacle Squish Sound 01' },
  'Primal Fusion': { cast: 'Shaman TotemicMight Impact' },
  'Rallying Blade': { cast: 'Spell BlessingOfKings target 1' },
  'Renounce Darkness': { cast: 'Priest Shadowform Cast 1' },
  'Shadow Strike': { cast: 'Rogue Eviscerate Cast 1', hit: 'Rogue Eviscerate Impact 1' },
  'Shadow Word: Horror': { cast: 'Priest ShadowWordPain Impact 1' },
  'Shatter': { cast: 'Shatter FrozenMinion CustomDeath Sound' },
  'Spreading Madness': { cast: 'Corrupted AE Sound', hit: 'Shadowbuff Impact Sound' },
  'Stand Against Darkness': { cast: 'Spell Redemption target 1' },
  'Stormcrack': { cast: 'Lightning Targeted Whoosh 01', hit: 'Shared Lightning Impact 1' },
  'Tentacles for Arms': { cast: 'STWOG Tentacle Squish Sound 02' },
  'The Tidal Hand': { cast: 'Splash Impact Sound' },
  'Thistle Tea': { cast: 'Innervate Untargeted AE Sound' },
  'Wisps of the Old Gods': { cast: 'EtherealWispy CustomSpawn Sound' },
};
