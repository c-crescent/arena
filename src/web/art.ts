import { cardDef } from '../engine/data';
import type { CardClass } from '../engine/types';
import { esc } from './text';

// Art is hotlinked from hearthstone.wiki.gg (CC BY-NC-SA); every use needs a text fallback.
const loaded = new Set<string>();
const failed = new Set<string>();

// Our id for The Coin is Avatar of the Coin on the wiki; the Shadowform powers and the frog have made-up ids. Mistress of
// Pain was renamed, and her picture under that name is filed by the build it is from. Some cards reworked since have their
// launch picture under another name: the card's own, with or without a number, or a reprint's.
const ART_ID: Record<string, string> = { VAN_GAME_002: 'GAME_005', hexfrog: 'Hexfrog', SHADOWFORM_1: 'EX1_625t', SHADOWFORM_2: 'EX1_625t2', GVG_018: 'GVG_018_build31268',
  GVG_053: 'Shieldmaiden', GVG_056t: 'Burrowing_Mine', GVG_072: 'Shadowboxer', GVG_109: 'Mini-Mage',
  AT_011: 'Holy_Champion(22287)', AT_035t: 'Ambush!(22435)', AT_053: 'Ancestral_Knowledge(22319)', AT_061: 'Lock_and_Load(92966)', AT_064: 'Bash(22309)', AT_075: 'Warhorse_Trainer(22330)',
  LOE_039: 'Gorillabot_A-3(27237)',
  OG_044a: 'Druid_of_the_Claw(35256)', OG_044c: 'Tiger_Form(35366)', OG_273: 'Stand_Against_Darkness(31116)',
  AT_132_WARRIOR: 'HERO_01bp2', AT_132_SHAMAN: 'HERO_02bp2', AT_132_ROGUE: 'HERO_03bp2', AT_132_PALADIN: 'HERO_04bp2', AT_132_HUNTER: 'HERO_05bp2', AT_132_DRUID: 'HERO_06bp2', AT_132_WARLOCK: 'HERO_07bp2', AT_132_MAGE: 'HERO_08bp2', AT_132_PRIEST: 'HERO_09bp2' };

// Those named after the card are cut close to its edge, where the rest leave a margin: how much to shrink each to match.
const CLOSE: Record<string, number> = { GVG_053: 0.87, GVG_056t: 0.82, GVG_072: 0.85, GVG_109: 0.85, AT_011: 0.87, AT_035t: 0.87, AT_053: 0.87, AT_061: 0.87, AT_064: 0.87, AT_075: 0.87, LOE_039: 0.87, OG_044a: 0.87, OG_044c: 0.87, OG_273: 0.87 };
export const fit = (id: string): string => (CLOSE[id] ? ` style="scale:${CLOSE[id]}"` : '');

// Cards reworked since December 2014, whose current picture shows the new numbers or rules. For most the wiki still has
// the earlier upload, filed by when it was replaced.
const EARLIER: Record<string, string> = Object.fromEntries([...Object.entries({ '004': '20230913150939', '006': '20240313195903', '007': '20230913150944', '009': '20230913150948', '011': '20230913150952', '015': '20230913150956', '035': '20230913151006', '046': '20230913151014', '050': '20230913151018', '056': '20230913151022', '073': '20230913151026', '114': '20250319003746', '123': '20230913151030' }).map(([n, at]) => [`GVG_${n}`, at]), ...Object.entries({ '008': '20230913150548', '016': '20230913150552', '028': '20230913150557', '034': '20230913150601' }).map(([n, at]) => [`BRM_${n}`, at]), ...Object.entries({ '001': '20230913143937', '006': '20230913143943', '007': '20230913143947', '012': '20230913143952', '014': '20230913143957', '015': '20230913144001', '018': '20230913144006', '021': '20230913144010', '024': '20230913144014', '025': '20230913144019', '028': '20230913144023', '033': '20230913144027', '034': '20230913144031', '036': '20230913144035', '036t': '20230913144039', '041': '20230913144048', '043': '20260403223523', '046': '20230913144057', '047': '20241029234230', '048': '20230913144101', '049': '20230913144105', '050': '20230913144109', '051': '20230930061132', '062': '20230913144118', '063': '20230913144122', '063t': '20230913144126', '078': '20230913144130', '079': '20230913144134', '090': '20230913144138', '132': '20240313195841' }).map(([n, at]) => [`AT_${n}`, at]), ...Object.entries({ '006': '20230913151740', '012': '20230913151743', '017': '20230913151746', '023': '20230913151751', '105': '20230913151756' }).map(([n, at]) => [`LOE_${n}`, at]), ...Object.entries({ '044': '20250319003824', '087': '20230913152020', '090': '20230913152024', '116': '20230913152028', '121': '20230913152032', '131': '20230913152036', '162': '20230913152044', '188': '20230913152048', '202': '20230913152052', '209': '20230913152056', '234': '20230913152100', '280': '20230913152108', '282': '20230913152112', '283': '20230913152116', '284': '20230913152120', '293': '20230913152124', '295': '20230913152128', '301': '20230913152132', '302': '20230913152136', '310': '20230913152207', '311': '20230913161219', '313': '20230913161225', '319': '20230913161231', '321': '20230913161236', '330': '20230913153119', '334': '20230913153126', '340': '20240312194504' }).map(([n, at]) => [`OG_${n}`, at])]);
// For these it has no earlier one, so what has changed since is painted over the picture: the cost, the Attack, or the text,
// given here line by line.
export const PATCHES: Record<string, { cost?: true; attack?: true; health?: true; text?: string[] }> = {
  AT_008: { health: true },
  AT_019: { text: ['Deathrattle: Summon', 'a Dreadsteed.'] },
  AT_036t: { cost: true },
  AT_046: { text: ['Battlecry: Summon', 'ANY random Totem.'] },
  AT_047: { health: true },
  AT_075: { attack: true },
  LOE_003: { health: true },
  LOE_038: { cost: true },
  LOE_110t: { cost: true, text: ['When you draw this,', 'take 7 damage', 'and draw a card.'] },
  OG_044: { text: ['Your Choose One', 'cards have both', 'effects combined.'] },
  OG_044a: { attack: true, text: ['Charge, Taunt'] },
  OG_150: { text: ['Enrage: +2 Attack.'] },
  OG_202c: { cost: true },
  OG_218: { text: ['Taunt', 'Enrage: +3 Attack.'] },
  OG_249a: { cost: true },
  OG_314b: { cost: true },
  OG_315: { text: ['Battlecry: If you control', 'a Pirate, give your', 'weapon +1/+1.'] },
};

export const BACK_URL = 'https://hearthstone.wiki.gg/images/thumb/CardBack0.png/235px-CardBack0.png';

export function cardUrl(id: string): string {
  const art = ART_ID[id] ?? id;
  if (EARLIER[id]) return `https://hearthstone.wiki.gg/images/archive/${EARLIER[id]}%21${art}.png`;
  return `https://hearthstone.wiki.gg/images/thumb/${art}.png/235px-${art}.png`;
}

// Unframed art, filed on the wiki by card name. A few cards have none, so callers fall back to cardUrl.
// These share their name with another card, or their art has a page of its own.
const SLIME = 'Slime_(Whispers_of_the_Old_Gods)';
const FULL_ART: Record<string, string> = {
  OG_044a: 'Druid_of_the_Claw_(Combined)', OG_044b: 'Druid_of_the_Flame_(Combined)', OG_195c: 'Wisp_(Wisps_of_the_Old_Gods)', OG_318t: 'Gnoll_(Hogger,_Doom_of_Elwynn)',
  OG_156a: 'Ooze_(Bilefin_Tidehunter)', OG_216a: 'Spider_(Infested_Wolf)', OG_202c: SLIME, OG_249a: SLIME, OG_314b: SLIME,
};
export function fullArtUrl(id: string): string {
  const file = `${encodeURIComponent(FULL_ART[id] ?? cardDef(id).name.replace(/: /g, '-_').replace(/:/g, '').replace(/ /g, '_'))}_full.jpg`;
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
  if (id === 'BRM_027') new Image().src = heroFile(HERO_ART.RAGNAROS);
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
  RAGNAROS: { card: 'BRM_027h', file: 'Ragnaros_the_Firelord', x: 0.57, y: 0.53, size: 0.55 },
};
const IMAGES = 'https://hearthstone.wiki.gg/images/';
const heroFile = ({ file, px }: HeroArt) => `${IMAGES}${px ? `thumb/${file}_full.jpg/${px}px-` : ''}${file}_full.jpg`;

export function heroArt(cls: CardClass, heroPowerId?: string): { cls: string; img: string } {
  // Lord Jaraxxus or Ragnaros may have replaced the hero.
  const art = HERO_ART[heroPowerId === 'VAN_EX1_tk33' ? 'JARAXXUS' : heroPowerId === 'BRM_027p' ? 'RAGNAROS' : cls];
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

// Lean icicles around the edge of a frozen minion or hero, each with a lit and a shaded side. The picture stays clear.
// `bottom` says how square the lower half of the outline is, from 2 for an oval.
function ice(height: number, bottom: number): string {
  const n = 34;
  const at = (turn: number, r: number) => {
    const [x, y] = [Math.cos(turn * 2 * Math.PI), Math.sin(turn * 2 * Math.PI)];
    const flat = y > 0 ? bottom : 2;
    const edge = r * 50 / (Math.abs(x) ** flat + Math.abs(y) ** flat) ** (1 / flat);
    return `${(50 + x * edge).toFixed(1)} ${((50 + y * edge) * height / 100).toFixed(1)}`;
  };
  const icicles = Array.from({ length: n }, (_, i) => {
    const turn = (i + 0.2 * ((i * 7) % 3)) / n;
    const long = [0.21, 0.09, 0.15, 0.07, 0.18, 0.11][(i * 5 + (i >> 2)) % 6];
    const wide = (0.24 + long) / n;
    const [start, left, right, end] = [at(turn, 0.92 - long * 0.35), at(turn - wide, 0.98), at(turn + wide, 0.98), at(turn + 0.1 / n, 1 + long)];
    return `<path d="M${start}L${left}L${end}z" fill="#fff"/><path d="M${start}L${right}L${end}z" fill="#7fcdfa"/>`;
  }).join('');
  return `<span class="ice" aria-hidden="true"><svg viewBox="0 0 100 ${height}" preserveAspectRatio="none">${icicles}</svg></span>`;
}
export const ICE = ice(118, 2);
export const HERO_ICE = ice(100, 7);
export const BUBBLE = '<span class="bubble" aria-hidden="true"></span>';
// Streaks of wind that run round a minion with Windfury. The delay keeps them where they were when the board is redrawn.
const gust = (rx: number, ry: number, from: number) => `<ellipse cx="50" cy="59" rx="${rx}" ry="${ry}" pathLength="100" style="--from:${from}"/>`;
export const wind = () => `<span class="wind" aria-hidden="true" style="--at:-${Math.round(performance.now()) % 1400}ms"><svg viewBox="0 0 100 118">${gust(52, 57, 0)}${gust(46, 62, 37)}${gust(56, 49, 71)}</svg></span>`;
export const SKULL = '<span class="skull" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="#e9e4d4" d="M12 2C6.5 2 3 5.6 3 10.2c0 2.8 1.3 4.700 3.200 5.900V19c0 .8.6 1.400 1.400 1.400h1.200V18h1.600v2.400h3.200V18h1.600v2.400h1.200c.8 0 1.400-.6 1.400-1.400v-2.900c1.900-1.2 3.200-3.1 3.200-5.900C21 5.6 17.500 2 12 2z"/><circle cx="8.3" cy="11" r="2.4" fill="#1c1712"/><circle cx="15.7" cy="11" r="2.4" fill="#1c1712"/><path fill="#1c1712" d="m12 13 1.5 3h-3z"/></svg></span>';
export const BOLT = '<span class="bolt" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="#ffd84a" stroke="#fff6c8" stroke-width=".8" stroke-linejoin="round" d="M14.500 1.500 4.500 13.500h6L8.500 22.500 19.500 9.500h-6.500z"/></svg></span>';
// Spell Damage: violet light round the minion, with sparks that keep rising. The delay works as in `wind`.
const SPARKS = [[8, 74, 0], [90, 66, 700], [22, 100, 1300], [78, 98, 300], [50, 112, 1000], [2, 48, 1700], [97, 42, 1500]];
export const spellLight = (n: number) => `<span class="spell-light" aria-hidden="true" style="--at:-${Math.round(performance.now()) % 21000}ms"><svg viewBox="0 0 100 118">${SPARKS.slice(0, 4 + Math.min(3, n)).map(([x, y, late]) => `<path transform="translate(${x} ${y})" style="--late:-${late}ms" d="M0-8Q1.500-1.500 8 0 1.500 1.500 0 8-1.500 1.500-8 0-1.500-1.500 0-8z"/>`).join('')}</svg></span>`;
