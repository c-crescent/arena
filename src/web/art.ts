import { HERO_POWER_BY_CLASS } from '../engine/data';
import type { CardClass } from '../engine/types';
import { esc } from './text';

// Art is hotlinked from hearthstone.wiki.gg (CC BY-NC-SA); every use needs a text fallback.
const loaded = new Set<string>();
const failed = new Set<string>();

export function cardUrl(id: string): string {
  return `https://hearthstone.wiki.gg/images/thumb/${id}.png/235px-${id}.png`;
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
