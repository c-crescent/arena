# Changelog

Notable changes to Classic Arena, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [0.1.0-beta] - Unreleased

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
