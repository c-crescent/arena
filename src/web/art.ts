import { HERO_POWER_BY_CLASS } from '../engine/data';
import type { CardClass } from '../engine/types';
import { esc } from './text';

// Art is hotlinked from hearthstone.wiki.gg (CC BY-NC-SA); every use needs a text fallback.
const loaded = new Set<string>();
const failed = new Set<string>();

// Our id for The Coin is Avatar of the Coin on the wiki.
const ART_ID: Record<string, string> = { VAN_GAME_002: 'GAME_005' };

export function cardUrl(id: string): string {
  const art = ART_ID[id] ?? id;
  return `https://hearthstone.wiki.gg/images/thumb/${art}.png/235px-${art}.png`;
}

export function heroUrl(cls: CardClass): string {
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
    e.target.remove();
  }, true);
}
