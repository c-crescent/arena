# Classic Arena (June 2014) — PVE Fan Recreation

A fan-made, player-vs-AI recreation of original Classic **Hearthstone Arena** as it was at the
June 2014 launch patch (1.0.0.5832). Draft a 30-card deck from the frozen Classic card pool, then
play a run against AI opponents to **12 wins or 3 losses**.

> Status: **0.1-beta — playable in the browser.** Draft a deck and play a full run against an
> AI that plans its whole turn, on desktop or phone.
> See [`docs/DESIGN.md`](docs/DESIGN.md) for the full architecture, fidelity spec, and milestone plan,
> [`CHANGELOG.md`](CHANGELOG.md) for what's in this version, and [`ROADMAP.md`](ROADMAP.md) for what's next.

## Play locally
```
npm install
npm run dev
```
Drag a card onto the board or a target to play it. Drag or click your minions to attack. Hover, tap or
press and hold to read a card. On a keyboard, press Enter on a card to play it.
Progress saves in the browser. `npm run sim` plays headless runs.

## Highlights
- **Faithful June 2014 pool** — the 382 collectible Classic (`VAN_`) cards, stats frozen at launch.
- **TypeScript, one engine** shared by a browser GUI and a headless Node simulator.
- **Static GitHub Pages deploy** — no backend; card art hotlinked from the Hearthstone wiki.
- **Tunable AI** — strategy changes are default-off experiment switches, compared in batch
  "tune runs"; winning switches get promoted to defaults, losing ones removed.

## Planned layout
```
data/    card data build (HearthstoneJSON VAN_ set)
src/engine/  deterministic, seedable rules engine
src/ai/      policy + experiment switches
src/draft/   Arena offering algorithm
src/sim/     headless games + tune harness
src/web/     browser GUI (draft / board / run)
test/    vitest unit + determinism tests
```

## Milestones
1. **M1** — engine core (mana, combat, keywords, fatigue) + basic cards. **Done** (effect coverage
   expanded to the full pool ahead of schedule).
2. **M2** — Arena draft + run loop vs AI. **Done.**
3. **M3** — web GUI + card art, GitHub Pages deploy. **Done.**
4. **M4** — AI experiment switches + headless tune harness. **Done.**
5. **M5+** — per-card tests and fidelity polish across all 382.

## Attribution & license
Fan project for personal/educational use. Card art is hotlinked from the
[Hearthstone Wiki](https://hearthstone.wiki.gg/) (CC BY-NC-SA); Hearthstone is a trademark of
Blizzard Entertainment. No Blizzard assets are redistributed in this repository.
