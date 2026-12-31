# Handoff — Classic HS (June 2014 PVE recreation)

Read [`DESIGN.md`](DESIGN.md) first: it says what the game must be. This file covers how the code is laid
out, the decisions behind it, and the gotchas. [`ROADMAP.md`](../ROADMAP.md) has what comes next.

Work happens in pull requests to `main`. Each pull request runs all tests on GitHub (`.github/workflows/test.yml`, the browser tests split across three machines),
and branch protection lets it merge only once that `test` check has passed against the latest `main`: a pull request
that falls behind must merge `main` in and pass again. Nobody can push to `main` directly, admins included. Every merge
builds and deploys the live site without testing again (`.github/workflows/pages.yml`), so ask before merging.
Record user-visible changes in `CHANGELOG.md`.

## Architecture map (`src/engine/`)

| File | Role |
|---|---|
| `types.ts` | All state/action/event types. `GameState.spellMult` is transient (Velen). |
| `rng.ts` | Seedable mulberry32-style; all randomness flows through `state.rngState`. |
| `data.ts` | Card lookup from `data/cards.json`. Normalizes weapon durability; adds `hexfrog` pseudo-def. Hero-power-per-class map. |
| `state.ts` | Factories, `refreshAll` (auras + enrage + special stats), `weaponAttack` (Spiteful Smith), `cloneState` (copies by shape for speed: a new nested state field must be added to it). |
| `keywords.ts` | Printed keywords, ENRAGE table, CANNOT_ATTACK set. |
| `aura.ts` | Stat auras, `hasChargeAura` (Deckhand/Rhino), `costAuraDelta` (Apprentice/Portal/Wraith/Venture Co./giants). |
| `events.ts` | `emit` logs an event and `react` runs what answers it: minions oldest first across both boards, then weapons, cards in hand and secrets (depth-capped 12). `together` holds the answers back until area damage has landed in full. `processDeaths`, `checkGameOver`, injectable lookups + hero-damage hooks. |
| `effects/primitives.ts` | damage/heal/draw/summon/buff/silence/transform/steal/freeze/weapons/mana. `spellMult` applied here; Commanding Shout floor; Auchenai checks `state.active`'s board. |
| `effects/cards.ts` | `Ctx`/`CardScript` types, `reg`, shared helpers (`tm`, `foe`, `dmg`, …), neutral + Druid scripts. Exports `SCRIPTS`. |
| `effects/cards2.ts` | Hunter/Mage/Paladin/Priest scripts. |
| `effects/cards3.ts` | Rogue/Shaman/Warlock/Warrior/rest of Priest, remaining neutrals, hero powers (incl. `SHADOWFORM_1/2` pseudo-ids), tokens, Coin, Dream cards, `HERO_POWER_TARGETS`. |
| `effects/naxx.ts` | Curse of Naxxramas scripts (ids `FP1_*`). Echoing Ooze, Loatheb, Kel'Thuzad and Stalagg/Feugen keep state in `Minion.echo`, `PlayerState.spellsCostMore`, `PlayerState.diedThisTurn` and `GameState.fallen`, all optional so older saves still load. |
| `effects/index.ts` | Imports all card files (side-effect registration), registers trigger + deathrattle lookups into `events.ts`. **Import this (or `game.ts`) or scripts are inert.** |
| `secrets.ts` | Every secret (`SECRET_IDS`): `beforeAttack` (queues and resolves attack secrets, returns the final target), `counterSpell`, `redirectSpellTarget`, `afterMinionPlayed`, Ice Block hook, Eye for an Eye / Redemption via secret lookup. Self-registers on import. |
| `effects/gvg.ts` | Goblins vs Gnomes scripts (ids `GVG_*`, Spare Parts `PART_*`). Mechs are `race: 'MECHANICAL'`. Wee Spellstopper sets `Minion.auraElusive`; Mal'Ganis is read by `heroImmune` in `state.ts`; V-07-TR-0N has `MEGA_WINDFURY` (`attacksAllowed` in `keywords.ts`). |
| `effects/brm.ts` | Blackrock Mountain scripts (ids `BRM_*`). Deaths-this-turn discounts and Dragon Consort are in `costAuraDelta`; "holding a Dragon" targeting is `TargetSpec.when`; Resurrect reads `PlayerState.graveyard`. |
| `effects/tgt.ts` | The Grand Tournament scripts (ids `AT_*`), Joust and the upgraded hero powers. |
| `discover.ts` | Discover: see [below](#discover). |
| `effects/loe-class.ts`, `effects/loe-neutral.ts` | The League of Explorers scripts (ids `LOE_*`, Rafaam's artifacts `LOEA16_*`). Dart Trap and Sacred Trial are in `secrets.ts`. In `resolve.ts`: Brann Bronzebeard (`battlecry`), Djinni of Zephyrs (`djinnis`) and Naga Sea Witch (`effectiveCost`). Eerie Statue is in `refreshStats`. Two triggers that are not logged serve them: `afterMinionPlayed` (after secrets, before `afterSummon`) and `overload`; every Overload has to go through `overload()` in `resolve.ts`. |
| `cthun.ts`, `paying.ts`, `both.ts`, `cast.ts`, `hand.ts`, `transforming.ts`, `targets-og.ts` | The rules of Whispers of the Old Gods: see [below](#whispers-of-the-old-gods). |
| `effects/og-rules.ts` and the other `effects/og-*.ts` | Whispers of the Old Gods scripts (ids `OG_*`): the 42 cards the rules were built for, and five files for the other 92. |
| Rules shared by the expansions | `MISFIRE` mechanic (`misfire` in `combat.ts`: 50% to attack another enemy character, ignoring Taunt, before secrets), `handTriggers` on a `CardScript` (run from `emit` for cards in hand; the `draw` event carries the drawn card's `iid`), `CardInstance.handAttack/handHealth` (added when played), `countRace` in `state.ts`, and `poolCards`/`POOL_SETS` in `data.ts` with `randomPoolCard` in `primitives.ts` for random cards from the match's pool. Tests in `test/shared-rules.test.ts`. |
| `targets.ts` | `TARGET_SPECS` (per-card targeting domains/filters/choose-one choices), `PLAY_REQUIREMENTS` (weapon/2-minion/etc. gates), `validTargets`. Elusive excluded from spell/power targeting only. |
| `rules.ts` | `createGame` (3/4 opening + Coin, random first), `applyMulligan`, `startTurn` (mana ramp, overload lock, corruption, Conceal expiry, Headcrack return), `endTurn` (die-at-end, Shadow Madness return, temp resets, freeze thaw). |
| `combat.ts` | `canMinionAttack`/`canHeroAttack`/`attackTargets` (taunt+stealth), `resolveAttack` (secrets → attack event → onAttack → deaths → simultaneous damage → weapon durability; Gorehowl, Longbow immune). |
| `resolve.ts` | `effectiveCost`, `canPlayCard`, `playCard` (battlecry/spell/weapon/secret pipelines, combo, overload, Velen `spellMult`), `usePower`, `powerTargets`. |
| `game.ts` | Public API: `newGame`, `legalActions`, `apply` (clones state, returns `{state, events}`). Hero attacker sentinel `HERO_ATTACKER = -1`. Re-exports helpers. |

## Draft, run and sim map

| File | Role |
|---|---|
| `src/draft/cardPool.ts` | `POOLS` (Classic, Classic to Goblins vs Gnomes, Classic to The Grand Tournament, Classic to Whispers of the Old Gods; `upgradePool` moves saves from the retired three) and `cardPool(class, pool)`: neutral + class cards whose `set` is in the pool (Classic is 380 cards: the two Promo legendaries are excluded). `FREE` counts as `COMMON`. A run's pool is `RunState.pool`; a match's is `GameState.pool`, which random cards and the bot's guesses read. The last pool chosen is `Settings.pool`, shown first on the pool screen. |
| `src/draft/arena.ts` | Class offer, rarity roll, weighted 1-of-3 offers, tunable constants. `draftWeight` adds `NEWEST_SET_WEIGHT` for minions of the pool's `boosted` set (GVG, TGT or OG; Classic has none); spells and weapons keep only their own bonus. Constructed does not use it. |
| `src/draft/judge.ts` | `cardRating` (1 to 5 from `data/ratings.json`, with a lower `repeat` value for some second copies), the mana `CURVE`, `deckScore` (ratings minus 1 per card off the curve) and `pickValue`. |
| `src/draft/drafter.ts` | `choosePick(rng, offer, deck, skill)`, `draftDeck`. Skill = chance of taking the most valuable card, otherwise a random one. Below zero it is the chance of taking the least valuable one. |
| `src/draft/run.ts` | Pure, JSON-serializable `RunState`: `newRun` → `chooseClass` → `pickCard` ×30 → `nextMatch` / `recordResult`. **The GUI should use this.** Human is player 0. |
| `src/ai/policy.ts` | `Policy` type and `randomPolicy`, used by tests and `npm run sim`. |
| `src/sim/run.ts` | `playGame`, `simulateRun`, CLI: `npm run sim -- [runs] [draftSkill] [seedPrefix] [random\|default]`. Node-only; do not import from the web app. |

Decisions:
- The sourced 79/15/5/1 mix is an average over all cards shown, so it **includes** the four
  guaranteed picks; normal picks therefore roll rare-or-better only ~8.8% of the time.
- Ties add neither a win nor a loss (wiki, Gameplay page) but do advance to a new opponent.
- `nextMatch` is derived from seed + games played, so reloading a saved run gives the same match.
- Card ratings and the curve are the owner's judgment, kept in a spreadsheet they edit. `data/ratings.json` is a copy of
  it: change ratings there first, then copy them over.
- Opponent draft skill runs in a straight line over wins minus losses, from -0.35 at 0-2 to 0.9 at 11-0 (`WORST_SKILL` and
  `BEST_SKILL` in `run.ts`), about -0.16 at 0-0. A skill 1 deck beats
  skill 1 about 48%, 0.85 57%, 0.15 74%, 0 76%, -0.29 85% and -0.5 86% (284 games each, up to ±6 points, by a bot with a much
  lighter search). The real bot gave 75% against 0 and 90% against -0.5 (101 games each, ±8 and ±6). Measure again after
  changing how picks are valued.

## Decks map

| File | Role |
|---|---|
| `src/decks/deck.ts` | Pure. What a constructed deck may hold (`refusal` says why a card cannot join), names, and records. A record belongs to the exact cards it was won with, so changing the cards resets it and undoing the change does not. |
| `src/decks/eras.ts` | The eras of Constructed. `Deck.era` and `Opponent.era` say where a deck belongs, and `Settings.era` which era is on screen. A deck saved before 0.12 has none and is read as `TGT`. |
| `src/web/deckStore.ts` | Decks in `localStorage` under `classic-arena:decks`, apart from the run. Every save re-reads the store and changes one deck, so two tabs never undo each other. What cannot be read is kept under `classic-arena:decks-damaged`, and data from a newer version is never written over. `false` means not saved: tell the player. |
| `src/decks/browse.ts` | Pure. The filters, search and order of the Collection and the editor, and `pageAt`, which keeps the place when the page size changes. |
| `src/decks/opponents.ts` | The opponents' decks: two per class for The Grand Tournament, of which the owner chose the first, and one per class for Whispers of the Old Gods. Adding one here is enough to offer it to both sides. `chosenDeck` and `chosenFoe` in `building.ts` read the choices from the settings, by `id`, so never rename an `id`. `opponentName` makes the name shown from it: `totem-shaman` is Totem Shaman. `winRate` gives a deck its tier badge (`tierOf`). Remove it when a list changes, until all the decks of its era have played each other again. |

A constructed match is `GameState` with `openLists`, saved beside the run with a `Duel`: the deck's id and both starting
lists. `duel: null` means the match belongs to the run, as in every save from before 0.9. `finish` in `main.ts` sends the
result to one or the other. A deck deleted meanwhile drops the result, and an AI deck keeps none.

## Web map

| File | Role |
|---|---|
| `src/web/interaction.ts` | Pure click logic: `nextStep` says what a selection still needs (choice, slot, target, go), always from `legalActions`. |
| `src/web/playback.ts` | Pure. `toBeats` turns one action's engine events into ordered visible beats, cause first. `applyBeat` steps a display copy of the match through them. Hidden cards must be `null` in a beat. `hits` carry their `cause` (card, power, secret or acting minion), none for attacks and fatigue. |
| Triggers | `trigger` in `events.ts` runs every trigger. With `apply(…, { showTriggers: true })`, which only the browser game uses, one that changed anything logs `triggered` ahead of its effects; the AI search skips that cost. `toBeats` puts it in `lit` on the next beat, and `flare` in `effects.ts` lights the bolt. `hasTrigger` decides who has one: any script with `triggers` or `onAttack`, except those that only destroy or freeze what the minion hits. |
| `src/web/looks.ts` | Pure. How a card's damage looks. Spells follow `data/schools.json` (official schools, written by `data/build-schools.mjs`); minions, weapons and hero powers are listed by hand, and anything else slashes. A new damaging card without a school belongs in the table of its set: `OWN` (Classic), `NAXX`, `BRM`, `GVG` or `TGT`. Expansion spells are listed there too, as `data/schools.json` covers Classic only. A weapon's Deathrattle damage is credited to it through the engine's `weaponDestroyed` event. |
| `src/web/effects.ts` | Spell and effect animations on top of `motion.ts`: `strike` (one target), `sweep` (a whole side), `mend`, `swell`, `unveil` and so on. The engine does not report freezing, silence, buffs or new shields, so `changes` in `playback.ts` compares the display with the result. Use `sustain` for a motion of a real element that must survive a redraw. |
| `arrival` and `grow` in `main.ts` | A minion summoned without being played flies from the deck or hand it left (Deathlord, Voidcaller), rises when Kel'Thuzad returns it, and falls from above when it costs 9 or more (Thaddius). Minions in `GROWS` swell when they grow on their own. The log lines for these are in `narrate`. |
| `src/web/signatures.ts` | Pure. Which cards have an animation of their own, as card id to move name: `STRIKES` (one target), `AREAS` (many), `CASTS` (spells that hurt nothing, secrets as they trigger, Battlecries) and `ARRIVALS` (summoned minions, by the minion's id). A card in none of them moves as `looks.ts` says. |
| `src/web/spectacle.ts` | Draws those moves, one function each; the compiler complains about a move without one. Everything plays in `#fx`, must remove itself, and does nothing with reduced motion. `pictures.ts` holds the SVG drawings they use. |
| `src/web/moments.ts` | Match start, turns, mana, hero powers, weapon buffs and the end. `watchTable` in `main.ts` compares each redraw with the last and animates what changed (turn, mana, used powers), so rules code never triggers these. `play`/`scene` mark the start and end scenes, which nothing skips; `clearTable` stops them. |
| `src/web/drafting.ts` | Hero choice, picks and the finished deck. The mana curve sits outside `.deck`, in the middle. `click` in `main.ts` saves and draws the new screen at once; `hold` then hides, on every redraw, what has not landed yet. `stopDraft` ends it all when another choice comes first, and each step asks `live()` before going on. |
| `src/web/motion.ts` | Card and combat animations. Doubles fly in `#fx` towards a position looked up every frame; `arrive` in `main.ts` hides the real card until then. Only `.field`, the board, shakes (`quake`). An attacker lunges itself; the redraw on impact sends its replacement home (`blow`, `homeward`). The engine reports no weapon breaking, so `breakWeapon` compares the display with the result. |
| `src/web/settings.ts`, `help.ts` | The settings popup behind the gear, and the help page. Both animation speeds, the volume and which tips were seen are saved under `classic-arena:settings` apart from the run. Tip and help text. |
| `src/web/voice.ts` | `voice(cardId, kind)` plays a minion's recording (quote, or a legendary's music), linked from the wiki by `data/voices.json`. Audio elements, not Web Audio: the wiki sends no CORS headers. |
| `src/web/effectFiles.ts` | Hand-picked wiki files for interface sounds and, by card name, spells and hero powers. `sound.ts` falls back to its own recording if one does not start in 0.3 s. `MOMENTS` are played with `moment(name)`; menus, panels and Back sound where they open and close (`openMenu`, `toggleLog`, `toggleTracker`, `stepBack`), not in `click`, so that the Back button is heard too. |
| `src/web/sound.ts` | `sound(name)` plays a file from `src/web/sounds/`. Does nothing until the first click, which browsers require. Called from `main.ts` where something becomes visible, and from `moments.ts` where only the animation knows the moment. Independent of reduced motion. Sources are in `SOUNDS.md`. |
| `src/web/drag.ts` | Pointer events to drags. `main.ts` decides what a drag means. Pointers cannot play a card by clicking; the click flow in `interaction.ts` remains for attacks, hero powers and targets chosen after a drop. There is no keyboard support, by choice. |
| `src/web/render.ts` | View → HTML string for the match and the Arena. `View.place` says which screen is up when no match is. |
| `src/web/building.ts`, `decks.css` | The Collection, Deck Building and Constructed screens, and the enemy deck list during a match. Their clicks are in `clickBuilding` in `main.ts`. Typing in the search box replaces only the cards, so the box keeps the focus. |
| `src/web/back.ts` | The Back button. The browser's history holds one entry for each step away from the main menu. `stepsIn` in `main.ts` counts the steps and `stepBack` undoes the last one, so a new screen or panel has to be added to both. |
| `src/web/tracker.ts` | The deck tracker: your starting list against what `v.game` still has in the deck, so it follows the animations and gives nothing away early. `toggleTracker` in `main.ts` adds or removes only the panel. Its place is worked out in `decks.css` from `--edge`; where the empty space is too narrow the table shifts left (`--left`, `--right`) and the board shrinks. Below 1260 by 501 it lies over the table and starts closed. |
| `src/web/pieces.ts` | Card faces, portraits, the mana curve and deck lines, shared by both. |
| `src/web/main.ts` | Controller: clicks, hold/hover preview, animation, opponent loop, `localStorage` save (`classic-arena:v2`). |
| `src/web/text.ts` | Card text, choice labels, `narrate` (match log; must never name an unrevealed enemy secret). |
| `src/web/art.ts` | wiki.gg URLs, loaded/failed tracking. Cards fall back to a CSS face without art. |
| `src/web/install.ts`, `src/sw.js` | Installing on phones only (`hover: none` and `pointer: coarse`): the manifest link and service worker are added at run time, so computers get neither. `sw.js` is filled in by the plugin in `vite.config.ts` with every built file and a hash of them, serves each version from its own cache, and activates a new one only when `main.ts` says no match is under way. Card art is deliberately not cached: the wiki sends no CORS header, and Chrome counts every opaque response as about 5 MB of quota. Manifest and icons are in `public/`; `icon.svg` is the source of the PNGs. |

- `act` in `main.ts` settles an action at once (`settleAction` applies and saves it) and adds it to `plays`. `playOut`
  shows them one by one with `perform`, on a display copy (`v.game` is that copy meanwhile, so never save it), and then
  runs the opponent's turn. `v.next`, or `now()`, is the match after everything queued: decide what is legal by that and
  use `v.game` only for what is on screen. While something plays, show a new selection with `update()`, not `draw()`,
  which replaces elements and cuts their motion short.
- Saves are taken after every action, including mid-match and mid-enemy-turn. Bump `SAVE_KEY` when
  `RunState` or `GameState` changes shape.
- Phones held upright are not supported, by choice: `#turn` covers the page and `menuClosed` holds the match. The
  `max-width: 860px` styles remain as the base of sideways phones and for upright tablets, which one test covers.
- wiki.gg returns 403 to spoofed browser user agents from curl; test art in a real browser.

`test/helpers.ts` builds games with mulligan skipped and lets tests mutate state directly
(`giveCard`, `putMinion`, `setMana`). `test/sim.test.ts` has `playRandomGame` /
`checkInvariants`, used by determinism + completion tests.

## Key design decisions (keep these)

- **Determinism:** every random choice uses `state.rngState`; `apply` is clone-then-mutate.
  Same seed ⇒ identical `state.log`. Never use `Math.random` in the engine.
- **Injection, not imports, for registries:** `events.ts` knows nothing about cards/secrets;
  `effects/index.ts` and `secrets.ts` register lookups at import time. Avoids circular imports.
- **Play order:** minion = summon → `cardPlayed`/`minionPlayed`/`minionSummoned` (every "whenever") → deaths →
  battlecry → counters++ → overload → deaths → after-play secrets → `afterSummon` (every "after") → deaths.
  Spell = pay → counters++ → `cardPlayed` → `spellCast` → Counterspell → overload → deaths → Spellbender → effect
  (with `spellMult`) → `afterSpellCast` (Wild Pyro) → deaths. Edwin counts cards *before* itself; Questing does not
  buff itself.
- **Deaths:** simultaneous batches, processed in summon (iid) order, looped (cap 30) for chains. A minion's own
  Deathrattle takes its place among the minions that answer `minionDies`, and secrets come after it; hero death is
  checked last.
- **Secrets** (wiki "Advanced rulebook"): one event can trigger several, in play order, never on the
  owner's turn. Secrets queue on their condition when an attack is proposed, then check again when they
  resolve (Freezing Trap needs a living attacker, Explosive Trap does not). A redirect proposes a new
  attack, which can queue more. Deaths and game over are checked after all of them. Secret damage gains
  Spell Damage. A minion that died to its own battlecry is still copied by Mirror Entity (until Patch 7.1).
- **2014 wordings that differ from later patches:** Secretkeeper and Eaglehorn Bow react to either
  player's secrets, Murloc Warleader buffs all other Murlocs, Bestial Wrath targets any Beast, Bane of
  Doom has a six-demon pool, Multi-Shot needs two enemy minions, Blood Imp buffs at end of turn.
- **Targeting:** "a minion" means either side. Spells that need board space are unplayable on a full board.
- **Hero combat:** a hero never strikes back when attacked; hero powers ignore Spell Damage.
- **Freeze thaw:** at end of owner's turn if the character did not attack.
- **Engine has zero DOM/browser deps and zero runtime npm deps.** Keep it that way.

## Discover

`discover(state, player, options)` in `engine/discover.ts` asks for one of several ids, and `discoverCard` in `effects/cards.ts` does
the usual kind: three cards from the pool, one into the hand. A script calls it wherever the choice comes and goes on with
the answer.

- **How it works.** The engine cannot wait, so a play without an answer stops there. `apply` returns the table as it stood, with
  `GameState.discovery` holding the options, and `legalActions` gives only `DISCOVER` actions, one for each option. Answering plays the
  same action again from its start with every answer so far. The same start gives the same play, so nothing changes on the
  way, and only events not yet returned are returned. Anything may be offered: Sir Finley's options are Hero Powers.
- **On screen** it is `discoverModal` and `foeChoosing` in `render.ts`, and `dealOptions`, `choose` and `takeChoice` in `main.ts`. The damage of a Cursed! is
  recognized as hero damage with no minion behind it, between the start of the turn and the draw, so a later card that hurts its own hero
  then needs a source.
- **Do not change the state while a choice is open.** The answer starts from `discovery.from`, so the change would be lost.
- **Two choices in one play** (Brann) stop it twice. `discovery.picks` has the earlier answers.
- **Nobody to ask.** On the other player's turn, and inside `choosingAtRandom`, the choice is random. Yogg-Saron's spells need that.
- **Hidden.** The engine logs nothing about the options or the pick. The screen must show `discovery.options` only to `discovery.player`.
- **The opponent** searches with `act` (`ai/choices.ts`), which answers choices in imagined worlds, where the options are imagined too. It
  takes the option with the highest `offerWorth` (`ai/offers.ts`) without trying the others, so Discover does not slow the search. Once the real
  options are on the table, `answer` in `planner.ts` plans the turn after each. A card still in hand at the end of that turn counts by
  `offerWorth`: the owner's rating, whether it can be played soon, and what the table needs. Hero Powers and Rafaam's artifacts have rules of their own there.
- **Approximation:** the card goes to the hand at once. In Hearthstone it arrived when the whole play was over, which matters only if
  the play also fills the hand.

## Naga Sea Witch and Djinni of Zephyrs

- **Naga Sea Witch** sets a cost, and only what came later changes it. Iids give the order: a Giant drawn or already in hand costs 5, one
  bounced or made after she arrived is discounted from 5. `CardInstance.costBefore` is the part of `costMod` she overrides. A card's own discount belongs in
  `costAuraDelta`, written with `cardId ===`, which `effectiveCost` switches off for older cards.
- **Approximation:** Preparation, Kirin Tor Mage, Dragon Consort and Wilfred Fizzlebang always count as later than she is.
- **Djinni of Zephyrs** runs the spell's script again on itself, with `Ctx.repeated`: a script that checks again what it may be aimed at must
  skip that check then. The target counts as friendly by its `owner` after the spell, so a spell that takes a minion has to set it.
- `spellCast` carries the mana paid as `cost`, for Summoning Stone.

## Deathrattles given to a minion

`Minion.deathrattles` lists card ids, each standing for the `deathrattle` script of that card, so one spell can hold both halves
(Explorer's Hat). `giveDeathrattle`, `copyDeathrattles` and `triggerDeathrattles` in `primitives.ts` cover Infest, Unearthed Raptor and Princess
Huhuran. Silence, transforming and returning to the hand remove them. Ask `hasDeathrattle` in `keywords.ts`, not the printed
mechanic. Soul of the Forest and Ancestral Spirit keep their own counters, and Goblins vs Gnomes' two cards that look for Deathrattles
do not see those yet.

## Releasing a new set

- **Arena:** set `ready` on the pool in `draft/cardPool.ts`, once the owner's ratings are in `data/ratings.json`; a test fails for a ready pool with
  unrated cards. Until then the format is out of sight, but `npm run tune -- --pool` plays it if its unrated cards are given a value in `draft/judge.ts`.
  A pool that the next one replaces moves to `RETIRED`.
- **Constructed:** `ERAS` in `decks/eras.ts` gives each era its pool, for deck building, random effects and the tools in `src/sim/`. The sets of a
  pool are one list in `POOL_SETS` (`engine/data.ts`); `STANDARD` is the one that Arena does not offer. A changed pool changes what random
  effects make, so measure that era's decks again. The Collection shows `CONSTRUCTED_CARDS`, every card of any era.
- `undraftable` in `engine/data.ts` keeps the C'Thun cards out of drafts only.

## The League of Explorers

- **Opponent.** The new cards are in the lists of `ai/knowledge.ts`. A Cursed! card counts against the side that holds it, and `imagine` keeps it in
  the enemy hand, as both players know of it. `reach` knows Animated Armor and Cursed Blade. `HELD` has cards that wait for something worth
  their effect, and `IN_DECK` what a card shuffled into its own deck is worth.
- **Approximation:** Animated Armor always acts before Ice Block, where Hearthstone went by the order of play. Entomb goes to your own deck even
  with a full board, where a bug of 2015 sent the minion to the opponent's.

## Whispers of the Old Gods

All 134 cards are built, with launch behaviour from the wiki's pages of summer 2016. `effects/og-rules.ts` has the 42 that needed a rule of their own:
C'Thun and his 17 cards, the five Forbidden cards, Yogg-Saron, N'Zoth and so on. The others are in the five `og-*` files by class and number.

| Need | Use |
|---|---|
| Feed C'Thun, ask about him | `empower`, `cthunHasTen`, `cthunStats` in `cthun.ts`. The bonuses are kept on the player and given to a C'Thun when he enters play. `handStats` gives what any minion card in hand is worth now, for the screen and the bot. |
| Spend all Mana, pay with Health | `spendAllMana`, `canPay`, `pay` in `paying.ts`. Thing from Below and Blackwater Pirate are in `oldGodsCost` there. |
| Cast a random spell | `castRandomSpells` in `cast.ts`. Nothing answers such a spell, it does not Overload or count, and deaths are settled after each. Yogg-Saron goes on after he has died, up to 30. A test casts every spell in the pool, so a new spell is covered as soon as it has a script. |
| Memory of the match | `PlayerState.spellsCastThisGame`, `totemsSummoned` and `graveyard`. Ask `isTotemCard` in `power.ts`, as some Totems have no tribe in the data. |
| Choose One | Write the script for `c.choice` 0 and 1 as usual. With Fandral Staghelm the play has no `choice`, and `both.ts` runs the script for 0 and then 1. A card that needs the other order goes in `SECOND_FIRST`, one that merges in `MERGED`. |
| Evolve | `evolve` in `transforming.ts`. |
| Put a minion from hand or deck into play | `putIntoPlay` in `hand.ts`, which keeps what the card had gained. Y'Shaarj and Deathwing need it. |
| A 1/1 copy in hand | `addOneOneCopy` in `hand.ts`. |
| After an attack that kills | the `attackKill` trigger, with `ev.attacker`. |
| Damage dealt by a spell | `ev.spell` on a `damage` event. |

- **Targets** of all 134 cards are in `targets-og.ts`, from the play requirements in the launch data. `Enrage` for Aberrant Berserker and
  Bloodhoof Brave is in `keywords.ts`. So a card script should need no shared file.
- **For the screen.** Events: `cthun` (`attack`, `health`, `taunt`; shown only if `shown`, since a player without a C'Thun gives nothing away) and
  `randomCast` (`cardId`, `target`, `iid` of the caster, `fizzled`; a secret has `secret` and no `cardId`). Shifter Zerus uses `handTransform`.
  Buffs from Yogg-Saron's spells show only after his last one, as the engine does not log them.
- **Opponent.** The cards are in the lists of `ai/knowledge.ts`. `oldGods` in `ai/plans.ts` says what a card loses by being played too early or for nothing, in Arena
  too: without it the bot casts such cards only to use up its Mana. `coming` in `evaluate.ts` is a minion's Attack after its owner's next turn starts.
  `positionKey` and the lethal search tell apart positions by `thisTurn` (Cho'gall, Embrace the Shadow, C'Thun's bonuses). It has no sense of what
  Yogg-Saron's spells may do beyond the ten worlds it imagines, and no reason to save cards for C'Thun.
- **With Naga Sea Witch**, the discounts of Thing from Below and Blackwater Pirate and the 1 Mana of Shadowcaster's copy go by order of arrival, like all others.
- **Approximations.** A spell cast at random that you could not have played yourself, such as Cleave against one minion, does nothing. Starfall with Fandral deals
  5 to a friendly target, not the 7 of a launch bug. Damage from cards that go off when drawn, such as the Burrowing Mine, does not
  heal through Hallazeal. A silenced C'Thun gains nothing more; the wiki of the time says both.
  Ragnaros, Lightlord does not save a minion that took lethal damage at the end of the turn. Aberrant Berserker, damaged when Darkspeaker swaps
  its stats, gets its +2 Attack again when next damaged. With Brann Bronzebeard, Malkorok's first weapon still runs its Deathrattle.

## The Grand Tournament

- **Opponent.** It uses the Hero Power again after an Inspire minion or with extra uses (a Hero Power that draws was dropped
  once mana was spent), values an upgraded Hero Power by its owner's Health (`POWER_VALUE`), and knows the roles of the new
  cards. An Inspire minion played this turn counts only for its stats and what it has already done, by the owner's
  choice: stats on the board come first. The ratings already draft for Joust and Dragons.

Spell sounds: the wiki's card pages list none, so `effectFiles.ts` was picked from a listing of every audio file there
(`list=allimages`). About ten of the new cards have a recording of their own; the rest borrow a related card's.

How it works: the Hero Power's cost and uses are in `engine/power.ts`; `inspire`, `discard` and `equip` are triggers;
Joust and the card scripts are in `engine/effects/tgt.ts`. `data/build-tgt.mjs` takes shape from the latest data and
name, cost, stats, wording and Overload from build 9786. The upgraded hero powers are no longer in the latest data and
keep their launch shape; their pictures are filed as `HERO_0*bp2`.

## Data gotchas (`data/cards.json`)

- Classic weapons have no `durability` in the raw data; the real value sits in `health`. `data.ts` normalizes at load.
- `npm run data` (`build-cards.mjs`) writes a `cards.json` with only the Classic cards, dropping every expansion. The
  scripts below have to run again after it, and weapon handling needs checking.
- The scripts below share `data/source.mjs`: loading a build's data, and `addSet`, which puts one expansion into `cards.json`.
- Naxxramas cards come from `data/build-naxx.mjs`, which swaps them into `cards.json` without touching the rest:
  shape from the latest data, cost, stats and wording from build 6024 (Sept 2014, the oldest served), so Sludge
  Belcher is 3/5 and Reincarnate costs 2 and hits any minion. Their `set` is `NAXX`, which is what pools filter on.
- Goblins vs Gnomes cards come from `data/build-gvg.mjs` the same way, with name, cost, stats and wording from the launch
  build 7234 (King of Beasts is a 5-mana 2/6 with a Battlecry, Mistress of Pain has no Lifesteal keyword). It also marks
  the Classic Mechs. The wiki's pictures show later versions of some cards: `web/art.ts` links the earlier
  upload where the wiki has one (`EARLIER`) and for the rest says which parts `render.ts` paints over the current picture
  (`PATCHES`). Before painting, look for the card's name too, not only its id: some originals are filed as
  `Name(number).png`, `Name.png` or under a reprint (`ART_ID`). Compare the pictures by eye before adding to either; the card data's history does not say which pictures changed.
- The League of Explorers and Whispers of the Old Gods come from `data/build-loe.mjs` and `data/build-og.mjs`, with launch values from builds 10784 and
  12574. Spell Damage is read from the launch text, as the latest data has other figures.
- Blackrock Mountain cards come from `data/build-brm.mjs` the same way, with launch values from build 8311. Four
  pictures use the wiki's earlier upload.
- Sounds: `data/build-voices.mjs` writes each minion's lines to `data/voices.json` (`BORROWED` overrides what a card's
  page does not give by id); spell and interface sounds are `web/effectFiles.ts`, where several Blackrock Mountain
  spells borrow another card's, and Nefarian's line for each class is `VERSUS` in `web/voice.ts`. The wiki lists a
  card's sounds in its page's Sounds section, not in the page source; the spell pages checked had none.
- The Goblins vs Gnomes, Blackrock Mountain and The Grand Tournament entries in `data/ratings.json` are the owner's ratings. The sheet's notes on deck synergies
  ("Better with Mechs" and so on) are the `with` field: `SYNERGIES` in `draft/judge.ts` says what each counts and
  when it adds +1 or +2, up to 5. A second weapon rates one less unless the entry has its own `repeat`.
- A weapon leaves play only through `destroyWeapon` in `events.ts`, so Death's Bite's Deathrattle always runs.
- `hexfrog` (Hex token) is a pseudo-def in `data.ts`, absent from cards.json.
- Token ids are inconsistent: some `VAN_`-prefixed, some bare (`EX1_116t`, `CS2_013t`,
  `Mekka1`…). Always copy exact ids from cards.json; `cardDef` throws on unknown ids.
- The data says nothing about targets: targeting lives in `targets.ts`, hand-maintained.
- Shadowform hero powers use pseudo-ids `SHADOWFORM_1/2` (no card defs; cost hardcoded 2).

## Known approximations

- Trigger ordering is simplified vs real HS, so edge cases may differ from 2014 HS.
- Velen doubles via transient `spellMult` around spell/power execution, so it reaches every damage/heal primitive in
  that window unless the caller passes `raw`, as fatigue and Life Tap's own damage do.
- Summoning Portal floor clamps final minion cost to ≥1 when base cost > 0 (approximation).
- Mulligan is sequential-apply but both players act independently; no timer, so Nozdormu does nothing (the owner decided not to build one).
- Every Classic card with card text has a targeted test; Naxxramas cards are covered in `test/naxx.test.ts` and Goblins vs Gnomes cards in `test/gvg.test.ts`, Blackrock Mountain cards in `test/brm.test.ts` and The Grand Tournament cards in `test/tgt.test.ts`. Random games stress them together.

## Project taste (requirements, not suggestions)

- AI/strategy behavior changes ship as **default-off experiment switches**, compared in tune
  runs; promote winners to defaults and **delete losers with all their plumbing**.
- No comments in code unless logic is non-obvious or an approximation needs flagging.
- Don't run regression suites before giving analysis/suggestions when asked for analysis.
- Follow existing one-line dense script style in `effects/cards*.ts`.

## How to verify changes

```
npx tsc --noEmit        # strict, noUnusedLocals/Parameters
npm test                # vitest: rules, cards, AI, draft, and whole random games
npm run test:ui         # Playwright, 3 screen sizes (@one-size tests: desktop only); first run: npx playwright install chromium
```

For deeper stress, write a scratchpad script importing `playRandomGame`-style logic from
`src/engine/game` (see `test/sim.test.ts`). **Do not import test files from `tsx -e`** — the
eval context is CJS and vitest refuses it; use a standalone `.ts` file run via `npx tsx`.

## The AI (`src/ai/`)

Each call picks one action. `imagine` deals ten possible worlds from what a player in that seat could know, `lethal`
looks for a kill that wins in all of them, and otherwise `planner` searches whole turns in one world and scores the
best plans across all of them, through the enemy's answer. `test/bot.test.ts` holds one or more tests per behaviour
rule. A change to what the bot does should keep them passing.

| File | Role |
|---|---|
| `planner.ts` | Turn search, minion placement, the enemy's answer, averaging over worlds. |
| `choices.ts` | `act`: `apply` for the search, which also answers a Discover on the way. |
| `lethal.ts` | Exhaustive kill search: sure lines and gambles. |
| `imagine.ts` | Samples hidden cards, secrets, draw order and dice. Never reads them from the state. |
| `evaluate.ts` | Position, hand, secret, danger, overextension and tempo scores. |
| `mulligan.ts` | Opening hand. |
| `plans.ts` | How the owner wants the constructed decks played: `misplay` is what a card loses by being played before its moment, and `planned` sets who goes for the face. Only with `openLists`, so Arena never uses it. |
| `decks/` | Plans for single AI decks, by the deck's id, where the general rules and `plans.ts` do not fit. `plan.ts` says what a plan can decide, and `index.ts` lists the decks that have one. Only with `openLists`. |
| `knowledge.ts` | Card lists by role and what each class can plausibly do. New card pools need entries here. |

`PlayerState.ruledOut` is kept by the engine: for each set secret, what it has been shown not to be.

## Tuning the AI

| File | Role |
|---|---|
| `src/ai/switches.ts` | Registry of experiments, all off by default. Empty until the next tuning cycle. `parseSwitches('a+b')`. |
| `src/sim/tune.ts` | `npm run tune -- [pairs] [seed] [switch or a+b ...] [--base a+b] [--pool CLASSIC\|GVG\|TGT\|OG\|CONSTRUCTED]`. No names = every switch. Uses all cores. |
| `src/sim/matchups.ts` | `npm run matchups -- [games per matchup] [results file] [stop after minutes] [TGT or OG]`. Every AI deck of an era against every other; `OG` if not said. To share a run between machines, give each a range such as `10-15` for the first number and join the files. Run it again with the same file to go on; a changed deck starts over, but a changed bot needs a new file. |
| `src/sim/plan.ts` | `npm run plan -- [deck id] [deals] [seed]`. A deck with its plan against the same deck without it, on the same deals, facing every other AI deck of its era without theirs. |
| `src/sim/report.ts` | Win rate with a 95% interval, expected arena wins at that win rate, turns, time per game, verdict. |

- Each pair plays one match twice with the policies swapped, so decks, class and coin cancel out.
  A policy against itself scores exactly 50%.
- `--pool CONSTRUCTED` plays the opponents' decks against others of their era, with open lists.
- Cycle: add a switch, test it, **confirm a winner on a new seed**, then make it the default and delete
  the switch. With several switches in one run, expect an occasional false "better".
- A game takes about 4 s of one core, so 500 pairs take about 17 minutes on four; they resolve differences of roughly 2 points.

The bot takes about 22 ms per decision on average in Node, 155 ms at the 99th percentile and 803 ms at worst.

Tried for 0.9 with `--pool CONSTRUCTED`, 500 games each, and removed as no better: guessing the enemy's hand from its open
list (48.8% ± 3.1, and half as slow again), fearing only the area damage and burst on that list (49.8% ± 2.8), and holding
Totemic Might for two Totems (49.6% ± 1.8). Commit `2b56f00` has the code.

The plans in `plans.ts` are the owner's choice, not a tuning result. Over 124 deals played with and without them they were level
(54 wins against 55). They change about one decision in twenty.

Compare a change only against the bot on `main`, never against earlier versions.

### How the AI decks fare

Each era's decks played only each other. The Grand Tournament was measured on 29 December 2026: 7,650 games, 50 per matchup, with the bot as of `c468ed6` playing both sides and lists open.
Each deck went first in half of its games. The columns after Overall are the percentage of games the deck on the left won. They
stand in the same order as the rows: MMag is Mech Mage, and so on.

| | Overall | SPal | DPri | MMag | DWar | DDru | Zoo | TSha | TMag | CPri | TDru | MRog | CWar | MHun | APal | FHun | DHan | MSha | ORog |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Secrets Paladin | 61.9% | · | 52 | 44 | 68 | 36 | 66 | 60 | 62 | 34 | 62 | 58 | 74 | 80 | 72 | 54 | 66 | 86 | 78 |
| Dragon Priest | 59.9% | 48 | · | 60 | 52 | 50 | 58 | 56 | 40 | 64 | 72 | 70 | 68 | 68 | 58 | 76 | 54 | 66 | 58 |
| Mech Mage | 59.2% | 56 | 40 | · | 64 | 56 | 42 | 38 | 54 | 40 | 54 | 64 | 72 | 72 | 70 | 58 | 66 | 76 | 84 |
| Dragon Warrior | 58.6% | 32 | 48 | 36 | · | 58 | 42 | 52 | 56 | 86 | 66 | 52 | 72 | 58 | 50 | 84 | 72 | 54 | 78 |
| Dragon Druid | 55.2% | 64 | 50 | 44 | 42 | · | 48 | 36 | 30 | 68 | 58 | 46 | 56 | 66 | 60 | 74 | 52 | 70 | 74 |
| Zoolock | 54.8% | 34 | 42 | 58 | 58 | 52 | · | 56 | 56 | 40 | 60 | 56 | 54 | 64 | 54 | 52 | 62 | 64 | 70 |
| Totem Shaman | 54.2% | 40 | 44 | 62 | 48 | 64 | 44 | · | 54 | 36 | 76 | 64 | 66 | 60 | 62 | 40 | 56 | 52 | 54 |
| Tempo Mage | 53.4% | 38 | 60 | 46 | 44 | 70 | 44 | 46 | · | 50 | 60 | 60 | 70 | 50 | 36 | 50 | 70 | 46 | 68 |
| Control Priest | 53.2% | 66 | 36 | 60 | 14 | 32 | 60 | 64 | 50 | · | 42 | 60 | 30 | 62 | 84 | 80 | 56 | 58 | 50 |
| Token Druid | 48.4% | 38 | 28 | 46 | 34 | 42 | 40 | 24 | 40 | 58 | · | 42 | 42 | 56 | 76 | 78 | 54 | 70 | 54 |
| Midrange Rogue | 46.1% | 42 | 30 | 36 | 48 | 54 | 44 | 36 | 40 | 40 | 58 | · | 50 | 50 | 66 | 54 | 44 | 44 | 48 |
| Control Warrior | 45.5% | 26 | 32 | 28 | 28 | 44 | 46 | 34 | 30 | 70 | 58 | 50 | · | 34 | 58 | 72 | 48 | 48 | 68 |
| Midrange Hunter | 45.3% | 20 | 32 | 28 | 42 | 34 | 36 | 40 | 50 | 38 | 44 | 50 | 66 | · | 36 | 42 | 62 | 76 | 74 |
| Aggro Paladin | 43.6% | 28 | 42 | 30 | 50 | 40 | 46 | 38 | 64 | 16 | 24 | 34 | 42 | 64 | · | 40 | 62 | 82 | 40 |
| Face Hunter | 43.2% | 46 | 24 | 42 | 16 | 26 | 48 | 60 | 50 | 20 | 22 | 46 | 28 | 58 | 60 | · | 58 | 72 | 58 |
| Demon Handlock | 41.9% | 34 | 46 | 34 | 28 | 48 | 38 | 44 | 30 | 44 | 46 | 56 | 52 | 38 | 38 | 42 | · | 28 | 66 |
| Mech Shaman | 39.3% | 14 | 34 | 24 | 46 | 30 | 36 | 48 | 54 | 42 | 30 | 56 | 52 | 24 | 18 | 28 | 72 | · | 60 |
| Oil Rogue | 36.4% | 22 | 42 | 16 | 22 | 26 | 30 | 46 | 32 | 50 | 46 | 52 | 32 | 26 | 60 | 42 | 34 | 40 | · |

- Overall is 850 games per deck, up to ±3.4 points. A single matchup is up to ±14.
- The player going first won 51% (3,899 games to 3,751), ±1.1 points.
- The rates depend on how well the bot plays each deck. Measure again after changing a deck or the bot.
- They cannot be compared one to one with the run of 28 December, when nine decks played only each other.

Whispers of the Old Gods was measured on 31 December 2026 the same way, with the bot as of `570f164`: 1,800 games, 50 per matchup.

| | Overall | CRen | CDru | NPal | NHun | RMag | PWar | CPri | CSha | DRog |
|---|---|---|---|---|---|---|---|---|---|---|
| C'Thun Renolock | 60.5% | · | 58 | 62 | 44 | 56 | 42 | 60 | 88 | 74 |
| C'Thun Druid | 54.0% | 42 | · | 46 | 48 | 46 | 56 | 70 | 52 | 72 |
| N'Zoth Paladin | 53.0% | 38 | 54 | · | 48 | 56 | 44 | 68 | 62 | 54 |
| N'Zoth Hunter | 52.8% | 56 | 52 | 52 | · | 48 | 46 | 46 | 54 | 68 |
| Reno Mage | 51.5% | 44 | 54 | 44 | 52 | · | 50 | 46 | 66 | 56 |
| Pirate Warrior | 51.2% | 58 | 44 | 56 | 54 | 50 | · | 46 | 46 | 56 |
| C'Thun Priest | 47.3% | 40 | 30 | 32 | 54 | 54 | 54 | · | 56 | 58 |
| Control Shaman | 41.5% | 12 | 48 | 38 | 46 | 34 | 54 | 44 | · | 56 |
| Deathrattle Rogue | 38.3% | 26 | 28 | 46 | 32 | 44 | 44 | 42 | 44 | · |

- Overall is 400 games per deck, up to ±4.9 points. A single matchup is up to ±14.
- The player going first won 52% (944 games to 856), ±2.3 points.

Gains from the plans in `src/ai/decks/`, on deals not used to choose them, against decks without plans (`npm run plan`):

| Deck | Without | With | Gain |
|---|---|---|---|
| Demon Handlock | 36.7% | 45.7% | 9.0 ± 4.2 |
| N'Zoth Paladin | 50.0% | 56.5% | 6.5 ± 5.5 |
| C'Thun Renolock | 52.6% | 57.0% | 4.3 ± 3.7 |
| Aggro Paladin | 42.9% | 50.9% | 7.9 ± 5.0 |
| Face Hunter | 37.6% | 43.5% | 5.9 ± 4.3 |
| Token Druid | 42.4% | 47.4% | 5.0 ± 4.2 |
| Mech Shaman | 40.0% | 42.6% | 2.6 ± 2.5 |

A plan for the Oil Rogue, holding Preparation for a spell in the same turn, gained nothing (-1.1 ± 2.8 over 476 deals) and was
left out. Commit `25a9401` has it. The bot still plays Preparation with nothing after it in about one case in six.

The two decks of Whispers of the Old Gods were measured against the 18 of The Grand Tournament, with all 877 cards for random effects, before
the eras. The Renolock's figure is over all its deals, as neither half was clear alone. Plans tried for seven others gained nothing
sure and were left out: C'Thun Druid 0.7 ± 4.3, N'Zoth Hunter 0.5 ± 4.9 (`4d7d138`), C'Thun Priest 1.9 ± 4.5, Reno Mage 3.5 ± 6.5 (`7b8e520`),
Deathrattle Rogue -1.9 ± 5.8, Control Shaman -3.5 ± 8.3 and Pirate Warrior 3.3 ± 4.9 (`774e928`).
