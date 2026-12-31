import { cardDef, hasDef } from '../engine/data';
import { handStats } from '../engine/cthun';
import { costsHealth } from '../engine/paying';
import type { CardClass, CardInstance, PlayerState } from '../engine/types';
import { artClass, artImg, BACK_URL, boardArt, cardUrl, fit, heroArt, PATCHES } from './art';
import { cardName, cardTextHtml, HERO_NAMES, type Held } from './text';

// The parts of the page that several screens draw.

export const button = (act: string, label: string, cls = '', arg = '') =>
  `<button class="btn ${cls}" data-act="${act}" data-arg="${arg}">${label}</button>`;

// Drawn in the picture's own measure (235 by 306), so that it stays in place at every size.
function patch(id: string): string {
  const parts = PATCHES[id];
  if (!parts) return '';
  const def = cardDef(id);
  const number = (x: number, y: number, rim: string, fill: string, value: number) =>
    `<ellipse cx="${x}" cy="${y - 1}" rx="16" ry="18" fill="${rim}" opacity=".6"/><ellipse cx="${x}" cy="${y - 1}" rx="14" ry="17" fill="${fill}"/><text class="num" x="${x}" y="${y + 11}">${value}</text>`;
  const lines = parts.text ?? [];
  const text = lines.length ? `<rect x="47" y="208" width="145" height="50" rx="12" fill="#a8917c"/>${lines.map((line, i) =>
    `<text class="words" x="118" y="${236 + (i - (lines.length - 1) / 2) * 13}">${line}</text>`).join('')}` : '';
  return `<svg class="patch" viewBox="0 0 235 306" aria-hidden="true">${text}${parts.cost ? number(48, 55, '#376de7', '#2f62c4', def.cost) : ''}${parts.attack ? number(52, 270, '#debc4b', '#b8901f', def.attack!) : ''}${parts.health ? number(190, 270, '#c0362c', '#9c241c', def.health!) : ''}</svg>`;
}

export function inHand(pl: PlayerState, card: CardInstance): Held {
  const def = cardDef(card.cardId);
  const stats = def.type === 'MINION' ? handStats(pl, card) : { attack: def.attack ?? 0, health: (def.type === 'WEAPON' ? def.durability : def.health) ?? 0 };
  return { ...stats, blood: costsHealth(pl, def) };
}

// `held` is what a card has become while in hand.
export function cardFace(id: string, cost?: number, held?: Held): string {
  const def = hasDef(id) ? cardDef(id) : null;
  const url = cardUrl(id);
  const printed = def?.cost ?? 2;
  const shown = cost ?? printed;
  const last = def?.type === 'WEAPON' ? def.durability : def?.health;
  const stats = def?.type === 'MINION' || def?.type === 'WEAPON' ? `<b class="atk">${def.attack ?? 0}</b><b class="hp">${last ?? 0}</b>` : '';
  const changed = held?.blood ? `<b class="cost-now blood">${shown}</b>` : shown === printed ? '' : `<b class="cost-now ${shown < printed ? 'less' : 'more'}">${shown}</b>`;
  const now = (cls: string, value: number | undefined, was: number) => (value === undefined || value === was ? '' : `<b class="now ${cls} ${value > was ? 'up' : 'down'} ${value > 99 ? 'long' : ''}">${value}</b>`);
  return `<span class="face art ${artClass(url)} rarity-${(def?.rarity ?? 'FREE').toLowerCase()}">
    <span class="plain"><b class="cost">${printed}</b><strong>${cardName(id)}</strong><span>${cardTextHtml(id)}</span>${stats}</span>
    ${artImg(url).replace('<img', `<img${fit(id)}`)}${patch(id)}${changed}${now('atk', held?.attack, def?.attack ?? 0)}${now('hp', held?.health, last ?? 0)}</span>`;
}

export function cardBack(style = ''): string {
  return `<span class="back art ${artClass(BACK_URL)}" ${style && `style="${style}"`}>${artImg(BACK_URL)}</span>`;
}

export function portrait(cls: CardClass, heroPowerId?: string): string {
  const art = heroArt(cls, heroPowerId);
  return `<span class="portrait art cls-${cls} ${art.cls}"><span class="plain">${HERO_NAMES[cls][0]}</span>${art.img}</span>`;
}

export function cardKind(id: string): string {
  const def = cardDef(id);
  const kind = [(def.rarity ?? 'FREE') === 'FREE' ? 'COMMON' : def.rarity!, def.type].join(' ').toLowerCase();
  return kind[0].toUpperCase() + kind.slice(1);
}

export function manaCurve(deck: readonly string[]): string {
  const curve = Array<number>(8).fill(0);
  for (const id of deck) curve[Math.min(7, cardDef(id).cost)]++;
  const max = Math.max(1, ...curve);
  return `<div class="curve" role="img" aria-label="Mana curve: ${curve.map((n, i) => `${n} at ${i}${i === 7 ? '+' : ''}`).join(', ')}">
    ${curve.map((n, i) => `<div><em>${n || ''}</em><i style="height:calc(var(--bar) * ${(n / max).toFixed(3)})"></i><span>${i}${i === 7 ? '+' : ''}</span></div>`).join('')}</div>`;
}

// `over` is laid over the whole line, for a list whose lines are buttons.
export function deckTile(id: string, n: number, over = '', cls = ''): string {
  const { cost, rarity = 'FREE' } = cardDef(id);
  const art = boardArt(id);
  const mark = n > 1 ? `<em><span class="sr-only">times </span>${n}</em>` : rarity === 'LEGENDARY' ? '<em aria-hidden="true">★</em>' : '';
  return `<li data-card="${id}" class="rarity-${rarity.toLowerCase()}${cls && ` ${cls}`}"><b>${cost}</b><strong>${cardName(id)}</strong><span class="strip art ${art.cls}" aria-hidden="true">${art.img}</span>${mark}${over}</li>`;
}

// One line for each different card, by cost and then name.
export function deckTiles(deck: readonly string[], over: (id: string) => string = () => ''): string {
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => cardDef(a).cost - cardDef(b).cost || cardName(a).localeCompare(cardName(b))).map(([id, n]) => deckTile(id, n, over(id))).join('');
}

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const tally = (wins: number, losses: number, ties: number) => `${count(wins, 'win', 'wins')}, ${count(losses, 'loss', 'losses')}${ties ? `, ${ties} tied` : ''}`;
