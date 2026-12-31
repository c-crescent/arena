# Sounds

Minions' own sounds, when played or summoned, attacking and dying, and legendaries' entrance music, are Blizzard's. They are not stored here: the game links to
them on hearthstone.wiki.gg, using the file names in `data/voices.json` (`node data/build-voices.mjs` rebuilds it). A few
minions have none on the wiki and stay quiet. They follow the Sound setting, except that iPhones ignore its level and only
honour 0.

## Effects

Nearly all of the interface, and many spells and hero powers, are heard in Blizzard's own effects, linked from hearthstone.wiki.gg.
`src/web/effectFiles.ts` lists them, each picked by name. When one has not started within 0.3 s (offline, slow or not yet
downloaded), the recording below is played instead. Everything else always uses the recordings below.

The same file's `MOMENTS` have no recording of their own. Those that matter without the wiki name one from the table in `instead`,
such as `button` for a window that opens, and the others are then silent. The Collection's and the draft's are large, so they are
fetched only once that screen is open (`screen`). A `soft` one, spending Mana, is left out on iPhones, which cannot play it quietly.

Every recording is CC0 (public domain) from [OpenGameArt](https://opengameart.org), so no credit is required. Thank you all the
same to the people who made them. They were trimmed, levelled, made mono and in some cases slowed down or layered.
The files are in `src/web/sounds/`, and `src/web/sound.ts` sets how loud each one plays.

| When | File | Recording |
|---|---|---|
| Hover over a card | `hover` | bookFlip3, [Kenney](https://opengameart.org/content/50-rpg-sound-effects) |
| Draw a card | `draw` | card-slide-7, [Kenney](https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips) |
| Select a card | `select` | tap, [HaelDB](https://opengameart.org/content/card-game-sounds) |
| Unselect a card | `unselect` | untap, [HaelDB](https://opengameart.org/content/card-game-sounds) |
| Cards go back into the deck | `shuffle` | card-fan-1, [Kenney](https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips) |
| A card burns, hand is full | `burn` | spell_fire_07, [rubberduck](https://opengameart.org/content/80-cc0-rpg-sfx) |
| Gain money | `coin` | item_coins_02, [rubberduck](https://opengameart.org/content/80-cc0-rpg-sfx) |
| Gain a mana crystal | `mana` | Cure4, [Someoneman](https://opengameart.org/content/cure-magic) |
| Mana refills at the start of a turn | `refill` | sfx100v2_glass_04, [rubberduck](https://opengameart.org/content/100-cc0-sfx-2) |
| Mana is locked by Overload | `overload` | chain_02, [rubberduck](https://opengameart.org/content/80-cc0-rpg-sfx) |
| A small minion lands | `light` | bfh1_wood_hit_01, [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) |
| A medium minion lands | `medium` | slam_02, [rubberduck](https://opengameart.org/content/100-cc0-sfx) |
| A huge minion lands | `heavy` | slam_07, [rubberduck](https://opengameart.org/content/100-cc0-sfx) + bfh1_rock_falling_01, [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) |
| An attack hits | `hit` | bfh1_hit_03, [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) |
| A heavy attack hits | `smash` | bfh1_hit_02, [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) |
| A minion dies | `death` | rock_break_0, [themightyglider](https://opengameart.org/content/breaking-rock) |
| Taunt raises its shield | `taunt` | sfx100v2_metal_hit_01, [rubberduck](https://opengameart.org/content/100-cc0-sfx-2) |
| Divine Shield appears | `bubble` | bing1, [BMacZero](https://opengameart.org/content/metal-impact-sounds) |
| Divine Shield breaks | `pop` | glass_01, [rubberduck](https://opengameart.org/content/100-cc0-sfx) |
| Equip a weapon | `equip` | sword.4, [StarNinjas](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) |
| A weapon hits | `slash` | knifeSlice, [Kenney](https://opengameart.org/content/50-rpg-sound-effects) |
| A weapon breaks | `break` | bfh1_metal_falling_02, [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) |
| Gain armor | `armor` | sfx100v2_metal_05, [rubberduck](https://opengameart.org/content/100-cc0-sfx-2) |
| A secret is set | `secret` | magical_4, [JaggedStone](https://opengameart.org/content/magic-spell-sfx) |
| A secret triggers | `reveal` | Cure6, [Someoneman](https://opengameart.org/content/cure-magic) |
| Fire | `fire` | spell_fire_01, [rubberduck](https://opengameart.org/content/80-cc0-rpg-sfx) |
| Frost | `frost` | ice, [bart](https://opengameart.org/content/ice-spells) |
| Icicles grow | `frozen` | LedasLuzta5, [IgnasD](https://opengameart.org/content/ice-breakingshattering) |
| Arcane | `arcane` | teleport, [HaelDB](https://opengameart.org/content/spell-sounds) |
| Holy | `holy` | healing, [HaelDB](https://opengameart.org/content/spell-sounds) |
| Healing | `heal` | healing, [HaelDB](https://opengameart.org/content/spell-sounds) |
| Shadow | `shadow` | qubodup-PowerDrain, [qubodup](https://opengameart.org/content/energy-drain) |
| Nature | `nature` | item_wood_01, [rubberduck](https://opengameart.org/content/80-cc0-rpg-sfx) + magical_5, [JaggedStone](https://opengameart.org/content/magic-spell-sfx) |
| Lightning | `storm` | electricspell, [HaelDB](https://opengameart.org/content/spell-sounds) |
| Fel | `fel` | spell_fire_03, [rubberduck](https://opengameart.org/content/80-cc0-rpg-sfx) |
| Arrow or knife | `arrow` | swish-4, [artisticdude](https://opengameart.org/content/swishes-sound-pack) + blade_01, [rubberduck](https://opengameart.org/content/80-cc0-rpg-sfx) |
| The heroes clash | `clash` | sword_clash.7, [StarNinjas](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) |
| Your turn | `turn` | bell_02, [rubberduck](https://opengameart.org/content/100-cc0-sfx) |
| Press End turn | `end` | metalClick, [Kenney](https://opengameart.org/content/50-rpg-sound-effects) |
| Victory | `victory` | Win sound, [Listener](https://opengameart.org/content/win-sound-effect) |
| Defeat | `defeat` | jingles_PIZZA03, [Kenney](https://opengameart.org/content/85-short-music-jingles) |
| A hero is destroyed | `shatter` | cannon_02, [rubberduck](https://opengameart.org/content/25-cc0-bang-firework-sfx) + bfh1_rock_breaking_01, [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) |
| Congratulations | `laurel` | Cure7, [Someoneman](https://opengameart.org/content/cure-magic) |
| Fireworks | `firework` | fw_01, [rubberduck](https://opengameart.org/content/25-cc0-bang-firework-sfx) |
| Press a button | `button` | sfx100v2_switch_02, [rubberduck](https://opengameart.org/content/100-cc0-sfx-2) |
| A poisonous minion destroys another | `poison` | bfh1_glass_breaking_05, [rubberduck](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) + splash_01, [rubberduck](https://opengameart.org/content/100-cc0-sfx) |
