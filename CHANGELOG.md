# Changelog

Notable changes to Classic HS, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Many more cards have an animation of their own instead of the one their school shares: damage and removal, buffs, secrets as they
  trigger, Battlecries, and minions that a card summons. With reduced motion none of them play.
- More sounds from Hearthstone's own interface. In a match: picking up, putting back and playing a card, spending Mana, an attack
  springing forward, the Hero Power turning over, Fatigue, and an action that is not allowed. Elsewhere: windows, panels, Back and
  settings, the pages of the Collection, deleting a deck, and the draft.

### Fixed
- The Hero Power that Shadowform gives no longer causes an error.
- Bouncing Blade shows its hits one after another.

## [0.12.0] - 2026-12-31

### Added
- Constructed has two eras, chosen beside the title there and in Deck Building. The Grand Tournament is Constructed as it was,
  with 698 cards. Whispers of the Old Gods is the Standard format of 2016, with 720: Classic, Blackrock Mountain, The Grand Tournament, The
  League of Explorers and Whispers of the Old Gods, without Naxxramas, Goblins vs Gnomes and four promotion and reward cards.
- The era decides which cards a deck can hold, which decks can meet, and which cards random effects and Discover can bring. A
  deck belongs to the era it was made in, and the decks you have already belong to The Grand Tournament.
- Nine AI decks for Whispers of the Old Gods, one for each class, from tournaments and the ladder of 2016. Their tier shields
  come from playing each other.
- The Collection shows all 877 cards.
- An experimental setting, 40 life: both heroes start at 40 instead of 30, and heal up to it, in the Arena and in Constructed. It is
  off by default and cannot be changed during a duel.

### Fixed
- On a phone, the deck editor fills the screen from the first card on, and its filters no longer cover the search box.
- A hero who dies attacking Zombie Chow loses, as at launch. Until now its healing saved them.
- Lava Shock no longer leaves you with more than 10 Mana.

## [0.11.0] - 2026-12-31

### Added
- Whispers of the Old Gods: its 134 cards as they launched in April 2016. The Arena format Classic to The League of Explorers
  grows into Classic to Whispers of the Old Gods, and a run or a last choice saved in the old one moves along. Constructed, Deck
  Building and the Collection keep the cards up to The Grand Tournament for now.
- C'Thun grows wherever he is: in your deck, in your hand or on the board. He and the 17 cards that name him are not offered in
  drafts, as in Hearthstone, but random effects can still bring them.
- Yogg-Saron casts a random spell for each one you have cast in the match, and goes on even if one of them removes him, as he did
  at launch.
- The opponent knows the new cards. It saves the Forbidden cards for a turn with Mana to spend, does not fill a board that has no
  room, keeps DOOM! for a board it has lost, and fears Validated Doomsayer and Scaled Nightmare for what they will be next turn.
- C'Thun appears beside the board with his new numbers when he grows, and his card in your hand shows them. Yogg-Saron's spells
  are shown one by one and logged, greyed out when they do nothing. An enemy secret among them is not named.

### Changed
- Cards added to a hand fly there and are logged; of the opponent's, only that there was one. Secrets lost to Flare and a new
  Hero Power are shown and logged too.
- A minion card whose stats changed in your hand shows the new Attack and Health instead of a +1/+1 badge.

## [0.10.0] - 2026-12-31

### Added
- The League of Explorers: its 45 cards as they launched in November 2015, in a new Arena format, Classic to The League of
  Explorers. Constructed, Deck Building and the Collection keep the cards up to The Grand Tournament for now.
- Discover: choose one of three cards in the middle of a play. Class cards come up four times as often as neutral ones, as
  they did then. Neither side sees what the other is offered or takes.
- The opponent knows the new cards. It picks from a Discover by your card ratings and by what the table asks for, keeps
  Reno Jackson for when it is hurt, saves Entomb for something big, suspects Dart Trap and Sacred Trial, and spends
  spare mana to be rid of a Cursed! card.
- Arena offers the newest set more often, as Hearthstone did after a release. Each Goblins vs Gnomes minion is 50%
  more likely to come up in Classic to Goblins vs Gnomes, and each Grand Tournament minion in Classic to The Grand
  Tournament. Spells and weapons already have a 50% bonus and do not get a second one. Your opponents draft with the same
  odds. Classic is unchanged.
- Eight more opponents in Constructed, so there is one of every class: Reynad's Dragon Priest, Rdu's Secrets Paladin,
  Eloise's Dragon Druid, Orange's Midrange Hunter and Dragon Warrior and Amaz's Tempo Mage, all of August 2015,
  Hyped's Midrange Rogue of March 2015, and a Zoo Warlock. Choose whom to play on the Constructed screen, which remembers
  your last choice.
- A second AI deck for every class in Constructed: Xixo's Mech Shaman, Trump's Control Priest and Demon Handlock, Chakki's
  Aggro Paladin, Varranis' Token Druid, Jab's Face Hunter, Zalae's Mech Mage, Kolento's Oil Rogue and Kitkatz's Control
  Warrior, all real lists of 2015. The opponent has a plan for the Token Druid, Face Hunter, Aggro Paladin, Mech Shaman
  and Demon Handlock.
- Choose any deck for either side in Constructed. Both lists show your own decks first, then a line, then the AI decks, so
  you can play an AI deck yourself or face a deck you built. View deck works for both sides.
- A shield on each AI deck in Constructed shows its tier, from S down to D, by its win rate in games between the AI decks.
- In Constructed the opponent plays to its deck's plan. It saves Force of Nature, Savage Roar, Kill Command and Grommash
  for the kill, unless it is losing the board. Big Game Hunter waits for a target, Doomguard for a small hand and Effigy for
  a minion worth bringing back. Buffs go on Nerubian Egg, the Hunter goes for your hero from turn 6, and Alexstrasza hits
  you unless the opponent is low itself. It also keeps cheap answers such as Frostbolt in its opening hand.
- A deck tracker in Arena and Constructed. The cards button above the gear opens it in the empty space on the right. It
  lists your deck by cost with the copies left of each card, greys out what is gone and marks cards added during the match
  with a +. It never shows the order. The game remembers whether it was open, except on small screens, where it covers
  part of the board.
- A minion whose Battlecry goes off shouts it in a burst of light, with Hearthstone's sound for it. What it gains for itself
  shows after that.
- Buttons make a sound when the mouse comes to them, a weapon when it loses durability, and a minion when it loses Taunt.
- A defeated hero's portrait is heard cracking before it explodes.
- A lightning bolt marks minions and weapons with a trigger, such as Knife Juggler, Emperor Thaurissan and Ysera. It lights
  up each time the trigger does something.
- The Back button of a phone or browser goes back one step: it closes the open panel, or else returns to the previous
  screen. In a match it opens the settings, where Concede is, so it never ends one. Choosing a hero for a new deck has a
  back arrow, and so has Deck Building when opened from Constructed.
- Undo puts back the card just taken out of a deck.
- Violet light and rising sparks surround a minion with Spell Damage, with more sparks for a larger bonus. Silence puts them out.

### Changed
- Arena opponents' decks are weaker on average and vary more: slightly worse at 11-0 and a lot worse at 0-2.
- Pointing at and choosing cards, minions landing, weapons striking and breaking, freezing, Overload,
  burned cards and more now use Hearthstone's own sounds.
- Damage to your hero sounds like damage to a minion, however large it is.
- Life Tap no longer adds the sound of a blow to its own.
- On a wide screen the decks, the mana, and the home and settings buttons stand closer to the board, with empty space on
  both sides. On a computer the card the opponent plays shows right under Log.
- A Joust shows both decks' cards at once, on the right. If it works, the winning card lights up, and then both return to
  their decks. A minion shows what it won only after that.
- Playing an Overload card flashes the mana count, and no longer adds a line of text under it.
- Mana crystals are larger, and a padlock sits on each one Overload has locked. Phones show the locked ones too.
- In the Collection and Deck Building, the arrows that turn pages stand to the left and right of the cards.
- Pointing at a card in Deck Building no longer shows a second, larger copy. On a phone, press and hold still does.
- Buttons, menus and fields are larger on touch screens, and so are the lines of a deck in Deck Building on a phone. Every
  button darkens while pressed.
- On a phone, Play, New deck and Keep all are at the bottom right, and the Collection's class menu and Filters at the bottom,
  within reach of a thumb.
- Close is at the top right of every panel. Settings has one too.
- Titles have one size and stand at the top of the screen. The deck list is called Deck Building, like its button.
- AI decks in Constructed no longer show their hero's name, which left too little room for the deck's own.

### Fixed
- On phones and tablets the open deck tracker hid End turn. It now opens on the left, where the log does.
- The log's lines for a new turn were more than twice as large as the rest.
- On an upright tablet, three heroes for a new deck were cut off, and cards in Deck Building covered the deck.
- Ragnaros the Firelord, Baron Geddon, Demolisher and Wild Pyromancer throw their fire or shot from where they stand.
  Until now the damage appeared with no animation.
- Your hero power joins the queue while a card or attack is still playing out. A click or tap on it was sometimes lost.
- The opponent treats Wild Growth as card draw once it has all 10 Mana Crystals: it draws before the rest of its turn, and
  rather than using its hero power. At 9 it saves the card for that.
- Alexstrasza breathes fire at the hero whose Health she sets, and the log says so. Until now the number just changed.
- Silence gives Druid of the Claw back the Attack and Health of its form after Hunter's Mark, Equality and the like, and one
  returned to hand stays the Cat or Bear it was.
- A Warlock opponent no longer ends its turn with mana to spare for Life Tap because it is behind on the board. It still
  holds back when paying the life would make it likelier to die next turn.
- Silver Hand Regent's Inspire summons its Silver Hand Recruit. Until now it did nothing.
- Hero powers are round again on tall screens, where the larger mana crystals had squeezed them.
- Flamewaker, Blackwing Corruptor, Dragon's Breath, Lava Shock and Ragnaros's DIE, INSECT! throw fire, where they showed a
  plain slash. Demonwrath burns fel green, Quick Shot looses an arrow and Axe Flinger throws a blade.

## [0.9.0] - 2026-12-28

### Added
- Constructed: play a deck of your own against Disidra, who plays StrifeCro's Totem Shaman of August 2015. Both sides know
  each other's deck list, never the hand or the order of the cards. View deck shows hers before a match, and Enemy deck
  during one. Each deck keeps its own record, and nothing here touches an Arena run.
- Deck Building: make as many decks as you like from every card up to The Grand Tournament, with at most two of a card and
  one of a Legendary. They save as you change them. Changing a deck's cards starts its record again.
- Collection: browse all 698 cards by class, cost, set and rarity, or search their names, text and minion types. Click a
  card to see it large and hear it.
- New draft, in the gear menu during a draft or between matches, goes straight back to choosing a hero with the same
  card pool. It asks first only when a finished deck would be lost.

### Changed
- The opponent keeps Feral Spirit in its opening hand when it has a turn 2 play and nothing better for turn 3, and counts
  spells that summon minions, such as Animal Companion, towards its early turns. This is so in Arena too.

### Fixed
- How to play describes the three card pools Arena has now, where it still listed two that are gone.
- The opponent can use Life Tap with mana left over after its other plays, where it used to leave that mana unspent. It
  still taps first when it can, but after playing Floating Watcher, so that it grows.

## [0.8.0] - 2026-12-28

### Added
- A main menu, with Arena and Settings on it, and Constructed, Deck Building and Collection marked as coming soon.
  A run or draft waits behind it, and every screen outside a match has a button back to it. A match under way still
  resumes by itself.
- The Grand Tournament: its 132 cards as they launched in August 2015, with Inspire, Joust, the upgraded Hero Powers,
  their pictures, and sounds for the minions, spells and Joust.
- The opponent knows The Grand Tournament: it uses its Hero Power after an Inspire minion, values Justicar Trueheart's
  better Hero Powers, saves its new removal, and puts stats on the board before future Inspire effects.

### Changed
- The game is now called Classic HS.
- Arena has three formats: Classic, Classic to Goblins vs Gnomes (with Naxxramas), and Classic to The Grand
  Tournament (with everything between). A run or match saved in one of the old formats carries on in the next one up.

### Fixed
- Shieldmaiden, Shadowboxer, Mini-Mage and Burrowing Mine show their original pictures.
- Sacrificial Pact can destroy Lord Jaraxxus once he has become a hero.
- A game that reaches its 90th turn ends in a tie.
- Power of the Horde summons the six Horde warriors, not stand-ins.
- "Whenever" effects, such as Illidan Stormrage and Starving Buzzard, now come before a played card's Battlecry, and
  "after" effects, such as Knife Juggler, behind it.
- Start-of-turn effects now happen before you draw for the turn.
- Area damage, and both sides of an attack, land in full before anything answers them, so Armorsmith no longer soaks
  part of the Hellfire that set it off.
- A minion killed by a "whenever" effect is gone before the spell or Battlecry that set it off goes on.
- Random damage no longer goes to a hero that is already dead.
- Blizzard freezes minions brought out by its damage, and Holy Nova does all its damage before it heals.
- Chromaggus's copy of a card drawn by Gnomish Experimenter or Call Pet stays unchanged by them.
- Minions that answer the same event do so in the order they entered play, across both boards.
- A Deathrattle takes its place in that order, and secrets such as Redemption answer after it.
- A minion drawn by Gnomish Experimenter is now seen turning into a Chicken, and the log says so. Before, it was
  swapped without a sign.

## [0.7.0] - 2026-12-28

### Added
- A fourth card pool, Classic to Blackrock Mountain, with the 31 cards of April 2015 at their launch stats and wording.
  Your opponent drafts from it too.
- The new cards' sounds. Nefarian greets the class he faces, and Majordomo Executus's Ragnaros has a hero
  portrait and power of his own. Some new spells borrow another card's sound.

### Changed
- Opponents draft Dragons with the cards that want them, Flamewaker with spells and Grim Patron with cards that
  damage every minion.

## [0.6.0] - 2026-12-27

### Added
- A third card pool, Classic to Goblins vs Gnomes, with the 123 cards of December 2014 at their launch stats and
  wording, Mechs and Spare Parts. Your opponent drafts from it too.
- Minions are heard when you or your opponent play or summon them, when they attack and when they die.
  Legendary minions arrive with their entrance music.
- Many spells and hero powers, and much of the interface, use Hearthstone's own sounds. The End turn button is heard
  clicking and turning over, and the opponent handing the turn back has its own sound.
- Minions and weapons with a Deathrattle show a skull on the board.
- Wind circles a minion with Windfury.
- A card that grows while in your hand shows what it has gained.

### Changed
- The pool screen lays the pools side by side on a sideways phone.
- The opponent saves Faceless Manipulator for a minion worth at least 8 points of current Attack and Health, unless copying a smaller one keeps it
  alive, and it now values what a Deathrattle leaves behind.
- Opponents draft cards that work together, such as Mechs with Mechs, and value a second copy of a weapon less.

## [0.5.1] - 2026-12-27

### Added
- Install the game on a phone or tablet. Chrome offers to install it, and it opens from its own icon, fullscreen and
  sideways. The game works offline, though card pictures still need a connection and show plain faces without one.
  Updates download in the background and wait until no match is under way. Computers see no change.
- An Android app that opens the live game fullscreen, installed from its own APK file rather than the Play Store.

### Changed
- A card whose mana cost has changed shows the new cost over its printed gem, in bold red when higher and green when
  lower.
- First-run tips float over the screen instead of pushing it out of view.

### Fixed
- Concede and Abandon run ask for confirmation in the game itself, so they work in the Android app, which ignored the
  browser's pop-up.
- A Warlock opponent Life Taps before anything else in its turn, or not at all, so it plays with the card it drew.
- The pool and hero screens no longer show a scrollbar for a moment while their options rise into place.

## [0.5.0] - 2026-12-27

Versions 0.4 and 0.5 are released together as 0.5.0.

### Added
- Curse of Naxxramas: choose Classic or Classic + Naxxramas before each run. The 30 Naxxramas cards appear at their
  natural share of the pool, with their July 2014 stats, and every one has its own test. Your opponents draft from the
  same pool, and random cards in a match come from it. The pool screen puts your last choice first.
- The new cards look and sound like what they do. Unstable Ghoul and a breaking Death's Bite sweep the board, Maexxna's
  victims break apart in poison green, and Poison Seeds and Reincarnate have their own magic.
- Minions put into play from a deck or hand fly out of it, Kel'Thuzad's minions climb back out of the dark, Thaddius
  falls onto the board, and Shade of Naxxramas and Undertaker swell as they grow.
- The log says which minion Deathlord or Voidcaller brings out, when Loatheb makes spells cost more, which minions are
  summoned without being played, and when Mad Scientist puts a secret into play. An enemy secret stays unnamed.
- The help explains card pools.
- The opponent knows the Naxxramas cards: it weighs what a Deathrattle leaves behind, saves Poison Seeds for a crowded
  board, and counts the board damage of Death's Bite.
- Every Classic card with card text now has its own test, including spell damage, Silence and full-board cases.
- Sound effects for cards, coins, mana, attacks, spells, weapons, secrets, turns, results and more. A minion lands harder
  the more it costs, and a poisonous kill sounds like a dropped flask. The volume is in the settings.

### Changed
- Opponents draft by a rating for every card and keep to a mana curve. Their strength follows your wins minus losses, so
  a loss makes the next one weaker.
- A gear in the bottom right corner of every screen opens the settings as a small popup. Conceding moved there from the log,
  and the help has its own page behind How to play.
- The opponent thinks differently. It looks for lethal before anything else, mulligans by its curve and your class,
  saves removal and area damage, places minions where adjacency counts, plays around your secrets and likely cards,
  and no longer knows which cards are in your hand or deck.
- The opponent draws first: it casts card draw and Life Taps before the rest of its turn, then plans again with
  what it drew. Each turn it weighs tempo and cards, spending its Coin and developing to take a lost board back,
  and skipping card draw while under attack.

### Fixed
- Silence now restores the Attack and Health that Hunter's Mark, Equality, Aldor Peacekeeper, Inner Fire and Crazed
  Alchemist set, as it did in 2014. Silenced minions used to keep the changed stats.
- Desktop browsers no longer show a one-pixel scrollbar on every screen. A hidden screen-reader line sat just below
  the window and made the page one pixel too tall.

## [0.3.0] - 2026-12-26

### Added
- Cards move: they are drawn from the deck, turn over, shrink into minions, flare when cast, return to the hand,
  burn and tear. The more a minion costs, the harder it lands and the longer play waits for it.
- Attacks have weight: the attacker winds up, strikes the edge of its target and returns. The more damage it deals, the
  longer the wind-up and the harder the hit. Damage shows on a burst that grows with it, and a big hit on your hero
  flashes the edges of the screen red.
- Dying minions crack and fall apart, thrown by the blow that killed them. Weapons spin into their slot, slash, and
  break on their last charge.
- Spells and effects look like their magic: fire, frost, arcane, holy, shadow, nature, lightning and fel, after the
  official spell schools. Cards without a school shoot arrows, throw knives or slash. Area damage sweeps over the
  board, and minions destroyed outright are struck before they break.
- Healing, buffs, armor, freezing, Divine Shield, silence, transformations and taking control each have their own
  motion. Frozen minions are held in ice.
- A secret folds into its question mark, and turns over in the middle when it triggers.
- Lord Jaraxxus leaps from his card onto your hero and takes their place.
- The arrow of a hero power starts at the hero power instead of the portrait, for you and the opponent.
- A played minion shows its full art almost at once.
- The board is only as wide as seven minions, and mana sits beside the deck, where reading a hero power no longer
  covers it. When something hits hard, only the board shakes.
- The two halves of the board touch, and both heroes, their weapons and powers are bigger. The cards in your hand
  sit closer together. Hints and Cancel moved beside the board.
- Log and End turn sit beside the board instead of on it.
- A match opens with both heroes clashing. The opening hand is dealt from the deck, replaced cards go back into it, and
  The Coin spins in if you go second.
- A ribbon announces your turn, End turn turns over, and mana crystals light up, burst when spent and are locked by
  Overload. End turn is green when nothing is left to do.
- Every hero power has its own motion, and turns to its dark side until your next turn.
- Drafting moves too: heroes rise in, the one you choose flies to its place beside the mana curve, and each picked card flies into
  its line in the deck list before the next three appear. Rare, epic and legendary cards bring their own light. The
  finished deck lights up.
- Your deck list shows each card as a tile with its mana gem, a strip of its art and the number of copies, or a star for
  a legendary. The list is as tall as the screen, and the mana curve has its own frame below the cards you choose from,
  next to your hero. On a computer both grow with the window, and they keep their
  place between matches, where your record takes the place of the picks.
- A run ends with congratulations: a gold laurel grows around your number of wins, and fireworks go up, more of them for
  more wins. The made-up rewards are gone.
- Attack and health on the board turn green above the card's own values, and health turns red once damaged, even if it is
  still higher than the card's. Weapons follow the same rule.
- New faces: Elise, Sylvanas, Beatrix, Tyrande, Disidra, Nagmara and Annhylde join Jaina and Valeera as the nine heroes.
  Portraits are cut from full art, so they stay sharp at their new size.
- Frozen minions and heroes grow sharp icicles around their edge, which slam into place and burst off when they thaw.
  The picture is no longer tinted.
- Taunt is a pointed steel shield behind the minion's oval instead of a square frame around its picture.
- Cards in hand overlap more, playable ones glow as strongly as minions that can attack, and hovering a card shows it
  large in its own place.
- Keyboard play is gone. The game is played with a mouse or by touch.
- Deadly Poison coats the weapon and Upgrade! hammers it.
- The losing hero breaks apart before the result, which rises over the table and adds the match to your record.
- Both decks are stacks of card backs at the far right that get thinner. The enemy hand is a fan with its count.
- Your own animations have a speed setting too. Both speeds now offer normal, fast and very fast, which are the old slow,
  normal and fast. Yours starts at normal and the opponent's at fast, and a saved choice keeps its pace.
- Clicks and taps never skip animations.
- Text and pictures can no longer be selected, so a drag never starts by marking text.
- In a match the ? button is at the top left.

### Fixed
- A dying minion still reacts to the damage of that moment: Water Elemental freezes whatever kills it, Emperor Cobra and
  Patient Assassin take their attacker with them, and Armorsmith counts every minion hit along with it.
- The Frog that Hex makes has its art.
- You can keep playing while your own animations run: cards, attacks, your hero power and End turn join a queue and
  play out in order. A card waits where you dropped it, and only what will still be legal by then can be played.
- The targeting arrow is straight, and its point is the bullseye of a reticle.
- A new match starts with the log closed, even if you conceded the last one from it.
- Clicking End turn just as the button changed did nothing.

### Removed
- Phones held upright. They are asked to turn sideways, and the match waits until they do.

## [0.2.0] - 2026-12-26

Released together with 0.3.0.

### Added
- Drag cards from your hand to play them: minions to their place on the board, spells onto their target.
  Minions, your hero and targeted hero powers can be dragged onto a target too. A ribbon arrow that widens
  towards its point shows what you and the opponent are aiming at.
- On touch screens, tapping a card in your hand shows it large. This works for cards you can't play and
  during the opponent's turn.
- A minion whose Battlecry needs a target waits on the board while you choose, and the arrow comes from it. The
  opponent's Battlecry arrows come from their minion too.
- New look for the start, match, result and reward screens. The result shows your updated record.
- On a phone held sideways, your deck stays in view while drafting.
- Screen readers hear each card's cost, stats and text, and what happens in the match. Stat numbers have more contrast.
- Short tips explain the run, the draft and your first turn, once each. The ? button on every screen opens
  help and settings, and pauses the opponent meanwhile.
- Opponent speed: slow, normal or fast. It is remembered separately from your run.
- Actions play out step by step: the card, an arrow to its target, any secret, damage, deaths and draws.
  The opponent's hidden secrets and drawn cards stay hidden.
- The match log says what cards, hero powers and attacks were aimed at, and records attacks that a secret
  stopped or redirected, stolen, transformed and returned minions, and discards.
- `npm run test:ui` checks the match screen in a real browser at three desktop and phone sizes.

### Changed
- Clicking or tapping a card no longer plays it.
- End Turn sits at the middle right of the board, between the two sides.
- The match log is a panel that slides in from the left when you press Log. It now works on phones too.
  Concede is inside it.
- Equipped weapons show their art.
- Hero powers show their picture, including Shadowform's and Lord Jaraxxus's.
- Minions on the board show full card art that fills the frame.
- The hand is a fan of larger cards on phones, and raising a card no longer blocks the ones next to it.

### Fixed
- Cards in hand were cut off at the bottom of the screen.
- Your hero's portrait did not change after playing Lord Jaraxxus.
- The Coin showed the picture of a different card, Avatar of the Coin.
- On a phone held sideways, the hand covered the End Turn button and could take its taps.
- Positions for a new minion ran off the edge of a phone screen when the board was nearly full.

## [0.1.0-beta] - 2026-12-26

First public beta: a complete June 2014 Arena run against AI opponents, in the browser.

### Added

**Arena**
- Choose one of three heroes, then draft 30 cards, one from each offer of three. Picks 1, 10, 20 and
  30 are always Rare or better.
- Play to 12 wins or 3 losses, then collect rewards based on your wins.
- Opponents draft better decks as your wins go up.

**Cards and rules**
- All 382 collectible Classic cards and the nine hero powers, checked against their June 2014 text.
- Mulligan, The Coin, fatigue, Overload, Combo, Choose One and the other 2014 keywords.
- Secrets follow the original rules: one event can trigger several, in the order they were played.

**Opponent**
- The AI plans its whole turn, considers how your board could hit back, and protects its hero when
  health runs low. It cannot see your hand, your secrets or either deck's order.

**Interface**
- Draft, mulligan, match and reward screens for desktop and phone.
- Hover over a card, or press and hold on touch, to read it.
- Runs save in the browser, even in the middle of a match.
- Card art from the Hearthstone Wiki, with a text version when art can't load.

**For developers**
- A deterministic rules engine: the same seed always plays the same game.
- `npm run sim` plays full runs without a browser.
- `npm run tune` compares AI experiments and reports win rates with 95% intervals.

### Known issues

- The opponent may feel too hard early in a run, because only its deck scales with your wins.
- Draft odds and rewards are approximations. The 2014 values were never published.
- Trigger order is simplified, so some rare card interactions may resolve differently than in 2014.
- Nozdormu does not shorten turns, because there is no turn timer.
- Sacrificial Pact cannot target a Lord Jaraxxus hero.
- Two promotional legendaries never appear in the draft.
