# Roadmap

Where Classic Arena goes after **0.5**. Versions show order, not dates, and may change with
feedback. What has already shipped is in [`CHANGELOG.md`](CHANGELOG.md).

## 0.6 and 0.7: card pools

*Each is done when its expansion can be drafted and played, by you and by the opponent.*

You choose the card pool before a run, and the opponent drafts from the same one. Each pool builds on the last:
Classic, then Classic and Naxxramas (since 0.5.0), and so on. One expansion joins per version:

- **0.6: Goblins vs Gnomes** (2014), with Mechs and Spare Parts.
- **0.7: Blackrock Mountain** (2015).

## 0.8: card accuracy

*Done when every card with an effect has its own test.*

- Give every card the expansions added its own test, as every Classic card with card text already has.
- Bring trigger ordering closer to 2014, including battlecries and spell triggers.
- Close the known rule gaps: Nozdormu's 15-second turns, Sacrificial Pact on Lord Jaraxxus, the
  turn-90 tie, Power of the Horde's own minions, and Velen doubling Life Tap fatigue.

## 1.0: finished recreation

*Done when there are no known rule errors and the balance has held up through real play.*

- Fix what the betas turn up.
- Replace approximated draft odds if better 2014 sources appear. The original values
  were never published.
- Keep saved runs working across updates. Until then, an update may reset a run in progress.

## Not planned

- Playing against other people, accounts or a server. The game stays a static site.
- Cards or keywords from after Blackrock Mountain.
- Copies of Blizzard's assets in this repository. Card art stays linked from the Hearthstone Wiki.
