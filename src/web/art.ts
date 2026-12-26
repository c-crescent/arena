import { cardDef } from '../engine/data';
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
  if (id === 'VAN_EX1_323') new Image().src = heroFile(HERO_ART.JARAXXUS); // the hero he becomes
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.onload = () => loaded.add(url);
  img.onerror = () => failed.add(url);
  img.src = url;
}

// Each hero's full art, and the square of it that the portrait shows: its middle and its size, all in widths of the picture.
// `px` is the width to ask for, left out where the original is needed. If it fails, the framed card is cut instead.
interface HeroArt { card?: string; file: string; px?: number; x: number; y: number; size: number; }
export const HERO_ART: Record<string, HeroArt> = {
  WARRIOR: { card: 'HERO_01e', file: 'Annhylde', x: 0.5, y: 0.17, size: 0.34 },
  SHAMAN: { file: 'Disidra_Stormglory', px: 1400, x: 0.505, y: 0.19, size: 0.3 },
  ROGUE: { card: 'HERO_03', file: 'Valeera', px: 900, x: 0.475, y: 0.36, size: 0.5 },
  PALADIN: { card: 'HERO_04bq', file: 'High_Commander_Beatrix', x: 0.495, y: 0.2, size: 0.3 },
  HUNTER: { card: 'HERO_05c', file: 'Sylvanas_Windrunner_(hero)', px: 1500, x: 0.495, y: 0.14, size: 0.28 },
  DRUID: { card: 'HERO_06b', file: 'Elise_Starseeker_(hero)', px: 1500, x: 0.615, y: 0.215, size: 0.28 },
  WARLOCK: { card: 'HERO_07br', file: 'Mistress_Nagmara', px: 1200, x: 0.39, y: 0.17, size: 0.34 },
  MAGE: { card: 'HERO_08', file: 'Jaina', x: 0.47, y: 0.38, size: 0.72 },
  PRIEST: { card: 'HERO_09a', file: 'Tyrande_Whisperwind', px: 1700, x: 0.645, y: 0.18, size: 0.24 },
  JARAXXUS: { card: 'EX1_323h', file: 'Lord_Jaraxxus', x: 0.5, y: 0.25, size: 0.46 },
};
const IMAGES = 'https://hearthstone.wiki.gg/images/';
const heroFile = ({ file, px }: HeroArt) => `${IMAGES}${px ? `thumb/${file}_full.jpg/${px}px-` : ''}${file}_full.jpg`;

export function heroArt(cls: CardClass, heroPowerId?: string): { cls: string; img: string } {
  const art = HERO_ART[heroPowerId === 'VAN_EX1_tk33' ? 'JARAXXUS' : cls]; // Lord Jaraxxus has replaced the hero
  const card = art.card ? `${IMAGES}${art.card}.png` : '';
  const full = heroFile(art);
  if (failed.has(full)) return { cls: card && artClass(card), img: card && artImg(card) };
  const { x, y, size } = art;
  const cut = [['width', 1 / size], ['left', 0.5 - x / size], ['top', 0.5 - y / size]].map(([side, share]) => `${side}:${(Number(share) * 100).toFixed(1)}%`).join(';');
  return { cls: artClass(full), img: artImg(full).replace('<img ', `<img class="full" style="${cut}" data-backup="${card}" `) };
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
    e.target.removeAttribute('style');
    e.target.src = backup;
  }, true);
}

// Laid over a frozen minion, and around one with Divine Shield.
export const ICE = '<span class="ice" aria-hidden="true"><svg viewBox="0 0 100 118" preserveAspectRatio="none"><path d="M50 2 58 12 70 5 74 17 88 17 87 32 98 42 91 55 99 70 89 80 90 96 76 97 70 112 58 107 48 117 38 107 25 111 22 98 9 95 11 80 1 70 9 57 2 43 12 33 11 18 25 17 31 6 42 12z" fill="#9adcff" fill-opacity=".3" stroke="#eafaff" stroke-width="2"/><path d="M50 2 44 30 58 12M98 42 72 48 91 55M48 117 54 88 38 107M2 43 28 52 9 57M88 17 68 32M22 98 34 80M90 96 70 78M25 17 34 34" stroke="#fff" stroke-opacity=".8" stroke-width="1.5" fill="none"/><path d="M50 2 44 30 34 34 25 17zM98 42 72 48 68 32 88 17zM48 117 54 88 70 78 90 96 76 97z" fill="#fff" fill-opacity=".2"/></svg></span>';
export const BUBBLE = '<span class="bubble" aria-hidden="true"></span>';
