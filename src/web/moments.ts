// The match's own moments: its start and end, turns, mana, hero powers and weapon buffs. Drawn on the same layer as the cards.
import { COLORS, GOLD, glow, pick, pillar, pop, puff, quiet, type Colors, type Find } from './effects';
import { actor, CARD, inOut, layer, mix, quake, random, ripple, run, scatter, shatter, slowing, spawn, spotOf, sustain, tempo, twoSided, type Place, type Spot } from './motion';

import { moment, sound } from './sound';

export const BLOOD: Colors = ['#ffd0c8', '#e2452f', '#6d0f14'];
export const EARTH: Colors = ['#e8dcc0', '#b59a6e', '#6d5a43'];
const { fire: FIRE, holy: HOLY, lightning: STORM, slash: METAL, nature: LEAVES, fel: FEL } = COLORS;
const span = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const nothing = () => undefined;
const small = (el: Element | null | undefined): Spot | null => { const at = spotOf(el); return at && { ...at, w: 95 }; };
const pictured = (svg: string, w: number, h: number, box = '0 0 100 110') => {
  const el = spawn(`<svg viewBox="${box}" width="100%" height="100%" fill="none">${svg}</svg>`);
  el.style.cssText = `width:${w}px;height:${h}px`;
  return el;
};

// ---- the start

export interface Fighter { html: string; name: string; home: Place; }
// Both heroes slide in, clash in the middle and take their places at the table.
export async function clash(foe: Fighter, me: Fighter): Promise<void> {
  const [W, H] = [innerWidth, innerHeight];
  const w = Math.min(H * 0.27, W * 0.42);
  const veil = spawn('', 'veil');
  const [a, b] = [foe, me].map((f) => actor(f.html, w, 1));
  const [there, here] = [{ x: W / 2 + w * 0.12, y: H * 0.235, w }, { x: W / 2 - w * 0.12, y: H * 0.705, w }];
  const sign = () => { const el = spawn(`<span>${foe.name}</span><b>VS</b><span>${me.name}</span>`, 'versus'); el.style.transform = `translate(${W / 2 - 170}px, ${H * 0.47 - 30}px)`; return el; };
  const clear = () => { for (const el of [veil, a.el, b.el]) el.remove(); };
  if (tempo.calm) {
    sound('clash');
    const words = sign();
    await run(1000, (t) => { const o = Math.min(1, t * 6, (1 - t) * 6); veil.style.opacity = words.style.opacity = String(o); a.put(there, o); b.put(here, o); });
    words.remove();
    clear();
    return;
  }
  const middle = { x: W / 2, y: H * 0.47, w: 95 };
  await run(330, (t) => {
    const z = t ** 3;
    a.put({ x: mix(W + w, there.x, z), y: mix(there.y, H * 0.32, z), w });
    b.put({ x: mix(-w, here.x, z), y: mix(here.y, H * 0.62, z), w });
  });
  if (!veil.isConnected) return;
  sound('clash');
  void glow(middle, w * 2.2, GOLD, 420);
  puff(middle, 70, FIRE, { speed: 560, r: 5, pull: 160, life: 0.8 });
  if (!quiet()) void ripple(middle, w * 2.6, 460);
  await run(170, (t) => { const z = slowing(t); a.put({ ...there, y: mix(H * 0.32, there.y, z) }); b.put({ ...here, y: mix(H * 0.62, here.y, z) }); });
  if (!veil.isConnected) return;
  const words = sign();
  await run(620, (t) => { const s = Math.min(1, t * 5); words.style.opacity = String(s); words.style.scale = String(mix(1.8, 1, slowing(s))); });
  words.remove();
  if (!veil.isConnected) return;
  await run(380, (t) => {
    veil.style.opacity = String(1 - t);
    for (const [who, from, home] of [[a, there, foe.home()], [b, here, me.home()]] as const) if (home) who.put({ x: mix(from.x, home.x, inOut(t)), y: mix(from.y, home.y, inOut(t)), w: mix(w, home.w, inOut(t)) });
  });
  for (const f of [foe, me]) { const at = f.home(); if (at) puff(at, 14, EARTH, { speed: 120, r: 6, grows: true }); }
  clear();
}

// The Coin drops in from above, spinning.
export async function spinIn(face: string, to: Place, ratio: number): Promise<void> {
  const end = to();
  if (!end || tempo.calm) return;
  const coin = actor(`<div class="turner">${face}</div>`, end.w, ratio);
  const turner = coin.el.firstElementChild as HTMLElement;
  turner.classList.add('both');
  await run(460, (t) => {
    const at = to();
    if (!at || !coin.el.isConnected) return false;
    coin.put({ ...at, y: mix(-at.w, at.y, 1 - (1 - t) ** 2), w: at.w * mix(0.7, 1, t) });
    turner.style.transform = `perspective(700px) rotateY(${1080 * (1 - slowing(t))}deg)`;
  });
  coin.el.remove();
  void glow(end, end.w * 2.2, GOLD, 380);
  puff(end, 30, GOLD, { speed: 240, r: 3.6, pull: 180 });
}

// ---- turns

// A ribbon opens across the board and closes again. Clicks go straight through it.
export async function banner(text: string, at: Spot): Promise<void> {
  const el = document.createElement('div');
  el.className = 'banner';
  el.style.top = `${at.y}px`;
  el.innerHTML = `<div><b>${text}</b><u></u></div>`;
  layer.append(el);
  const ribbon = el.firstElementChild as HTMLElement;
  const light = ribbon.lastElementChild as HTMLElement;
  if (!tempo.calm) {
    void glow(at, at.w * 4.5, GOLD, 520, 1.2);
    scatter(36, () => { const s = Math.random() < 0.5 ? -1 : 1; return { x: at.x + s * random(20, 120), y: at.y + random(-14, 14), vx: s * random(80, 420), vy: random(-70, 70), r: random(1.5, 4), life: random(0.3, 0.7), color: pick(GOLD) }; });
  }
  await run(1000, (t) => {
    const out = span(t, 0.78, 1);
    if (tempo.calm) { ribbon.style.opacity = String(Math.min(1, t * 6, (1 - t) * 6)); return; }
    ribbon.style.transform = `scale(${t < 0.2 ? 1.06 * slowing(t / 0.2) : mix(1.06, 1, span(t, 0.2, 0.28))}, ${1 - out})`;
    ribbon.style.opacity = String(Math.min(1, 0.4 + t * 3) - out);
    light.style.transform = `translateX(${mix(-120, 220, span(t, 0.14, 0.76))}%)`;
  });
  el.remove();
}

export function lightUp(find: Find): void {
  const at = spotOf(find());
  if (!at) return;
  void glow(at, at.w * 2.6, GOLD, 520, 1.1);
  sustain(find, [{ filter: 'none', scale: 1 }, { filter: 'brightness(1.5)', scale: 1.07, offset: 0.4 }, { filter: 'none', scale: 1 }], 460);
}

// The old side turns away and the new one turns up. `old` is a copy of the element from before the redraw.
export function flip(old: string, at: Spot, height: number, find: Find, axis: 'X' | 'Y'): void {
  if (quiet()) return;
  const [ms, half] = [320, 0.35];
  const away = spawn(old);
  away.style.cssText = `width:${at.w}px;height:${height}px`;
  void run(ms * half * Math.min(1, 1 / tempo.pace), (t) => { away.style.transform = `translate(${at.x - at.w / 2}px, ${at.y - height / 2}px) perspective(400px) rotate${axis}(${90 * t * t}deg)`; }).then(() => away.remove());
  const side = (deg: number) => `perspective(400px) rotate${axis}(${deg}deg)`;
  sustain(find, [{ transform: side(-90), opacity: 0 }, { transform: side(-90), opacity: 0, offset: half }, { transform: side(-90), opacity: 1, filter: 'brightness(1.8)', offset: half + 0.001 }, { transform: side(12), opacity: 1, offset: 0.8 }, { transform: side(0), opacity: 1, filter: 'none' }], ms, 'linear');
}
export function powerBack(at: Spot): void {
  puff({ ...at, w: 95 }, 12, GOLD, { speed: 120, r: 3 });
  if (!quiet()) void ripple(at, at.w * 1.8, 340);
}

// ---- mana

export type Gem = (i: number) => HTMLElement | null | undefined;
// Crystals from..to light one after another. The last one is the crystal gained, so it lands harder.
export function refill(gem: Gem, from: number, to: number, count: Find): void {
  for (let i = from; i < to; i++) {
    const last = i === to - 1;
    const [wait, ms] = [28 * (i - from), last ? 300 : 180];
    const offset = Math.min(0.98, wait / (wait + ms));
    const dark = { filter: 'grayscale(1) brightness(.4)', scale: 1 };
    sustain(() => gem(i), [dark, { ...dark, offset }, { filter: 'brightness(2.5)', scale: last ? 3 : 2, offset: offset + 0.01 }, { filter: 'none', scale: 1 }], wait + ms, 'linear');
  }
  void run(28 * Math.max(0, to - from - 1), nothing).then(() => { const at = to > from ? small(gem(to - 1)) : null; if (at) puff(at, 12, STORM, { speed: 110, r: 2.6 }); });
  pop(count);
}
export function spend(gem: Gem, from: number, to: number, count: Find): void {
  for (let i = to; i < from; i++) { const at = small(gem(i)); if (at) puff(at, 6, STORM, { speed: 90, r: 2.6, pull: 200 }); }
  sustain(count, [{ scale: 1.35 }, { scale: 1 }], 220);
}
// Overload drops a lock on the crystals that are missing this turn.
export function lock(gem: Gem, from: number, to: number): void {
  for (let i = from; i < to; i++) {
    sustain(() => gem(i), [{ scale: 3.4, opacity: 0 }, { scale: 0.85, opacity: 1, offset: 0.6 }, { scale: 1 }], 240 + 80 * (i - from));
    const at = small(gem(i));
    if (at) puff(at, 9, BLOOD, { speed: 90, r: 2.6 });
  }
}
// Playing an Overload card flashes the mana count red. The locks come next turn.
export const owe = (count: Find) => sustain(count, [{ scale: 1.6, color: '#ff6a4d' }, { scale: 1, color: '#ff6a4d', offset: 0.5 }, { scale: 1 }], 700);

// ---- Battlecry

// The minion rears up and shouts: rays burst from behind its rim, and a ring carries the cry outward.
export async function battlecry(find: Find): Promise<void> {
  const at = spotOf(find());
  if (!at || quiet()) return;
  sustain(find, [{ scale: '1' }, { scale: '.94', offset: 0.12 }, { scale: '1.17', offset: 0.38 }, { scale: '1.12', offset: 0.6 }, { scale: '1' }], 460);
  const size = at.w * 2.5;
  const rays = spawn('', 'cry');
  rays.style.cssText = `width:${size}px;height:${size}px`;
  void ripple(at, at.w * 2.7, 560);
  puff(at, 22, COLORS.holy, { speed: 260 });
  const done = run(480, (t) => {
    rays.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px) rotate(${14 * t}deg) scale(${mix(0.5, 1.1, 1 - (1 - t) ** 3)})`;
    rays.style.opacity = String(Math.min(1, t * 8) * (1 - span(t, 0.45, 1)));
  }).then(() => rays.remove());
  await Promise.race([done, run(300, nothing)]);
}

// ---- Joust

export interface Jouster { face: string; back: string; deck: Place; }
// Both decks show their card at once, one above the other on the right. Only a Joust that works lights up its card;
// then both turn over and go back.
export async function joust(foe: Jouster | null, me: Jouster | null, winner: 'foe' | 'me' | null, won: () => void): Promise<void> {
  const w = Math.min(210, innerHeight * 0.4 / CARD);
  const cards = [foe, me].flatMap((side, i) => {
    const deck = side?.deck();
    if (!side || !deck) return [];
    const at: Spot = { x: deck.x - deck.w / 2 - 14 - w / 2, y: innerHeight * (i ? 0.75 : 0.25), w };
    const card = actor(twoSided(side.face, side.back), w, CARD);
    card.el.classList.add('jouster');
    return [{ ...card, at, deck: side.deck, turner: card.el.firstElementChild as HTMLElement, wins: winner === (i ? 'me' : 'foe') }];
  });
  // 0 is in the deck, face down, and 1 is on show.
  const show = (t: number) => cards.forEach(({ put, at, deck, turner }) => {
    const home = deck() ?? at;
    put({ x: mix(home.x, at.x, t), y: mix(home.y, at.y, t), w: mix(home.w, at.w, t) });
    turner.style.transform = `perspective(900px) rotateY(${180 * (1 - span(t, 0.15, 0.85))}deg)`;
  });
  show(tempo.calm ? 1 : 0);
  await run(400, (t) => show(tempo.calm ? 1 : inOut(t)));
  await run(700, nothing);
  const best = cards.find((c) => c.wins);
  if (best) {
    won();
    best.el.classList.add('winner');
    if (!tempo.calm) {
      best.el.style.zIndex = '1';
      void glow(best.at, w * 2.1, GOLD, 620);
      void ripple(best.at, w * 2.4, 520);
      puff(best.at, 36, COLORS.holy, { speed: 330 });
    }
    await run(620, (t) => { if (!tempo.calm) best.put({ ...best.at, w: w * (1 + 0.16 * Math.sin(Math.PI * t)), turn: 3 * Math.sin(4 * Math.PI * t) * (1 - t) }); });
    best.el.classList.remove('winner');
  }
  if (!tempo.calm) await run(360, (t) => show(1 - inOut(t)));
  cards.forEach(({ el }) => el.remove());
}

// ---- hero powers

const PLATES = ['M50 4 12 16v38q0 34 38 52z', 'M50 4 88 16v38q0 34-38 52z'];
const is = (id: string, power: string) => id.startsWith(`VAN_HERO_${power}bp`);
const POWER_COLORS: [string, Colors][] = [['01', METAL], ['02', STORM], ['03', METAL], ['04', HOLY], ['05', METAL], ['06', LEAVES], ['07', BLOOD], ['08', FIRE], ['09', GOLD]];

// The power swells and fires. Resolves when what it does should show.
export async function usePower(id: string, find: Find, hero: Spot | null, deck: Spot | null): Promise<void> {
  const at = spotOf(find());
  if (!at || quiet()) return;
  void glow(at, at.w * 2, POWER_COLORS.find(([n]) => is(id, n))?.[1] ?? (id.startsWith('SHADOWFORM') ? COLORS.shadow : FEL), 280);
  sustain(find, [{ scale: 1 }, { scale: 1.28 }, { scale: 1 }], 200);
  await run(130, nothing);
  if (!hero || quiet()) return;
  if (is(id, '01')) return closePlates(hero);
  if (is(id, '06')) return claws(hero);
  if (is(id, '07') && deck) scatter(26, () => {
    const life = random(0.22, 0.4);
    return { x: hero.x + random(-0.3, 0.3) * hero.w, y: hero.y + random(-0.3, 0.3) * hero.w, vx: (deck.x - hero.x) / life, vy: (deck.y - hero.y) / life + random(-60, 60), r: random(3, 6), life, color: pick(BLOOD) };
  });
}

export async function closePlates(at: Spot): Promise<void> {
  const [w, h] = [at.w * 1.5, at.w * 1.65];
  const plates = PLATES.map((d, i) => pictured(`<path d="${d}" fill="${i ? '#8d99a3' : '#aab3bb'}" stroke="#e6ebef" stroke-width="3"/>`, w, h));
  const put = (gap: number, opacity: number, size = 1) => plates.forEach((el, i) => { el.style.transform = `translate(${at.x - w / 2 + (i ? gap : -gap)}px, ${at.y - h / 2}px) scale(${size})`; el.style.opacity = String(opacity); });
  await run(165, (t) => put(at.w * (1 - t * t), t));
  puff(at, 26, METAL, { speed: 260, r: 3, pull: 200 });
  quake(4.6, 252);
  void run(340, (t) => put(0, 1 - span(t, 0.35, 1), mix(1, 1.12, t))).then(() => plates.forEach((el) => el.remove()));
}

async function claws(at: Spot): Promise<void> {
  const size = at.w * 1.5;
  const el = pictured([0, 1, 2].map((i) => `<path pathLength="1" d="M${26 + i * 24} 6q10 44-${14 - i * 3} 88" stroke="#fff3b0" stroke-width="8" stroke-linecap="round" stroke-dasharray="0 1"/>`).join(''), size, size, '0 0 100 100');
  el.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px)`;
  el.style.filter = 'drop-shadow(0 0 6px #8ddf4a)';
  await run(200, (t) => el.querySelectorAll('path').forEach((p, i) => p.setAttribute('stroke-dasharray', `${span(t, i * 0.22, i * 0.22 + 0.55)} 1`)));
  puff(at, 24, LEAVES, { speed: 220, r: 4 });
  void run(280, (t) => { el.style.opacity = String(1 - t); }).then(() => el.remove());
}

// A recruit is called down in light.
export const callDown = (at: Spot) => (quiet() ? Promise.resolve() : pillar(at));
export function arriveInLight(find: Find): void {
  const at = spotOf(find());
  if (at) void glow(at, at.w * 2, HOLY, 320);
  sustain(find, [{ scale: 1.35, filter: 'brightness(3)' }, { scale: 1, filter: 'none' }], 220);
}
// A totem grows out of the ground.
export function rootUp(find: Find): void {
  const at = spotOf(find());
  if (!at || quiet()) return;
  const open = 'inset(-10% -10% -12% -10%)';
  sustain(find, [{ transform: 'translateY(70%)', clipPath: 'inset(-10% -10% 75% -10%)' }, { transform: 'translateY(-8%)', clipPath: open, offset: 0.8 }, { transform: 'none', clipPath: open }], 330);
  quake(4.4, 247);
  void run(330, (t) => { if (t < 1) scatter(2, () => ({ x: at.x + random(-0.5, 0.5) * at.w, y: at.y + at.w * 0.55, vx: random(-90, 90), vy: -random(30, 170), pull: 420, r: random(2, 6), life: random(0.3, 0.6), color: pick(EARTH) })); })
    .then(() => { puff(at, 16, STORM, { speed: 150, r: 3 }); if (!quiet()) void ripple(at, at.w * 1.8, 320); });
}
export function spinDagger(find: Find, from: Spot | null): void {
  const at = spotOf(find());
  if (!at || quiet()) return;
  sustain(find, [{ scale: 2.2, opacity: 0, rotate: '-540deg', translate: `${(from?.x ?? at.x) - at.x}px 0` }, { scale: 1.15, opacity: 1, rotate: '0deg', translate: '0 0', offset: 0.75 }, { scale: 1, opacity: 1, rotate: '0deg', translate: '0 0' }], 300);
  void run(230, nothing).then(() => { puff(at, 14, METAL, { speed: 170, r: 2.6 }); if (!quiet()) void ripple(at, at.w * 1.7, 280); });
}

// ---- weapon buffs

// Poison pours over the blade, coats it and drips off. Resolves when the new attack should show.
export async function coat(find: Find, from: Spot | null): Promise<void> {
  const at = spotOf(find());
  if (!at || quiet()) return;
  const start = from ?? { ...at, y: at.y - at.w * 1.5 };
  scatter(30, () => { const life = random(0.16, 0.26); return { x: start.x + random(-12, 12), y: start.y + random(-12, 12), vx: (at.x - start.x) / life + random(-40, 40), vy: (at.y - start.y) / life + random(-40, 40), r: random(3, 7), life: life + 0.03, color: pick(FEL) }; });
  await run(210, nothing);
  if (quiet()) return;
  void glow(at, at.w * 2.2, FEL, 420);
  const film = spawn('', 'coat');
  film.style.cssText = `width:${at.w}px;height:${at.w}px;transform:translate(${at.x - at.w / 2}px, ${at.y - at.w / 2}px)`;
  let drips = 0;
  void run(900, (t) => {
    film.style.clipPath = `inset(0 0 ${100 * (1 - span(t, 0, 0.3))}% 0)`;
    film.style.opacity = String(1 - span(t, 0.6, 1));
    if (t * 9 < drips) return;
    drips++;
    scatter(2, () => ({ x: at.x + random(-0.3, 0.3) * at.w, y: at.y + at.w * 0.45, vx: random(-6, 6), vy: random(10, 40), pull: 420, r: random(2.5, 4.5), life: random(0.35, 0.6), color: pick(FEL) }));
  }).then(() => film.remove());
  await run(140, nothing);
}

// Two hammer blows, with sparks. Resolves on the second.
export async function hammer(find: Find): Promise<void> {
  const at = spotOf(find());
  if (!at || quiet()) return;
  const size = at.w * 1.05;
  const el = pictured('<path d="M30 58V24" stroke="#8a5a2c" stroke-width="7"/><path d="M12 6h36v18H12z" fill="#d5dbe0"/><path d="M12 17h36v7H12z" fill="#8d99a3"/>', size, size, '0 0 60 60');
  el.style.transformOrigin = '50% 100%';
  const swing = (ms: number, a: number, b: number, from = 1, to = 1, power = 1) => run(ms, (t) => { el.style.transform = `translate(${at.x - size * 0.05}px, ${at.y - size * 1.05}px) rotate(${mix(a, b, t ** power)}deg)`; el.style.opacity = String(mix(from, to, t)); });
  const hit = () => {
    scatter(26, () => { const a = random(-2.9, -0.25); const v = random(90, 380); return { x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, pull: 620, r: random(1.5, 3.6), life: random(0.3, 0.6), color: pick(FIRE) }; });
    void glow(at, at.w * 1.7, FIRE, 200);
    sustain(find, [{ scale: '1.18 .8', filter: 'brightness(2.4)' }, { scale: '.96 1.06', offset: 0.5 }, { scale: '1', filter: 'none' }], 170);
    quake(4.6, 252);
  };
  await swing(70, 50, 62, 0);
  await swing(75, 62, -58, 1, 1, 2);
  hit();
  await swing(95, -58, 20);
  await swing(75, 20, -58, 1, 1, 2);
  hit();
  void swing(160, -58, -20, 1, 0).then(() => el.remove());
}

// ---- the end

const CRACKS = 'M48 50 38 34 44 20 34 2M48 50l22-14 6-16 18-8M48 50l26 12 8 20 16 6M48 50 42 72l8 14-6 22M48 50 24 56 14 72 2 74M48 50 26 38 4 36';
// A hero falls: light breaks through the cracks, then the portrait bursts. `hide` takes the real one away.
export async function fall(hero: HTMLElement, portrait: string, at: Spot, mine: boolean, hide: () => void): Promise<void> {
  if (quiet()) { sound('shatter'); hide(); return; }
  const colors = mine ? BLOOD : GOLD;
  const cracks = pictured(`<path pathLength="1" d="${CRACKS}" stroke="${colors[0]}" stroke-width="2.6" stroke-dasharray="0 1"/>`, at.w, at.w * 1.1);
  cracks.style.transform = `translate(${at.x - at.w / 2}px, ${at.y - at.w * 0.55}px)`;
  cracks.style.filter = `drop-shadow(0 0 5px ${colors[1]})`;
  moment('portraitCracks');
  await run(430, (t) => {
    cracks.querySelector('path')!.setAttribute('stroke-dasharray', `${Math.min(1, t * 1.13)} 1`);
    hero.style.translate = `${Math.sin(t * 28) * t * 5}px 0`;
    hero.style.filter = `brightness(${1 + t * 1.3})`;
  });
  cracks.remove();
  hide();
  if (quiet()) return;
  sound('shatter');
  void shatter(portrait, at, 1, { f: 0.95, count: 15, angle: mine ? Math.PI / 2 : -Math.PI / 2, colors, gray: mine ? 1 : 0.6 });
  void glow(at, at.w * 4.5, colors, 520);
  puff(at, 64, colors, { speed: 520, r: 5.5, pull: 180, life: 0.9 });
  void ripple(at, at.w * 4.6, 520);
  quake(13, 420);
  await run(480, nothing);
}

// The result rises over the darkened table: portrait, title, then this match's mark joins the record.
export async function showResult(modal: HTMLElement, kind: 'won' | 'lost' | 'tie', home: Spot | null): Promise<void> {
  const sting = () => { if (kind !== 'tie') sound(kind === 'won' ? 'victory' : 'defeat'); };
  if (quiet()) { sting(); if (tempo.calm) modal.animate([{ opacity: 0 }, { opacity: 1 }], 250); return; }
  const pace = tempo.pace;
  const find = (selector: string) => modal.querySelector<HTMLElement>(selector);
  const show = (el: HTMLElement | null, frames: Keyframe[], duration: number, delay: number, easing = 'ease-out') => { el?.animate(frames, { duration: duration * pace, delay: delay * pace, easing, fill: 'backwards' }); };
  const won = kind === 'won';
  const [portrait, title, fresh] = [find('.portrait'), find('h1'), find('.fresh')];
  const [face, words] = [spotOf(portrait), spotOf(title)];
  layer.classList.add('front');
  show(modal, [{ backgroundColor: '#0b080500' }, {}], 260, 0);
  const landed = won ? 520 : kind === 'tie' ? 320 : 480;
  if (won && home && face) show(portrait, [{ transform: `translate(${home.x - face.x}px, ${home.y - face.y}px) scale(${home.w / face.w})` }, { transform: 'scale(1.14)', offset: 0.7 }, { transform: 'none' }], 740, 0, 'ease-in-out');
  else show(portrait, [{ opacity: 0, transform: 'translateY(-30px)' }, { opacity: 1, transform: 'none' }], landed, 0);
  show(find('.rays'), [{ opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1 }], 420, landed);
  show(title, won ? [{ opacity: 0, scale: 2.4 }, { opacity: 1, scale: 0.94, offset: 0.6 }, { opacity: 1, scale: 1 }] : [{ opacity: 0, transform: 'translateY(-60px)' }, { opacity: 1, transform: 'translateY(5px)', offset: 0.7 }, { opacity: 1, transform: 'none' }], won ? 300 : 360, landed, 'ease-in');
  // Hidden rather than clear, so that an early tap cannot press the button.
  const late = [...modal.querySelectorAll<HTMLElement>('p, .pips, .btn')];
  const rest = landed + (won ? 340 : 410);
  late.forEach((el, i) => show(el, [{ opacity: 0, visibility: 'hidden', transform: 'translateY(8px)' }, { opacity: 1, visibility: 'visible', transform: 'none' }], 200, rest + i * 45));
  const stamp = rest + 330;
  show(fresh, [{ scale: 4, opacity: 0 }, { scale: 0.8, opacity: 1, offset: 0.6 }, { scale: 1, opacity: 1 }], 260, stamp);
  const here = () => modal.isConnected;
  const stage = (ms: number, then: () => void) => run(ms, () => undefined).then(() => { if (here()) then(); });
  await stage(landed, () => { sting(); if (won && face) void glow(face, face.w * 3, GOLD, 480); });
  await stage(won ? 180 : 250, () => {
    if (!words || kind === 'tie') return;
    quake(won ? 8.2 : 6.4, 320);
    if (won) scatter(90, () => { const a = random(0, 6.28); const v = random(80, 460); return { x: words.x + random(-90, 90), y: words.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, pull: 420, r: random(2, 5.5), life: random(0.6, 1.3), color: pick(GOLD) }; });
    else scatter(26, () => ({ x: words.x + random(-100, 100), y: words.y + 18, vx: random(-90, 90), vy: -random(5, 50), pull: 60, r: random(3, 8), grows: true, life: random(0.4, 0.8), color: '#6d5f55' }));
  });
  await stage(stamp + 150 - landed - (won ? 180 : 250), () => { const at = small(fresh); if (at) puff(at, 18, won ? GOLD : BLOOD, { speed: 150, r: 3 }); });
  await stage(130, nothing);
}

// The end of a run: the laurel grows leaf by leaf, the wins are stamped into it, and fireworks go up, more of them for more wins.
export async function celebrate(box: HTMLElement, wins: number): Promise<void> {
  sound('laurel');
  if (quiet()) { box.animate([{ opacity: 0 }, { opacity: 1 }], 250); return; }
  const pace = tempo.pace;
  const show = (el: Element | null, frames: Keyframe[], duration: number, delay: number, easing = 'ease-out') => { el?.animate(frames, { duration: duration * pace, delay: delay * pace, easing, fill: 'backwards' }); };
  const find = (selector: string) => box.querySelector<HTMLElement>(selector);
  const at = spotOf(find('.laurel'))!;
  for (const branch of box.querySelectorAll('.laurel svg > g')) branch.querySelectorAll('path:not(.star)').forEach((leaf, i) => show(leaf, [{ scale: 0 }, { scale: 1.3, offset: 0.6 }, { scale: 1 }], 260, 80 + i * 24));
  show(find('.laurel p'), [{ opacity: 0, scale: 3 }, { opacity: 1, scale: 0.9, offset: 0.6 }, { opacity: 1, scale: 1 }], 300, 560, 'ease-in');
  show(find('.star'), [{ scale: 0, rotate: '-180deg' }, { scale: 1.5, rotate: '0deg', offset: 0.7 }, { scale: 1, rotate: '0deg' }], 420, 700);
  show(find('.rays'), [{ opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1 }], 500, 740);
  show(find('h1'), [{ opacity: 0, scale: 1.8 }, { opacity: 1, scale: 0.95, offset: 0.6 }, { opacity: 1, scale: 1 }], 320, 760, 'ease-in');
  // Hidden rather than clear, so that an early tap cannot press the button.
  [find('.score'), find('.btn')].forEach((el, i) => show(el, [{ opacity: 0, visibility: 'hidden', transform: 'translateY(8px)' }, { opacity: 1, visibility: 'visible', transform: 'none' }], 220, 1000 + i * 80));
  const wait = async (ms: number) => { await run(ms, nothing); return box.isConnected; };
  if (!await wait(740)) return;
  void glow(at, at.w * 2.4, GOLD, 520);
  void ripple(at, at.w * 2.2, 520);
  puff(at, 60, GOLD, { speed: 420, pull: 260, life: 1 });
  const room = box.getBoundingClientRect();
  const skies = [GOLD, FIRE, STORM, LEAVES, COLORS.arcane];
  for (let i = 0; i < 4 + wins; i++) {
    if (!await wait(random(130, 260))) return;
    // To the left and right in turn, clear of the words.
    const x = i % 2 ? random(0.76, 1) : random(0, 0.24);
    firework({ x: room.left + room.width * x, y: room.top + room.height * random(0.12, 0.7), w: at.w }, skies[i % skies.length]);
  }
}

function firework(at: Spot, colors: Colors): void {
  const size = Math.min(1, at.w / 180);
  sound('firework');
  void glow(at, 70 * size, colors, 260);
  scatter(54, (i) => {
    const a = (i / 54) * Math.PI * 2;
    const v = (i % 3 ? random(180, 215) : random(70, 110)) * size;
    return { x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, pull: 130, r: random(2, 4) * Math.max(0.7, size), life: random(0.7, 1.2), color: pick(colors) };
  });
}
