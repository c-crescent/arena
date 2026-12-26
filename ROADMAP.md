# Roadmap

Where Classic Arena goes after **0.3**. Versions show order, not dates, and may change with
feedback. What has already shipped is in [`CHANGELOG.md`](CHANGELOG.md).

## 0.4: fair difficulty and audio

*Done when early matches feel winnable, later ones feel earned, and the game can be heard.*

- Adjust difficulty from beta feedback: is the opponent too hard, too easy, or uneven across a run?
  Today only its draft improves with your wins; it plays at full strength from the first match.
- Tune how the AI mulligans and rates cards in the draft.
- Try holding removal for bigger targets.
- Add sound for cards, attacks, spells, turns and results, with volume and mute in the menu.
  Effects only, no music. They are free-licensed recordings, credited where the license asks for it.

## 0.5 to 0.7: card pools

*Each is done when its expansion can be drafted and played, by you and by the opponent.*

You choose the card pool before a run, and the opponent drafts from the same one. Each pool builds on the last:
Classic, then Classic and Naxxramas, and so on. One expansion joins per version:

- **0.5: Curse of Naxxramas** (2014), together with the choice of pool itself.
- **0.6: Goblins vs Gnomes** (2014), with Mechs and Spare Parts.
- **0.7: Blackrock Mountain** (2015).

## 0.8: card accuracy

*Done when every card with an effect has its own test.*

- Finish the per-card tests. All 382 Classic cards have been checked against their 2014 text, but 217 of the
  368 with card text appear in no targeted test, only in random full games.
- Do the same for the cards the expansions added.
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
