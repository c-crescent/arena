// Drafting: the title's cards, the choice of a hero, the picks and the finished deck. Drawn on the same layer as the cards.
import { cardDef } from '../engine/data';
import { COLORS, GOLD, glow, pillar, puff, quiet, type Colors, type Find } from './effects';
import { actor, fly, inOut, mix, part, ripple, run, spawn, spotOf, sustain, tempo, type Place, type Spot } from './motion';

const LIGHT: Partial<Record<string, Colors>> = {
  RARE: ['#e8f2ff', '#5aa0ff', '#1c4fc0'], EPIC: ['#f8e8ff', '#bb6bff', '#6a1fc0'], LEGENDARY: ['#fff6d0', '#ffb52e', '#ff7a1c'],
};
const lightOf = (id: string) => LIGHT[cardDef(id).rarity ?? 'FREE'];
export interface Shown { html: string; at: Spot; ratio: number; }

// Headings and buttons of the old screen fade away. They are copied without their tags, so they never count as part of the page.
export function wordsOf(el: HTMLElement): { text: string; style: Partial<CSSStyleDeclaration> } {
  const [b, { font, color, background, borderRadius }] = [el.getBoundingClientRect(), getComputedStyle(el)];
  return { text: el.textContent!, style: { font, color, background, borderRadius, width: `${b.width}px`, height: `${b.height}px`, transform: `translate(${b.left}px, ${b.top}px)` } };
}
export async function fadeOut({ text, style }: ReturnType<typeof wordsOf>): Promise<void> {
  const copy = spawn('', 'faded');
  copy.textContent = text;
  Object.assign(copy.style, style);
  await run(160, (t) => { copy.style.opacity = String(1 - t); });
  copy.remove();
}

// The three cards of the title close into one, which rises and vanishes in light.
export async function closeFan(cards: Shown[]): Promise<void> {
  const middle = cards[1].at;
  const all = [cards[0], cards[2], cards[1]].map((c) => ({ ...c, card: actor(c.html, c.at.w, c.ratio) }));
  await run(340, (raw) => {
    const [shut, up] = [part(raw, 0, 0.5), part(raw, 0.45, 1)];
    for (const { at, card } of all) card.put({ x: mix(at.x, middle.x, shut), y: mix(at.y, middle.y, shut) - middle.w * 0.4 * up, w: middle.w * mix(1, 0.4, up), turn: (at.turn ?? 0) * (1 - shut) }, 1 - up);
  });
  for (const { card } of all) card.el.remove();
  const at = { ...middle, y: middle.y - middle.w * 0.4 };
  void glow(at, middle.w * 1.9, GOLD, 420);
  puff(at, 34, GOLD, { speed: 340 });
}

export function riseIn(els: HTMLElement[]): void {
  if (quiet()) return;
  const pace = Math.min(1, tempo.pace);
  const rising = els.map((el, i) => el.animate([{ opacity: 0, transform: 'translateY(60px) scale(.86)' }, { opacity: 1, transform: 'translateY(-6px) scale(1.02)', offset: 0.75 }, { opacity: 1, transform: 'none' }], { duration: 340 * pace, delay: i * 85 * pace, easing: 'ease-out', fill: 'backwards' }).finished);
  // Options start lower than where they land, so the screen clips them meanwhile, or a short phone screen would grow a scrollbar.
  const screen = els[0]?.closest('.screen');
  screen?.classList.add('rising');
  void Promise.allSettled(rising).then(() => screen?.classList.remove('rising'));
}

// Heroes and cards that were not chosen lose their colour and sink away.
export async function sink({ html, at, ratio }: Shown, lean: number, ms: number): Promise<void> {
  const it = actor(html, at.w, ratio);
  await run(ms, (t) => {
    it.put({ x: at.x, y: at.y + 60 * t * t, w: at.w * mix(1, 0.86, t), turn: lean * t }, 1 - t);
    it.el.style.filter = `grayscale(${t}) brightness(${mix(1, 0.5, t)})`;
  });
  it.el.remove();
}

const SWELL = 1.14;
export async function swellHero(portrait: string, at: Spot): Promise<void> {
  const hero = actor(portrait, at.w * 1.2, 1);
  void glow(at, at.w * 1.9, GOLD, 460);
  void ripple(at, at.w * 2.3, 420);
  puff(at, 44, GOLD, { speed: 330 });
  await run(260, (t) => hero.put({ ...at, w: at.w * mix(mix(1, 1.2, part(t, 0, 0.55)), SWELL, part(t, 0.55, 1)) }));
  hero.el.remove();
}

// The portrait travels from the hero choice to its place beside the mana curve.
export async function sendHero(portrait: string, from: Spot, to: Place, ms: number, swollen = false): Promise<void> {
  const goal = to();
  if (!goal) return;
  const hero = actor(portrait, Math.max(from.w * SWELL, goal.w), 1);
  const w = from.w * (swollen ? SWELL : 1);
  const lift = innerHeight * 0.05;
  await run(ms, (raw) => {
    const end = to();
    if (!end || !hero.el.isConnected) return false;
    const t = inOut(raw);
    hero.put({ x: mix(from.x, end.x, t), y: mix(from.y, end.y, t) - lift * Math.sin(Math.PI * t), w: mix(w, end.w, t) });
  });
  hero.el.remove();
}

// The chosen card flies into its line of the deck list.
export async function takeCard(face: string, id: string, from: Spot, to: Place): Promise<void> {
  void glow(from, from.w * 1.35, lightOf(id) ?? GOLD, 300);
  puff(from, 14, lightOf(id) ?? GOLD, { speed: 240 });
  await fly(face, null, from, to, 330, { lift: innerHeight * 0.06 });
}

export function lightRow(find: Find, id: string, at: Spot | null): void {
  const colors = lightOf(id) ?? GOLD;
  sustain(find, [{ boxShadow: `0 0 16px 3px ${colors[1]}`, filter: 'brightness(2)' }, { boxShadow: '0 0 0 0 #0000', filter: 'none' }], 420);
  if (at) puff({ ...at, w: 95 }, 9, colors, { speed: 120, r: 3 });
}
export const tick = (find: Find) => sustain(find, [{ scale: 1.35, color: '#fff' }, { scale: 1 }], 240);

// New cards simply appear. Better ones bring the light of their rarity.
export function appear(id: string, el: HTMLElement): void {
  if (tempo.calm) { el.animate([{ opacity: 0 }, { opacity: 1 }], 180); return; }
  el.animate([{ opacity: 0, scale: '.95' }, { opacity: 1, scale: '1' }], { duration: 130 * Math.min(1, tempo.pace), easing: 'ease-out' });
  const light = lightOf(id);
  const find = () => (el.isConnected ? el : document.querySelector<HTMLElement>(`.pick[data-arg="${el.dataset.arg}"][data-id="${id}"]`))?.querySelector<HTMLElement>('.face');
  const at = spotOf(find());
  if (!light || !at) return;
  const great = light === LIGHT.LEGENDARY;
  sustain(find, [{ filter: `drop-shadow(0 0 ${great ? 24 : 14}px ${light[1]}) brightness(${great ? 1.7 : 1.35})` }, { filter: `drop-shadow(0 0 ${great ? 20 : 10}px ${light[1]}) brightness(1.1)`, offset: 0.5 }, { filter: 'none' }], great ? 1100 : 620);
  void glow(at, at.w * (great ? 2 : 1.35), light, great ? 600 : 380);
  puff(at, great ? 60 : light === LIGHT.EPIC ? 26 : 14, light, great ? { speed: 420, r: 5, pull: 160 } : { speed: 230 });
  if (great) { void ripple(at, at.w * 2.6, 480); void pillar(at); }
}

// Light runs over the finished deck.
export async function shine(deck: HTMLElement): Promise<void> {
  const b = deck.getBoundingClientRect();
  const el = spawn('<div></div>', 'sheen');
  el.style.cssText = `width:${b.width}px;height:${b.height}px;transform:translate(${b.left}px, ${b.top}px)`;
  const light = el.firstElementChild as HTMLElement;
  await run(520, (t) => { light.style.transform = `translateX(${mix(-100, 100, inOut(t))}%)`; });
  el.remove();
}

export function presentHero(portrait: HTMLElement, rest: HTMLElement[]): void {
  if (quiet()) return;
  const at = spotOf(portrait)!;
  void glow(at, at.w * 1.7, GOLD, 480);
  puff(at, 40, COLORS.holy, { speed: 300 });
  portrait.animate([{ scale: 1.1 }, { scale: 0.97 }, { scale: 1 }], 220);
  rest.forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: i * 60 * Math.min(1, tempo.pace), fill: 'backwards', easing: 'ease-out' }));
}
