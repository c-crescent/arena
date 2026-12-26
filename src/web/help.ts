import { SPEEDS, VOLUMES, type Settings, type Tip } from './settings';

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
    'Opponents draft better decks as you win. Your 12th win or 3rd loss ends the run.',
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

function choice(title: string, setting: string, options: [string | number, string][], chosen: string | number): string {
  return `<label><span>${title}</span><select data-setting="${setting}">${options.map(([value, name]) => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${name}</option>`).join('')}</select></label>`;
}
const PACES = Object.keys(SPEEDS).map((s): [string, string] => [s, s[0].toUpperCase() + s.slice(1)]);

export const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="5" stroke-width="3.4"/><circle cx="12" cy="12" r="8.4" stroke-width="3.4" stroke-dasharray="3.5 3.097"/></svg>';

const panel = (kind: string, title: string, body: string, note = '') => `<div class="backdrop" data-act="menu" data-arg="close"></div>
  <div class="menu ${kind}" role="dialog" aria-modal="true" aria-label="${title}"><div class="menu-panel">
    <header><h1>${kind === 'popup' ? `${GEAR}<span class="sr-only">${title}</span>` : title}</h1><span class="note">${note}</span><button class="btn small" data-act="menu" data-arg="close">Close</button></header>${body}</div></div>`;

export function menuHtml(settings: Settings, inMatch: boolean): string {
  return panel('popup', 'Settings', `
    ${inMatch ? '<button class="btn danger" data-act="concede" data-arg="">Concede match</button><hr>' : ''}
    ${choice('Your animation speed', 'mySpeed', PACES, settings.mySpeed)}
    ${choice('Opponent speed', 'speed', PACES, settings.speed)}
    ${choice('Sound', 'volume', VOLUMES.map((n) => [n, String(n)]), settings.volume)}
    <button class="btn" data-act="menu" data-arg="help">How to play</button>`, inMatch ? 'The match is paused' : '');
}

export function helpHtml(settings: Settings): string {
  return panel('help', 'How to play', `
    <section><h2>The run</h2><p>Pick a hero, draft 30 cards, then fight until you reach 12 wins or 3 losses. Your run saves in this browser, even in the middle of a match.</p></section>
    <section><h2>Playing cards</h2><ul>
      <li>Drag a minion to its place on the board. If its Battlecry needs a target, ${touch('tap the target or drag from the minion to it', 'an arrow follows your mouse: click the target')}.</li>
      <li>Drag a spell that needs a target onto that target. Drag anything else onto the board.</li>
      <li>To change your mind, let go over your hand.</li>
      <li>${READ}</li></ul></section>
    <section><h2>Attacking</h2><ul>
      <li>Drag a minion, or your hero with a weapon, onto an enemy. You can also ${touch('tap', 'click')} one, then the other.</li>
      <li>A green glow means it can act. A new minion waits a turn unless it has Charge.</li>
      <li>Minions with Taunt, shown on a grey shield, must be attacked first.</li></ul></section>
    <section><h2>Your turn</h2><ul>
      <li>You gain a mana crystal each turn, up to 10. The round picture beside your hero is your hero power, which costs 2 mana and works once a turn.</li>
      <li>End turn turns green when you have nothing left to do.</li>
      <li>Log lists everything that has happened.</li>
      <li>The gear in the bottom right corner has the speeds, the sound and a way to concede.</li></ul></section>
    <button class="btn small" data-act="tips-again" data-arg="" ${settings.seen.length ? '' : 'disabled'}>${settings.seen.length ? 'Show the first-run tips again' : 'First-run tips are on'}</button>`);
}
