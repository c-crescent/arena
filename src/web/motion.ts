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
export const dropTime = (heft: number) => mix(140, 290, heft);
export const dropHold = (heft: number) => (heft ? dropTime(heft) + 260 * heft : 100);

// A card gives way to its minion's art at once and drops. Heavy minions rise first, hang, and come down harder.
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
    card.put({ ...at, w: mix(from.w, end.w * 1.25, t) * swell }, 1 - part(raw, 0.05, 0.35));
    minion.put({ ...at, w: mix(from.w * 0.8, end.w, t) * swell }, part(raw, 0, 0.25));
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
  if (heft >= 3 / 8) quake(table, mix(1, 11, (heft - 0.25) / 0.75), mix(200, 420, heft));
  if (heft >= 6 / 8) void shockwave(at, at.w * mix(2.6, 4.6, (heft - 0.75) * 4));
}

export function quake(table: HTMLElement, distance: number, ms: number): void {
  if (tempo.calm || tempo.rushing) return;
  table.animate([0, 1, -0.7, 0.45, -0.25, 0.1, 0].map((s, i) => ({ transform: `translate(${(i % 2 ? 0.35 : -0.35) * distance * s}px, ${distance * s}px)` })), { duration: ms * Math.min(1, tempo.pace) });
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

// How hard a blow lands, from 0 for 1 damage to 1 for 9 or more.
export const force = (damage: number) => Math.min(1, Math.max(0, (damage - 1) / 8));

// An attacker at the end of its lunge. The match is redrawn when the blow lands, so the redrawn attacker travels home from here.
export interface Blow { from: string; to: string; force: number; angle: number; lean: number; swell: number; at: Spot; }

// The attacker leans back, swells and strikes the near edge of its target.
export async function lunge(el: HTMLElement, target: HTMLElement, from: string, to: string, f: number): Promise<Blow | null> {
  const [a, b] = [spotOf(el), spotOf(target)];
  if (!a || !b || tempo.calm) return null;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  const reach = Math.max(distance - (a.w + b.w) * 0.42, distance * 0.4);
  const back = -mix(0.1, 0.42, f) * a.w;
  const swell = mix(1.05, 1.32, f);
  const lean = (ux >= 0 ? 1 : -1) * mix(3, 12, f);
  const windUp = mix(80, 290, f);
  const length = windUp + mix(110, 125, f);
  el.style.zIndex = '6';
  await run(length, (t) => {
    if (!el.isConnected) return false;
    const drawn = slowing(Math.min(1, t * length / windUp));
    const thrown = Math.max(0, (t * length - windUp) / (length - windUp)) ** 3;
    const d = mix(back * drawn, reach, thrown);
    el.style.transform = `translate(${ux * d}px, ${uy * d}px) scale(${mix(1, swell, drawn)}) rotate(${mix(-lean * drawn, lean, thrown)}deg)`;
  });
  return { from, to, force: f, angle, lean, swell, at: { x: a.x + ux * (reach + a.w * 0.45), y: a.y + uy * (reach + a.w * 0.45), w: b.w } };
}

// The frames that take a redrawn attacker home from (x, y) away. A heavy blow sticks for a moment first.
export function homeward(el: HTMLElement, blow: Blow, x: number, y: number): void {
  const stick = mix(0, 70, blow.force);
  const length = stick + mix(230, 330, blow.force);
  const start = `translate(${x}px, ${y}px) scale(${blow.swell}) rotate(${blow.lean}deg)`;
  el.style.zIndex = '6';
  el.animate([{ transform: start }, { transform: start, offset: stick / length, easing: 'ease-in-out' }, { transform: 'none' }], { duration: length * Math.min(1, tempo.pace) }).finished.then(() => { el.style.zIndex = ''; }, () => undefined);
}

const chips = (at: Spot, angle: number, f: number, colors: string[]) => scatter(Math.round(mix(8, 46, f)), () => {
  const a = angle + random(-1, 1);
  const speed = random(60, mix(170, 460, f));
  return { x: at.x, y: at.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, pull: 320, r: random(1.5, mix(3, 5.5, f)), life: random(0.25, mix(0.4, 0.75, f)), color: colors[Math.floor(Math.random() * colors.length)] };
});

async function ripple(at: Spot, size: number, ms: number): Promise<void> {
  const ring = spawn('', 'ring');
  ring.style.width = ring.style.height = `${size}px`;
  await run(ms, (t) => {
    ring.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px) scale(${mix(0.15, 1, slowing(t))})`;
    ring.style.opacity = String(0.85 * (1 - t));
  });
  ring.remove();
}

// The blow lands: the target is knocked away, chips fly, and from about 3 damage the board shakes.
export function impact(target: HTMLElement | null, table: HTMLElement, blow: Blow): void {
  if (tempo.calm || tempo.rushing) return;
  const { force: f, angle, at, lean } = blow;
  chips(at, angle, f, ['#ffe9a8', '#ffb14a', '#fff']);
  if (f >= 0.25) quake(table, mix(1, 13, f), mix(180, 420, f));
  if (f >= 0.7) void ripple(at, at.w * mix(1.6, 3.2, f), 380);
  const kick = mix(5, 34, f);
  target?.animate([{ translate: '0 0', filter: 'brightness(2.4)' }, { translate: `${Math.cos(angle) * kick}px ${Math.sin(angle) * kick}px`, rotate: `${lean * 0.6}deg`, filter: 'brightness(1.3)', offset: 0.25 }, { translate: '0 0', rotate: '0deg', filter: 'none' }], { duration: mix(220, 380, f) * Math.min(1, tempo.pace) });
}

export async function slash(at: Spot): Promise<void> {
  if (tempo.calm || tempo.rushing) return;
  const size = at.w * 1.7;
  const arc = spawn('<svg viewBox="0 0 100 100" width="100%" height="100%"><path d="M6 72Q40 8 96 22Q52 26 6 72z" fill="#fff"/><path d="M6 72Q40 14 96 22Q50 34 6 72z" fill="#ffc45e" opacity=".8"/></svg>');
  arc.style.cssText = `width:${size}px;height:${size}px;filter:drop-shadow(0 0 8px #ffb14a)`;
  await run(280, (t) => {
    arc.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px) rotate(${mix(-50, 24, slowing(t))}deg) scale(${mix(0.5, 1.2, slowing(t))})`;
    arc.style.opacity = String(t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65);
  });
  arc.remove();
}

const STAR = Array.from({ length: 24 }, (_, i) => {
  const reach = i % 2 ? 31 : i % 4 ? 50 : 43;
  return `${(50 + Math.cos(i * Math.PI / 12) * reach).toFixed(1)},${(50 + Math.sin(i * Math.PI / 12) * reach).toFixed(1)}`;
}).join(' ');

// The damage on a burst that stays on its target. It is information, so skipping does not remove it.
export function burst(amount: number, place: Place): void {
  let at = place();
  if (!at) return;
  const f = force(amount);
  const size = Math.min(110, Math.max(58, at.w)) * mix(0.72, 1.35, f);
  const [outer, inner] = f > 0.6 ? ['#ff3d1c', '#ffb52e'] : ['#e2571f', '#f0983a'];
  const el = document.createElement('div');
  el.className = 'burst';
  el.style.cssText = `width:${size}px;height:${size}px;font-size:${size * 0.4}px`;
  el.innerHTML = `<div><svg viewBox="0 0 100 100"><polygon points="${STAR}" fill="${outer}"/><polygon points="${STAR}" fill="${inner}" transform="translate(16 16) scale(.68)"/></svg><b>−${amount}</b></div>`;
  layer.append(el);
  const follow = () => {
    if (!el.isConnected) return;
    at = place() ?? at!;
    el.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px)`;
    requestAnimationFrame(follow);
  };
  follow();
  const frames = tempo.calm ? [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }] : [
    { transform: 'scale(.2) rotate(-20deg)', opacity: 1 }, { transform: 'scale(1.25) rotate(5deg)', opacity: 1, offset: 0.12 }, { transform: 'scale(1)', opacity: 1, offset: 0.22 },
    { transform: 'scale(1)', opacity: 1, offset: 0.75 }, { transform: 'scale(.85)', opacity: 0 }];
  const gone = () => el.remove();
  el.firstElementChild!.animate(frames, mix(760, 1000, f)).finished.then(gone, gone);
}

// The edges of the screen flash red when the player's hero is hurt badly.
export function hurtFlash(amount: number): void {
  const f = force(amount);
  if (f <= 0.3 || tempo.calm || tempo.rushing) return;
  const el = document.createElement('div');
  el.className = 'hurt-flash';
  layer.append(el);
  const gone = () => el.remove();
  el.animate([{ opacity: f }, { opacity: 0 }], 450).finished.then(gone, gone);
}

type Point = [number, number];
// The part of a square nearest to seed i: the whole square, cut halfway towards every other seed.
function shardShape(seeds: Point[], i: number): Point[] {
  const [a, b] = seeds[i];
  return seeds.reduce<Point[]>((shape, [x, y], j) => {
    if (j === i) return shape;
    const beyond = ([px, py]: Point) => px * (x - a) + py * (y - b) - (x * x + y * y - a * a - b * b) / 2;
    return shape.flatMap((p, n) => {
      const q = shape[(n + 1) % shape.length];
      const [s, t] = [beyond(p), beyond(q)];
      const cut: Point = [p[0] + (q[0] - p[0]) * s / (s - t), p[1] + (q[1] - p[1]) * s / (s - t)];
      return [...(s <= 0 ? [p] : []), ...(s * t < 0 ? [cut] : [])];
    });
  }, [[-9, -9], [109, -9], [109, 109], [-9, 109]]);
}

const STONE = ['#8d7b5e', '#5f5140', '#c9b48a'];
export const STEEL = ['#dfe6ec', '#8d99a3', '#ffb14a'];

// A minion or weapon stays whole for `delay`, cracks into uneven shards, and they are thrown along the blow and fall.
export async function shatter(html: string, at: Spot, ratio: number, { angle = -Math.PI / 2, f = 0.3, count = 11, delay = 0, colors = STONE } = {}): Promise<void> {
  const [w, h] = [at.w, at.w * ratio];
  const whole = actor(html, w, ratio);
  whole.put(at);
  if (tempo.calm) {
    await run(250, (t) => whole.put(at, 1 - t));
    whole.el.remove();
    return;
  }
  if (delay) await run(delay, () => undefined);
  whole.el.remove();
  if (tempo.rushing) return;
  const [cx, cy] = [50 - Math.cos(angle) * 18, 50 - Math.sin(angle) * 18];
  const seeds = Array.from({ length: count }, (_, i): Point => {
    const a = i * 2.4 + random(-0.4, 0.4);
    const reach = 7.6 + 38 * Math.sqrt((i + 0.3) / count);
    return [cx + Math.cos(a) * reach, cy + Math.sin(a) * reach];
  });
  const shards = seeds.map((seed, i) => {
    const el = spawn(html, 'shard');
    el.style.cssText = `width:${w}px;height:${h}px;--m:${w}px;transform-origin:${seed[0]}% ${seed[1]}%;clip-path:polygon(${shardShape(seeds, i).map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join()})`;
    const out = Math.atan2(seed[1] - cy, seed[0] - cx);
    const spread = mix(10, 26, f) + random(0, 12);
    const push = mix(4, 60, f) * random(0.6, 1.2);
    return { el, x: Math.cos(out) * spread + Math.cos(angle) * push, y: Math.sin(out) * spread + Math.sin(angle) * push * 0.6, turn: random(-70, 70) };
  });
  let open = false;
  await run(620, (t) => {
    const far = t < 0.28 ? 0.16 * slowing(t / 0.28) : mix(0.16, 1, slowing((t - 0.28) / 0.72));
    const fall = Math.max(0, (t - 0.28) / 0.72) ** 2;
    if (t >= 0.18 && t < 1 && !open) { open = true; chips(at, angle, mix(0.2, 0.7, f), colors); }
    for (const s of shards) {
      s.el.style.transform = `translate(${at.x - w / 2 + s.x * far}px, ${at.y - h / 2 + s.y * far + w * 0.75 * fall}px) rotate(${s.turn * far}deg)`;
      s.el.style.filter = `grayscale(${Math.min(1, t * 2)}) brightness(${t < 0.28 ? mix(1.8, 1, t / 0.28) : mix(1, 0.5, (t - 0.28) / 0.72)})`;
      s.el.style.opacity = String(1 - part(t, 0.55, 1));
    }
  });
  for (const s of shards) s.el.remove();
}

// A weapon card shrinks away as the weapon spins out of it into its slot.
export async function equip(face: string, tile: string, from: Spot, to: Place): Promise<void> {
  const goal = to();
  if (!goal || tempo.calm) return;
  const card = actor(face, from.w, CARD);
  const weapon = actor(tile, Math.max(goal.w, from.w * 0.8), 1);
  await run(380, (raw) => {
    const end = to();
    if (!end || !card.el.isConnected) return false;
    const t = inOut(raw);
    const top = Math.min(from.y, end.y) - from.w * 0.5;
    card.put({ ...from, w: from.w * mix(1, 0.7, part(raw, 0, 0.45)) }, 1 - part(raw, 0, 0.45));
    weapon.put({ x: mix(from.x, end.x, t), y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * top + t * t * end.y, w: mix(from.w * 0.8, end.w, t), turn: 360 * t }, part(raw, 0, 0.3));
  });
  card.el.remove();
  weapon.el.remove();
}

export function clang(el: HTMLElement | null): void {
  const at = spotOf(el);
  if (!el || !at || tempo.calm || tempo.rushing) return;
  el.animate([{ scale: '1.3', filter: 'brightness(2.4)' }, { scale: '.94', filter: 'brightness(1.2)', offset: 0.5 }, { scale: '1', filter: 'none' }], 260 * Math.min(1, tempo.pace));
  chips(at, -Math.PI / 2, 0.45, STEEL);
  void ripple(at, at.w * 1.9, 320);
}
