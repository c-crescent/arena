import { browse, NO_FILTERS, pageAt, RARITIES, SETS, setName, TOP_COST, type Filters } from '../decks/browse';
import { copyLimit, DECK_SIZE, isPlayable, NAME_LENGTH, recordOf, refusal, withResult, type Deck, type Refusal } from '../decks/deck';
import { OPPONENTS, type Opponent } from '../decks/opponents';
import { cardDef, PLAYABLE_CLASSES } from '../engine/data';
import type { CardClass, PlayerId } from '../engine/types';
import { button, cardFace, cardKind, count, deckTiles, manaCurve, portrait, tally } from './pieces';
import type { View } from './render';
import { cardLabel, className, esc, HERO_NAMES } from './text';
import { voiceUrl } from './voice';

// The Collection, Deck Building and Constructed screens.

// A constructed match: the deck it was started with, and both lists as they were then.
export interface Duel { deckId: string; lists: [mine: string[], theirs: string[]]; }

// `at` is the first card in view, which another page size keeps. `open` shows the extra filters on a phone.
export interface Shelf extends Filters { at: number; open: boolean; }
export const newShelf = (): Shelf => ({ ...NO_FILTERS, costs: [], at: 0, open: false });

export interface Building {
  decks: Deck[];
  deck: Deck | null; // in the editor
  unsaved: boolean; // the browser refused the last save
  collection: Shelf;
  picks: Shelf; // the editor's
  size: number; // cards on a page
  zoom: string | null; // the card shown large
  listOpen: boolean; // the opponent's deck, before a match
  curveOpen: boolean; // on a phone, where there is no room for it beside the list
  doomed: string | null; // the deck being asked about
  notice: string;
}
export const newBuilding = (): Building => ({
  decks: [], deck: null, unsaved: false, collection: newShelf(), picks: newShelf(), size: 10, zoom: null, listOpen: false, curveOpen: false, doomed: null, notice: '',
});

export const shelfOf = (v: View): Shelf => (v.place === 'editor' ? v.building.picks : v.building.collection);
export const cardsOf = (v: View): string[] => browse(shelfOf(v), v.place === 'editor' ? v.building.deck!.heroClass : undefined).map((c) => c.id);
// The opponent chosen last, or else the first.
export const chosenFoe = (v: View): Opponent => OPPONENTS.find((o) => o.id === v.settings.opponent) ?? OPPONENTS[0];

export const WHY: Record<Refusal, string> = {
  class: 'That card belongs to another class', legendary: 'Only one of each Legendary', copies: 'Only two of each card', full: `The deck already has ${DECK_SIZE} cards`,
};

const pressed = (on: boolean) => `aria-pressed="${on}"`;
const options = (all: string, rows: readonly (readonly [string, string])[], chosen: string) =>
  [['', all] as const, ...rows].map(([value, name]) => `<option value="${value}" ${value === chosen ? 'selected' : ''}>${name}</option>`).join('');
const picker = (kind: string, label: string, all: string, rows: readonly (readonly [string, string])[], chosen: string) =>
  `<select data-filter="${kind}" aria-label="${label}">${options(all, rows, chosen)}</select>`;
const nameOf = (word: string) => word[0] + word.slice(1).toLowerCase();

function filters(shelf: Shelf, hero?: CardClass): string {
  const classes = (hero ? [hero, 'NEUTRAL'] : [...PLAYABLE_CLASSES, 'NEUTRAL']) as CardClass[];
  const all = hero ? `${className(hero)} and Neutral` : 'All';
  const more = Number(shelf.costs.length > 0) + Number(shelf.set !== '') + Number(shelf.rarity !== '');
  return `<div class="tabs" role="group" aria-label="Class">${[['', all], ...classes.map((c) => [c, className(c)])].map(([c, name]) =>
    `<button class="tab" data-act="tab" data-arg="${c}" ${pressed(shelf.cls === c)}>${name}</button>`).join('')}</div>
    <div class="sieve ${shelf.open ? 'open' : ''}">${picker('cls', 'Class', hero ? all : 'All classes', classes.map((c) => [c, className(c)] as const), shelf.cls)}
      <div class="fine"><div class="costs" role="group" aria-label="Cost"><span aria-hidden="true">Cost</span>${Array.from({ length: TOP_COST + 1 }, (_, n) =>
        `<button class="tab" data-act="cost" data-arg="${n}" ${pressed(shelf.costs.includes(n))} aria-label="Cost ${n}${n === TOP_COST ? ' or more' : ''}">${n}${n === TOP_COST ? '+' : ''}</button>`).join('')}</div>
        ${picker('set', 'Set', 'All sets', SETS, shelf.set)}${picker('rarity', 'Rarity', 'All rarities', RARITIES.map((r) => [r, nameOf(r)] as const), shelf.rarity)}</div>
      <input type="search" data-filter="search" aria-label="Search cards" placeholder="Search" value="${esc(shelf.search)}" autocomplete="off" spellcheck="false">
      <button class="btn small more" data-act="filters" data-arg="" aria-expanded="${shelf.open}">Filters${more ? ` (${more})` : ''}</button></div>`;
}

function shelfCard(id: string, deck: Deck | null): string {
  if (!deck) return `<button class="shelved" data-act="zoom" data-arg="${id}" data-id="${id}" aria-label="${cardLabel(id)}">${cardFace(id)}</button>`;
  const held = deck.cards.filter((c) => c === id).length;
  const reason = refusal(deck, id);
  return `<button class="shelved ${reason ? 'spent' : ''}" data-act="add" data-arg="${id}" data-card="${id}" aria-label="${reason ? `${WHY[reason]}: ` : 'Add '}${cardLabel(id)}${held ? `. ${held} in the deck` : ''}">${cardFace(id)}${held ? `<b class="held" aria-hidden="true">${held}/${copyLimit(id)}</b>` : ''}</button>`;
}

const arrow = (by: number, label: string, on: boolean) => `<button class="btn turn" data-act="page" data-arg="${by}" aria-label="${label}" ${on ? '' : 'disabled'}>${by < 0 ? '‹' : '›'}</button>`;

function browser(v: View): string {
  const shelf = shelfOf(v);
  const deck = v.place === 'editor' ? v.building.deck : null;
  const ids = cardsOf(v);
  const { page, pages, from } = pageAt(ids.length, shelf.at, v.building.size);
  return `<div class="browser">${filters(shelf, deck?.heroClass)}
    <div class="pages">${arrow(-1, 'Previous page', page > 0)}<div class="shelf">${ids.length ? ids.slice(from, from + v.building.size).map((id) => shelfCard(id, deck)).join('') : `<div class="nothing"><p>No cards match.</p>${button('clear', 'Clear filters')}</div>`}</div>${arrow(1, 'Next page', page + 1 < pages)}</div>
    <p class="pager">${count(ids.length, 'card', 'cards')} · Page ${page + 1} of ${pages}</p></div>`;
}

const UNSAVED = '<p class="unsaved" role="alert">This browser is not saving your decks. Its storage may be full or blocked. Changes stay until you close the game.</p>';

function record(deck: Deck): string {
  const { wins, losses, ties } = recordOf(deck);
  return wins + losses + ties ? tally(wins, losses, ties) : 'Not played yet';
}
const status = (deck: Deck) => (isPlayable(deck) ? record(deck) : `${deck.cards.length}/${DECK_SIZE} cards`);

function decksScreen({ decks, unsaved }: Building): string {
  return `<main class="screen building"><h1>Your decks</h1>${unsaved ? UNSAVED : ''}
    ${decks.length ? `<ul class="shelf-decks" tabindex="0" aria-label="Your decks">${decks.map((d) => `<li>${portrait(d.heroClass)}<div><strong>${esc(d.name)}</strong><span>${status(d)}</span></div>
      <div class="deck-actions">${[['edit', 'Edit'], ['copy', 'Copy'], ['delete', 'Delete']].map(([act, label]) => `<button class="btn small ${act === 'delete' ? 'danger' : ''}" data-act="${act}" data-arg="${esc(d.id)}" aria-label="${label} ${esc(d.name)}">${label}</button>`).join('')}</div></li>`).join('')}</ul>`
    : '<p>Build a deck of 30 cards from everything up to The Grand Tournament, and play it in Constructed.</p>'}
    ${button('go', 'New deck', 'primary', 'hero')}</main>`;
}

const heroScreen = () => `<main class="screen building"><h1>Choose a hero for your deck</h1><div class="offer heroes nine">
    ${PLAYABLE_CLASSES.map((c) => `<button class="hero-pick" data-act="deck-class" data-arg="${c}">${portrait(c)}<strong>${HERO_NAMES[c]}</strong><span>${className(c)}</span></button>`).join('')}</div></main>`;

function editorScreen(v: View): string {
  const { deck, curveOpen, unsaved } = v.building;
  const { name, cards } = deck!;
  const names = (id: string) => `<button class="take" data-act="remove" data-arg="${id}" aria-label="Remove one ${esc(cardDef(id).name)}"></button>`;
  return `<main class="screen with-deck building editor"><section><h1 class="sr-only">Deck Building</h1>${browser(v)}</section>
    <aside class="deck ${curveOpen ? 'curve-open' : ''}" aria-label="Your deck"><header><input class="deck-name" data-filter="name" aria-label="Deck name" maxlength="${NAME_LENGTH}" value="${esc(name)}" autocomplete="off" spellcheck="false">
      <button class="count" data-act="curve" data-arg="" aria-label="${cards.length} of ${DECK_SIZE} cards. Mana curve" aria-expanded="${curveOpen}">${cards.length}/${DECK_SIZE}</button></header>
    ${unsaved ? UNSAVED : ''}${manaCurve(cards)}<ul tabindex="0" aria-label="Cards in your deck">${deckTiles(cards, names)}</ul>${button('done', 'Done', 'primary small')}</aside></main>`;
}

// The deck played last, or else the first that can be played.
export function chosenDeck(v: View): Deck | undefined {
  const ready = v.building.decks.filter(isPlayable);
  return ready.find((d) => d.id === v.settings.deck) ?? ready[0];
}

function constructedScreen(v: View, tip: string): string {
  const { decks, unsaved } = v.building;
  const chosen = chosenDeck(v);
  const foe = chosenFoe(v);
  const rival = OPPONENTS.length === 1
    ? `${portrait(foe.heroClass)}<strong>${HERO_NAMES[foe.heroClass]}</strong><span>${className(foe.heroClass)}</span>`
    : `<ul class="choices" tabindex="0" aria-label="Opponents">${OPPONENTS.map((o) => `<li><button class="choose" data-act="opponent" data-arg="${o.id}" ${pressed(o === foe)}>${portrait(o.heroClass)}<strong>${HERO_NAMES[o.heroClass]}</strong><span>${className(o.heroClass)}</span></button></li>`).join('')}</ul>`;
  return `<main class="screen building constructed"><h1>Constructed</h1>${tip}${unsaved ? UNSAVED : ''}<div class="sides">
    <section aria-label="Your deck"><h2>Your deck</h2>
      ${decks.length ? `<ul class="choices" tabindex="0" aria-label="Your decks">${decks.map((d) => (isPlayable(d)
        ? `<li><button class="choose" data-act="use" data-arg="${esc(d.id)}" ${pressed(d === chosen)}>${portrait(d.heroClass)}<strong>${esc(d.name)}</strong><span>${record(d)}</span></button></li>`
        : `<li><button class="choose unfinished" data-act="edit" data-arg="${esc(d.id)}" aria-label="Finish ${esc(d.name)}, ${status(d)}">${portrait(d.heroClass)}<strong>${esc(d.name)}</strong><span>${d.cards.length}/${DECK_SIZE}: finish it</span></button></li>`)).join('')}</ul>`
        : '<p>You have no decks yet.</p>'}
      ${button('go', 'Deck Building', chosen ? 'small' : 'primary', 'decks')}</section>
    <section class="rival" aria-label="Your opponent"><h2>Your opponent</h2>${rival}${button('list', 'View deck', 'small')}</section></div>
    ${chosen ? button('duel', 'Play', 'primary') : '<p>Finish a deck of 30 cards to play.</p>'}</main>`;
}

export function buildingScreen(v: View, tip: string): string {
  const notice = `<div class="notice" role="status">${v.building.notice ? `<span>${v.building.notice}</span>` : ''}</div>`;
  switch (v.place) {
    case 'collection': return `<main class="screen building collection"><h1>Collection</h1>${browser(v)}</main>`;
    case 'decks': return decksScreen(v.building);
    case 'hero': return heroScreen();
    case 'editor': return editorScreen(v) + notice;
    default: return constructedScreen(v, tip) + notice;
  }
}

function zoomed(v: View, id: string): string {
  const ids = cardsOf(v);
  const at = ids.indexOf(id);
  return `<div class="modal zoom" role="dialog" aria-modal="true" aria-label="${esc(cardDef(id).name)}"><button class="dim" data-act="unzoom" data-arg="" aria-label="Close" tabindex="-1"></button>
    <button class="btn step" data-act="step" data-arg="-1" aria-label="Previous card" ${at > 0 ? '' : 'disabled'}>‹</button>
    <div role="img" aria-label="${cardLabel(id)}">${cardFace(id)}</div>
    <div class="about"><strong>${setName(id)}</strong><span>${cardKind(id)}</span>${voiceUrl(id, 'play') ? button('hear', 'Hear it', 'small', id) : ''}${button('unzoom', 'Close', 'small primary')}</div>
    <button class="btn step" data-act="step" data-arg="1" aria-label="Next card" ${at + 1 < ids.length ? '' : 'disabled'}>›</button></div>`;
}

const listBody = (cards: readonly string[]) => `${manaCurve(cards)}<ul tabindex="0" aria-label="Cards in the opponent's deck">${deckTiles(cards)}</ul>`;

// Shown over the page, which is inert meanwhile.
export function buildingOverlay(v: View): string {
  const { zoom, listOpen } = v.building;
  if (v.place === 'collection' && zoom) return zoomed(v, zoom);
  if (v.place !== 'constructed' || !listOpen) return '';
  const { heroClass, cards } = chosenFoe(v);
  return `<div class="modal listing" role="dialog" aria-modal="true" aria-label="Opponent's deck"><button class="dim" data-act="list" data-arg="" aria-label="Close" tabindex="-1"></button>
    <div class="deck"><h2>${HERO_NAMES[heroClass]}’s deck <span class="count">${cards.length} cards</span></h2>${listBody(cards)}${button('list', 'Close', 'small primary')}</div></div>`;
}

// During a match: the list as it was at the start, with nothing crossed off.
export const foePanel = ({ lists }: Duel) => `<aside class="log-panel foe-deck" aria-label="Enemy deck"><header><h2>Enemy deck</h2>${button('foe', 'Close', 'small')}</header>
    <div class="deck">${listBody(lists[1])}</div></aside>`;

export function duelResult(v: View, winner: PlayerId | null): string {
  const { deckId, lists } = v.duel!;
  const deck = v.building.decks.find((d) => d.id === deckId);
  const after = deck && withResult(deck, lists[0], 0, winner);
  return `${after ? `<p class="score">${esc(after.name)}: ${record(after)}</p>` : ''}<div class="ask-buttons">${deck && isPlayable(deck) ? button('again', 'Play again', 'primary') : ''}${button('finish', 'Continue', deck && isPlayable(deck) ? '' : 'primary')}</div>`;
}
