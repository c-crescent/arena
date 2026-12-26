import { cardDef, HERO_POWER_BY_CLASS } from '../engine/data';
import type { CardClass } from '../engine/types';
import { esc } from './text';

// Art is hotlinked from hearthstone.wiki.gg (CC BY-NC-SA); every use needs a text fallback.
const loaded = new Set<string>();
const failed = new Set<string>();

// Our id for The Coin is Avatar of the Coin on the wiki; the Shadowform powers and the frog have made-up ids.
const ART_ID: Record<string, string> = { VAN_GAME_002: 'GAME_005', hexfrog: 'Hexfrog', SHADOWFORM_1: 'EX1_625t', SHADOWFORM_2: 'EX1_625t2' };

export const BACK_URL = 'https://hearthstone.wiki.gg/images/thumb/CardBack0.png/235px-CardBack0.png';

export function cardUrl(id: string): string {
  const art = ART_ID[id] ?? id;
  return `https://hearthstone.wiki.gg/images/thumb/${art}.png/235px-${art}.png`;
}

// Unframed art, filed on the wiki by card name. A few cards have none, so callers fall back to cardUrl.
export function fullArtUrl(id: string): string {
  const file = `${encodeURIComponent(cardDef(id).name.replace(/:/g, '').replace(/ /g, '_'))}_full.jpg`;
  return `https://hearthstone.wiki.gg/images/thumb/${file}/235px-${file}`;
}

export function boardArt(id: string): { cls: string; img: string } {
  const full = fullArtUrl(id);
  const card = cardUrl(id);
  if (failed.has(full)) return { cls: artClass(card), img: artImg(card) };
  return { cls: artClass(full), img: artImg(full).replace('<img ', `<img class="full" data-backup="${esc(card)}" `) };
}

// Fetches a card's board art before it is played, so it is there the moment the minion appears.
const requested = new Set<string>();
export function preloadArt(id: string): void {
  const url = fullArtUrl(id);
  if (cardDef(id).type === 'SPELL' || requested.has(url) || loaded.has(url) || failed.has(url)) return;
  requested.add(url);
  if (id === 'VAN_EX1_323') new Image().src = cardUrl('EX1_323h'); // the hero he becomes
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.onload = () => loaded.add(url);
  img.onerror = () => failed.add(url);
  img.src = url;
}

export function heroUrl(cls: CardClass, heroPowerId?: string): string {
  if (heroPowerId === 'VAN_EX1_tk33') return cardUrl('EX1_323h'); // Lord Jaraxxus has replaced the hero
  return cardUrl(HERO_POWER_BY_CLASS[cls].replace('VAN_', '').replace('bp', ''));
}

export function artClass(url: string): string {
  return loaded.has(url) ? 'art-ok' : '';
}

export function artImg(url: string): string {
  return failed.has(url) ? '' : `<img src="${esc(url)}" alt="" draggable="false" referrerpolicy="no-referrer">`;
}

export function watchArt(root: HTMLElement): void {
  root.addEventListener('load', (e) => {
    if (!(e.target instanceof HTMLImageElement)) return;
    loaded.add(e.target.getAttribute('src')!);
    e.target.closest('.art')?.classList.add('art-ok');
  }, true);
  root.addEventListener('error', (e) => {
    if (!(e.target instanceof HTMLImageElement)) return;
    failed.add(e.target.getAttribute('src')!);
    const { backup } = e.target.dataset;
    if (!backup || failed.has(backup)) { e.target.remove(); return; }
    delete e.target.dataset.backup;
    e.target.classList.remove('full');
    e.target.src = backup;
  }, true);
}

// Laid over a frozen minion, and around one with Divine Shield.
export const ICE = '<span class="ice" aria-hidden="true"><svg viewBox="0 0 100 118" preserveAspectRatio="none"><path d="M50 2 58 12 70 5 74 17 88 17 87 32 98 42 91 55 99 70 89 80 90 96 76 97 70 112 58 107 48 117 38 107 25 111 22 98 9 95 11 80 1 70 9 57 2 43 12 33 11 18 25 17 31 6 42 12z" fill="#9adcff" fill-opacity=".3" stroke="#eafaff" stroke-width="2"/><path d="M50 2 44 30 58 12M98 42 72 48 91 55M48 117 54 88 38 107M2 43 28 52 9 57M88 17 68 32M22 98 34 80M90 96 70 78M25 17 34 34" stroke="#fff" stroke-opacity=".8" stroke-width="1.5" fill="none"/><path d="M50 2 44 30 34 34 25 17zM98 42 72 48 68 32 88 17zM48 117 54 88 70 78 90 96 76 97z" fill="#fff" fill-opacity=".2"/></svg></span>';
export const BUBBLE = '<span class="bubble" aria-hidden="true"></span>';
