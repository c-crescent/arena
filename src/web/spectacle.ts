// The animations of single cards, on the same layer and with the same pieces as effects.ts. signatures.ts says which card has which.
// They are only for show: each resolves when what the card does should appear, and does nothing where motion is reduced.
import { ARROW, bolt, COLORS, glow, GLOOM, GOLD, HELL, KNIFE, leaves, LIFE, motes, pick, pillar, puff, quiet, SHARD, strike, sweep, thorns, zap, type Colors, type Find, type Struck } from './effects';
import { BLOOD, closePlates, EARTH } from './moments';
import { inOut, mix, quake, random, ripple, run, scatter, slash, slowing, spawn, spotOf, sustain, type Place, type Spot } from './motion';
import { PICTURES, type Picture } from './pictures';
import { AREAS, ARRIVALS, CASTS, STRIKES, type AreaMove, type ArrivalMove, type CastMove, type StrikeMove } from './signatures';

const { fire: FIRE, frost: FROST, arcane: ARCANE, holy: HOLY, shadow: SHADOW, nature: LEAVES, lightning: STORM, fel: FEL, slash: METAL } = COLORS;
const MOON: Colors = ['#ffffff', '#bcd4ff', '#6a8cff'];
const WATER: Colors = ['#eaffff', '#7fd8ff', '#2a8fd0'];
const SMOG: Colors = ['#8a8296', '#5a5266', '#38323f'];
const nothing = () => undefined;
const span = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const unit = (at: Spot) => Math.min(at.w, 110);
// Something that follows. Not once the match has been left, which ends every motion at once.
const after = (ms: number, then: () => unknown) => void run(ms, nothing).then(() => { if (field()) then(); });
const field = (): Spot | null => spotOf(document.querySelector('.field'));

interface Pose { x?: number; y?: number; s?: number; sx?: number; sy?: number; r?: number; o?: number; }
interface Look { light?: string; color?: string; origin?: string; }
// A picture that moves around `at` and is gone when the time is up.
async function show(picture: Picture | '', at: Spot, size: number, ms: number, pose: (t: number, el: HTMLElement) => Pose, { light = '', color = '', origin = '' }: Look = {}): Promise<void> {
  if (quiet()) return;
  const el = spawn(picture && `<svg viewBox="0 0 100 100" width="100%" height="100%" overflow="visible">${PICTURES[picture]}</svg>`);
  el.style.cssText = `width:${size}px;height:${size}px;${light && `filter:drop-shadow(0 0 ${Math.max(4, size * 0.09)}px ${light});`}${color && `color:${color};`}${origin && `transform-origin:${origin};`}`;
  await run(ms, (t) => {
    const { x = 0, y = 0, s = 1, sx = 1, sy = 1, r = 0, o = 1 } = pose(t, el);
    el.style.transform = `translate(${at.x - size / 2 + x}px, ${at.y - size / 2 + y}px) rotate(${r}deg) scale(${sx * s}, ${sy * s})`;
    el.style.opacity = String(o);
  });
  el.remove();
}

// A sign comes down on its target, is pressed into it, and its light goes over. Resolves as it lands.
async function stamp(picture: Picture, at: Spot | null, colors: Colors, { size = 1.15, color = '', turn = 0 } = {}): Promise<void> {
  if (!at || quiet()) return;
  const u = unit(at);
  void show(picture, at, u * size, 620, (t) => {
    const down = span(t, 0, 0.42);
    const out = span(t, 0.62, 1);
    return { y: -u * 0.75 * (1 - down ** 2.4), s: mix(1.5, 1, down ** 2) * (1 + 0.1 * Math.sin(Math.PI * span(t, 0.42, 0.6))) * mix(1, 0.55, out), r: turn * (1 - down), o: Math.min(1, t * 6) * (1 - out) };
  }, { light: colors[1], color: color || colors[1] });
  await run(260, nothing);
  void glow(at, u * 2, colors, 360, 1.2);
  void ripple(at, u * 1.9, 360);
  puff(at, 24, colors, { speed: 230, r: 3.6 });
}
// A sign that grows over its target and hangs there.
const loom = (picture: Picture, at: Spot, size: number, colors: Colors, ms: number, { rise = 0, color = '' } = {}) => show(picture, at, size, ms, (t) => ({
  s: mix(0.4, 1.05, slowing(span(t, 0, 0.45))) * mix(1, 1.25, span(t, 0.7, 1)), y: -rise * slowing(t), o: Math.min(1, t * 5) * (1 - span(t, 0.65, 1)),
}), { light: colors[1], color: color || colors[1] });

// Thrown in an arc, turning on the way.
async function lob(picture: Picture, from: Spot, to: Place, ms: number, size: number, { height = 0.25, spin = 1, colors = SMOG, trail = 1, grow = 1 } = {}): Promise<void> {
  const goal = to();
  if (!goal) return;
  const top = Math.max(60, Math.hypot(goal.x - from.x, goal.y - from.y)) * height;
  await show(picture, { x: 0, y: 0, w: size }, size, ms, (t) => {
    const end = to() ?? goal;
    const [x, y] = [mix(from.x, end.x, t), mix(from.y, end.y, t) - top * 4 * t * (1 - t)];
    if (t < 1) scatter(trail, () => ({ x: x + random(-0.15, 0.15) * size, y: y + random(-0.15, 0.15) * size, vx: random(-20, 20), vy: random(-20, 20), r: random(0.08, 0.2) * size, life: random(0.2, 0.45), color: pick(colors), grows: colors === SMOG, faint: colors === SMOG }));
    return { x, y, r: 360 * spin * t, s: mix(0.7, grow, t) };
  }, { light: colors[1] });
}

// Specks from one place to another.
function stream(from: Spot, to: Spot, count: number, colors: Colors, { life = 0.35, spread = 0.3, r = 5, wide = 0 } = {}): void {
  scatter(count, () => {
    const s = life * random(0.75, 1.1);
    const [x, y] = [from.x + random(-spread, spread) * unit(from), from.y + random(-spread, spread) * unit(from)];
    return { x, y, vx: (to.x + random(-wide, wide) * unit(to) - x) / s, vy: (to.y + random(-wide, wide) * unit(to) - y) / s, r: random(r * 0.5, r), life: s * 1.05, color: pick(colors) };
  });
}
// The same for a while, so that it pours.
const pour = (from: Spot, to: Spot, ms: number, colors: Colors, how: { life?: number; spread?: number; r?: number; wide?: number; rate?: number } = {}) => run(ms, (t) => { if (t < 1) stream(from, to, how.rate ?? 5, colors, how); });
// Drawn into the middle from all around.
const suck = (at: Spot, count: number, colors: Colors, far = 1.6, life = 0.3) => scatter(count, () => {
  const a = random(0, Math.PI * 2);
  const d = unit(at) * random(far * 0.6, far);
  return { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life, vy: -Math.sin(a) * d / life, r: random(3, 6) * Math.min(1, at.w / 95), life: life * 1.03, color: pick(colors) };
});
const smoke = (at: Spot, count = 26, colors = SMOG) => puff(at, count, colors, { speed: 130, r: 15, grows: true, life: 0.75, from: unit(at) * 0.2 });

// Fire, light or water bursts up out of the ground.
async function geyser(at: Spot, colors: Colors, ms = 420, tall = 2.1): Promise<void> {
  if (quiet()) return;
  const [w, h] = [at.w * 0.95, at.w * tall];
  const el = spawn('', 'geyser');
  el.style.cssText = `width:${w}px;height:${h}px;background:radial-gradient(50% 100% at 50% 100%,${colors[0]},${colors[1]} 35%,${colors[2]}bb 65%,#0000)`;
  scatter(18, () => ({ x: at.x + random(-0.35, 0.35) * w, y: at.y + at.w * 0.55, vx: random(-70, 70), vy: -random(180, 620), pull: 620, r: random(2.5, 6.5) * Math.min(1, at.w / 95), life: random(0.35, 0.75), color: pick(colors) }));
  await run(ms, (t) => {
    el.style.transform = `translate(${at.x - w / 2}px, ${at.y + at.w * 0.62 - h}px) scale(${mix(0.5, 1.1, slowing(t)) + 0.05 * Math.sin(t * 40)}, ${slowing(span(t, 0, 0.35)) * mix(1, 0.75, span(t, 0.5, 1))})`;
    el.style.opacity = String(1 - span(t, 0.45, 1));
  });
  el.remove();
}
// Flames that lick up around it.
function flames(at: Spot, count = 3, ms = 480): void {
  for (let i = 0; i < count; i++) {
    const size = unit(at) * random(0.55, 0.85);
    const x = ((i + 0.5) / count - 0.5) * at.w * 1.1;
    void show('tongue', { ...at, x: at.x + x, y: at.y + at.w * 0.2 }, size, ms * random(0.8, 1.1), (t) => ({ sy: slowing(span(t, 0, 0.3)) * (1 + 0.14 * Math.sin(t * 30 + i)), sx: 1 - 0.1 * Math.sin(t * 30 + i), o: 1 - span(t, 0.5, 1) }), { light: '#ff7a1c', origin: '50% 100%' });
  }
}
function explode(at: Spot, colors: Colors, power = 1): void {
  const u = unit(at) * power;
  void glow(at, u * 3, colors, 420);
  void ripple(at, u * 3.2, 420);
  puff(at, Math.round(46 * power), colors, { speed: 460 * power, r: 6, pull: 160, life: 0.7 });
  puff(at, 14, SMOG, { speed: 130 * power, r: 15, grows: true, life: 0.8 });
}
// Claws: the marks are drawn one after another.
const rake = (at: Spot, colors: Colors, size = 1.5, flip = false) => show('marks', at, unit(at) * size, 420, (t, el) => {
  el.querySelectorAll('path').forEach((p, i) => { const drawn = span(t, i * 0.07, i * 0.07 + 0.22); p.setAttribute('stroke-dasharray', `${drawn} 1`); p.style.opacity = drawn ? '1' : '0'; });
  return { sx: flip ? -1 : 1, o: 1 - span(t, 0.55, 1) };
}, { light: colors[2], color: colors[0] });
const cut = (at: Spot, angle: number, colors: Colors, size = 2.1) => show('cut', at, unit(at) * size, 300, (t) => ({ r: angle, sx: mix(0.2, 1.15, slowing(t)), sy: mix(1.5, 0.5, t), o: 1 - span(t, 0.4, 1) }), { light: colors[1] });
async function bite(at: Spot): Promise<void> {
  const u = unit(at) * 1.35;
  const half = (up: boolean) => show(up ? 'upper' : 'lower', at, u, 420, (t) => {
    const shut = span(t, 0.12, 0.42) ** 3;
    const open = mix(0.62, -0.02, shut) + 0.35 * span(t, 0.65, 1);
    return { y: (up ? -1 : 1) * u * open, o: Math.min(1, t * 8) * (1 - span(t, 0.65, 1)) };
  }, { light: '#ff3d1c' });
  void half(true);
  void half(false);
  await run(172, nothing);
  puff(at, 20, BLOOD, { speed: 280, r: 4, pull: 420 });
}
// Something heavy swings or drops onto it from above.
async function fallOn(picture: Picture, at: Spot, { size = 1.6, from = -100, to = 0, drop = 0, colors = METAL, ms = 230 } = {}): Promise<void> {
  const u = unit(at) * size;
  const hit = 0.42;
  void show(picture, { ...at, y: at.y - u * 0.36 }, u, ms / hit, (t) => {
    const z = span(t, 0.06, hit) ** 3;
    return { r: mix(from, to, z), y: -drop * unit(at) * (1 - z), o: Math.min(1, t * 8) * (1 - span(t, 0.7, 1)) };
  }, { light: colors[1], origin: drop ? '50% 50%' : '50% 100%' });
  await run(ms, nothing);
  quake(11, 340);
  puff({ ...at, y: at.y + at.w * 0.2 }, 24, EARTH, { speed: 260, r: 5, pull: 260 });
  void ripple(at, unit(at) * 2.2, 320);
}
async function crosshair(to: Place, ms = 330): Promise<void> {
  const at = to();
  if (at) await show('crosshair', at, unit(at) * 1.35, ms, (t) => ({ s: mix(2.4, 0.92, slowing(span(t, 0, 0.7))), r: 90 * (1 - slowing(t)), o: Math.min(1, t * 5) }), { light: '#ff2a10' });
}
// Bright light in a straight line, there at once.
async function ray(from: Spot, to: Spot, colors: Colors, width: number, ms: number): Promise<void> {
  if (quiet()) return;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const el = spawn('');
  el.style.cssText = `width:${length}px;height:${width}px;border-radius:${width}px;transform-origin:0 50%;background:linear-gradient(${colors[2]}00,${colors[2]} 22%,${colors[0]} 42% 58%,${colors[2]} 78%,${colors[2]}00);box-shadow:0 0 ${width}px ${colors[2]}88`;
  await run(ms, (t) => {
    el.style.transform = `translate(${from.x}px, ${from.y - width / 2}px) rotate(${Math.atan2(to.y - from.y, to.x - from.x)}rad) scale(${span(t, 0, 0.25)}, ${mix(1.2, 0.1, span(t, 0.35, 1)) * (1 + 0.15 * Math.sin(t * 60))})`;
  });
  el.remove();
}
async function moonbeam(at: Spot, colors: Colors): Promise<void> {
  if (quiet()) return;
  const [w, h] = [at.w * 0.8, at.y + at.w * 0.5];
  const el = spawn('', 'moonbeam');
  el.style.cssText = `width:${w}px;height:${h}px;background:linear-gradient(90deg,#0000,${colors[2]}77 25%,${colors[0]} 50%,${colors[2]}77 75%,#0000)`;
  void run(480, (t) => { el.style.transform = `translate(${at.x - w / 2}px, 0) scale(${mix(0.2, 1, slowing(span(t, 0, 0.35))) * mix(1, 0.3, span(t, 0.6, 1))}, 1)`; el.style.opacity = String(Math.min(1, t * 5) * (1 - span(t, 0.55, 1))); }).then(() => el.remove());
  scatter(16, () => ({ x: at.x + random(-0.4, 0.4) * w, y: random(0, at.y), vx: 0, vy: random(60, 260), r: random(1.5, 3.5), life: random(0.3, 0.6), color: pick(colors) }));
  await run(190, nothing);
}
const ruin = (picture: Picture, at: Spot, colors: Colors, size: number, ms: number, turn = 90) => show(picture, at, size, ms, (t) => ({ s: mix(1.3, 0.75, inOut(t)), r: turn * t, o: Math.min(1, t * 5) * (1 - span(t, 0.75, 1)) }), { light: colors[1], color: colors[1] });

// ---- one target

const here = (to: Place, at: Spot) => to() ?? at;
// Two strands wound around each other.
async function helix(from: Spot, to: Place, at: Spot, colors: Colors): Promise<void> {
  const angle = Math.atan2(at.y - from.y, at.x - from.x);
  await run(290, (t) => {
    const end = here(to, at);
    for (const side of [1, -1]) scatter(3, () => {
      const z = t + random(-0.03, 0.03);
      const off = Math.sin(z * 15) * side * unit(at) * 0.3 * (1 - z * 0.6);
      return { x: mix(from.x, end.x, z) - Math.sin(angle) * off, y: mix(from.y, end.y, z) + Math.cos(angle) * off, vx: 0, vy: 0, r: random(4, 8), life: 0.26, color: pick(side > 0 ? colors : SHADOW) };
    });
  });
}

type Strike = (from: Spot, to: Place, at: Spot, f: number, nth: number) => Promise<void>;
let bounced: Spot | null = null;
const MOVES: Record<StrikeMove, Strike> = {
  // Two sparks circle a ball of fire that leaves its target burning.
  async fireball(from, to, at) {
    const u = unit(at) / 95;
    for (const bend of [0.2, -0.2]) void bolt(from, to, 300, 'fire', { size: 17 * u, bend, trail: 2 });
    await bolt(from, to, 310, 'fire', { size: 54 * u, trail: 7 });
    flames(here(to, at));
  },
  // A sun is drawn together over the caster before it is hurled.
  async pyroblast(from, to, at) {
    const size = unit(at) * 1.25;
    const up = { ...from, y: from.y + (at.y < from.y ? -1 : 1) * size * 0.6 };
    const sun = spawn('', 'orb');
    sun.style.cssText = `width:${size}px;height:${size}px;background:radial-gradient(circle,#fff,#ffe27a 30%,#ff5a1c 56%,#0000 72%)`;
    await run(430, (t) => {
      sun.style.transform = `translate(${up.x - size / 2}px, ${up.y - size / 2}px) scale(${mix(0.1, 1, inOut(t)) + 0.06 * Math.sin(t * 50)})`;
      if (t < 0.85) suck({ ...up, w: size }, 3, FIRE, 1.5, 0.24);
    });
    sun.remove();
    await bolt(up, to, 270, 'fire', { size: size * 0.72, trail: 11 });
    const end = here(to, at);
    explode(end, FIRE, 1.4);
    flames(end, 5, 620);
    quake(18, 520);
  },
  // Ragnaros: a lump of magma, high through the air.
  async meteor(from, to, at) {
    const u = unit(at);
    void glow(from, from.w * 2.2, FIRE, 340);
    puff(from, 26, FIRE, { speed: 260, r: 5, pull: -260 });
    sway(from);
    await run(170, nothing);
    await lob('boulder', from, to, 430, u * 0.8, { height: 0.34, spin: 1.5, colors: FIRE, trail: 9, grow: 1.35 });
    const end = here(to, at);
    explode(end, FIRE, 1.2);
    flames(end, 4, 560);
    puff(end, 16, EARTH, { speed: 420, r: 6, pull: 700, life: 0.8 });
    quake(16, 480);
  },
  async lava(from, to, at) {
    await bolt(from, to, 230, 'fire', { size: unit(at) * 0.36, trail: 5, bend: 0.1 });
    void geyser(here(to, at), FIRE, 520, 2.3);
    await run(90, nothing);
  },
  // Breath: a stream that widens towards its target.
  async dragonfire(from, to, at) {
    const u = unit(at) / 95;
    void pour(from, at, 380, FIRE, { life: 0.27, spread: 0.12, wide: 0.55, r: 11 * u, rate: 9 });
    await bolt(from, to, 250, 'fire', { size: 34 * u, trail: 4 });
    flames(here(to, at), 4, 520);
    await run(60, nothing);
  },
  async lance(from, to, at) {
    const u = unit(at) / 95;
    suck(from, 14, FROST, 1.1, 0.14);
    await run(110, nothing);
    await bolt(from, to, 150, 'frost', { size: 64 * u, picture: SHARD, trail: 6 });
    const end = here(to, at);
    void show('snowflake', end, unit(end) * 1.5, 440, (t) => ({ s: mix(0.3, 1.1, slowing(t)), r: 40 * t, o: 1 - span(t, 0.35, 1) }), { light: '#4aa8ff' });
  },
  // Its life runs back to the caster.
  async drain(from, _, at) {
    void glow(at, unit(at) * 2, SHADOW, 420);
    void pour(at, from, 420, BLOOD, { life: 0.36, wide: 0.12, r: 6, rate: 5 });
    void pour(at, from, 380, SHADOW, { life: 0.42, wide: 0.2, r: 5, rate: 3 });
    await run(300, nothing);
    after(160, () => { void glow(from, unit(from) * 1.9, LIFE, 420); motes(from, 14, LIFE); });
  },
  async coil(from, to, at) {
    await helix(from, to, at, FEL);
    await ruin('arc', here(to, at), FEL, unit(at) * 1.7, 130, 200);
  },
  async soulfire(from, to, at) {
    puff(from, 16, FEL, { speed: 170, r: 5, pull: -200 });
    await lob('skull', from, to, 330, unit(at) * 0.75, { height: 0.04, spin: 0, colors: FEL, trail: 8, grow: 1.35 });
    const end = here(to, at);
    explode(end, HELL, 0.8);
    void geyser(end, HELL, 420, 1.6);
  },
  async doomRune(_, to, at) {
    void ruin('pentacle', at, HELL, unit(at) * 1.9, 420, 120);
    suck(at, 30, HELL, 1.7, 0.32);
    await run(320, nothing);
    void geyser(here(to, at), FEL, 460, 2);
  },
  async holyFire(from, to, at) {
    void stream(from, at, 14, HOLY, { life: 0.2 });
    await pillar(at);
    flames(here(to, at), 4, 520);
    motes(at, 16, HOLY);
  },
  async hammer(from, to, at) {
    await lob('hammer', from, to, 330, unit(at) * 0.95, { height: 0.18, spin: 2, colors: HOLY, trail: 5, grow: 1.2 });
    void slammed(here(to, at), HOLY);
  },
  // Each missile comes down from the sky on wings.
  async wings(from, to, at, _f, nth) {
    const sky = { x: at.x + [-1, 1, -0.4, 0.5][nth % 4] * at.w * 2, y: -20, w: at.w };
    if (!nth) void loom('wings', from, unit(from) * 2.6, HOLY, 760);
    await bolt(sky, to, 210, 'holy', { size: unit(at) * 0.36, trail: 6 });
    void ripple(here(to, at), unit(at) * 1.5, 260);
  },
  async mindBlast(from, _, at) {
    void loom('eye', from, unit(from) * 0.9, GLOOM, 420, { color: '#e08bff' });
    for (let i = 0; i < 3; i++) after(i * 85, () => show('rune', at, unit(at) * 2.3, 260, (t) => ({ s: mix(1, 0.15, t * t), r: (i % 2 ? 90 : -90) * t, o: Math.min(1, t * 4) }), { light: '#a04be0', color: '#e9b8ff' }));
    suck(at, 24, GLOOM, 1.8, 0.38);
    await run(400, nothing);
    void ripple(at, unit(at) * 2.8, 380);
  },
  async moonfire(_, to, at) {
    void show('moon', { ...at, y: Math.max(unit(at) * 0.6, at.y - unit(at) * 1.5) }, unit(at) * 0.6, 520, (t) => ({ s: mix(0.6, 1, slowing(span(t, 0, 0.4))), o: Math.min(1, t * 5) * (1 - span(t, 0.6, 1)), r: -14 * (1 - t) }), { light: '#8fb8ff' });
    await run(110, nothing);
    await moonbeam(here(to, at), MOON);
  },
  // A star falls out of the sky.
  async star(_, to, at) {
    await lob('star', { x: at.x + innerWidth * 0.18, y: -40, w: at.w }, to, 420, unit(at) * 0.95, { height: 0, spin: 1.5, colors: MOON, trail: 9, grow: 1.15 });
    const end = here(to, at);
    explode(end, MOON, 1);
    void show('gem', end, unit(end) * 2.4, 380, (t) => ({ s: mix(0.2, 1, slowing(t)), o: 1 - t, r: 30 * t }), { color: '#8fb8ff', light: '#6a8cff' });
  },
  async claws(_, to, at) {
    void rake(here(to, at), GOLD, 1.6);
    await run(90, nothing);
    puff(at, 14, BLOOD, { speed: 260, r: 3.5, pull: 420 });
  },
  jaws: (_, to, at) => bite(here(to, at)),
  async rocks(_, to, at) {
    const end = here(to, at);
    void show('spikes', end, unit(end) * 1.55, 560, (t) => ({ y: unit(end) * 0.06, sy: 1.08 * slowing(span(t, 0, 0.22)) * (1 - 0.8 * span(t, 0.7, 1)), o: 1 - span(t, 0.7, 1) }), { origin: '50% 100%' });
    puff({ ...end, y: end.y + end.w * 0.45 }, 24, EARTH, { speed: 280, r: 6, pull: 420 });
    quake(6, 300);
    await run(110, nothing);
  },
  async snipe(from, to, at) {
    await crosshair(to);
    await bolt(from, to, 90, 'arrow', { size: 46 * unit(at) / 95, picture: ARROW, trail: 0 });
    void show('gem', here(to, at), unit(at) * 1.6, 220, (t) => ({ s: mix(0.3, 1, t), o: 1 - t }), { color: '#ffb52e' });
  },
  // Out of the smoke behind it.
  async backstab(_, to, at) {
    const u = unit(at);
    smoke({ ...at, x: at.x + u * 0.65, y: at.y - u * 0.5 }, 12);
    void show('dagger', at, u * 0.95, 430, (t) => {
      const d = mix(0.72, 0.92, slowing(span(t, 0, 0.45))) - 0.72 * span(t, 0.45, 0.62) ** 2;
      return { x: u * d, y: -u * d * 0.8, r: 51, o: Math.min(1, t * 6) * (1 - span(t, 0.8, 1)) };
    }, { light: '#c58bff' });
    await run(262, nothing);
    void cut(here(to, at), 130, BLOOD, 1.5);
    puff(at, 18, BLOOD, { speed: 240, r: 4, pull: 420 });
  },
  async assassinate(_, to, at) {
    const u = unit(at);
    smoke(at, 22, SHADOW);
    for (const side of [1, -1]) void show('dagger', at, u, 460, (t) => {
      const d = 0.95 - 0.95 * span(t, 0.4, 0.58) ** 2;
      return { x: side * u * d, y: -u * d, r: side * 45, o: span(t, 0.05, 0.3) * (1 - span(t, 0.8, 1)) };
    }, { light: '#a04be0' });
    await run(260, nothing);
    const end = here(to, at);
    void cut(end, 45, GLOOM);
    void cut(end, -45, GLOOM);
    puff(end, 26, BLOOD, { speed: 320, r: 5, pull: 420 });
    quake(8, 300);
  },
  async eviscerate(_, to, at) {
    void cut(here(to, at), -28, BLOOD);
    await run(95, nothing);
    void cut(here(to, at), 34, BLOOD);
    await run(70, nothing);
    puff(at, 26, BLOOD, { speed: 330, r: 4.5, pull: 480 });
  },
  async axe(_, to, at) {
    await fallOn('axe', here(to, at), { size: 1.9, from: -120, to: 35, colors: BLOOD });
    void cut(at, 80, BLOOD, 1.9);
    puff(at, 18, BLOOD, { speed: 300, r: 4, pull: 480 });
  },
  async shieldSlam(from, to, at) {
    await lob('shield', from, to, 260, unit(at) * 1.05, { height: 0, spin: 0, colors: METAL, trail: 3, grow: 1.3 });
    void slammed(here(to, at), METAL);
  },
  async mortalStrike(_, to, at) {
    const end = here(to, at);
    void show('sword', end, unit(end) * 1.9, 460, (t) => ({ r: mix(70, 215, span(t, 0.12, 0.5) ** 2.2), o: Math.min(1, t * 6) * (1 - span(t, 0.55, 1)) }), { light: '#ff3d1c', origin: '50% 92%' });
    await run(200, nothing);
    void cut(end, 20, BLOOD, 2.8);
    puff(end, 34, BLOOD, { speed: 420, r: 5, pull: 480 });
    quake(9, 320);
  },
  crush: (_, to, at) => fallOn('mace', here(to, at), { size: 1.35, from: 180, to: 180, drop: 1.7 }),
  async skull(_, to, at) {
    const end = here(to, at);
    suck(end, 30, SHADOW, 1.8, 0.34);
    void loom('skull', end, unit(end) * 1.25, GLOOM, 640, { rise: unit(end) * 0.35, color: '#ff4ad0' });
    await run(330, nothing);
  },
  async pain(_, to, at) {
    const end = here(to, at);
    void ruin('pentacle', end, GLOOM, unit(end) * 1.6, 430, -100);
    for (let i = 0; i < 3; i++) after(80 + i * 70, () => cut(end, 60 * i + 15, GLOOM, 1.7));
    await run(290, nothing);
  },
  // C'Thun's gaze.
  async eyeBeam(from, to, at) {
    const end = here(to, at);
    puff(from, 8, SHADOW, { speed: 130, r: 4 });
    void ray(from, end, ['#fff0c0', '#ff9a3c', '#d0286a'], Math.max(10, unit(at) * 0.24), 210);
    await run(60, nothing);
    void glow(end, unit(end) * 1.5, ['#fff0c0', '#ff6a3c', '#d0286a'], 260);
  },
  async bomb(from, to, at) {
    await lob('bomb', from, to, 330, unit(at) * 0.5, { height: 0.32, spin: 1.25, colors: FIRE, trail: 1 });
    explode(here(to, at), FIRE, 0.65);
  },
  async boulder(from, to, at) {
    await lob('boulder', from, to, 380, unit(at) * 0.62, { height: 0.3, spin: 1 });
    void slammed(here(to, at), EARTH);
  },
  async cannonball(from, to, at) {
    smoke(from, 14);
    void glow(from, unit(from) * 1.3, FIRE, 160);
    await lob('ball', from, to, 230, unit(at) * 0.36, { height: 0.07, trail: 3 });
    explode(here(to, at), FIRE, 0.5);
  },
  async tentacle(_, to, at) {
    const end = here(to, at);
    const u = unit(end);
    puff({ ...end, y: end.y + u * 0.5 }, 20, WATER, { speed: 280, r: 6, pull: 480 });
    void show('tentacle', { ...end, x: end.x + u * 0.5, y: end.y - u * 0.3 }, u * 1.8, 620, (t) => ({ sy: slowing(span(t, 0, 0.35)), r: mix(12, -62, span(t, 0.38, 0.55) ** 2) + 5 * Math.sin(t * 14), o: 1 - span(t, 0.78, 1) }), { origin: '50% 100%', light: '#2a8fd0' });
    await run(340, nothing);
    void slammed(end, WATER);
  },
  // From one to the next, wherever it was last.
  async sawblade(from, to, at, _f, nth) {
    await lob('saw', nth && bounced ? bounced : from, to, 220, unit(at) * 0.75, { height: nth % 2 ? -0.1 : 0.1, spin: 4, colors: METAL, trail: 1 });
    bounced = here(to, at);
    puff(bounced, 18, FIRE, { speed: 300, r: 2.8, pull: 420 });
  },
  // Hooves: the ground shakes and dust runs over it.
  async stampede(from, to, at) {
    const end = here(to, at);
    const way = Math.sign(end.x - from.x) || 1;
    for (let i = 0; i < 3; i++) after(i * 80, () => {
      const x = end.x + way * end.w * (i - 1) * 0.4;
      puff({ ...end, x, y: end.y + end.w * 0.45 }, 12, EARTH, { speed: 210, r: 10, grows: true });
      quake(7, 160);
    });
    await run(200, nothing);
  },
  async vaporize(_, to, at) {
    void ruin('rune', at, ARCANE, unit(at) * 1.9, 340, 160);
    await run(230, nothing);
    void geyser(here(to, at), ['#fff', '#ffb0ff', '#ff5a1c'], 460, 2.4);
    await run(60, nothing);
  },
};
function slammed(at: Spot, colors: Colors): void {
  quake(9, 320);
  void ripple(at, unit(at) * 2.4, 340);
  puff(at, 26, colors, { speed: 330, r: 4.5, pull: 240 });
}
// The caster leans into it.
function sway(from: Spot): void {
  const el = document.elementsFromPoint(from.x, from.y).map((e) => e.closest<HTMLElement>('.minion')).find(Boolean);
  const key = el?.dataset.key;
  if (key) sustain(() => document.querySelector<HTMLElement>(`[data-key="${key}"]`), [{ scale: 1 }, { scale: 1.22, filter: 'brightness(1.7)', offset: 0.5 }, { scale: 1 }], 420);
}

// Carries what a card does to one target, in its own way if it has one. Resolves as it lands.
export async function strikeAs(cardId: string, ...[look, from, to, f, nth = 0]: Parameters<typeof strike>): Promise<void> {
  const move = STRIKES.get(cardId);
  if (!move) return strike(look, from, to, f, nth);
  const at = to();
  if (at && !quiet()) await MOVES[move](from, to, at, f, nth);
}

// ---- many targets. Like `sweep`, each returns how long after the start every target is hit.

type Area = (from: Spot, spots: (Spot | null)[], targets: Struck[]) => number[];
interface Row { side: string | null; x: number; y: number; w: number; left: number; right: number; }
const rowsOf = (spots: (Spot | null)[], targets: Struck[]): Row[] => [...new Set(targets.map((t) => t.row))].filter((r) => r !== null).flatMap((r) => {
  const row = spots.filter((s, i): s is Spot => s !== null && targets[i].row === r);
  if (!row.length) return [];
  const [left, right] = [Math.min(...row.map((s) => s.x)) - row[0].w * 0.8, Math.max(...row.map((s) => s.x)) + row[0].w * 0.8];
  return [{ side: r, x: (left + right) / 2, y: row[0].y, w: row[0].w, left, right }];
});
const spread = (from: Spot, spots: (Spot | null)[], least: number, ms: number): number[] => {
  const far = spots.map((s) => (s ? Math.hypot(s.x - from.x, s.y - from.y) : 0));
  const most = Math.max(1, ...far);
  return far.map((d) => least + ms * d / most);
};
const each = (spots: (Spot | null)[], times: number[], then: (at: Spot, i: number) => unknown): number[] => {
  spots.forEach((s, i) => { if (s) after(times[i], () => then(s, i)); });
  return times;
};
// An explosion that spreads from its middle over everything.
const blast = (colors: Colors, power = 1): Area => (from, spots) => {
  const far = Math.max(from.w, ...spots.map((s) => (s ? Math.hypot(s.x - from.x, s.y - from.y) : 0)));
  explode(from, colors, power);
  void glow(from, far * 1.5, colors, 460);
  void ripple(from, far * 2.5, 460);
  scatter(60, () => { const a = random(0, Math.PI * 2); const v = far / 0.34 * random(0.6, 1.1); return { x: from.x, y: from.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: random(4, 9), life: random(0.25, 0.42), color: pick(colors) }; });
  return spread(from, spots, 40, 240);
};
const meteors = (row: Row, count: number, over: number, colors: Colors, size: number) => {
  for (let i = 0; i < count; i++) after(random(0, over), () => {
    const to = { x: mix(row.left, row.right, (i + Math.random()) / count), y: row.y + random(-0.4, 0.5) * row.w, w: row.w };
    const [vx, vy] = [-110, 900];
    const life = 0.24;
    void run(life * 1000, (t) => { if (t < 1) scatter(2, () => ({ x: to.x - vx * life * (1 - t), y: to.y - vy * life * (1 - t), vx: random(-15, 15), vy: random(-40, 10), r: random(0.4, 1) * size, life: 0.18, color: pick(colors) })); })
      .then(() => { if (field()) puff(to, 7, colors, { speed: 170, r: size * 0.7, pull: 260 }); });
  });
};
const EXTENTS: Record<AreaMove, Area> = {
  // Columns of fire break out of the ground, one after another along the row.
  flamestrike(_, spots, targets) {
    const [ms, first] = [360, 60];
    const rows = rowsOf(spots, targets);
    for (const row of rows) {
      const n = Math.max(3, Math.round((row.right - row.left) / (row.w * 0.62)));
      for (let i = 0; i < n; i++) after(first + ms * i / n, () => { const at = { x: mix(row.left, row.right, (i + 0.5) / n), y: row.y, w: row.w }; void geyser(at, FIRE, 560, random(2, 2.7)); flames(at, 1, 620); });
      quake(9, 520);
    }
    return spots.map((s, i) => { const row = rows.find((r) => r.side === targets[i].row); return s && row ? first + 60 + ms * (s.x - row.left) / (row.right - row.left) : first; });
  },
  blizzard(_, spots, targets) {
    for (const row of rowsOf(spots, targets)) {
      void show('cloud', { x: row.x, y: Math.max(40, row.y - row.w * 1.25), w: row.w }, Math.max(row.w * 3, row.right - row.left), 720, (t) => ({ sy: 0.45, sx: 1.1, o: 0.85 * Math.min(1, t * 6) * (1 - span(t, 0.7, 1)) }));
      const n = Math.round(26 * (row.right - row.left) / (row.w * 4)) + 10;
      for (let i = 0; i < n; i++) after(random(0, 380), () => {
        const size = random(0.22, 0.42) * row.w;
        const at = { x: random(row.left, row.right), y: row.y + random(-0.4, 0.55) * row.w, w: row.w };
        const el = spawn(SHARD);
        el.style.cssText = `width:${size * 1.9}px;height:${size * 0.76}px;filter:drop-shadow(0 0 5px #4aa8ff)`;
        void run(190, (t) => { const d = row.w * 2 * (1 - t); el.style.transform = `translate(${at.x - size * 0.95 + d * 0.3}px, ${at.y - size * 0.38 - d}px) rotate(107deg)`; }).then(() => { el.remove(); puff(at, 5, FROST, { speed: 150, r: 3.5, pull: 260 }); });
      });
    }
    return spots.map(() => 220 + random(0, 200));
  },
  arcaneExplosion(_, spots, targets) {
    const [row] = rowsOf(spots, targets);
    const mid: Spot = row ? { x: row.x, y: row.y, w: row.w } : spots.find((s) => s !== null) ?? { x: innerWidth / 2, y: innerHeight * 0.4, w: 95 };
    suck(mid, 26, ARCANE, 1.5, 0.16);
    const size = row ? Math.max(row.w * 3, row.right - row.left) : mid.w * 3;
    after(140, () => { void show('rune', mid, size * 1.15, 460, (t) => ({ s: mix(0.1, 1, slowing(t)), r: 70 * slowing(t), sy: 0.8, o: 1 - span(t, 0.35, 1) }), { light: '#a04bff', color: '#f0c8ff' }); void blast(ARCANE)(mid, spots, targets); });
    return spread(mid, spots, 160, 160);
  },
  holyNova(from, spots) {
    const size = Math.max(innerWidth, innerHeight) * 0.9;
    const rays = spawn('', 'cry');
    rays.style.cssText = `width:${size}px;height:${size}px`;
    void run(560, (t) => { rays.style.transform = `translate(${from.x - size / 2}px, ${from.y - size / 2}px) rotate(${20 * t}deg) scale(${mix(0.1, 1, slowing(t))})`; rays.style.opacity = String(0.75 * (1 - span(t, 0.3, 1))); }).then(() => rays.remove());
    void glow(from, unit(from) * 4, HOLY, 480);
    void ripple(from, size, 520);
    return spread(from, spots, 40, 220);
  },
  // The whole table burns: fel fire rains on both sides.
  hellfire(_, spots) {
    const all = field();
    if (all) meteors({ side: null, x: all.x, y: all.y, w: all.w / 7, left: all.x - all.w / 2, right: all.x + all.w / 2 }, 22, 420, HELL, 11);
    quake(12, 620);
    return each(spots, spots.map((_s, i) => 200 + (i % 4) * 70), (s) => geyser(s, HELL, 480, 1.7));
  },
  // A whole hand of knives, more of them than there are targets.
  knives(from, spots) {
    const hit = spots.filter((s): s is Spot => s !== null);
    const u = unit(hit[0] ?? from) / 95;
    for (const s of hit) for (const off of [-0.35, 0, 0.35]) {
      const at = { ...s, x: s.x + off * s.w * 1.3, y: s.y + (off ? s.w * 0.3 : 0) };
      void bolt(from, () => at, 230 + Math.abs(off) * 120, 'knife', { size: (off ? 22 : 34) * u, picture: KNIFE, trail: 0 });
    }
    return spots.map(() => 225);
  },
  bladeFlurry(from, spots) {
    void show('arc', from, unit(from) * 2.4, 320, (t) => ({ r: 720 * t, s: mix(0.5, 1.1, t), o: 1 - span(t, 0.6, 1) }), { color: '#fff', light: '#ffb14a' });
    return each(spots, spots.map((_, i) => 140 + i * 55), (s, i) => { void cut(s, i % 2 ? 40 : -30, METAL); after(60, () => cut(s, i % 2 ? -50 : 65, METAL, 1.6)); });
  },
  whirlwind(_, spots) {
    const all = field();
    if (!all) return spots.map(() => 0);
    const size = Math.min(all.w * 0.8, 520);
    for (const [i, s] of [1, 0.72, 0.46].entries()) void show('arc', all, size * s, 520, (t) => ({ r: 90 * i + 420 * t, s: mix(0.6, 1.1, slowing(t)), o: 0.9 * Math.min(1, t * 6) * (1 - span(t, 0.55, 1)) }), { color: i ? '#d5dbe0' : '#fff', light: '#ffb14a' });
    void show('sword', all, Math.min(size * 0.5, 260), 460, (t) => ({ r: 90 + 900 * inOut(t), o: Math.min(1, t * 6) * (1 - span(t, 0.7, 1)) }), { light: '#ffb14a', origin: '50% 92%' });
    return each(spots, spread(all, spots, 80, 220), (s) => slash(s));
  },
  fireBlast: blast(FIRE),
  shadowBlast: blast(GLOOM),
  arcaneBlast: blast(ARCANE, 1.5),
  dreamBlast: blast(['#f0ffe8', '#7dffb0', '#1f9a5a'], 1.3),
  // Clouds gather over the row first.
  storm(_, spots, targets) {
    for (const row of rowsOf(spots, targets)) for (const x of [0.2, 0.5, 0.8]) void show('cloud', { x: mix(row.left, row.right, x), y: Math.max(36, row.y - row.w * 1.2), w: row.w }, row.w * 2.4, 760, (t) => ({ x: (x - 0.5) * 30 * t, sy: 0.62, o: Math.min(1, t * 5) * (1 - span(t, 0.75, 1)) }), { light: '#5aa0ff' });
    return each(spots, spots.map((_, i) => 200 + i * 80), (s) => { zap({ x: s.x + random(-0.5, 0.5) * s.w, y: Math.max(20, s.y - s.w * 1.2), w: 0 }, s, 1.15); puff(s, 12, STORM, { speed: 300, r: 3 }); });
  },
  elements(from, spots, targets) {
    const times = EXTENTS.storm(from, spots, targets);
    quake(12, 700);
    return each(spots, times, (s, i) => geyser(s, [FIRE, WATER, EARTH][i % 3], 520, 2));
  },
  // Every minion lights up from within.
  lightbomb: (_, spots) => each(spots, spots.map((_s, i) => 90 + i * 45), (s) => { void pillar(s); void show('gem', s, unit(s) * 2, 420, (t) => ({ s: mix(0.2, 1.1, slowing(t)), r: 45 * t, o: 1 - span(t, 0.3, 1) }), { color: '#ffe27a', light: '#ffb52e' }); }),
  // Deathwing sets the world on fire.
  cataclysm(from, spots) {
    const all = field();
    quake(20, 900);
    explode(from, FIRE, 1.6);
    if (all) {
      const row = { side: null, x: all.x, w: all.w / 7, left: all.x - all.w / 2, right: all.x + all.w / 2 };
      for (const side of [-1, 1]) void pour(from, { x: all.x + side * all.w * 0.5, y: all.y, w: 110 }, 620, FIRE, { life: 0.34, spread: 0.2, wide: 1.7, r: 15, rate: 9 });
      meteors({ ...row, y: all.y }, 18, 520, FIRE, 13);
    }
    return each(spots, spread(from, spots, 220, 340), (s) => { void geyser(s, FIRE, 620, 2.4); flames(s, 3, 640); });
  },
  // Time runs out: darkness grows from the Doomsayer until it has everything.
  doomsday(from, spots) {
    const far = Math.max(from.w * 2, ...spots.map((s) => (s ? Math.hypot(s.x - from.x, s.y - from.y) + s.w : 0)));
    const dark = spawn('', 'dark');
    dark.style.cssText = `width:${far * 2}px;height:${far * 2}px`;
    void loom('skull', from, unit(from) * 1.5, GLOOM, 800, { rise: unit(from) * 0.4, color: '#ff3d1c' });
    void run(820, (t) => { dark.style.transform = `translate(${from.x - far}px, ${from.y - far}px) scale(${mix(0.05, 1.1, inOut(span(t, 0.1, 0.7)))})`; dark.style.opacity = String(1 - span(t, 0.72, 1)); }).then(() => dark.remove());
    suck({ ...from, w: 110 }, 60, SHADOW, 3, 0.5);
    after(480, () => quake(14, 460));
    return spread(from, spots, 260, 320);
  },
  // A cloud of dust with a fight in it.
  brawl(_, spots) {
    const all = field();
    if (!all) return spots.map(() => 0);
    const mid = { ...all, w: 95 };
    const wide = Math.min(all.w * 0.36, 280);
    let beats = 0;
    void run(820, (t) => {
      if (t < 0.85) scatter(4, () => ({ x: mid.x + random(-1, 1) * wide, y: mid.y + random(-0.5, 0.5) * wide, vx: random(-60, 60), vy: random(-70, 30), r: random(16, 34), grows: true, faint: true, life: random(0.35, 0.6), color: pick(['#e8dcc0', '#c9b48a', '#a08a68']) }));
      if (t * 8 < beats || t > 0.85) return;
      const at = { x: mid.x + random(-0.8, 0.8) * wide, y: mid.y + random(-0.4, 0.4) * wide, w: 95 };
      void show((['fist', 'star', 'sword', 'fist', 'gem'] as const)[beats++ % 5], at, random(58, 86), 300, (z) => ({ s: mix(0.4, 1.15, slowing(z)), r: random(-6, 6) + (beats % 2 ? 24 : -24), o: 1 - span(z, 0.5, 1) }), { color: '#ffb52e' });
      quake(8, 130);
    });
    return spots.map(() => 640);
  },
  thorns: (_, spots) => each(spots, spots.map((_s, i) => 60 + i * 40), (s) => { void thorns(s); puff({ ...s, y: s.y + s.w * 0.5 }, 12, LEAVES, { speed: 230, r: 5, pull: 260 }); }),
  // Tentacles take the weak.
  horror: (_, spots) => each(spots, spots.map((_s, i) => 250 + i * 35), (s) => suck(s, 14, SHADOW, 1, 0.18)).map((ms, i) => {
    const s = spots[i];
    if (s) for (const side of [-1, 1]) after(ms - 220, () => show('tentacle', { ...s, x: s.x + side * unit(s) * 0.42 }, unit(s) * 1.25, 560, (t) => ({ sx: side, sy: slowing(span(t, 0, 0.4)) * (1 - span(t, 0.72, 1)), r: -side * 16 * span(t, 0.2, 0.6) + 6 * Math.sin(t * 16) }), { origin: '50% 100%', light: '#7a2fc0' }));
    return ms;
  }),
  starfall(_, spots) {
    return each(spots, spots.map((_s, i) => i * 60), (s) => {
      const from = { x: s.x + s.w * 1.4, y: -30, w: s.w };
      void lob('star', from, () => s, 250, unit(s) * 0.6, { height: 0, spin: 1, colors: MOON, trail: 5 });
    }).map((ms) => ms + 250);
  },
  cone(from, spots) {
    const hit = spots.filter((s): s is Spot => s !== null);
    for (const s of hit) void pour(from, s, 340, FROST, { life: 0.26, spread: 0.1, wide: 0.6, r: 8, rate: 6 });
    for (const s of hit) after(230, () => show('snowflake', s, unit(s) * 1.4, 420, (t) => ({ s: mix(0.3, 1, slowing(t)), r: 50 * t, o: 1 - span(t, 0.4, 1) }), { light: '#4aa8ff' }));
    return spots.map(() => 240);
  },
  // One stroke through all of them.
  cleave(_, spots) {
    const hit = spots.filter((s): s is Spot => s !== null).sort((a, b) => a.x - b.x);
    if (!hit.length) return spots.map(() => 0);
    const [a, b] = [hit[0], hit.at(-1)!];
    const size = b.x - a.x + a.w * 2.2;
    void show('cut', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: size }, size, 380, (t) => ({ sx: slowing(span(t, 0, 0.6)), x: -size / 2 * (1 - slowing(span(t, 0, 0.6))), sy: Math.min(1, 260 / size), o: 1 - span(t, 0.5, 1) }), { light: '#ff5a4a' });
    return spots.map((s) => (s ? 40 + 130 * (s.x - a.x) / Math.max(1, b.x - a.x) : 0));
  },
  // The arrow lands in the one it is meant for, and then it goes off.
  explosiveShot(from, spots, targets) {
    const best = targets.reduce((most, t, i) => (spots[i] && t.f > (targets[most]?.f ?? -1) ? i : most), -1);
    const aim = spots[best];
    if (!aim) return spots.map(() => 0);
    void bolt(from, targets[best].place, 200, 'fire', { size: 44 * unit(aim) / 95, picture: ARROW, trail: 5 });
    after(260, () => { explode(aim, FIRE, 1.2); flames(aim, 3); });
    return spots.map((_, i) => (i === best ? 260 : 330));
  },
};

// Everything one card hits at once, in its own way if it has one.
export function sweepAs(cardId: string, look: Parameters<typeof sweep>[0], from: Spot, targets: Struck[]): number[] {
  const move = AREAS.get(cardId);
  return !move || quiet() ? sweep(look, from, targets) : EXTENTS[move](from, targets.map((t) => t.place()), targets);
}
export const hasArea = (cardId: string) => AREAS.has(cardId);

// ---- cards that hurt nothing

// What a cast may need to know of the table, from the caster's side.
export interface Stage { hero: Spot; foe: Spot; target: Spot | null; mine: Spot[]; theirs: Spot[]; deck: Spot | null; foeHand: Spot | null; foeWeapon: Spot | null; mana: Spot | null; }
type Cast = (s: Stage) => Promise<unknown> | void;
const onTarget = (picture: Picture, colors: Colors, how = {}): Cast => (s) => stamp(picture, s.target ?? s.hero, colors, how);
// A sign on each of the caster's minions, from left to right.
const onMine = (picture: Picture, colors: Colors, how = {}): Cast => async (s) => {
  s.mine.forEach((at, i) => after(i * 45, () => stamp(picture, at, colors, { size: 0.9, ...how })));
  await run(s.mine.length ? 240 + 45 * s.mine.length : 0, nothing);
};
const middle = (): Spot => { const all = field(); return { x: all?.x ?? innerWidth / 2, y: all?.y ?? innerHeight * 0.45, w: 95 }; };
const change = (picture: Picture, colors: Colors): Cast => async ({ target }) => {
  if (!target) return;
  void ruin('rune', target, colors, unit(target) * 1.9, 460, 140);
  void loom(picture, target, unit(target) * 1.05, colors, 560, { rise: unit(target) * 0.55 });
  suck(target, 22, colors, 1.4, 0.3);
  await run(330, nothing);
};
const shout = (colors: Colors): Cast => async ({ hero, mine }) => {
  for (let i = 0; i < 3; i++) after(i * 90, () => ripple(hero, unit(hero) * (3 + i * 1.6), 420));
  void glow(hero, unit(hero) * 2.6, colors, 420);
  quake(8, 420);
  mine.forEach((at) => after(180, () => puff(at, 14, colors, { speed: 190, r: 4, pull: -160 })));
  await run(290, nothing);
};
const PERFORMANCES: Record<CastMove, Cast> = {
  kings: onTarget('crown', GOLD),
  might: onTarget('fist', GOLD),
  wisdom: onTarget('book', HOLY),
  protection: onTarget('hand', HOLY),
  markOfTheWild: onTarget('paw', LEAVES),
  shieldWord: onTarget('shield', HOLY),
  divineSpirit: onTarget('wings', HOLY, { size: 1.6 }),
  async innerFire({ target }) { if (!target) return; flames(target, 4, 560); void glow(target, unit(target) * 2, HOLY, 420); motes(target, 18, HOLY); await run(230, nothing); },
  velen: onTarget('gem', ARCANE, { size: 1.4, turn: 180 }),
  coldBlood: onTarget('dagger', BLOOD),
  rockbiter: onTarget('fist', EARTH, { size: 1.3 }),
  async windfury({ target }) {
    if (!target) return;
    for (const [i, s] of [1.9, 1.45, 1.05].entries()) void show('arc', target, unit(target) * s, 560, (t) => ({ r: (i % 2 ? -1 : 1) * 720 * t, sy: 0.8, s: mix(0.7, 1.15, t), o: Math.min(1, t * 6) * (1 - span(t, 0.6, 1)) }), { color: '#eaffff', light: '#7fd8ff' });
    await run(260, nothing);
  },
  async totem(s) {
    for (const at of s.target ? [s.target] : s.mine) { void loom('totem', at, unit(at) * 1.15, WATER, 620, { rise: unit(at) * 0.35 }); motes(at, 16, WATER); }
    await run(300, nothing);
  },
  champion: onTarget('sword', GOLD, { size: 1.5 }),
  // The sword breaks: it turns upside down and drops away.
  async humility({ target }) {
    if (!target) return;
    void show('sword', target, unit(target) * 1.2, 620, (t) => ({ r: 180 * inOut(span(t, 0.1, 0.5)), y: unit(target) * 0.7 * span(t, 0.5, 1) ** 2, o: Math.min(1, t * 6) * (1 - span(t, 0.65, 1)) }), { light: '#ffe27a' });
    await run(320, nothing);
  },
  huntersMark: ({ target }) => (target ? crosshair(() => target, 420) : undefined),
  async beast({ target }) { if (!target) return; await bite(target); void rake(target, BLOOD, 1.5); },
  async corruption({ target }) {
    if (!target) return;
    for (const side of [-1, 1]) void show('tentacle', { ...target, x: target.x + side * unit(target) * 0.45 }, unit(target) * 1.1, 640, (t) => ({ sx: side, sy: slowing(span(t, 0, 0.45)) * (1 - span(t, 0.7, 1)), r: 8 * Math.sin(t * 14) }), { origin: '50% 100%', light: '#7a2fc0' });
    void pour({ ...target, y: target.y + target.w * 0.6 }, target, 420, SHADOW, { life: 0.4, spread: 0.7, wide: 0.5, r: 7, rate: 3 });
    await run(340, nothing);
  },
  async overwhelming({ target }) { if (!target) return; suck(target, 26, HELL, 1.6, 0.26); await run(230, nothing); void geyser(target, HELL, 520, 2.2); void ruin('pentacle', target, HELL, unit(target) * 1.7, 420, 90); },
  rage: onTarget('axe', BLOOD, { size: 1.35, turn: -140 }),
  tentacles: (s) => PERFORMANCES.corruption(s),
  sheep: change('sheep', ARCANE),
  boar: change('boar', ARCANE),
  hex: change('mask', LEAVES),
  // The caster's gaze holds it, and a thread winds between them.
  async mindControl({ hero, target }) {
    if (!target) return;
    void loom('eye', { ...target, y: target.y - unit(target) * 0.2 }, unit(target) * 1.1, GLOOM, 640, { color: '#e08bff' });
    void helix(hero, () => target, target, GLOOM);
    void ruin('rune', target, GLOOM, unit(target) * 1.9, 520, -160);
    await run(420, nothing);
  },
  async banana({ hero, target }) { if (target) await lob('banana', hero, () => target, 380, unit(target) * 0.6, { spin: 2, colors: GOLD }); },
  hat: onTarget('hat', GOLD, { size: 1.05 }),
  handsOn: onTarget('hand', HOLY, { size: 1.3 }),
  async naturesTouch(s) { const at = s.target ?? s.hero; void leaves(s.hero === at ? { ...at, y: at.y - at.w * 2 } : s.hero, () => at); await stamp('leaf', at, LIFE); },
  async bloodlust({ hero, mine }) {
    void glow(hero, unit(hero) * 3, BLOOD, 460);
    for (const at of mine) { void stream(hero, at, 14, BLOOD, { life: 0.24, wide: 0.3 }); after(220, () => { flames(at, 2, 460); puff(at, 18, BLOOD, { speed: 230, r: 5, pull: -200 }); }); }
    quake(7, 420);
    await run(280, nothing);
  },
  async roar(s) { void rake(s.hero, GOLD, 1.8); void rake(s.hero, GOLD, 1.8, true); await shout(LEAVES)(s); },
  shout: onMine('shield', GOLD),
  async forest({ hero, mine }) {
    const at = middle();
    void leaves(hero, () => ({ ...at, w: 110 }));
    for (const m of mine) void leaves(hero, () => m);
    await run(290, nothing);
    for (const m of mine) motes(m, 12, LEAVES);
  },
  async evolve({ mine }) {
    for (const at of mine) void run(420, (t) => { if (t < 1) scatter(2, (i) => ({ x: at.x + Math.cos(t * 14 + i * Math.PI) * unit(at) * 0.5, y: at.y + at.w * mix(0.6, -0.6, t), vx: 0, vy: 0, r: 7, life: 0.4, color: i ? WATER[1] : LEAVES[1] })); });
    await run(380, nothing);
  },
  async bubbles() {
    const all = field();
    if (!all) return;
    for (let i = 0; i < 18; i++) after(random(0, 260), () => {
      const at = { x: all.x + random(-0.5, 0.5) * all.w, y: all.y + 120, w: 95 };
      void show('bubble', at, random(22, 62), 620, (t) => ({ y: -300 * t, x: 14 * Math.sin(t * 9 + i), s: t > 0.92 ? 1.4 : 1, o: 1 - span(t, 0.9, 1) }));
    });
    await run(420, nothing);
  },
  async smoke({ target }) { if (target) { smoke(target, 34); smoke(target, 14, SHADOW); } await run(200, nothing); },
  async conceal({ mine }) { for (const at of mine) { smoke(at, 26); smoke(at, 10, SHADOW); } await run(220, nothing); },
  async vanish({ mine, theirs, hero }) {
    void lob('ball', hero, middle, 200, 26, { height: 0.2 });
    await run(200, nothing);
    smoke(middle(), 40);
    for (const at of [...mine, ...theirs]) smoke(at, 22);
    await run(260, nothing);
  },
  // Frost runs outward over the enemy's side.
  async nova({ hero, foe, theirs }) {
    const from = theirs.length ? { x: theirs.reduce((sum, s) => sum + s.x, 0) / theirs.length, y: theirs[0].y, w: 110 } : { ...foe, w: 110 };
    stream(hero, from, 24, FROST, { life: 0.18 });
    await run(170, nothing);
    void show('snowflake', from, Math.max(260, theirs.length * 90), 560, (t) => ({ s: mix(0.1, 1, slowing(t)), r: 60 * slowing(t), sy: 0.8, o: 1 - span(t, 0.4, 1) }), { light: '#4aa8ff' });
    void blast(FROST)(from, theirs, []);
    await run(150, nothing);
  },
  chill: onTarget('snowflake', FROST),
  // The scales swing and come to rest level.
  async equality() {
    const at = { ...middle(), w: 110 };
    const size = Math.min(innerHeight * 0.36, 250);
    const tilt = (t: number) => 26 * Math.cos(t * 13) * (1 - span(t, 0, 0.62)) ** 1.4;
    const fade = (t: number) => Math.min(1, t * 6) * (1 - span(t, 0.78, 1));
    const light = { light: '#ffb52e' };
    void show('scales', { ...at, y: at.y + size * 0.26 }, size, 800, (t) => ({ o: fade(t) }), light);
    void show('beam', at, size, 800, (t) => ({ r: tilt(t), y: 0, o: fade(t) }), light);
    for (const side of [-1, 1]) void show('pan', at, size * 0.42, 800, (t) => { const a = tilt(t) * Math.PI / 180; return { x: side * Math.cos(a) * size * 0.42, y: side * Math.sin(a) * size * 0.42 + size * 0.19, o: fade(t) }; }, light);
    await run(560, nothing);
    void glow(at, size * 1.6, HOLY, 420);
    void ripple(at, size * 2, 420);
  },
  async dispel({ hero, theirs }) { for (const at of theirs) { void stream(hero, at, 12, HOLY, { life: 0.22 }); void ruin('rune', at, HOLY, unit(at) * 1.7, 420, 120); } await run(260, nothing); },
  async flareUp({ hero }) {
    const top = { ...middle(), y: innerHeight * 0.2 };
    await bolt(hero, () => top, 280, 'fire', { size: 20, trail: 5 });
    explode(top, FIRE, 1.3);
    scatter(60, () => ({ x: top.x + random(-0.4, 0.4) * innerWidth, y: top.y + random(-30, 60), vx: random(-20, 20), vy: random(40, 160), r: random(2, 4), life: random(0.5, 1), color: pick(FIRE) }));
    await run(160, nothing);
  },
  // Knocked on the head: it sees stars.
  async dizzy({ target }) {
    if (!target) return;
    const u = unit(target);
    void slammed(target, METAL);
    for (let i = 0; i < 4; i++) void show('star', { ...target, y: target.y - u * 0.5 }, u * 0.3, 620, (t) => { const a = t * 9 + i * Math.PI / 2; return { x: Math.cos(a) * u * 0.55, y: Math.sin(a) * u * 0.16, o: Math.min(1, t * 6) * (1 - span(t, 0.7, 1)), s: 1 + 0.25 * Math.sin(a) }; });
    await run(380, nothing);
  },
  async book({ hero, deck }) {
    const at = { ...hero, y: hero.y + (hero.y > innerHeight / 2 ? -1 : 1) * unit(hero) * 1.05 };
    void show('book', at, unit(hero) * 1.2, 720, (t) => ({ sx: mix(0.05, 1, slowing(span(t, 0, 0.35))), y: 5 * Math.sin(t * 8), o: Math.min(1, t * 5) * (1 - span(t, 0.75, 1)) }), { light: '#a04bff' });
    await run(230, nothing);
    motes(at, 20, ARCANE);
    if (deck) void pour(at, deck, 260, ARCANE, { life: 0.36, wide: 0.4, r: 4, rate: 4 });
    await run(210, nothing);
  },
  async sprint({ hero, deck }) {
    const y = hero.y;
    scatter(40, () => { const v = random(1500, 2600); return { x: hero.x - random(0, 380), y: y + random(-0.6, 0.6) * unit(hero), vx: v, vy: 0, r: random(1.5, 3.5), life: random(0.2, 0.4), color: pick(METAL) }; });
    puff({ ...hero, y: y + unit(hero) * 0.5 }, 22, EARTH, { speed: 180, r: 10, grows: true });
    if (deck) stream(hero, deck, 20, METAL, { life: 0.22 });
    await run(210, nothing);
  },
  async mana({ hero, mana }) {
    const at = mana ?? hero;
    stream(hero, at, 26, STORM, { life: 0.3, wide: 0.3 });
    await run(260, nothing);
    void show('gem', at, 90, 460, (t) => ({ s: mix(0.2, 1, slowing(t)), r: 90 * t, o: 1 - span(t, 0.4, 1) }), { color: '#5aa0ff', light: '#5aa0ff' });
    puff({ ...at, w: 95 }, 18, STORM, { speed: 190, r: 3 });
  },
  async growth({ hero, mana }) {
    const at = mana ?? hero;
    void leaves(hero, () => ({ ...at, w: 90 }));
    await run(260, nothing);
    void show('leaf', at, 70, 520, (t) => ({ s: mix(0.1, 1.1, slowing(span(t, 0, 0.5))), r: -40 * (1 - slowing(t)), o: 1 - span(t, 0.6, 1) }), { light: '#8ddf4a', origin: '10% 90%' });
    puff({ ...at, w: 95 }, 18, LEAVES, { speed: 170, r: 4 });
  },
  async thief({ hero, foeHand, foe }) {
    const at = { ...(foeHand ?? foe), w: 95 };
    void loom('eye', at, 95, GLOOM, 560, { color: '#e08bff' });
    await run(230, nothing);
    void pour(at, hero, 280, GLOOM, { life: 0.36, wide: 0.3, r: 5, rate: 4 });
    await run(230, nothing);
  },
  // Footprints lead to the deck.
  async tracks({ hero, deck }) {
    if (!deck) return;
    const angle = Math.atan2(deck.y - hero.y, deck.x - hero.x);
    for (let i = 0; i < 7; i++) after(i * 48, () => {
      const [z, side] = [(i + 1) / 8, i % 2 ? 1 : -1];
      void show('paw', { x: mix(hero.x, deck.x, z) - Math.sin(angle) * side * 11, y: mix(hero.y, deck.y, z) + Math.cos(angle) * side * 11, w: 30 }, 30, 620, (t) => ({ r: angle * 180 / Math.PI + 90, s: mix(1.4, 1, span(t, 0, 0.15)), o: 1 - span(t, 0.55, 1) }), { color: '#ffe0a0', light: '#8a5a2c' });
    });
    await run(380, nothing);
  },
  shieldBlock: ({ hero }) => closePlates(hero),
  bravery: async ({ hero }) => { void show('sword', hero, unit(hero) * 1.7, 520, (t) => ({ r: mix(-70, 40, inOut(span(t, 0, 0.6))), o: Math.min(1, t * 6) * (1 - span(t, 0.65, 1)) }), { light: '#ffb14a', origin: '50% 92%' }); motes(hero, 16, FIRE); await run(270, nothing); },
  async horn({ hero }) {
    const at = { ...hero, y: hero.y + (hero.y > innerHeight / 2 ? -1 : 1) * unit(hero) * 0.9 };
    void show('horn', at, unit(hero) * 1.15, 620, (t) => ({ r: -14 + 5 * Math.sin(t * 40) * (1 - t), s: mix(0.6, 1, slowing(span(t, 0, 0.3))), o: Math.min(1, t * 6) * (1 - span(t, 0.75, 1)) }), { light: '#ffcf5a' });
    for (let i = 0; i < 3; i++) after(120 + i * 90, () => ripple(at, unit(hero) * 2.8, 360));
    await run(330, nothing);
  },
  async treeOfLife({ hero, foe, mine, theirs }) {
    const at = middle();
    const size = Math.min(innerHeight * 0.6, 430);
    void show('tree', { ...at, y: at.y - size * 0.1 }, size, 1150, (t) => ({ s: mix(0.05, 1, slowing(span(t, 0, 0.5))), o: 1 - span(t, 0.75, 1) }), { origin: '50% 100%', light: '#8dff7a' });
    await run(560, nothing);
    for (const s of [hero, foe, ...mine, ...theirs]) stream(at, s, 14, LIFE, { life: 0.36, wide: 0.4 });
    void ripple(at, size * 1.8, 520);
    await run(260, nothing);
  },
  async shadowform({ hero }) { suck(hero, 50, SHADOW, 2, 0.42); void ruin('rune', hero, GLOOM, unit(hero) * 2.1, 620, -200); await run(420, nothing); smoke(hero, 26, SHADOW); void glow(hero, unit(hero) * 2.4, SHADOW, 480); },
  // The spell breaks on a rune in the middle.
  async counterspell() {
    const at = { ...middle(), w: 110 };
    void show('rune', at, 230, 560, (t) => ({ s: mix(1.7, 1, slowing(span(t, 0, 0.4))) * mix(1, 1.5, span(t, 0.55, 1)), r: 60 * t, o: Math.min(1, t * 6) * (1 - span(t, 0.55, 1)) }), { light: '#a04bff', color: '#f0c8ff' });
    await run(300, nothing);
    explode(at, ARCANE, 1.1);
  },
  async iceBlock({ hero }) { void PERFORMANCES.iceBarrier({ hero } as Stage); void show('snowflake', hero, unit(hero) * 2.6, 760, (t) => ({ s: mix(0.2, 1, slowing(span(t, 0, 0.4))), r: 40 * t, o: 1 - span(t, 0.6, 1) }), { light: '#4aa8ff' }); quake(9, 360); await run(420, nothing); },
  async iceBarrier({ hero }) {
    suck(hero, 34, FROST, 1.8, 0.22);
    await run(210, nothing);
    void show('shield', hero, unit(hero) * 1.6, 560, (t) => ({ s: mix(1.3, 1, slowing(span(t, 0, 0.3))), o: 0.85 * (1 - span(t, 0.5, 1)) }), { light: '#4aa8ff' });
    void glow(hero, unit(hero) * 2.4, FROST, 420);
    puff(hero, 26, FROST, { speed: 280, r: 4, pull: 260 });
    await run(160, nothing);
  },
  async freezingTrap({ target }) { if (target) await MOVES.lance({ ...target, y: target.y - target.w }, () => target, target, 0, 0); },
  bearTrap: ({ target, foe }) => bite(target ?? foe),
  async mirror({ hero }) {
    const at = hero;
    for (const side of [-1, 1]) void show('gem', at, unit(at) * 1.1, 420, (t) => ({ x: side * unit(at) * 1.2 * slowing(t), r: 90 * t, o: 1 - span(t, 0.5, 1) }), { color: '#a8e4ff', light: '#4aa8ff' });
    void glow(at, unit(at) * 2, FROST, 380);
    await run(240, nothing);
  },
  // Loatheb: spores settle on the enemy's hand.
  async spores({ hero, foe, foeHand }) {
    const to = foeHand ?? foe;
    for (let i = 0; i < 8; i++) after(i * 35, () => lob('spore', hero, () => ({ ...to, x: to.x + random(-50, 50), y: to.y + random(-20, 20) }), 420, random(16, 30), { height: random(0.05, 0.3), spin: 1, colors: LEAVES }));
    await run(480, nothing);
    smoke({ ...to, w: 95 }, 20, LEAVES);
  },
  async bananas({ hero, foe, foeHand }) { const to = foeHand ?? foe; for (const wait of [0, 120]) after(wait, () => lob('banana', hero, () => to, 420, 46, { spin: 2, colors: GOLD })); await run(500, nothing); },
  async acid({ hero, foeWeapon }) { if (!foeWeapon) return; await pour(hero, foeWeapon, 260, FEL, { life: 0.26, wide: 0.3, r: 8, rate: 6 }); smoke(foeWeapon, 18, FEL); puff(foeWeapon, 20, FEL, { speed: 170, pull: 420, r: 5 }); },
  async rock({ hero }) {
    for (let i = 0; i < 9; i++) after(i * 55, () => {
      const a = random(-2.7, -0.4);
      void show('note', hero, random(26, 46), 620, (t) => ({ x: Math.cos(a) * 200 * t, y: Math.sin(a) * 170 * t, r: 18 * Math.sin(t * 9 + i), o: 1 - span(t, 0.6, 1) }), { color: pick([ARCANE[1], GOLD[1], FIRE[1]]), light: '#ffcf5a' });
    });
    quake(7, 520);
    await run(460, nothing);
  },
};

// Resolves when what the card does should show, or at once for a card without an animation of its own.
export async function perform(cardId: string, stage: () => Stage | null): Promise<boolean> {
  const move = CASTS.get(cardId);
  if (!move || quiet()) return false;
  const now = stage();
  if (!now) return false;
  await PERFORMANCES[move](now);
  return true;
}

// ---- minions that another card brings

const UNCUT = 'inset(-10% -10% -12% -10%)';
const ENTRIES: Record<ArrivalMove, (find: Find, at: Spot) => void> = {
  grow(find, at) {
    sustain(find, [{ transform: 'translateY(60%) scale(.5)', clipPath: 'inset(-10% -10% 62% -10%)' }, { transform: 'translateY(-6%) scale(1.06)', clipPath: UNCUT, offset: 0.75 }, { transform: 'none', clipPath: UNCUT }], 420);
    puff({ ...at, y: at.y + at.w * 0.5 }, 16, LEAVES, { speed: 200, r: 5, pull: 220 });
    puff({ ...at, y: at.y + at.w * 0.5 }, 10, EARTH, { speed: 150, r: 6, pull: 320 });
  },
  spirit(find, at) {
    sustain(find, [{ opacity: 0, scale: 1.4, filter: 'brightness(3) hue-rotate(160deg) blur(6px)' }, { opacity: 0.8, scale: 0.95, filter: 'brightness(1.9) hue-rotate(120deg) blur(1px)', offset: 0.6 }, { opacity: 1, scale: 1, filter: 'none' }], 620);
    motes(at, 26, WATER);
    void glow(at, at.w * 2, WATER, 520);
  },
  rush(find, at) {
    sustain(find, [{ translate: '-230% 0', opacity: 0, rotate: '-6deg' }, { translate: '9% 0', opacity: 1, rotate: '5deg', offset: 0.7 }, { translate: '0 0', rotate: '0deg' }], 360);
    void run(260, (t) => { if (t < 1) scatter(2, () => ({ x: at.x - at.w * 2.1 * (1 - t), y: at.y + at.w * 0.5, vx: random(-90, -20), vy: -random(10, 70), r: random(5, 10), grows: true, faint: true, life: 0.45, color: pick(EARTH) })); });
  },
  split(find, at) {
    sustain(find, [{ opacity: 0, transform: 'perspective(500px) rotateY(110deg)', filter: 'brightness(3)' }, { opacity: 0.9, transform: 'perspective(500px) rotateY(-16deg)', filter: 'brightness(1.8)', offset: 0.7 }, { opacity: 1, transform: 'none', filter: 'none' }], 460);
    puff(at, 22, FROST, { speed: 200, r: 3.4, from: at.w * 0.4 });
  },
  inLight(find, at) {
    void pillar(at);
    sustain(find, [{ opacity: 0, translate: '0 -35%', filter: 'brightness(3)' }, { opacity: 1, translate: '0 0', filter: 'brightness(1.7)', offset: 0.7 }, { filter: 'none' }], 380);
  },
  portal(find, at) {
    void ruin('pentacle', at, HELL, at.w * 1.6, 480, 140);
    sustain(find, [{ scale: 0, rotate: '-200deg', filter: 'brightness(3)' }, { scale: 1.16, rotate: '8deg', offset: 0.75 }, { scale: 1, rotate: '0deg', filter: 'none' }], 440);
    puff(at, 18, HELL, { speed: 190, r: 4.5, pull: -160 });
  },
  emerge(find, at) {
    sustain(find, [{ transform: 'translateY(75%)', clipPath: 'inset(-10% -10% 78% -10%)', filter: 'brightness(.3)' }, { transform: 'translateY(-10%)', clipPath: UNCUT, filter: 'brightness(.8)', offset: 0.7 }, { transform: 'none', clipPath: UNCUT, filter: 'none' }], 480);
    puff({ ...at, y: at.y + at.w * 0.5 }, 24, SHADOW, { speed: 190, r: 7, grows: true });
  },
  splash(find, at) {
    sustain(find, [{ translate: '0 70%', scale: '.6 .6', opacity: 0 }, { translate: '0 -28%', scale: '.92 1.12', opacity: 1, offset: 0.55 }, { translate: '0 0', scale: '1.1 .9', offset: 0.85 }, { scale: '1 1' }], 460);
    puff({ ...at, y: at.y + at.w * 0.5 }, 26, WATER, { speed: 300, r: 5, pull: 560 });
  },
  swoop(find, at) {
    sustain(find, [{ translate: '130% -190%', scale: 0.5, opacity: 0, rotate: '35deg' }, { translate: '-8% 6%', scale: 1.08, opacity: 1, rotate: '-6deg', offset: 0.75 }, { translate: '0 0', scale: 1, rotate: '0deg' }], 440);
    after(300, () => puff(at, 12, FIRE, { speed: 160, r: 4 }));
  },
  ooze(find, at) {
    sustain(find, [{ scale: '1.6 .1', translate: '0 45%' }, { scale: '.8 1.25', translate: '0 -8%', offset: 0.45 }, { scale: '1.14 .88', translate: '0 4%', offset: 0.7 }, { scale: '1 1', translate: '0 0' }], 520);
    puff({ ...at, y: at.y + at.w * 0.4 }, 20, FEL, { speed: 210, r: 6, pull: 520 });
  },
  drift(find, at) {
    const side = Math.random() < 0.5 ? -1 : 1;
    sustain(find, [{ opacity: 0, translate: `${side * 60}% -110%`, scale: 0.5, filter: 'brightness(3)' }, { opacity: 0.9, translate: `${-side * 18}% -30%`, scale: 0.9, filter: 'brightness(2)', offset: 0.55 }, { opacity: 1, translate: '0 0', scale: 1, filter: 'none' }], 620, 'ease-in-out');
    motes(at, 12, FROST);
  },
  // Bolted together on the spot.
  assemble(find, at) {
    sustain(find, [{ scale: 0.4, rotate: '-40deg', opacity: 0 }, { scale: 1.12, rotate: '9deg', opacity: 1, offset: 0.35 }, { scale: 0.95, rotate: '-7deg', filter: 'brightness(1.8)', offset: 0.6 }, { scale: 1.04, rotate: '3deg', offset: 0.8 }, { scale: 1, rotate: '0deg', filter: 'none' }], 480);
    void show('saw', at, at.w * 1.3, 420, (t) => ({ r: 300 * t, s: mix(0.5, 1, t), o: 0.7 * (1 - t) }));
    puff(at, 18, FIRE, { speed: 280, r: 2.6, pull: 460 });
  },
};
export function arriveAs(cardId: string, find: Find): boolean {
  const move = ARRIVALS.get(cardId);
  const at = spotOf(find());
  if (!move || !at || quiet()) return false;
  ENTRIES[move](find, at);
  return true;
}
