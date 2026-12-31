# Design: Classic Hearthstone Arena, PVE fan recreation (June 2014)

What the game must be. How the code does it is in [`HANDOFF.md`](HANDOFF.md), what comes next in
[`ROADMAP.md`](../ROADMAP.md).

## Goal
A playable, fan-made PVE recreation of original Classic Hearthstone **Arena** as of the June 2014
launch patch (1.0.0.5832): draft a 30-card deck, then play a run against AI opponents to 12 wins or
3 losses. It is a static site on **GitHub Pages**, with a headless **tune harness** to evolve the AI.

## June 2014 rules (fidelity spec)
- **Draft:** entry 150 gold; choose 1 of 3 random classes (9 available); 30 picks of 1-of-3;
  only neutral + chosen class offered; **no copy limits** (legendaries included).
  Original drafting: picks **1, 10, 20, 30** guaranteed Rare/Epic/Legendary tier.
  Weighting approximation: class cards +50%, spell/weapon +50% (multiplicative); rarity mix
  ~79% common / 15% rare / 5% epic / 1% legendary. (2019 forum modifiers used as best-available
  approximation; flagged in code as tunable.)
- **Run:** play to **12 wins or 3 losses**; matchmaking by win/loss record (approximate AI deck
  strength scaled to record). No rewards: a run ends with congratulations.
- **Match:** hero powers cost 2, once/turn (VAN_ versions); P1 opens 3, P2 opens 4 + **The Coin**;
  mulligan; mana cap 10; board cap 7; hand cap 10; **fatigue** increments on empty draw.
- **Keywords (2014 only):** Taunt, Charge, Divine Shield, Stealth, Windfury, Freeze, Enrage,
  Spell Damage, Overload, Secret, Choose One, Combo, Battlecry, Deathrattle. Exclude later
  keywords (Rush, Lifesteal, Reborn, etc.). Card stats frozen at `VAN_` values.

This is the Classic pool, and it stays playable as it is. Before a run the player can choose a larger one instead: Classic
to Goblins vs Gnomes (with Naxxramas), Classic to The Grand Tournament (with everything between), or Classic to Whispers of the
Old Gods (with The League of Explorers).

## Constructed
- **Eras:** the player chooses one of two, and each has its own cards, decks and tiers. The Grand Tournament has every collectible card from
  Classic to The Grand Tournament, 698 in all, including the two promotional Legendaries that Arena leaves out. Whispers of the Old Gods is
  the Standard format of 2016: 720 cards, without Naxxramas, Goblins vs Gnomes and the promotion and reward cards. Random cards in a match come
  from its era. A deck stays in the era it was made in.
- **Decks:** 30 cards, at most two copies of a card and one of a Legendary. Any number of decks, with no collecting: every
  card is there from the start.
- **Open lists:** each side knows the 30 cards the other started with, never the hand or the order of the deck. The
  opponent holds to the same limit. It uses your list to choose its opening hand.
- **Opponents:** the AI decks are real lists of 2015 and 2016, apart from the owner's Zoo Warlock. These and your own can be
  chosen for either side, and the last choices are remembered. The Grand Tournament has two for every
  class, the first of each picked by the owner, and Whispers of the Old Gods one. The opponent plays each to its plan where that wins more games, and otherwise by its general
  rules:
  - StrifeCro's Totem Shaman of August 2015. Its plan is to play the strongest card every turn, fill the curve, and answer
    with area damage when needed.
  - Xixo's Mech Shaman of August 2015. It races from the start: burn is for the enemy hero and Leeroy Jenkins for the kill,
    unless the board is being lost.
  - Reynad's Dragon Priest of August 2015. Its plan is to hold the board early with minions that grow while it holds a
    Dragon, and win late with Ysera.
  - Trump's Control Priest of August 2015. It clears the board and heals, and wins late.
  - Rdu's Secrets Paladin of August 2015. Secrets go down early only with mana nothing else needs; Mysterious Challenger is
    for turn 6.
  - Chakki's Aggro Paladin of August 2015. It goes for the hero from turn 1, puts Ironbeak Owl and Arcane Golem back from its
    opening hand, and saves the Owl for a Taunt, a Divine Shield or a minion with 4 or more Attack.
  - Eloise's Dragon Druid of August 2015. It gains mana early, then plays Dragons and other large minions.
  - Varranis' Token Druid of August 2015. It fills the board early, starting with Living Roots, and keeps it full. Force of
    Nature and Savage Roar wait for the kill while it holds both; one alone is used when it clearly pays.
  - Orange's Midrange Hunter of August 2015. It fights for the board, goes for the face from turn 6, and saves Kill Command
    for the kill.
  - Jab's Face Hunter of September 2015. It goes for the face from the first turn, turns to the board only when it is about to
    lose it, and saves Kill Command for the kill.
  - Amaz's Tempo Mage of August 2015. It fills the curve first. Effigy waits for a minion of 4 mana or more, and nothing is
    saved for Antonidas.
  - Zalae's Mech Mage of February 2015. It floods the board with cheap Mechs, then finishes with Frostbolt and Fireball.
  - Hyped's Midrange Rogue of March 2015. It fills the curve, with cheap removal early and strong minions late.
  - Kolento's Oil Rogue of June 2015. It controls the board with cheap spells, then buffs its weapon with Deadly Poison and
    Tinker's Sharpsword Oil for a big hit or a Blade Flurry.
  - Orange's Dragon Warrior of August 2015. It removes threats and wins late. Alexstrasza is for the enemy hero, or its own
    when low, and Grommash for the kill.
  - Kitkatz's Control Warrior of August 2015. It gains Armor, removes threats and wins late.
  - The owner's Zoo Warlock. Its many buffs go on Nerubian Egg, and Doomguard waits until at most two other cards are in hand.
  - Trump's Demon Handlock of August 2015. It is a slow deck of Giants, Twilight Drakes and Taunts, with Voidcaller to bring out
    Mal'Ganis. It keeps a full hand while it holds Mountain Giant, so the Giant comes down early, and saves Sunfury Protector
    and Defender of Argus for minions to put beside them.
  - For Whispers of the Old Gods: Hoej's Control Shaman, FlepS's C'Thun Priest, Turna's N'Zoth Paladin, Caster's C'Thun Druid, J4CKIECHAN's
    N'Zoth Hunter, Abar's Reno Mage, Fyrzabre's Deathrattle Rogue, Nostam's Pirate Warrior and AKAWonder's C'Thun Renolock, all of May to
    August 2016. Seven are played by the general rules, as plans of their own won no more games. The N'Zoth Paladin plays Doomsayer for the board it
    clears and saves Forbidden Healing for its hero. The C'Thun Renolock holds C'Thun, Twin Emperor Vek'lor, Reno Jackson and Doomsayer for
    their moment.
  - In every deck Big Game Hunter waits for a target. Any card saved may be used when the board is being lost.
- **Records:** each deck you built counts its own wins, losses and ties, for exactly the cards it has. Changing the cards starts the
  record again. Conceding is a loss. Nothing touches the Arena run.

## Principles
- **One engine:** deterministic, seedable and free of DOM and browser code. The browser and the headless
  simulator share it, through `legalActions(state, player)` and `apply(state, action) -> {state, events}`.
- **Data-driven cards:** stats and keywords come from `data/cards.json`, which is committed so nothing is
  fetched at build or run time. Unique behavior lives in scripts by card id.
- **AI changes are experiment switches**, off by default and compared in tune runs. Winners become the
  default, losers are deleted with their plumbing.
- **Approximations are labeled.** Exact 2014 draft weights were never published, so they are
  tunable constants.
- **No Blizzard assets in the repository.** Card art is hotlinked from the Hearthstone Wiki (CC BY-NC-SA)
  with attribution.
