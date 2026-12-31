// Spells and effects, drawn on the same layer as the card movements.
import { BUBBLE, HERO_ICE, ICE } from './art';
import type { Look } from './looks';
import {
  actor, CARD, fly, hold, inOut, layer, MINION, mix, part, present, quake, random, ripple, run, scatter, shatter, slash, slowing, spawn, spotOf, sustain, tempo,
  type Place, type Spot,
} from './motion';

export type Colors = [string, string, string];
export const COLORS: Record<Look, Colors> = {
  fire: ['#fff3b0', '#ffb52e', '#ff5a1c'], frost: ['#ffffff', '#a8e4ff', '#4aa8ff'], arcane: ['#ffffff', '#e7b0ff', '#a04bff'],
  holy: ['#fffbe0', '#ffe27a', '#ffb52e'], shadow: ['#d9a0ff', '#8a3fd0', '#2a0f4a'], nature: ['#f0ffd0', '#8ddf4a', '#2f8a3a'],
  lightning: ['#ffffff', '#bfe8ff', '#5aa0ff'], fel: ['#f3ffc0', '#86f52e', '#2a8f12'],
  arrow: ['#ffffff', '#d5dbe0', '#8d99a3'], knife: ['#ffffff', '#d5dbe0', '#8d99a3'], slash: ['#ffffff', '#d5dbe0', '#8d99a3'],
};
export const LIFE: Colors = ['#f4ffd8', '#8dff7a', '#ffe27a'];
export const GOLD: Colors = ['#ffffff', '#ffe27a', '#ffb52e'];
export const GLOOM: Colors = ['#f0d0ff', '#a04be0', '#4a1478'];
const SMOKE: Colors = ['#ffd9ff', '#e88bff', '#b76be0'];
export const HELL: Colors = ['#f6ffb0', '#9dff4a', '#ff7a1c'];

export const pick = (colors: Colors) => colors[Math.floor(Math.random() * 3)];
export const quiet = () => tempo.calm;
export type Find = () => HTMLElement | null | undefined;

export function puff(at: Spot, count: number, colors: Colors, { speed = 200, r = 4, pull = 0, life = 0.55, grows = false, from = 0 } = {}): void {
  const size = Math.min(1, at.w / 95);
  scatter(count, () => {
    const a = random(0, Math.PI * 2);
    const v = random(speed * 0.2, speed) * size;
    return { x: at.x + Math.cos(a) * from, y: at.y + Math.sin(a) * from, vx: Math.cos(a) * v, vy: Math.sin(a) * v, pull, r: random(r * 0.4, r) * size, life: random(life * 0.5, life), grows, color: pick(colors) };
  });
}

// Sparks that rise around something good.
export function motes(at: Spot, count: number, colors: Colors): void {
  scatter(count, () => ({ x: at.x + random(-0.6, 0.6) * at.w, y: at.y + random(0.1, 0.75) * at.w, vx: random(-14, 14), vy: -random(50, 190), r: random(1.5, 4.5), life: random(0.45, 1), color: pick(colors) }));
}

export async function glow(at: Spot, size: number, colors: Colors, ms: number, grow = 1.3): Promise<void> {
  if (quiet()) return;
  const el = spawn('', 'orb');
  el.style.cssText = `width:${size}px;height:${size}px;background:radial-gradient(circle,${colors[0]},${colors[1]} 35%,${colors[2]}66 58%,#0000 72%)`;
  await run(ms, (t) => {
    el.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px) scale(${mix(0.2, grow, slowing(t))})`;
    el.style.opacity = String(1 - slowing(t));
  });
  el.remove();
}

// A cast card flares in the colour of its magic and is gone.
export const FLARE = 130;
export async function castCard(face: string, at: Spot, look: Look): Promise<void> {
  const card = actor(face, at.w, CARD);
  if (tempo.calm) await run(250, (t) => card.put(at, 1 - t));
  else {
    void glow(at, at.w * 2.2, COLORS[look], 300);
    puff(at, 20, COLORS[look], { speed: 260, r: 3.5 });
    await run(FLARE, (t) => {
      card.put({ ...at, w: at.w * mix(1, 0.3, slowing(t)) }, 1 - slowing(t));
      card.el.style.filter = `brightness(${mix(1, 4, t)})`;
    });
  }
  card.el.remove();
}

export const SHARD = '<svg viewBox="0 0 100 40" width="100%" height="100%"><path d="M0 20 30 6 100 20 30 34z" fill="#a8e4ff"/><path d="M0 20 30 6 100 20z" fill="#fff"/></svg>';
export const ARROW = '<svg viewBox="0 0 100 40" width="100%" height="100%"><path d="M6 20h72" stroke="#b07a3c" stroke-width="5"/><path d="M100 20 74 8l6 12-6 12z" fill="#e6ebef"/><path d="M4 8l16 12L4 32l4-12zM16 9l12 11-12 11 4-11z" fill="#c8412e"/></svg>';
export const KNIFE = '<svg viewBox="0 0 100 40" width="100%" height="100%"><path d="M34 10h34l32 10-32 10H34z" fill="#e6ebef"/><path d="M34 20h66L68 30H34z" fill="#9aa6b0"/><path d="M28 6h7v28h-7z" fill="#c9a04a"/><path d="M2 14h26v12H2z" fill="#6b4a2a"/></svg>';
const LEAF = '<svg viewBox="0 0 40 40" width="100%" height="100%"><path d="M4 36Q2 8 36 4 38 32 4 36z" fill="#7fd14a"/><path d="M4 36 28 12" stroke="#e4ffb8" stroke-width="2.5"/></svg>';

// Something flies to its target. `bend` curves the path, `spin` turns it on the way, and `picture` replaces the ball of light.
export async function bolt(from: Spot, to: Place, ms: number, look: Look, { size = 30, bend = 0, trail = 2, picture = '', spin = 0 } = {}): Promise<void> {
  const goal = to();
  if (!goal || tempo.calm) return;
  const colors = COLORS[look];
  const [w, h] = picture ? [size * 1.9, size * 0.76] : [size * 1.6, size * 1.6];
  const el = spawn(picture);
  const core = look === 'shadow' ? '#12041f 0 16%,#5a1f96 34%,#c58bffcc 47%,#7a2fc055 58%,#0000 70%' : `${colors[0]} 0 18%,${colors[1]} 34%,${colors[2]}99 52%,#0000 70%`;
  el.style.cssText = `width:${w}px;height:${h}px;filter:drop-shadow(0 0 ${size * 0.3}px ${colors[2]});${picture ? '' : `border-radius:50%;background:radial-gradient(circle,${core})`}`;
  let last = { x: from.x, y: from.y };
  let turn = Math.atan2(goal.y - from.y, goal.x - from.x);
  await run(ms, (raw) => {
    const end = to() ?? goal;
    const t = raw * raw * 0.55 + raw * 0.45;
    const [dx, dy] = [end.x - from.x, end.y - from.y];
    const mid = { x: from.x + dx / 2 - dy * bend, y: from.y + dy / 2 + dx * bend };
    const x = (1 - t) ** 2 * from.x + 2 * t * (1 - t) * mid.x + t * t * end.x;
    const y = (1 - t) ** 2 * from.y + 2 * t * (1 - t) * mid.y + t * t * end.y;
    if (Math.hypot(x - last.x, y - last.y) > 0.5) turn = Math.atan2(y - last.y, x - last.x);
    el.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${turn + spin * (1 - raw)}rad)`;
    if (raw < 1) scatter(trail, () => {
      const back = Math.random();
      return { x: mix(last.x, x, back) + random(-0.2, 0.2) * size, y: mix(last.y, y, back) + random(-0.2, 0.2) * size, vx: random(-25, 25), vy: random(-25, 25), r: random(0.12, 0.34) * size, life: random(0.15, 0.38), color: pick(colors) };
    });
    last = { x, y };
  });
  el.remove();
}

export async function pillar(at: Spot): Promise<void> {
  const [w, h] = [at.w * 1.5, at.y + at.w * 0.6];
  const el = spawn('', 'pillar');
  el.style.cssText = `width:${w}px;height:${h}px`;
  scatter(16, () => ({ x: at.x + random(-0.5, 0.5) * w, y: random(0, at.y), vx: 0, vy: random(200, 500), r: random(1.5, 4), life: random(0.2, 0.4), color: pick(COLORS.holy) }));
  const put = (sx: number, sy: number, opacity: number) => { el.style.transform = `translate(${at.x - w / 2}px, 0) scale(${sx}, ${sy})`; el.style.opacity = String(opacity); };
  await run(180, (t) => put(mix(1.5, 1.1, t), t * t, mix(0.3, 1, t)));
  void run(300, (t) => put(mix(1.1, 0.12, slowing(t)), 1, 1 - t)).then(() => el.remove());
}

// Lightning is there at once, twitches twice and fades. Its path is new every time.
export function zap(from: Spot, to: Spot, size = 1): void {
  if (quiet()) return;
  const el = spawn('');
  el.style.cssText = `width:${innerWidth}px;height:${innerHeight}px;filter:drop-shadow(0 0 7px #5aa0ff)`;
  type P = [number, number];
  const jagged = (a: P, b: P, steps: number): P[] => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const off = i && i < steps ? random(-0.07, 0.07) : 0;
      return [mix(a[0], b[0], i / steps) - (b[1] - a[1]) * off * Math.min(1, 500 / length), mix(a[1], b[1], i / steps) + (b[0] - a[0]) * off];
    });
  };
  const path = (points: P[]) => `M${points.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}`;
  const reach = Math.hypot(to.x - from.x, to.y - from.y) * 0.17;
  const strike = () => {
    const main = jagged([from.x, from.y], [to.x, to.y], 9);
    const twigs = [3, 6].map((i) => {
      const a = Math.atan2(to.y - from.y, to.x - from.x) + random(-1, 1);
      return path(jagged(main[i], [main[i][0] + Math.cos(a) * reach, main[i][1] + Math.sin(a) * reach], 4));
    }).join('');
    el.innerHTML = `<svg width="100%" height="100%" fill="none" stroke-linejoin="round"><path d="${twigs}" stroke="#9fd0ff" stroke-width="${2 * size}"/><path d="${path(main)}" stroke="#6fb4ff" stroke-width="${8 * size}" opacity=".7"/><path d="${path(main)}" stroke="#fff" stroke-width="${3.4 * size}"/></svg>`;
  };
  strike();
  let shown = 0;
  void run(300, (t) => {
    const n = Math.min(2, Math.floor(t * 3));
    if (n > shown) { shown = n; strike(); }
    el.style.opacity = String(1 - t * t);
  }).then(() => el.remove());
}

export async function leaves(from: Spot, to: Place): Promise<void> {
  const goal = to();
  if (!goal || tempo.calm) return;
  const w = Math.min(goal.w, 110) * 0.36;
  const swarm = Array.from({ length: 14 }, (_, i) => {
    const el = spawn(LEAF);
    el.style.cssText = `width:${w}px;height:${w}px;opacity:0`;
    return { el, lag: i * 0.026, phase: random(0, 6.28), side: random(-1, 1), size: random(0.65, 1.15), turn: random(0, 360) };
  });
  await run(280, (t) => {
    const end = to() ?? goal;
    const angle = Math.atan2(end.y - from.y, end.x - from.x);
    for (const leaf of swarm) {
      const q = Math.min(1, Math.max(0, (t - leaf.lag) / 0.64));
      const off = (Math.sin(q * 8 + leaf.phase) * 0.8 + leaf.side * 2.2 * Math.sin(q * Math.PI)) * w * (1 - q * 0.5);
      leaf.el.style.transform = `translate(${mix(from.x, end.x, q) - Math.sin(angle) * off - w / 2}px, ${mix(from.y, end.y, q) + Math.cos(angle) * off - w / 2}px) rotate(${leaf.turn + q * 500}deg) scale(${leaf.size})`;
      leaf.el.style.opacity = q > 0 && q < 1 ? '1' : '0';
    }
  });
  for (const leaf of swarm) leaf.el.remove();
}

const THORNS = [[10, -14, 34], [25, -9, 48], [41, -3, 40], [57, 4, 44], [74, 10, 50], [89, 15, 32]].map(([x, lean, h]) =>
  `<path d="M${x - 5} 60Q${x - 3} ${60 - h * 0.5} ${x + lean} ${60 - h}Q${x + 4 + lean * 0.2} ${60 - h * 0.45} ${x + 5} 60z" fill="#2c5a26" stroke="#9be066" stroke-width="1.2"/><path d="M${x + lean * 0.25 - 2} ${60 - h * 0.42}l${lean < 0 ? -7 : 7}-5 ${lean < 0 ? 5 : -5} 9z" fill="#2c5a26" stroke="#9be066" stroke-width=".8"/>`).join('');
export async function thorns(at: Spot): Promise<void> {
  const w = at.w * 1.7;
  const el = spawn(`<svg viewBox="0 0 100 60" width="100%" height="100%">${THORNS}</svg>`, 'thorns');
  el.style.cssText = `width:${w}px;height:${w * 0.6}px`;
  await run(620, (t) => {
    const up = t < 0.22 ? 1.1 * slowing(t / 0.22) : t < 0.6 ? mix(1.1, 1, (t - 0.22) / 0.38) : mix(1, 0.2, (t - 0.6) / 0.4);
    el.style.transform = `translate(${at.x - w / 2}px, ${at.y + at.w * 0.62 - w * 0.6}px) scale(1, ${up})`;
    el.style.opacity = String(1 - part(t, 0.6, 1));
  });
  el.remove();
}

// Carries damage to one target. Resolves as it lands. `nth` spreads missiles over different paths.
export async function strike(look: Look, from: Spot, to: Place, f: number, nth = 0): Promise<void> {
  const at = to();
  if (!at || quiet()) return;
  const scale = Math.min(1, at.w / 95);
  switch (look) {
    case 'fire': return bolt(from, to, mix(230, 300, f), look, { size: mix(18, 46, f) * scale, trail: Math.round(mix(2, 5, f)) });
    case 'fel': return bolt(from, to, 250, look, { size: mix(20, 44, f) * scale, trail: 4 });
    case 'shadow':
      await bolt(from, to, 260, look, { size: mix(22, 46, f) * scale, trail: 5, bend: 0.05 });
      scatter(26, () => {
        const a = random(0, Math.PI * 2);
        const far = at.w * random(0.9, 1.5);
        return { x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far, vx: -Math.cos(a) * far / 0.16, vy: -Math.sin(a) * far / 0.16, r: random(3, 6) * scale, life: 0.17, color: pick(COLORS.shadow) };
      });
      return;
    case 'frost': return bolt(from, to, 230, look, { size: mix(22, 40, f) * scale, picture: SHARD });
    case 'arcane': return bolt(from, to, 230, look, { size: mix(19, 42, f) * scale, bend: [0.2, -0.13, -0.2, 0.13][nth % 4], trail: 3 });
    case 'arrow': return bolt(from, to, 180, look, { size: 42 * scale, picture: ARROW, trail: 0 });
    case 'knife': return bolt(from, to, 180, look, { size: 32 * scale, picture: KNIFE, trail: 0, spin: 4 * Math.PI });
    case 'holy': return pillar(at);
    case 'nature':
      await leaves(from, to);
      void thorns(to() ?? at);
      return;
    case 'lightning': zap(from, at); return;
    case 'slash': void slash(at);
  }
}

// `f` is how hard it is hit.
export interface Struck { place: Place; row: string | null; f: number; }
// Damage to a whole side. Returns how long after the start each target is hit.
export function sweep(look: Look, from: Spot, targets: Struck[]): number[] {
  if (quiet()) return targets.map(() => 0);
  const spots = targets.map((t) => t.place());
  const after = (ms: number, then: () => void) => void run(ms, () => undefined).then(then);
  const rows = [...new Set(targets.map((t) => t.row))].filter((r) => r !== null);
  const inRow = (row: string) => spots.filter((s, i): s is Spot => s !== null && targets[i].row === row);
  switch (look) {
    case 'lightning': return spots.map((s, i) => { after(i * 90, () => { if (s) zap({ x: s.x + random(-0.6, 0.6) * s.w, y: 0, w: 0 }, s, 1.15); }); return i * 90; });
    case 'slash': return spots.map((s, i) => { after(i * 60, () => { if (s) void slash(s); }); return i * 60; });
    case 'arrow': case 'knife': return targets.map((t) => { void strike(look, from, t.place, 0); return 180; });
    case 'holy':
      for (const row of rows) void hallow(inRow(row));
      return targets.map(() => 180);
    default: {
      const reach = new Map(rows.map((row) => [row, wave(look, inRow(row))]));
      return spots.map((s, i) => { const at = targets[i].row; return at === null || !s ? (rows.length ? 190 : 0) : reach.get(at)!(s.x); });
    }
  }
}

export function wave(look: Look, row: Spot[]): (x: number) => number {
  const SWEEP = 380;
  const { w, y } = row[0];
  const [start, end] = [Math.min(...row.map((s) => s.x)) - w * 1.1, Math.max(...row.map((s) => s.x)) + w * 1.1];
  const colors = COLORS[look];
  const el = spawn('', 'wave');
  el.style.cssText = `width:${w * 1.3}px;height:${w * 2.1}px;background:radial-gradient(closest-side,${colors[0]},${colors[1]}cc 38%,${colors[2]}77 70%,#0000)`;
  void run(SWEEP, (t) => {
    const x = mix(start, end, t);
    el.style.transform = `translate(${x - w * 0.65}px, ${y - w * 1.05}px) scaleY(${1 + 0.1 * Math.sin(t * 50)})`;
    el.style.opacity = String(Math.max(0, Math.min(1, t * 8, (1 - t) * 8)));
    if (t < 1) scatter(6, () => ({ x: x + random(-0.3, 0.2) * w, y: y + random(-0.8, 0.9) * w, vx: random(-40, 120), vy: -random(60, 260), r: random(3, 9) * Math.min(1, w / 95), life: random(0.25, 0.6), color: pick(colors) }));
  }).then(() => el.remove());
  return (x) => SWEEP * (x - start) / (end - start);
}

// Holy ground: the light rises under the whole row.
async function hallow(row: Spot[]): Promise<void> {
  const { w, y } = row[0];
  const x = row.reduce((sum, s) => sum + s.x, 0) / row.length;
  const [width, height] = [Math.max(w * 5, (row.at(-1)!.x - row[0].x) * 1.3 + w * 3), w * 2];
  const el = spawn('', 'wave');
  el.style.cssText = `width:${width}px;height:${height}px;background:radial-gradient(closest-side,#fffbe0cc,#ffe27a88 45%,#ffb52e00)`;
  scatter(80, () => ({ x: x + random(-0.45, 0.45) * width, y: y + random(0.2, 0.8) * w, vx: 0, vy: -random(80, 420), r: random(1.5, 5), life: random(0.3, 0.8), color: pick(COLORS.holy) }));
  await run(800, (t) => {
    const s = part(t, 0, 0.3);
    el.style.transform = `translate(${x - width / 2}px, ${y - height * 0.35}px) scale(${mix(0.2, 1, s)}, ${mix(0.5, 1, s)})`;
    el.style.opacity = String(t < 0.3 ? s : 1 - (t - 0.3) / 0.7);
  });
  el.remove();
}

// Magic bursts on its target, harder for more damage.
export function boom(el: HTMLElement | null | undefined, f: number, look: Look): void {
  const at = spotOf(el);
  if (!el || !at || quiet()) return;
  const colors = COLORS[look];
  const w = Math.min(at.w, 110);
  void glow(at, w * mix(1.2, 3, f), colors, mix(240, 420, f));
  puff(at, Math.round(mix(12, 60, f)), colors, { speed: mix(170, 520, f), r: mix(3, 6.5, f), pull: 140, life: mix(0.4, 0.8, f) });
  if (f >= 0.25) quake(mix(1, 13, f), mix(180, 420, f));
  if (f >= 0.5) void ripple(at, w * mix(1.6, 3.6, f), 400);
  if (look === 'fel') void run(520, (t) => { if (t < 0.9) scatter(2, () => ({ x: at.x + random(-0.4, 0.4) * w, y: at.y + random(-0.1, 0.5) * w, vx: random(-12, 12), vy: -random(60, 190), r: random(3, 7), life: random(0.25, 0.5), color: pick(colors) })); });
  if (look === 'shadow') puff(at, 18, colors, { speed: 110, r: 9, grows: true, life: 0.7 });
  el.animate([{ translate: '0 0', filter: 'brightness(2.6)' }, { translate: `0 ${-mix(4, 26, f)}px`, filter: 'brightness(1.4)', offset: 0.25 }, { translate: '0 0', filter: 'none' }], { duration: mix(220, 380, f) * Math.min(1, tempo.pace) });
}

// A number that rises on a soft disc. Like damage numbers, it stays for its full time.
export function rise(text: string, kind: 'heal' | 'armor' | 'word', at: Spot): void {
  const size = kind === 'word' ? 130 : Math.min(110, Math.max(58, at.w)) * 0.9;
  const el = document.createElement('div');
  el.className = `rise ${kind}`;
  el.style.cssText = `width:${size}px;height:${size}px;left:${at.x - size / 2}px;top:${at.y - size / 2}px${kind === 'word' ? '' : `;font-size:${size * 0.36}px`}`;
  el.textContent = text;
  layer.append(el);
  const frames = tempo.calm ? [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }] : [
    { transform: 'translateY(6px) scale(.3)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.16 }, { transform: 'translateY(-4px)', opacity: 1, offset: 0.3 },
    { transform: 'translateY(-12px)', opacity: 1, offset: 0.75 }, { transform: 'translateY(-24px) scale(.95)', opacity: 0 }];
  const gone = () => el.remove();
  el.animate(frames, 950).finished.then(gone, gone);
}

// Light falls on the wounded, sparks rise, and the number climbs back.
export function mend(find: Find, amount: number): void {
  const at = spotOf(find());
  if (!at) return;
  rise(`+${amount}`, 'heal', at);
  if (quiet()) return;
  const [w, h] = [at.w * 1.1, at.w * 2.3];
  const beam = spawn('', 'beam');
  beam.style.cssText = `width:${w}px;height:${h}px`;
  void run(560, (t) => {
    beam.style.transform = `translate(${at.x - w / 2}px, ${at.y - h * 0.62}px) scale(${mix(0.3, 1.15, slowing(t))}, 1)`;
    beam.style.opacity = String(t < 0.3 ? t / 0.3 : 1 - (t - 0.3) / 0.7);
  }).then(() => beam.remove());
  motes(at, 24, LIFE);
  void glow(at, at.w * 1.9, LIFE, 520, 1.1);
  sustain(find, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.55)', scale: 1.08, offset: 0.35 }, { filter: 'brightness(1)', scale: 1 }], 560);
  void run(360, (t) => {
    const hp = find()?.querySelector<HTMLElement>('b.hp');
    if (!hp) return;
    hp.dataset.true ??= hp.textContent!;
    hp.textContent = String(Math.round(Number(hp.dataset.true) - amount * (1 - t)));
  });
}

// Healing for everyone spreads from the middle. Returns when it reaches each target.
export function healingRing(table: HTMLElement, places: Place[]): number[] {
  if (quiet()) return places.map(() => 0);
  const b = table.getBoundingClientRect();
  const at = { x: b.left + b.width / 2, y: b.top + b.height * 0.41, w: 0 };
  const far = places.map((p) => { const s = p(); return s ? Math.hypot(s.x - at.x, s.y - at.y) : 0; });
  const reach = Math.max(1, ...far);
  const size = reach * 2.9;
  const ring = spawn('', 'ring healing');
  ring.style.width = ring.style.height = `${size}px`;
  void run(440, (t) => {
    ring.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px) scale(${mix(0.05, 1, t)})`;
    ring.style.opacity = String(1 - t);
  }).then(() => ring.remove());
  return far.map((d) => 300 * d / reach);
}

export function armorUp(at: Spot, amount: number): void {
  rise(`+${amount}`, 'armor', at);
  void glow(at, at.w * 2.2, COLORS.frost, 420);
  puff(at, 26, COLORS.frost, { speed: 230 });
  if (!quiet()) void ripple(at, at.w * 2.1, 380);
}

// Before a buff shows, its light gathers into the minion.
export async function gather(at: Spot): Promise<void> {
  scatter(34, () => {
    const a = random(0, Math.PI * 2);
    const far = at.w * random(1, 1.7);
    return { x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far, vx: -Math.cos(a) * far / 0.26, vy: -Math.sin(a) * far / 0.26, r: random(3, 6) * Math.min(1, at.w / 95), life: 0.27, color: pick(GOLD) };
  });
  await run(tempo.calm ? 0 : 200, () => undefined);
}
export function swell(find: Find): void {
  const at = spotOf(find());
  if (!at || quiet()) return;
  void glow(at, at.w * 2, GOLD, 380, 1.2);
  void ripple(at, at.w * 2, 360);
  motes(at, 16, GOLD);
  sustain(find, [{ scale: 1, filter: 'brightness(2)' }, { scale: 1.2, filter: 'brightness(1.4)', offset: 0.3 }, { scale: 1, filter: 'none' }], 380);
}
export const pop = (find: Find) => sustain(find, [{ scale: 1 }, { scale: 1.9, offset: 0.35 }, { scale: 1 }], 460);
// A trigger goes off: its lightning bolt lights up. Reduced motion keeps the light without the leap and the sparks.
export function flare(find: Find): void {
  const lamp = find();
  const at = spotOf(lamp);
  if (!lamp || !at) return;
  const [off, on] = ['0 0 0 1.5px #8d7a52, 0 0 0 0 #ffd84a00', '0 0 0 2px #fffbe0, 0 0 14px 7px #ffd84a'];
  const [dark, bright] = [{ boxShadow: off, background: '#1c1712' }, { boxShadow: on, background: '#b8780c' }];
  hold(find, [dark, { ...bright, offset: 0.12 }, { ...bright, offset: 0.6 }, dark], 1000 * Math.max(0.5, Math.min(1, tempo.pace)));
  if (tempo.calm) return;
  sustain(find, [{ scale: 1 }, { scale: 2, offset: 0.15 }, { scale: 1.6, offset: 0.6 }, { scale: 1 }], 1000);
  puff({ ...at, w: 95 }, 12, GOLD, { speed: 170, r: 3, pull: 120 });
}
export const fadeIn = (find: Find) => { find()?.animate([{ opacity: 0 }, { opacity: 1 }], 200); };

export function closeBubble(find: Find): void {
  const at = spotOf(find());
  if (!at) return;
  motes(at, 14, GOLD);
  sustain(find, [{ scale: 1.9, opacity: 0 }, { scale: 0.92, opacity: 1, offset: 0.6 }, { scale: 1.04, offset: 0.8 }, { scale: 1, opacity: 1 }], 380);
}
const shell = (html: string) => `<div class="minion">${html}</div>`;
export function burstBubble(at: Spot): void {
  if (quiet()) return;
  void shatter(shell(BUBBLE), at, MINION, { f: 0.5, count: 10, colors: GOLD, gray: 0, angle: Math.PI / 2 });
  void ripple(at, at.w * 2.4, 420);
  puff(at, 24, GOLD, { speed: 300, r: 3.5, pull: 160 });
}
// Ice slams shut around it, or bursts off it again.
export function growIce(find: Find): void {
  const at = spotOf(find());
  if (!at || quiet()) return;
  sustain(find, [
    { scale: 1.7, opacity: 0, filter: 'brightness(2)' }, { scale: 0.9, opacity: 1, filter: 'brightness(2.4) drop-shadow(0 0 22px #9fe0ff)', offset: 0.38 },
    { scale: 1.07, filter: 'brightness(1.5) drop-shadow(0 0 16px #55bdff)', offset: 0.62 }, { scale: 1, opacity: 1, filter: 'brightness(1) drop-shadow(0 0 3px #2f9df0)' },
  ], 620);
  void run(230, () => undefined).then(() => {
    void glow(at, at.w * 2.3, COLORS.frost, 420);
    void ripple(at, at.w * 2.2, 420);
    puff(at, 26, COLORS.frost, { speed: 300, r: 3.5, pull: 240, from: at.w * 0.4 });
  });
}
export function breakIce(at: Spot, hero = false): void {
  if (quiet()) return;
  void glow(at, at.w * 1.8, COLORS.frost, 300);
  puff(at, 30, COLORS.frost, { speed: 280, r: 4, pull: 320, from: at.w * 0.25 });
  void shatter(hero ? `<div class="hero">${HERO_ICE}</div>` : shell(ICE), at, hero ? 1 : MINION, { f: 0.4, count: 13, colors: COLORS.frost, gray: 0 });
}

// Silence closes in, and what was added to the minion is stripped away.
export async function closeRing(at: Spot): Promise<void> {
  if (quiet()) return;
  const size = at.w * 2.6;
  const ring = spawn('', 'ring silence');
  ring.style.width = ring.style.height = `${size}px`;
  await run(220, (t) => {
    ring.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px) scale(${mix(1, 0.4, t * t)})`;
    ring.style.opacity = String(Math.min(1, t * 3));
  });
  ring.remove();
}
export function strip(find: Find, bared: boolean): void {
  const at = spotOf(find());
  if (!at || quiet()) return;
  if (bared) void shatter(shell(BUBBLE), at, MINION, { f: 0.1, count: 9, colors: GLOOM, gray: 0.7 });
  puff(at, 26, GLOOM, { speed: 190, pull: 120 });
  sustain(find, [{ filter: 'grayscale(1) brightness(.55)', scale: 0.88 }, { filter: 'grayscale(1) brightness(.8)', scale: 1, offset: 0.5 }, { filter: 'none', scale: 1 }], 760);
}

export async function whirl(el: HTMLElement | null): Promise<void> {
  const at = spotOf(el);
  if (!el || !at || quiet()) return;
  puff(at, 14, SMOKE, { speed: 120, r: 9, grows: true, life: 0.5 });
  await run(240, (t) => {
    el.style.transform = `perspective(500px) rotateY(${540 * t * t}deg) scale(${mix(1, 0.35, t * t)})`;
    el.style.filter = `brightness(${mix(1, 2.6, t)})`;
  });
  puff(at, 46, SMOKE, { speed: 230, r: 13, grows: true, life: 0.75 });
  void glow(at, at.w * 2, COLORS.arcane, 260);
}
export const dropIn = (find: Find) => sustain(find, [{ scale: '.3 .3' }, { scale: '1.22 .9', offset: 0.45 }, { scale: '.95 1.07', offset: 0.7 }, { scale: '1 1' }], 420);

// Shadow carries a stolen minion over to its new side.
export async function seize(el: HTMLElement | null): Promise<void> {
  const at = spotOf(el);
  if (!el || !at || quiet()) return;
  puff(at, 26, GLOOM, { speed: 90, r: 7, grows: true, life: 0.6, from: at.w * 0.4 });
  await run(180, (t) => {
    el.style.scale = String(mix(1, 1.18, t));
    el.style.filter = `brightness(${mix(1, 1.3, t)}) drop-shadow(0 0 ${14 * t}px #c06bff)`;
  });
}
export async function carry(tile: string, from: Spot, to: Place): Promise<void> {
  const goal = to();
  if (!goal || tempo.calm) return;
  const minion = actor(tile, Math.max(goal.w, from.w), MINION);
  minion.el.style.filter = 'drop-shadow(0 0 14px #c06bff)';
  await run(520, (raw) => {
    const end = to();
    if (!end || !minion.el.isConnected) return false;
    const t = inOut(raw);
    const at = { x: mix(from.x, end.x, t), y: mix(from.y, end.y, t), w: mix(from.w * 1.18, end.w, t) };
    minion.put(at);
    if (raw < 1) scatter(1, () => ({ x: at.x + random(-0.5, 0.5) * at.w, y: at.y + random(-0.5, 0.5) * at.w, vx: random(-20, 20), vy: random(-20, 20), r: random(3, 7), life: 0.45, color: pick(GLOOM) }));
  });
  minion.el.remove();
}

// A secret folds into its question mark.
export async function fold(face: string, from: Spot, to: Place): Promise<void> {
  const goal = to();
  if (!goal || tempo.calm) return;
  const card = actor(face, from.w, CARD);
  await run(300, (raw) => {
    const end = to();
    if (!end || !card.el.isConnected) return false;
    const t = inOut(raw);
    card.put({ x: mix(from.x, end.x, t), y: mix(from.y, end.y, t), w: mix(from.w, end.w * 0.8, t), turn: 360 * t }, 1 - part(raw, 0.6, 1));
  });
  card.el.remove();
}
export function settleMark(el: HTMLElement | null): void {
  const at = spotOf(el);
  if (!el || !at || quiet()) return;
  el.animate([{ scale: 2 }, { scale: 0.85, offset: 0.6 }, { scale: 1 }], 240 * Math.min(1, tempo.pace));
  puff({ ...at, w: 95 }, 16, GLOOM, { speed: 130, r: 3 });
}
// Its question mark bursts, and the secret turns over in the middle for everyone to read.
export async function unveil(face: string, back: string, from: Spot, at: Spot, label: string, home: Place): Promise<void> {
  void glow(from, 90, GLOOM, 350);
  puff({ ...from, w: 95 }, 22, COLORS.arcane, { speed: 240, r: 3.5 });
  const { done } = await present(face, back, from, at, label, 430, 700);
  done();
  const end = home();
  if (end) await fly(face, null, at, () => ({ ...end, w: end.w * 0.3 }), 260);
}

const CUT = '<svg viewBox="0 0 100 100" width="100%" height="100%"><path d="M94 72Q60 8 4 22 48 26 94 72z" fill="#fff"/></svg>';
// Two crossing cuts for a minion that is killed outright.
export async function crossCuts(at: Spot): Promise<void> {
  if (quiet()) return;
  void slash(at);
  await run(90, () => undefined);
  const size = at.w * 1.7;
  const cut = spawn(CUT);
  cut.style.cssText = `width:${size}px;height:${size}px;filter:drop-shadow(0 0 8px #ff5a4a)`;
  void run(280, (t) => {
    cut.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px) rotate(${mix(50, -24, slowing(t))}deg) scale(${mix(0.5, 1.2, slowing(t))})`;
    cut.style.opacity = String(t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65);
  }).then(() => cut.remove());
  await run(30, () => undefined);
  quake(8.2, 324);
}

// Twisting Nether: a whirlpool swallows both sides.
export async function vortex(minions: { html: string; at: Spot }[], table: HTMLElement): Promise<void> {
  if (!minions.length || quiet()) return;
  const b = table.getBoundingClientRect();
  const size = minions[0].at.w * 4.2;
  const mid = { x: b.left + b.width / 2, y: b.top + b.height * 0.41, w: 95 };
  const hole = spawn('', 'hole');
  hole.style.width = hole.style.height = `${size}px`;
  const swept = minions.map(({ html, at }) => ({ ...actor(html, at.w, MINION), at, angle: Math.atan2(at.y - mid.y, at.x - mid.x), far: Math.hypot(at.x - mid.x, at.y - mid.y) }));
  await run(600, (t) => {
    hole.style.transform = `translate(${mid.x - size / 2}px, ${mid.y - size / 2}px) scale(${Math.min(1, t / 0.25) * (1 - part(t, 0.85, 1))}) rotate(${t * 700}deg)`;
    const z = Math.min(1, Math.max(0, (t - 0.1) / 0.8)) ** 2;
    for (const m of swept) m.put({ x: mid.x + Math.cos(m.angle + z * 3.2) * m.far * (1 - z), y: mid.y + Math.sin(m.angle + z * 3.2) * m.far * (1 - z), w: m.at.w * (1 - z), turn: z * 200 });
    if (t < 0.85) scatter(3, () => {
      const a = random(0, Math.PI * 2);
      const far = size * random(0.4, 0.6);
      return { x: mid.x + Math.cos(a) * far, y: mid.y + Math.sin(a) * far, vx: -Math.cos(a) * far / 0.4 - Math.sin(a) * 160, vy: -Math.sin(a) * far / 0.4 + Math.cos(a) * 160, r: random(2, 5), life: 0.36, color: pick(COLORS.shadow) };
    });
  });
  hole.remove();
  for (const m of swept) m.el.remove();
  void glow(mid, size * 0.7, COLORS.shadow, 360);
  puff(mid, 40, COLORS.shadow, { speed: 340, r: 5 });
  void ripple(mid, size * 1.1, 420);
  quake(10.6, 370);
}

// Lord Jaraxxus in one movement: his card rises, burns away around him while it hangs, and he falls once onto the hero.
// `land` shows the new hero underneath. His double stays in front until the old portrait has flown apart behind him.
export async function becomeHero(face: string, portrait: string, old: string, from: Spot, hero: Spot, land: () => void): Promise<void> {
  const IN = 0.66;
  const UP = 0.21 * CARD;
  const RISE = 0.45;
  const peak = Math.max(from.w * 1.1, hero.w * 1.4);
  const top = Math.min(from.y, hero.y) - innerHeight * 0.06;
  const card = actor(face, peak, CARD);
  const man = actor(portrait, peak * IN, 1);
  man.el.style.zIndex = '3';
  const start = from.y - from.w * UP;
  await run(460, (t) => {
    const up = Math.min(1, t / RISE);
    const down = Math.max(0, (t - RISE) / (1 - RISE));
    const w = mix(from.w, peak, inOut(up));
    const x = mix(from.x, hero.x, part(t, 0, 0.75));
    const y = down ? mix(top, hero.y, down ** 2.4) : mix(start, top, 1 - (1 - up) ** 2.4);
    const melt = part(t, 0.12, 0.5);
    const size = down ? mix(peak * IN, hero.w, down ** 1.6) : w * IN;
    card.put({ x, y: y + w * UP, w }, 1 - melt);
    man.put({ x, y, w: size }, part(t, 0.05, 0.28));
    man.el.style.filter = `drop-shadow(0 0 ${12 * melt}px #9dff4a)`;
    if (t > 0.1 && t < 0.52) scatter(4, () => { const a = random(0, Math.PI * 2); return { x: x + Math.cos(a) * w * 0.5, y: y + w * UP + Math.sin(a) * w * 0.68, vx: random(-40, 40), vy: -random(20, 160), r: random(2, 5), life: random(0.25, 0.5), color: pick(HELL) }; });
    if (down > 0 && t < 1) scatter(3, () => ({ x: x + random(-0.4, 0.4) * size, y: y - size * 0.4, vx: random(-20, 20), vy: -random(20, 90), r: random(3, 7), life: 0.35, color: pick(HELL) }));
  });
  card.el.remove();
  land();
  man.el.style.filter = '';
  void shatter(old, hero, 1, { f: 0.95, count: 12, colors: HELL, gray: 0.5 }).then(() => man.el.remove());
  void glow(hero, hero.w * 4, HELL, 460);
  puff(hero, 60, HELL, { speed: 480, r: 5.5, pull: 160, life: 0.8 });
  motes(hero, 40, HELL);
  void ripple(hero, hero.w * 4.2, 480);
  quake(13, 420);
}
export async function turnOver(el: HTMLElement | null): Promise<void> {
  if (!el || quiet()) return;
  el.animate([{ transform: 'perspective(400px) rotateY(-180deg)', filter: 'brightness(2)' }, { transform: 'none', filter: 'none' }], 310 * Math.min(1, tempo.pace));
  const at = spotOf(el);
  if (at) puff(at, 14, HELL, { speed: 170, r: 3 });
}

// A minion that died this turn climbs back out of the dark.
export function riseBack(find: Find): void {
  const at = spotOf(find());
  if (!at || quiet()) { fadeIn(find); return; }
  puff(at, 22, GLOOM, { speed: 120, r: 4, pull: -160 });
  sustain(find, [{ translate: '0 45%', opacity: 0, filter: 'brightness(.2)' }, { translate: '0 -6%', opacity: 1, filter: 'brightness(.7)', offset: 0.75 }, { translate: '0 0', filter: 'none' }], 520);
}

// A huge minion summoned without a card falls from above and shakes the board.
export function slam(find: Find): void {
  const at = spotOf(find());
  if (!at || quiet()) { fadeIn(find); return; }
  sustain(find, [{ translate: '0 -120%', scale: '1.5', opacity: 0 }, { translate: '0 0', scale: '1.12 .86', opacity: 1, offset: 0.7 }, { scale: '.96 1.05', offset: 0.85 }, { translate: '0 0', scale: '1 1' }], 480, 'ease-in');
  void run(330, () => undefined).then(() => { quake(14, 420); void ripple(at, at.w * 2.6, 420); motes(at, 20, GOLD); });
}
