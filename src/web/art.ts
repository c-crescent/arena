import { cardDef, HERO_POWER_BY_CLASS } from '../engine/data';
import type { CardClass } from '../engine/types';
import { esc } from './text';

// Art is hotlinked from hearthstone.wiki.gg (CC BY-NC-SA); every use needs a text fallback.
const loaded = new Set<string>();
const failed = new Set<string>();

// Our id for The Coin is Avatar of the Coin on the wiki, and the Shadowform powers have made-up ids.
const ART_ID: Record<string, string> = { VAN_GAME_002: 'GAME_005', SHADOWFORM_1: 'EX1_625t', SHADOWFORM_2: 'EX1_625t2' };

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
