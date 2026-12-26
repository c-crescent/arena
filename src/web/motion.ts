// Card movements, drawn on a layer above the match because the match itself is redrawn at every step.

// Where something is: its centre and its width before any rotation.
export interface Spot { x: number; y: number; w: number; turn?: number; }
// Looked up on every frame, because a destination can shift while a card is on its way. Null ends the movement.
export type Place = () => Spot | null;

const CARD = 324 / 235;
const MINION = 1.18;
// Where a card's portrait sits: its share of the card's width, and how far above the middle in card heights.
const PORTRAIT = 0.66;
const RAISED = 0.21 * CARD;

const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
export const tempo = { pace: 1, rushing: false, get calm() { return calmQuery.matches; } };
const layer = document.getElementById('fx')!;
const running = new Set<() => void>();

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const soft = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10));
const part = (t: number, from: number, to: number) => soft((t - from) / (to - from));
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const slowing = (t: number) => 1 - (1 - t) ** 3;
const random = (a: number, b: number) => a + Math.random() * (b - a);

export function spotOf(el: Element | null | undefined): Spot | null {
  if (!(el instanceof HTMLElement) || !el.isConnected) return null;
  const b = el.getBoundingClientRect();
  const { a, b: skew } = new DOMMatrix(getComputedStyle(el).transform);
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: el.offsetWidth, turn: Math.atan2(skew, a) * 180 / Math.PI };
}

export function finishMotions(): void {
  for (const end of [...running]) end();
}

// Calls frame(0..1) until the time is up or the player skips. The timer covers tabs in the background, which get no frames.
function run(ms: number, frame: (t: number) => boolean | void): Promise<void> {
  return new Promise((resolve) => {
    const length = ms * tempo.pace;
    const start = performance.now();
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      running.delete(end);
      frame(1);
      resolve();
    };
    if (tempo.rushing) { end(); return; }
    running.add(end);
    setTimeout(end, length + 60);
    const next = () => {
      if (done) return;
      const t = (performance.now() - start) / length;
      if (t >= 1 || frame(t) === false) end();
      else requestAnimationFrame(next);
    };
    next();
  });
}

function spawn(html: string, cls = ''): HTMLElement {
  const el = document.createElement('div');
  el.className = `mover ${cls}`;
  el.innerHTML = html;
  layer.append(el);
  return el;
}

// Sizes a double once, at its largest, and then only scales it.
function actor(html: string, w: number, ratio: number): { el: HTMLElement; put(s: Spot, opacity?: number): void } {
  const el = spawn(html);
  el.style.cssText = `width:${w}px;height:${w * ratio}px;--w:${w}px;--m:${w}px`;
  return {
    el,
    put(s, opacity = 1) {
      el.style.transform = `translate(${s.x - w / 2}px, ${s.y - w * ratio / 2}px) scale(${s.w / w}) rotate(${s.turn ?? 0}deg)`;
      el.style.opacity = String(opacity);
    },
  };
}

const twoSided = (face: string, back: string) => `<div class="turner">${face}<div class="reverse">${back}</div></div>`;

// Carries a card along an arc. With a `back` it starts face down and turns over; `face` alone never turns.
export async function fly(face: string, back: string | null, from: Spot, to: Place, ms: number, { lift = 0, land = false } = {}): Promise<void> {
  const goal = to();
  if (!goal || tempo.calm) return;
  const card = actor(back === null ? face : twoSided(face, back), Math.max(from.w, goal.w), CARD);
  const turner = back === null ? null : card.el.firstElementChild as HTMLElement;
  await run(ms, (raw) => {
    const end = to();
    if (!end || !card.el.isConnected) return false;
    const t = (land ? slowing : inOut)(raw);
    const curve = (a: number, m: number, b: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * m + t * t * b;
    card.put({
      x: mix(from.x, end.x, t), y: lift ? curve(from.y, Math.min(from.y, end.y) - lift, end.y) : mix(from.y, end.y, t),
      w: mix(from.w, end.w, t), turn: mix(from.turn ?? 0, end.turn ?? 0, t),
    });
    if (turner) turner.style.transform = `perspective(900px) rotateY(${180 * (1 - part(raw, 0.12, 0.88))}deg)`;
  });
  card.el.remove();
}

// How long a minion takes to land, and how long play waits for it, by its heft.
export const dropTime = (heft: number) => mix(210, 430, heft);
export const dropHold = (heft: number) => (heft ? dropTime(heft) + 260 * heft : 100);

// A card shrinks into its minion as it drops. Heavy minions rise first, hang, and come down harder.
export async function settle(face: string, tile: string, from: Spot, to: Place, heft: number): Promise<void> {
  const goal = to();
  if (!goal || tempo.calm) return;
  const card = actor(face, Math.max(from.w, goal.w * 1.25), CARD);
  const minion = actor(tile, Math.max(from.w * 0.8, goal.w), MINION);
  await run(dropTime(heft), (raw) => {
    const end = to();
    if (!end || !card.el.isConnected) return false;
    const t = raw ** (2 + 2.5 * heft);
    const rise = Math.sin(Math.PI * Math.min(1, raw * 1.1)) * heft;
    const at = { x: mix(from.x, end.x, inOut(raw)), y: mix(from.y, end.y, t) - rise * from.w * 0.3 };
    const swell = 1 + rise * 0.3;
    card.put({ ...at, w: mix(from.w, end.w * 1.25, t) * swell }, 1 - part(raw, 0.4, 0.85));
    minion.put({ ...at, w: mix(from.w * 0.8, end.w, t) * swell }, part(raw, 0.25, 0.7));
  });
  card.el.remove();
  minion.el.remove();
}

// A minion rises, its card forms around the portrait, and the card glides away. The portrait keeps its place inside
// the card throughout, and the change happens near the top, where the movement is slowest.
export async function lift(tile: string, face: string, from: Spot, to: Place, height: number, ms: number): Promise<void> {
  const goal = to();
  if (!goal || tempo.calm) return;
  const first = from.w / PORTRAIT;
  const largest = Math.max(first, goal.w);
  const card = actor(face, largest, CARD);
  const minion = actor(tile, largest * PORTRAIT, MINION);
  const start = from.y + first * RAISED;
  await run(ms, (t) => {
    const end = to();
    if (!end || !card.el.isConnected) return false;
    const w = mix(first, end.w, part(t, 0.25, 1));
    const x = mix(from.x, end.x, part(t, 0.18, 1));
    const y = mix(mix(start, start - height, part(t, 0, 0.55)), end.y, part(t, 0.3, 1));
    card.put({ x, y, w, turn: (end.turn ?? 0) * part(t, 0.55, 1) }, part(t, 0.12, 0.42));
    minion.put({ x, y: y - w * RAISED, w: w * PORTRAIT }, 1 - part(t, 0.36, 0.6));
  });
  card.el.remove();
  minion.el.remove();
}

interface Speck { x: number; y: number; vx: number; vy: number; r: number; life: number; color: string; pull?: number; grows?: boolean; faint?: boolean; age?: number; }
let specks: Speck[] = [];
let canvas: HTMLCanvasElement | null = null;

function scatter(count: number, make: (i: number) => Speck): void {
  if (tempo.calm || tempo.rushing) return;
  for (let i = 0; i < count; i++) specks.push(make(i));
  if (canvas?.isConnected) return;
  const sheet = canvas = document.createElement('canvas');
  const pen = sheet.getContext('2d');
  if (!pen) return;
  const scale = Math.min(2, devicePixelRatio || 1);
  sheet.className = 'specks';
  sheet.width = innerWidth * scale;
  sheet.height = innerHeight * scale;
  layer.append(sheet);
  pen.scale(scale, scale);
  let last = performance.now();
  const paint = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000) / tempo.pace;
    last = now;
    specks = sheet.isConnected && !tempo.rushing ? specks.filter((s) => (s.age = (s.age ?? 0) + dt) < s.life) : [];
    pen.clearRect(0, 0, innerWidth, innerHeight);
    for (const s of specks) {
      s.vy += (s.pull ?? 0) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const left = 1 - s.age! / s.life;
      pen.globalAlpha = s.faint ? left * 0.4 : left;
      pen.fillStyle = s.color;
      pen.beginPath();
      pen.arc(s.x, s.y, s.r * (s.grows ? 2 - left : left), 0, Math.PI * 2);
      pen.fill();
    }
    if (specks.length) requestAnimationFrame(paint);
    else sheet.remove();
  };
  requestAnimationFrame(paint);
}

// A minion lands with a squash and dust to both sides. From a cost of 4 the whole board shakes, and from 7 a shockwave spreads.
export function thump(el: HTMLElement | null, table: HTMLElement, heft: number): void {
  const at = spotOf(el);
  if (!el || !at || tempo.calm || tempo.rushing) return;
  const force = (1 + 1.3 * heft) * at.w / 100;
  scatter(Math.round(mix(12, 70, heft)), (i) => {
    const angle = random(-0.35, 0.35) + (i % 2 ? Math.PI : 0);
    return { x: at.x + Math.cos(angle) * at.w * 0.4, y: at.y + at.w * 0.55, vx: Math.cos(angle) * random(60, 190) * force, vy: -random(8, 60) * force, pull: 90, r: random(3, 6) * force, grows: true, faint: true, life: random(0.3, 0.6) * (1 + 0.5 * heft), color: '#b59a6e' };
  });
  const squash = mix(0.07, 0.24, heft);
  const length = Math.min(1, tempo.pace);
  el.animate([{ scale: `${1 + squash * 0.8} ${1 - squash}` }, { scale: `${1 - squash * 0.35} ${1 + squash * 0.5}`, offset: 0.45 }, { scale: '1' }], { duration: mix(220, 340, heft) * length, easing: 'ease-out' });
  if (heft >= 3 / 8) {
    const d = mix(1, 11, (heft - 0.25) / 0.75);
    table.animate([0, 1, -0.7, 0.45, -0.25, 0.1, 0].map((s, i) => ({ transform: `translate(${(i % 2 ? 0.35 : -0.35) * d * s}px, ${d * s}px)` })), { duration: mix(200, 420, heft) * length });
  }
  if (heft >= 6 / 8) void shockwave(at, at.w * mix(2.6, 4.6, (heft - 0.75) * 4));
}

async function shockwave(at: Spot, size: number): Promise<void> {
  const ring = spawn('', 'ring');
  ring.style.width = ring.style.height = `${size}px`;
  await run(420, (t) => {
    ring.style.transform = `translate(${at.x - size / 2}px, ${at.y + at.w * 0.4 - size / 2}px) scale(${mix(0.2, 1, slowing(t))}, ${mix(0.08, 0.42, slowing(t))})`;
    ring.style.opacity = String(0.85 * (1 - t));
  });
  ring.remove();
}

// A cast card flares and collapses into a point of light, which bursts. Resolves when the light is ready to fire.
export async function flare(face: string, at: Spot): Promise<void> {
  const card = actor(face, at.w, CARD);
  if (tempo.calm) {
    await run(250, (t) => card.put(at, 1 - t));
    card.el.remove();
    return;
  }
  const size = at.w * 1.5;
  const orb = spawn('', 'orb');
  orb.style.width = orb.style.height = `${size}px`;
  const glow = (scale: number, opacity: number) => { orb.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px) scale(${scale})`; orb.style.opacity = String(opacity); };
  await run(220, (t) => {
    const shrink = part(t, 0.4, 0.95);
    card.put({ ...at, w: at.w * mix(1 + 0.08 * part(t, 0, 0.4), 0.1, shrink) }, 1 - shrink);
    card.el.style.filter = `brightness(${mix(1, 5, t)})`;
    glow(t < 0.7 ? mix(0.2, 1.1, part(t, 0, 0.7)) : mix(1.1, 0.55, part(t, 0.7, 1)), part(t, 0, 0.6));
  });
  card.el.remove();
  scatter(34, (i) => {
    const angle = random(0, Math.PI * 2);
    const speed = random(60, 300);
    return { x: at.x, y: at.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: random(1.5, 4), life: random(0.3, 0.65), color: i % 2 ? '#ffd873' : '#ff8d3a' };
  });
  const ring = spawn('', 'ring');
  ring.style.width = ring.style.height = `${at.w * 2.6}px`;
  void run(400, (t) => {
    glow(mix(0.55, 1.2, t), 1 - part(t, 0, 0.6));
    ring.style.transform = `translate(${at.x - at.w * 1.3}px, ${at.y - at.w * 1.3}px) scale(${mix(0.1, 1, slowing(t))})`;
    ring.style.opacity = String(0.9 * (1 - t));
  }).then(() => { orb.remove(); ring.remove(); });
}

function caption(text: string, at: Spot): HTMLElement {
  const el = spawn(text, 'caption');
  const width = Math.min(innerWidth - 16, 300);
  el.style.width = `${width}px`;
  el.style.transform = `translate(${Math.max(8, at.x - width / 2)}px, ${at.y + at.w * 0.72}px)`;
  return el;
}

// Shows a card in the middle for a moment before it is destroyed.
async function present(face: string, back: string | null, from: Spot, at: Spot, text: string, flight: number, hold: number): Promise<{ el: HTMLElement; done(): void }> {
  await fly(face, back, from, () => at, flight, { land: true });
  const card = actor(face, at.w, CARD);
  card.put(at);
  const label = caption(text, at);
  await run(hold, () => undefined);
  return { el: card.el, done() { card.el.remove(); label.remove(); } };
}

// A card burns away from the bottom up, behind a glowing, uneven edge.
export async function burn(face: string, back: string, from: Spot, at: Spot, text: string): Promise<void> {
  const { el, done } = await present(face, back, from, at, text, 300, 140);
  const STEPS = 22;
  const rough = Array.from({ length: STEPS + 1 }, (_, i) => Math.sin(i * 1.3) * 3 + Math.sin(i * 2.9 + 1) * 2.4 + random(-1.6, 1.6));
  const edge = (y: number, wobble: number) => rough.map((r, i) => `${109 - 118 * i / STEPS}% ${y + r + Math.sin(i * 2.1 + wobble) * 1.6}%`);
  const band = (top: number, bottom: number, wobble: number) => `polygon(${[...edge(top, wobble), ...edge(bottom, wobble + 1).reverse()].join()})`;
  el.insertAdjacentHTML('afterbegin', '<div class="ember"></div><div class="ember char"></div>');
  const [ember, char, card] = [...el.children] as HTMLElement[];
  el.style.filter = 'drop-shadow(0 0 9px #ff7a18)';
  let n = 0;
  await run(560, (t) => {
    const y = mix(108, -18, t ** 1.15);
    card.style.clipPath = `polygon(-9% -9%, 109% -9%, ${edge(y, t * 26).join()})`;
    char.style.clipPath = band(y - 3, y + 3, t * 26);
    ember.style.clipPath = band(y - 1, y + 7, t * 26);
    if (n++ % 2 === 0 && t < 0.9) scatter(4, (i) => ({ x: at.x + random(-0.42, 0.42) * at.w, y: at.y + (y / 100 - 0.5) * at.w * CARD, vx: random(-30, 30), vy: -random(50, 190), pull: -60, r: random(1.5, 4), life: random(0.4, 0.9), color: i % 2 ? '#ffcf5a' : '#ff6a1f' }));
  });
  done();
}

// A card tears down the middle and the halves fall away.
export async function tear(face: string, back: string | null, from: Spot, at: Spot, text: string): Promise<void> {
  const { el, done } = await present(face, back, from, at, text, 230, 260);
  const rip = Array.from({ length: 11 }, (_, i) => `${50 + (i % 2 ? 4 : -4) + Math.sin(i * 2.2) * 2.5}% ${-4 + i * 10.8}%`).join();
  el.innerHTML = `<div>${face}</div><div>${face}</div>`;
  const halves = [...el.children] as HTMLElement[];
  halves[0].style.clipPath = `polygon(-9% -4%, ${rip}, -9% 104%)`;
  halves[1].style.clipPath = `polygon(109% -4%, ${rip}, 109% 104%)`;
  scatter(24, () => ({ x: at.x + random(-6, 6), y: at.y + random(-0.65, 0.65) * at.w, vx: random(-110, 110), vy: random(-90, 30), pull: 260, r: random(1.5, 3.6), life: random(0.35, 0.7), color: '#d8c49a' }));
  await run(440, (t) => {
    halves.forEach((half, i) => {
      const side = i ? 1 : -1;
      const open = part(t, 0, 0.35);
      const fall = Math.max(0, (t - 0.2) / 0.8) ** 2;
      half.style.transform = `translate(${side * (7 * open + 27 * fall)}%, ${42 * fall - 2 * open}%) rotate(${side * (4 * open + 26 * fall)}deg)`;
      half.style.filter = `grayscale(${mix(0, 1, t)}) brightness(${mix(1, 0.6, t)})`;
      half.style.opacity = String(1 - part(t, 0.35, 1));
    });
  });
  done();
}
