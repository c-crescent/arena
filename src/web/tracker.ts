import { cardDef } from '../engine/data';
import type { View } from './render';
import { button, deckTile } from './pieces';
import { cardName } from './text';

export interface TrackerLine { id: string; left: number; added: boolean; }

// One line for each card the deck started with, also once all its copies are gone, and for each one put in since.
// Sorted by cost and name, so it says nothing about the order of the deck.
export function trackerLines(start: readonly string[], deck: readonly { cardId: string }[]): TrackerLine[] {
  const count = (ids: readonly string[]) => ids.reduce((n, id) => n.set(id, (n.get(id) ?? 0) + 1), new Map<string, number>());
  const [had, has] = [count(start), count(deck.map((c) => c.cardId))];
  return [...new Set([...had.keys(), ...has.keys()])]
    .sort((a, b) => cardDef(a).cost - cardDef(b).cost || cardName(a).localeCompare(cardName(b)))
    .map((id) => ({ id, left: has.get(id) ?? 0, added: (has.get(id) ?? 0) > (had.get(id) ?? 0) }));
}

export function trackerPanel(v: View): string {
  const { deck } = v.game!.players[0];
  const lines = trackerLines(v.duel ? v.duel.lists[0] : v.run?.deck ?? [], deck);
  const tile = ({ id, left, added }: TrackerLine) => deckTile(id, left, '', [!left && 'gone', added && 'added'].filter(Boolean).join(' '));
  return `<aside class="deck tracker" style="--n:${lines.length}" aria-label="Your deck"><header><h2>Your deck <span class="count">${deck.length}</span></h2>${button('tracker', 'Close', 'small')}</header>
    <ul tabindex="0" aria-label="Cards left in your deck">${lines.map(tile).join('')}</ul></aside>`;
}

const CARDS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="6" width="11" height="15" rx="1.5"/><path d="M8 3h11.5A1.5 1.5 0 0 1 21 4.5V18"/></svg>';
export const trackerButton = (open: boolean) => `<button class="btn tracker-toggle" data-act="tracker" data-arg="" aria-label="Deck tracker" title="Deck tracker" aria-expanded="${open}">${CARDS}</button>`;
