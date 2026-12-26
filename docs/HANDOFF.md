# Handoff — Classic Arena (June 2014 PVE recreation)

Pick up here. Read `docs/DESIGN.md` first — it is the authoritative spec (fidelity rules,
architecture, milestones). This file records the current state, decisions, and gotchas.

## Where the project stands

**M1 (engine core) is complete and verified.** The deterministic engine plays full games
headlessly. All 382 collectible `VAN_` cards have behavior (per-card scripts, auras, enrage,
secrets, cost auras). **M2 (draft + run loop)** and **M3 (web GUI + AI opponent)** are
complete: a full run is playable in the browser. Every card script has been audited against its
June 2014 text (`test/audit.test.ts`). **M4 (AI switches + tune harness)** is
complete, with a first tuning cycle done.

Verification at handoff:
- `npx tsc --noEmit` — clean.
- `npm test` — 181/181 pass: card text audit, secret interactions, UI interaction steps, secret-safe narration, AI policy, tune harness, draft offers/rarity mix, run record, rewards, full simulated runs, rules, combat, keywords, effects/secrets, same-seed determinism
  (byte-identical logs), 20 random AI-vs-AI games + all 9 classes complete with invariants.
- 300-game stress run (random decks from the full pool, random legal-action policy): zero
  crashes, invariants held every step, avg ~30 turns, range 12–59.

**Git state:** M1 to M4 are merged to `main`. Only commit when the user asks. If asked, end the message with
`Co-authored-by: CommandCodeBot <noreply@commandcode.ai>` (HEREDOC).

## Architecture map (`src/engine/`)

| File | Role |
|---|---|
| `types.ts` | All state/action/event types. `GameState.spellMult` is transient (Velen). |
| `rng.ts` | Seedable mulberry32-style; all randomness flows through `state.rngState`. |
| `data.ts` | Card lookup from `data/cards.json`. Normalizes weapon durability; adds `hexfrog` pseudo-def. Hero-power-per-class map. |
| `state.ts` | Factories, `refreshAll` (auras + enrage + special stats), `weaponAttack` (Spiteful Smith), `cloneState` (copies by shape for speed: a new nested state field must be added to it). |
| `keywords.ts` | Printed keywords, ENRAGE table, CANNOT_ATTACK set. |
| `aura.ts` | Stat auras, `hasChargeAura` (Deckhand/Rhino), `costAuraDelta` (Apprentice/Portal/Wraith/Venture Co./giants). |
| `events.ts` | `emit` (minion triggers, then weapon triggers, then secret dispatch, depth-capped 12), `processDeaths` (summon-iid order, deathrattles, Soul of Forest, Ancestral Spirit, Redemption via secret), `checkGameOver`, injectable lookups + hero-damage hooks. |
| `effects/primitives.ts` | damage/heal/draw/summon/buff/silence/transform/steal/freeze/weapons/mana. `spellMult` applied here; Commanding Shout floor; Auchenai checks `state.active`'s board. |
| `effects/cards.ts` | `Ctx`/`CardScript` types, `reg`, shared helpers (`tm`, `foe`, `dmg`, …), neutral + Druid scripts. Exports `SCRIPTS`. |
| `effects/cards2.ts` | Hunter/Mage/Paladin/Priest scripts. |
| `effects/cards3.ts` | Rogue/Shaman/Warlock/Warrior/rest of Priest, remaining neutrals, hero powers (incl. `SHADOWFORM_1/2` pseudo-ids), tokens, Coin, Dream cards, `HERO_POWER_TARGETS`. |
| `effects/index.ts` | Imports all card files (side-effect registration), registers trigger + deathrattle lookups into `events.ts`. **Import this (or `game.ts`) or scripts are inert.** |
| `secrets.ts` | All 15 secrets: `beforeAttack` (queues and resolves attack secrets, returns the final target), `counterSpell`, `redirectSpellTarget`, `afterMinionPlayed`, Ice Block hook, Eye for an Eye / Redemption via secret lookup. Self-registers on import. |
| `targets.ts` | `TARGET_SPECS` (per-card targeting domains/filters/choose-one choices), `PLAY_REQUIREMENTS` (weapon/2-minion/etc. gates), `validTargets`. Elusive excluded from spell/power targeting only. |
| `rules.ts` | `createGame` (3/4 opening + Coin, random first), `applyMulligan`, `startTurn` (mana ramp, overload lock, corruption, Conceal expiry, Headcrack return), `endTurn` (die-at-end, Shadow Madness return, temp resets, freeze thaw). |
| `combat.ts` | `canMinionAttack`/`canHeroAttack`/`attackTargets` (taunt+stealth), `resolveAttack` (secrets → attack event → onAttack → deaths → simultaneous damage → weapon durability; Gorehowl, Longbow immune). |
| `resolve.ts` | `effectiveCost`, `canPlayCard`, `playCard` (battlecry/spell/weapon/secret pipelines, combo, overload, Velen `spellMult`), `usePower`, `powerTargets`. |
| `game.ts` | Public API: `newGame`, `legalActions`, `apply` (clones state, returns `{state, events}`). Hero attacker sentinel `HERO_ATTACKER = -1`. Re-exports helpers. |

## Draft, run and sim map (M2)

| File | Role |
|---|---|
| `src/draft/cardPool.ts` | Neutral + class pool (380 cards: the two Promo legendaries are excluded). `FREE` counts as `COMMON`. |
| `src/draft/arena.ts` | Class offer, rarity roll, weighted 1-of-3 offers, tunable constants. |
| `src/draft/drafter.ts` | `rateCard` heuristic, `choosePick(rng, offer, skill)`, `draftDeck`. Skill = chance of taking the best-rated card. |
| `src/draft/rewards.ts` | 0-12 win reward table and `rollRewards`. |
| `src/draft/run.ts` | Pure, JSON-serializable `RunState`: `newRun` → `chooseClass` → `pickCard` ×30 → `nextMatch` / `recordResult`. **The GUI should use this.** Human is player 0. |
| `src/ai/policy.ts` | `Policy` type and the placeholder `randomPolicy`. |
| `src/sim/run.ts` | `playGame`, `simulateRun`, CLI: `npm run sim -- [runs] [draftSkill] [seedPrefix] [random\|default]`. Node-only; do not import from the web app. |

M2 decisions:
- The sourced 79/15/5/1 mix is an average over all cards shown, so it **includes** the four
  guaranteed picks; normal picks therefore roll rare-or-better only ~8.8% of the time.
- Ties add neither a win nor a loss (wiki, Gameplay page) but do advance to a new opponent.
- `nextMatch` is derived from seed + games played, so reloading a saved run gives the same match.
- Opponent draft skill is `wins / 11`. Measured with a throwaway greedy pilot (800 games each),
  skill 0.5 / 1 decks beat skill 0 decks 52% / 55% (se ~1.8). The effect is modest; stronger
  scaling needs better play or ratings (M4). Always measure changes to `rateCard`: a first version
  using the vanilla `2*cost+1` curve made skilled drafters *lose* (34%), as did rating spells higher.

## Web and AI map (M3)

| File | Role |
|---|---|
| `src/ai/evaluate.ts` | Board score `evaluate(state, player)` and `chooseMulligan`. |
| `src/ai/planner.ts` | `createPolicy(switches)` and `defaultPolicy`, the GUI opponent: beam search over its own turn, then the best few plans are rescored after a greedy enemy attack reply. `imagine` hides enemy secrets, hand, deck order and future rolls so the AI cannot cheat. |
| `src/web/interaction.ts` | Pure click logic: `nextStep` says what a selection still needs (choice, slot, target, go), always from `legalActions`. |
| `src/web/playback.ts` | Pure. `toBeats` turns one action's engine events into ordered visible beats, cause first. `applyBeat` steps a display copy of the match through them. Hidden cards must be `null` in a beat. `hits` carry their `cause` (card, power, secret or acting minion), none for attacks and fatigue. |
| `src/web/looks.ts` | Pure. How a card's damage looks. Spells follow `data/schools.json` (official schools, written by `data/build-schools.mjs`); minions, weapons and hero powers are listed by hand, and anything else slashes. A new damaging card without a school belongs in `OWN`. |
| `src/web/effects.ts` | Spell and effect animations on top of `motion.ts`: `strike` (one target), `sweep` (a whole side), `mend`, `swell`, `unveil` and so on. The engine does not report freezing, silence, buffs or new shields, so `changes` in `playback.ts` compares the display with the result. Use `sustain` for a motion of a real element that must survive a redraw. |
| `src/web/moments.ts` | Match start, turns, mana, hero powers, weapon buffs and the end. `watchTable` in `main.ts` compares each redraw with the last and animates what changed (turn, mana, used powers), so rules code never triggers these. `play`/`scene` mark the start and end scenes, which nothing skips; `clearTable` stops them. |
| `src/web/drafting.ts` | Hero choice, picks and the finished deck. `click` in `main.ts` saves and draws the new screen at once; `hold` then hides, on every redraw, what has not landed yet. `stopDraft` ends it all when another choice comes first, and each step asks `live()` before going on. |
| `src/web/motion.ts` | Card and combat animations. Doubles fly in `#fx` towards a position looked up every frame; `arrive` in `main.ts` hides the real card until then. Only `.field`, the board, shakes (`quake`). An attacker lunges itself; the redraw on impact sends its replacement home (`blow`, `homeward`). The engine reports no weapon breaking, so `breakWeapon` compares the display with the result. |
| `src/web/settings.ts`, `help.ts` | Your and the opponent's animation speeds, and which tips were seen, saved under `classic-arena:settings` apart from the run. Tip and help text. |
| `src/web/drag.ts` | Pointer events to drags. `main.ts` decides what a drag means. Pointers cannot play a card by clicking; the click flow in `interaction.ts` remains for attacks, hero powers and targets chosen after a drop. There is no keyboard support, by choice. |
| `src/web/render.ts` | View → HTML string for every screen. |
| `src/web/main.ts` | Controller: clicks, hold/hover preview, animation, opponent loop, `localStorage` save (`classic-arena:v2`). |
| `src/web/text.ts` | Card text, choice labels, `narrate` (match log; must never name an unrevealed enemy secret). |
| `src/web/art.ts` | wiki.gg URLs, loaded/failed tracking. Cards fall back to a CSS face without art. |

- `act` in `main.ts` settles an action at once (`settleAction` applies and saves it) and adds it to `plays`. `playOut`
  shows them one by one with `perform`, on a display copy (`v.game` is that copy meanwhile, so never save it), and then
  runs the opponent's turn. `v.next`, or `now()`, is the match after everything queued: decide what is legal by that and
  use `v.game` only for what is on screen. While something plays, show a new selection with `update()`, not `draw()`,
  which replaces elements and cuts their motion short.
- Saves are taken after every action, including mid-match and mid-enemy-turn. Bump `SAVE_KEY` when
  `RunState` or `GameState` changes shape.
- Phones held upright are not supported, by choice: `#turn` covers the page and `menuClosed` holds the match. The
  `max-width: 860px` styles remain as the base of sideways phones and for upright tablets, which no test covers.
- wiki.gg returns 403 to spoofed browser user agents from curl; test art in a real browser.
- `.github/workflows/pages.yml` deploys `main` once Pages is set to "GitHub Actions" in the repo settings.
- Fixed in M3: enemy stealthed minions could be targeted by spells and hero powers; Ancient of Lore
  drew 3 instead of 2.

`test/helpers.ts` builds games with mulligan skipped and lets tests mutate state directly
(`giveCard`, `putMinion`, `setMana`). `test/sim.test.ts` has `playRandomGame` /
`checkInvariants`, used by determinism + completion tests.

## Key design decisions (keep these)

- **Determinism:** every random choice uses `state.rngState`; `apply` is clone-then-mutate.
  Same seed ⇒ identical `state.log`. Never use `Math.random` in the engine.
- **Injection, not imports, for registries:** `events.ts` knows nothing about cards/secrets;
  `effects/index.ts` and `secrets.ts` register lookups at import time. Avoids circular imports.
- **Play order:** minion = summon → battlecry → counters++ → `cardPlayed`/`minionPlayed` → deaths →
  after-play secrets → deaths. Spell = pay → counters++ → `cardPlayed` → `spellCast` → Counterspell →
  overload → Spellbender → effect (with `spellMult`) → `afterSpellCast` (Wild Pyro) → deaths.
  Edwin counts cards *before* itself; Questing does not buff itself.
- **Deaths:** simultaneous batches, processed in summon (iid) order, looped (cap 30) for
  chains; `minionDies` emitted before deathrattles; hero death checked after.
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

## Data gotchas (`data/cards.json`)

- Weapon `durability` is 0 in the raw data; real value sits in `health`. `data.ts` normalizes
  at load. `build-cards.mjs` was fixed (`hexfrog` id case, dead `Ds1_whelptoken` removed) but
  cards.json was NOT regenerated — do not regenerate without re-checking weapon handling.
- `hexfrog` (Hex token) is a pseudo-def in `data.ts`, absent from cards.json.
- Token ids are inconsistent: some `VAN_`-prefixed, some bare (`EX1_116t`, `CS2_013t`,
  `Mekka1`…). Always copy exact ids from cards.json; `cardDef` throws on unknown ids.
- `playRequirements` is empty everywhere — targeting lives in `targets.ts`, hand-maintained.
- Shadowform hero powers use pseudo-ids `SHADOWFORM_1/2` (no card defs; cost hardcoded 2).

## Known approximations (flagged, acceptable for now)

- Trigger ordering is simplified vs real HS (e.g. `spellCast` before spell text; battlecry
  damage not spell-boosted). Edge cases may differ from 2014 HS.
- Velen doubles via transient `spellMult` around spell/power execution — affects all
  damage/heal primitives in that window, including fatigue from Life Tap (rare edge).
- Summoning Portal floor clamps final minion cost to ≥1 when base cost > 0 (approximation).
- `VAN_PRO_001c` (Power of the Horde) summons Horde-themed neutrals — real tokens absent.
- Sacrificial Pact cannot target a Lord Jaraxxus hero, which it could in 2014.
- Mulligan is sequential-apply but both players act independently; no timer (Nozdormu no-op).
- Per-card tests exist only for a subset; most coverage is via random-game stress.

- 2014 rewards are unpublished; the table is from Dec 2018, with uniform odds where unknown.
- The turn-90 tie (wiki, Gameplay page) is not implemented; fatigue ends games first in practice.

## Project taste (requirements, not suggestions)

- AI/strategy behavior changes ship as **default-off experiment switches**, compared in tune
  runs; promote winners to defaults and **delete losers with all their plumbing**.
- No comments in code unless logic is non-obvious or an approximation needs flagging.
- Don't run regression suites before giving analysis/suggestions when asked for analysis.
- Follow existing one-line dense script style in `effects/cards*.ts`.

## How to verify changes

```
npx tsc --noEmit        # strict, noUnusedLocals/Parameters
npm test                # vitest: 170 tests incl. determinism + headless completion
npm run test:ui         # Playwright, 3 screen sizes; first run: npx playwright install chromium
```

For deeper stress, write a scratchpad script importing `playRandomGame`-style logic from
`src/engine/game` (see `test/sim.test.ts`). **Do not import test files from `tsx -e`** — the
eval context is CJS and vitest refuses it; use a standalone `.ts` file run via `npx tsx`.

## Tuning the AI (M4)

| File | Role |
|---|---|
| `src/ai/switches.ts` | Registry of experiments, all off by default. `parseSwitches('a+b')`. |
| `src/sim/tune.ts` | `npm run tune -- [pairs] [seed] [switch or a+b ...] [--base a+b]`. No names = every switch. Uses all cores. |
| `src/sim/report.ts` | Win rate with a 95% interval, expected arena wins at that win rate, turns, time per game, verdict. |

- Each pair plays one match twice with the policies swapped, so decks, class and coin cancel out.
  A policy against itself scores exactly 50%.
- Cycle: add a switch, test it, **confirm a winner on a new seed**, then make it the default and delete
  the switch. With several switches in one run, expect an occasional false "better".
- 500 pairs take about 30 s and resolve differences of roughly 2 points.

First cycle (win rate against the default at the time):

| Experiment | Result | Outcome |
|---|---|---|
| Whole-turn search | 66.1% ± 1.6 | promoted |
| Whole-turn search + enemy reply | 74.9% ± 1.6 | promoted |
| Low health and lethal danger | 53.9% ± 1.8, confirmed 52.9% ± 1.6 | promoted |
| All three against the old greedy AI | 76.9% ± 2.3 | the new default |
| Beam of 8 instead of 4 | 54.1% ± 2.0, confirmed 52.8% ± 1.3 | promoted |
| Hand valued by card cost | 52.0% alone, 49.6% ± 1.8 on top of the search | deleted |
| Cards in hand worth more | 49.4% ± 2.1 | deleted |
| Bonus for lasting effects | 49.4% ± 1.9 | deleted |
| Attack above health | 47.5% ± 1.9 | deleted |
| Hero power in the enemy reply | 49.3% ± 1.8 | deleted |
| `moreReplies` | 51.2% ± 1.5 | inconclusive, still open |

The slowest decision in 60 games took 27 ms in Node.

## Next work

`ROADMAP.md` has the plan after 0.1-beta. It covers what is left of M5 in `docs/DESIGN.md`: per-card
tests and rule accuracy. Record user-visible changes in `CHANGELOG.md`.
