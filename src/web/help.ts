import { MY_SPEEDS, SPEEDS, type Settings, type Tip } from './settings';

const touch = (onTouch: string, onMouse: string) => `<span class="on-touch">${onTouch}</span><span class="on-mouse">${onMouse}</span>`;

const READ = touch('Tap a card in your hand, or press and hold any card, to read it.', 'Hover over any card to read it.');

const TIP_TEXT: Record<Tip, { title: string; lines: string[] }> = {
  class: { title: 'Welcome to the Arena', lines: [
    'Pick one of three heroes. You then draft a deck of 30 cards and fight with it until you reach 12 wins or 3 losses.',
  ] },
  draft: { title: 'Drafting', lines: [
    'Take one card from each offer of three. The other two are gone.',
    'Take plenty of cards that cost 2 to 4 mana, so you have something to play early. The chart counts your cards by cost.',
    touch('Press and hold a card to read it. A tap picks it.', 'A click picks the card.'),
  ] },
  record: { title: 'Your run', lines: [
    'Opponents draft better decks as you win. Your 12th win or 3rd loss ends the run, and more wins earn better rewards.',
    'The run saves in this browser, so you can stop at any time.',
  ] },
  match: { title: 'Your first turn', lines: [
    'Drag a card onto the board to play it, or onto a target if it needs one.',
    'Drag a minion onto an enemy to attack. Minions usually wait a turn first. A green glow means ready.',
    `${READ} Press End turn when you are done.`,
  ] },
};

export function tipHtml(tip: Tip): string {
  const { title, lines } = TIP_TEXT[tip];
  return `<aside class="tip" aria-label="Tip"><h2>${title}</h2>${lines.map((l) => `<p>${l}</p>`).join('')}
    <button class="btn small primary" data-act="tip" data-arg="${tip}">Got it</button></aside>`;
}

function speedChoice(title: string, act: string, names: string[], chosen: string): string {
  return `<section><h2 id="${act}-label">${title}</h2><div class="speeds" role="group" aria-labelledby="${act}-label">${names.map((s) =>
    `<button class="btn small" data-act="${act}" data-arg="${s}" aria-pressed="${s === chosen}">${s[0].toUpperCase()}${s.slice(1)}</button>`).join('')}</div></section>`;
}

export function menuHtml(settings: Settings, inMatch: boolean): string {
  return `<div class="menu" role="dialog" aria-modal="true" aria-label="Help and settings"><div class="menu-panel">
    <header><h1>Help and settings</h1><button class="btn small" data-act="menu" data-arg="close">Close</button></header>
    ${inMatch ? '<p class="note">The match is paused.</p>' : ''}
    ${speedChoice('Your animation speed', 'my-speed', Object.keys(MY_SPEEDS), settings.mySpeed)}
    ${speedChoice('Opponent speed', 'speed', Object.keys(SPEEDS), settings.speed)}
    <section><h2>The run</h2><p>Pick a hero, draft 30 cards, then fight until you reach 12 wins or 3 losses. More wins earn better rewards. Your run saves in this browser, even in the middle of a match.</p></section>
    <section><h2>Playing cards</h2><ul>
      <li>Drag a minion to its place on the board. If its Battlecry needs a target, ${touch('tap the target or drag from the minion to it', 'an arrow follows your mouse: click the target')}.</li>
      <li>Drag a spell that needs a target onto that target. Drag anything else onto the board.</li>
      <li>To change your mind, let go over your hand.</li>
      <li>${READ}</li></ul></section>
    <section><h2>Attacking</h2><ul>
      <li>Drag a minion, or your hero with a weapon, onto an enemy. You can also ${touch('tap', 'click')} one, then the other.</li>
      <li>A green glow means it can act. A new minion waits a turn unless it has Charge.</li>
      <li>Minions with Taunt, shown with a thick grey frame, must be attacked first.</li></ul></section>
    <section><h2>Your turn</h2><ul>
      <li>You gain a mana crystal each turn, up to 10. The round picture beside your hero is your hero power, which costs 2 mana and works once a turn.</li>
      <li>End turn turns green when you have nothing left to do.</li>
      <li>Log lists everything that has happened. Conceding is in there too.</li></ul></section>
    <section class="on-mouse"><h2>Keyboard</h2><p>Tab moves between cards and buttons. Enter plays the focused card or chooses a target. Escape cancels.</p></section>
    <button class="btn small" data-act="tips-again" data-arg="" ${settings.seen.length ? '' : 'disabled'}>${settings.seen.length ? 'Show the first-run tips again' : 'First-run tips are on'}</button>
  </div></div>`;
}
