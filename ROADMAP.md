# Roadmap

Where Classic Arena goes after **0.1-beta**. Versions show order, not dates, and may change with
feedback. What has already shipped is in [`CHANGELOG.md`](CHANGELOG.md).

## 0.1-beta: playable end to end

The full loop works: draft 30 cards, play to 12 wins or 3 losses, collect rewards. This release is
for finding out how the game feels to people, since the AI has only been measured against other AIs.

What feedback should answer:
- Is the opponent too hard, too easy, or uneven across a run?
- Which cards behave differently from June 2014?
- What is confusing or awkward, especially on a phone?

## 0.2: UI/UX

*Done when a new player can finish a run on desktop or phone without help, and can follow everything
the opponent does.*

- **First-run help:** explain the draft, the controls and how a run ends.
- **Settings:** opponent speed, and sound if it is added.
- **Board and screens:** give the match, draft and reward screens a more finished look.
- **Accessibility:** check keyboard play, screen readers and contrast through a full run.

## 0.3: animations

*Done when cards, attacks and effects each have their own motion, and play never feels slower for it.*

- **Building on 0.2:** actions already play out in order, with simple moves, fades and damage numbers.
- **Cards:** draw from the deck, play from the hand to the board, and burn or discard.
- **Combat:** weightier attacks and impacts, minion deaths, and weapons being equipped and breaking.
- **Spells and effects:** projectiles, area damage, healing, buffs, freeze, Divine Shield, silence,
  transforms and secrets.
- **Match moments:** turn changes, hero powers, and winning or losing.
- Keep animations skippable, follow the opponent speed setting, and respect reduced motion.

## 0.4: fair difficulty

*Done when early matches feel winnable and later ones feel earned.*

- Adjust difficulty from beta feedback. Today only the opponent's draft improves with your wins; its
  play is at full strength from the first match.
- Tune how the AI mulligans and rates cards in the draft.
- Settle the open `moreReplies` experiment: make it the default or delete it.
- Try holding removal for bigger targets.

## 0.5: card accuracy

*Done when every card with an effect has its own test.*

- Finish the per-card tests. All 382 cards have been checked against their 2014 text, but 236 of the
  368 with card text appear in no targeted test, only in random full games.
- Bring trigger ordering closer to 2014, including battlecries and spell triggers.
- Close the known rule gaps: Nozdormu's 15-second turns, Sacrificial Pact on Lord Jaraxxus, the
  turn-90 tie, Power of the Horde's own minions, and Velen doubling Life Tap fatigue.

## 1.0: finished recreation

*Done when there are no known rule errors and the balance has held up through real play.*

- Fix what the betas turn up.
- Replace approximated draft odds and rewards if better 2014 sources appear. The original values
  were never published.
- Keep saved runs working across updates. Until then, an update may reset a run in progress.

## Not planned

- Playing against other people, accounts or a server. The game stays a static site.
- Cards or keywords from after June 2014.
- Copies of Blizzard's assets in this repository. Card art stays linked from the Hearthstone Wiki.
