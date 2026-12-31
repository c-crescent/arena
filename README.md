# Classic HS (June 2014) — PVE Fan Recreation

A fan-made, player-vs-AI recreation of original Classic **Hearthstone Arena** as it was at the
June 2014 launch patch (1.0.0.5832). Draft a 30-card deck from the frozen Classic card pool, then
play a run against AI opponents to **12 wins or 3 losses**. Or build a deck of your own and play it in **Constructed**,
where both sides know each other's deck list.

Play it at **https://c-crescent.github.io/arena/**, with a mouse or on a phone held sideways.

## Play locally
```
npm install
npm run dev
```
Drag a card onto the board or a target to play it. Drag or click your minions to attack. Hover, tap or
press and hold to read a card.

Progress saves in the browser. `npm run sim` plays headless runs.

## Highlights
- **Faithful June 2014 pool**: the 380 Classic (`VAN_`) cards with their launch stats, and Arena formats up to
  Goblins vs Gnomes, The Grand Tournament or Whispers of the Old Gods, with the expansions in between, chosen before a run.
- **TypeScript, one engine** shared by a browser GUI and a headless Node simulator.
- **Static GitHub Pages deploy**: no backend; card art hotlinked from the Hearthstone wiki.
- **Tunable AI**: strategy changes are default-off experiment switches, compared in batch
  "tune runs"; winning switches get promoted to defaults, losing ones removed.

## Layout
```
data/        card data, committed
src/engine/  deterministic, seedable rules engine
src/ai/      opponent and its experiment switches
src/draft/   Arena offers and the run
src/decks/   constructed decks, card search and the opponents' decks
src/sim/     headless games and the tune harness
src/web/     browser game
test/        unit tests (npm test)
e2e/         browser tests (npm run test:ui)
```

## Documentation
[`DESIGN.md`](docs/DESIGN.md) is the fidelity spec, [`HANDOFF.md`](docs/HANDOFF.md) explains the code,
[`CHANGELOG.md`](CHANGELOG.md) lists what has changed and [`ROADMAP.md`](ROADMAP.md) what comes next.

## Attribution & license
Fan project for personal/educational use. Card art is hotlinked from the
[Hearthstone Wiki](https://hearthstone.wiki.gg/) (CC BY-NC-SA); Hearthstone is a trademark of
Blizzard Entertainment. The sound effects are public domain recordings, listed in [`SOUNDS.md`](docs/SOUNDS.md); Hearthstone's own minion, spell and interface sounds are linked from the same wiki. No Blizzard assets are redistributed in this repository.
