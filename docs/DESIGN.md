# Classic Hearthstone Arena — PVE Fan Recreation (June 2014)

## Goal
A playable, fan-made PVE recreation of original Classic Hearthstone **Arena** as of the
June 2014 launch patch (1.0.0.5832): draft a 30-card deck, then play a run vs AI opponents
to 12 wins / 3 losses. Ships as a static site on **GitHub Pages**, with a headless
**tune harness** to evolve the AI via default-off experiment switches.

## Confirmed decisions
- **Stack:** TypeScript, single engine shared by browser GUI + Node headless sim. Vite build,
  Vitest tests. Minimal runtime deps. GH Pages static hosting (no backend).
- **Scope:** Phased, playable-first (M1–M4 below), then expand card coverage toward all 382.
- **AI tuning:** behavior changes are toggleable experiment switches, **default off**; compared
  in tune runs; winning switches promoted to defaults and losing ones deleted with their plumbing
  (per project taste).

## Reusable assets already gathered
- 382 Classic collectible cards (`VANILLA`/`VAN_` set) = the exact June-2014 pool. Slim data in
  scratchpad `classic.json`; full HearthstoneJSON `cards.json` (structured `mechanics`,
  `playRequirements`, `overload`, `spellDamage`, `referencedTags`) also downloaded.
- Proven wiki.gg art URL helpers (card render / art crop / golden, with fallback) from
  `classic-card-art.html` — lift into `src/web/art.ts`.
  - Card: `https://hearthstone.wiki.gg/images/thumb/{ID}.png/235px-{ID}.png`
  - Art:  `https://hearthstone.wiki.gg/images/{Name_underscored}_full.jpg` (fallback to card)
  - Golden: `https://hearthstone.wiki.gg/images/thumb/{ID}_Premium1.png/235px-{ID}_Premium1.png`

## June 2014 rules to encode (fidelity spec)
- **Draft:** entry 150 gold; choose 1 of 3 random classes (9 available); 30 picks of 1-of-3;
  only neutral + chosen class offered; **no copy limits** (legendaries included).
  Original drafting: picks **1, 10, 20, 30** guaranteed Rare/Epic/Legendary tier.
  Weighting approximation: class cards +50%, spell/weapon +50% (multiplicative); rarity mix
  ~79% common / 15% rare / 5% epic / 1% legendary. (2019 forum modifiers used as best-available
  approximation; flagged in code as tunable.)
- **Run:** play to **12 wins or 3 losses**; matchmaking by win/loss record (approximate AI deck
  strength scaled to record); rewards (gold/dust/packs) scaled by wins — approximate table.
- **Match:** hero powers cost 2, once/turn (VAN_ versions); P1 opens 3, P2 opens 4 + **The Coin**;
  mulligan; mana cap 10; board cap 7; hand cap 10; **fatigue** increments on empty draw.
- **Keywords (2014 only):** Taunt, Charge, Divine Shield, Stealth, Windfury, Freeze, Enrage,
  Spell Damage, Overload, Secret, Choose One, Combo, Battlecry, Deathrattle. Exclude later
  keywords (Rush, Lifesteal, Reborn, etc.). Card stats frozen at `VAN_` values.

## Architecture
Deterministic, **seedable** engine; pure-ish state transitions; injected RNG so sims reproduce
and games replay. Engine exposes `legalActions(state, player)` and `apply(state, action) ->
{state, events}`; **both GUI and AI consume this same API**. Cards are data-driven: base stats +
generic keywords from `mechanics`; unique behavior via per-id effect scripts (phased coverage).

```
arena/
  package.json  tsconfig.json  vite.config.ts  index.html
  data/
    build-cards.mjs        # extract VAN_ cards + 9 hero powers from HearthstoneJSON
    cards.json             # generated, committed
  src/
    engine/
      types.ts             # Card, Entity, GameState, PlayerState, Zone, Action, Event
      rng.ts               # seedable mulberry32
      state.ts             # createGame, zones, entity factory, cloning
      rules.ts             # turn/mana/fatigue/mulligan/coin, start/end turn
      combat.ts            # attack resolution, divine shield, taunt, windfury
      keywords.ts          # generic keyword handling from mechanics tags
      events.ts            # trigger queue: battlecry/deathrattle/secret/whenever, death processing
      aura.ts              # continuous effects (Raid Leader, Stormwind Champion, etc.)
      resolve.ts           # play pipeline, target selection, playRequirements
      effects/
        primitives.ts      # dealDamage/heal/draw/summon/buff/destroy/transform/silence/
                           # returnToHand/discard/gainArmor/equip/freeze/gainMana/overload
        index.ts           # id -> script registry
        cards/             # per-card scripts (grow across milestones)
      secrets.ts  chooseOne.ts  combo.ts
      game.ts              # public API: newGame, legalActions, apply, helpers
    ai/
      switches.ts          # experiment switch registry (default off) + params
      evaluate.ts          # board/heuristic scoring (switch-modulated while under test)
      policy.ts            # action selection from scored legal actions
    draft/
      cardPool.ts          # neutral+class pool, exclusions
      arena.ts             # class offer, rarity buckets, weighted 30 picks
    sim/
      run.ts               # headless AI-vs-AI game + full arena run
      tune.ts              # batch: switch combos x seeds -> aggregate
      report.ts            # win rate, avg arena wins, curve/stats
    web/
      main.ts render.ts input.ts art.ts styles.css   # draft / board / run screens
    index.ts
  test/                    # vitest: rules, combat, keywords, draft distribution, determinism
```

## Milestones
**M1 — Engine core.** types/RNG/state/rules/combat/keywords; vanilla minions + basic spells
(damage, heal, draw, buff, destroy, AoE) + 9 hero powers; fatigue/mulligan/coin. Generic keyword
handling. Vitest unit tests + determinism test. Headless AI-vs-AI on a small pool runs to a
legal conclusion. *Exit: invariant-checked games complete.*

**M2 — Arena draft + run loop.** cardPool + arena offering algorithm (buckets/weights); run to
12/3 vs AI with record-scaled opponents; approximate rewards. Node sim of full arena runs.
*Exit: simulated runs produce win distributions; draft rarity mix matches targets.*

**M3 — Web GUI + card art.** draft screen (3 cards + decklist + mana curve), board (hand,
minions, hero powers, mana, end turn), run screen (record + rewards). Human play vs AI; wiki art
via `art.ts`. Vite build → GH Pages. *Exit: play a full run in-browser; art loads.*

**M4 — AI switches + tune harness.** switch registry + evaluation heuristics; batch tune runner
+ report; establish baseline; first tuning cycle (promote winners / delete losers per taste).
*Exit: tune report compares switch combos across seeds.*

**M5+ — Effect coverage expansion.** deepen battlecry/deathrattle, secrets, choose-one, combo,
overload, transforms, auras, targeted requirements; grow toward full 382 with per-card tests;
regression-guard via tune runs.

## Data build
`data/build-cards.mjs` reads HearthstoneJSON, filters `set === "VANILLA"`, emits `cards.json`
with stats + `mechanics` + `playRequirements` + `overload`/`spellDamage`/`referencedTags`, plus
the 9 `VAN_` hero powers. Commit the generated file so the site/sim need no network at runtime
(art still hotlinks wiki.gg). Seed from scratchpad `cards.json` already downloaded.

## Verification
- `npm test` (vitest): rules/combat/keywords, draft rarity distribution, **same-seed determinism**.
- Headless sim: N AI-vs-AI games + arena runs complete; invariants hold (board≤7, hand≤10,
  mana≤10, deaths resolved, no stuck states).
- `npm run tune`: win-rate / avg-wins report per switch combo.
- Browser smoke (agent-browser): draft → play a card → attack → end turn; art loads.
- GH Pages deploy serves the built `dist/` and is playable.

## Deploy
Vite builds to `dist/`; publish via GitHub Pages (Actions workflow or `docs/`). `npm` scripts:
`dev`, `build`, `test`, `sim`, `tune`.

## Risks / notes
- Effect/trigger ordering (deathrattle chains, secrets, auras) is the hardest correctness area —
  isolated in `events.ts`/`aura.ts`, phased, test-heavy.
- 2014 draft weights/rewards are approximations (exact historical values unpublished); kept as
  tunable constants and labeled.
- Fan project: hotlink wiki art (CC BY-NC-SA) with attribution; no Blizzard asset redistribution.
- Keep engine free of DOM/browser deps so Node sim and browser share one code path.
