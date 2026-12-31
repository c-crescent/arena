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
  constructed: { title: 'Constructed', lines: [
    'The era beside the title decides which decks and cards are in play. Each deck you build belongs to the era it was made in.',
    'Choose a deck for each side: one of your own, or an AI deck from below the line.',
    'Both players can read each other\'s deck list, before and during the match. Hands and the order of the cards stay hidden.',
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

function choice(title: string, setting: string, options: [string | number, string][], chosen: string | number, locked = false): string {
  return `<label><span>${title}</span><select data-setting="${setting}" ${locked ? 'disabled' : ''}>${options.map(([value, name]) => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${name}</option>`).join('')}</select></label>`;
}
const PACES = Object.keys(SPEEDS).map((s): [string, string] => [s, s[0].toUpperCase() + s.slice(1)]);

const panel = (kind: string, title: string, body: string) => `<div class="backdrop" data-act="menu" data-arg="close"></div>
  <div class="menu ${kind}" role="dialog" aria-modal="true" aria-label="${title}"><div class="menu-panel">${body}</div></div>`;

// A match keeps the life it started with, so this waits until it is over.
function lifeChoice(life: Settings['life'], inMatch: boolean): string {
  const locked = inMatch ? ' (locked in a duel)' : '';
  return choice('40 life (experimental)', 'life', [[30, `Off${locked}`], [40, `On${locked}`]], life, inMatch);
}

export function menuHtml(settings: Settings, inMatch: boolean, canRedraft: boolean): string {
  return panel('popup', 'Settings', `
    <header><h2>Settings</h2><button class="btn small" data-act="menu" data-arg="close">Close</button></header>
    ${inMatch ? '<button class="btn danger" data-act="concede" data-arg="">Concede match</button><hr>' : ''}
    ${canRedraft ? '<button class="btn danger" data-act="redraft" data-arg="">New draft</button><hr>' : ''}
    ${choice('Your animation speed', 'mySpeed', PACES, settings.mySpeed)}
    ${choice('Opponent speed', 'speed', PACES, settings.speed)}
    ${choice('Sound', 'volume', VOLUMES.map((n) => [n, String(n)]), settings.volume)}
    ${lifeChoice(settings.life, inMatch)}
    <button class="btn" data-act="menu" data-arg="help">How to play</button>`);
}

// Asks before a step that cannot be taken back. The game draws its own question because an Android app's WebView
// silently answers the browser's confirm() with no.
const ASKS = {
  concede: ['Concede this match?', 'It counts as a loss.', 'Concede'],
  abandon: ['Abandon this run?', 'Your deck and record will be lost.', 'Abandon run'],
  redraft: ['Start a new draft?', 'Your deck and record will be lost.', 'New draft'],
  delete: ['Delete this deck?', 'It cannot be brought back.', 'Delete deck'],
} as const;
export function askHtml(kind: keyof typeof ASKS): string {
  const [question, detail, yes] = ASKS[kind];
  return panel('ask', question, `<h2>${question}</h2><p>${detail}</p>
    <div class="ask-buttons"><button class="btn" data-act="menu" data-arg="close">Cancel</button><button class="btn danger" data-act="${kind}" data-arg="yes">${yes}</button></div>`);
}

export function helpHtml(settings: Settings): string {
  return panel('help', 'How to play', `
    <header><h1>How to play</h1><button class="btn small" data-act="menu" data-arg="close">Close</button></header>
    <section><h2>The Arena</h2><p>Pick a hero, draft 30 cards, then fight until you reach 12 wins or 3 losses. Your run saves in this browser, even in the middle of a match.</p></section>
    <section><h2>Card pools</h2><p>Each run drafts from one card pool, chosen before you pick a hero. Classic has the cards of June 2014. Classic to Goblins vs Gnomes adds the cards up to December 2014, with Naxxramas, Mechs and Spare Parts. Classic to The Grand Tournament has everything up to August 2015, with Dragons, Inspire and Joust. Classic to Whispers of the Old Gods has everything up to April 2016, with Discover, which lets you choose one of three cards, and the Old Gods. C'Thun and the cards that name him are not offered, but random effects can bring them. In those three, each minion of the newest set, Goblins vs Gnomes, The Grand Tournament or Whispers of the Old Gods, is 50% more likely to be offered. Spells and weapons of every set already have that bonus. Your opponents draft from the same pool, and random cards in a match come from it too. The pool screen keeps your last choice first.</p></section>
    <section><h2>Constructed</h2><p>Choose an era first, beside the title. The Grand Tournament has every card up to August 2015. Whispers of the Old Gods has the Standard cards of 2016: Classic, Blackrock Mountain, The Grand Tournament, The League of Explorers and Whispers of the Old Gods, without Naxxramas, Goblins vs Gnomes and four promotion and reward cards. The era decides which cards a deck can hold, which decks can meet, and which cards random effects can bring. Build your own deck of 30 cards in Deck Building, with at most two of a card and one of a Legendary. It belongs to the era it was made in. Then play it in Constructed, where you choose a deck for yourself and one for your opponent. Both lists show your own decks first and the AI decks below a line. The shield on an AI deck is its tier, from S down, by how often it won when the AI decks of its era played each other. Both players can read each other's deck list: View deck shows either one before a match, and Enemy deck during one. Your opponent uses your list to choose its opening hand. Neither side sees the other's hand or the order of the cards. Each deck you built keeps its own record, which starts again when you change its cards.</p></section>
    <section><h2>Deck Building and Collection</h2><p>${touch('Tap', 'Click')} a card to add it and a line of the deck to take one copy out. Your decks save in this browser as you change them. Collection shows every card, with its set and rarity. In both you can search by name, text or minion type.</p></section>
    <section><h2>Playing cards</h2><ul>
      <li>Drag a minion to its place on the board. If its Battlecry needs a target, ${touch('tap the target or drag from the minion to it', 'an arrow follows your mouse: click the target')}.</li>
      <li>Drag a spell that needs a target onto that target. Drag anything else onto the board.</li>
      <li>To change your mind, let go over your hand.</li>
      <li>Discover shows you three cards and you keep one. Look at the board puts them aside for a moment. You have to choose before you can go on, and your opponent does not see what you were offered.</li>
      <li>C'Thun grows wherever he is, even in your deck. Each time, he appears beside the board with his new Attack and Health, and his card in your hand shows them too.</li>
      <li>Yogg-Saron casts a random spell for each one you have cast this match, at random targets. They are shown one after another, and Log lists them.</li>
      <li>${READ}</li></ul></section>
    <section><h2>Attacking</h2><ul>
      <li>Drag a minion, or your hero with a weapon, onto an enemy. You can also ${touch('tap', 'click')} one, then the other.</li>
      <li>A green glow means it can act. A new minion waits a turn unless it has Charge.</li>
      <li>Minions with Taunt, shown on a grey shield, must be attacked first.</li>
      <li>A skull marks a Deathrattle: something happens when it dies.</li>
      <li>A lightning bolt marks a minion or weapon that acts by itself when something happens. It lights up each time it does.</li>
      <li>Violet light and sparks mark Spell Damage: your spells deal more damage while that minion is in play.</li></ul></section>
    <section><h2>Your turn</h2><ul>
      <li>You gain a mana crystal each turn, up to 10. The round picture beside your hero is your hero power, which costs 2 mana and works once a turn.</li>
      <li>End turn turns green when you have nothing left to do.</li>
      <li>Log lists everything that has happened.</li>
      <li>The cards button above the gear opens the deck tracker: the cards left in your deck, by cost and never in their order. A + marks cards that were not in the deck you started with.</li>
      <li>The gear in the bottom right corner has the speeds, the sound and a way to concede. Between matches it can also turn on 40 life, an experiment that starts both heroes at 40 instead of 30 in the Arena and in Constructed. During a draft or between matches it has New draft, which goes back to choosing a hero.</li></ul></section>
    <button class="btn small" data-act="tips-again" data-arg="" ${settings.seen.length ? '' : 'disabled'}>${settings.seen.length ? 'Show the first-run tips again' : 'First-run tips are on'}</button>`);
}
