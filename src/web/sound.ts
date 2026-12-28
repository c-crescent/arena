/// <reference types="vite/client" />
// Sound effects. Browsers allow sound only after a click or tap, so the files are loaded then. docs/SOUNDS.md lists the recordings.
import { BATTLECRY, BUTTON_HOVER, CRACK, ENEMY_PASS, INTERFACE, JOUST_WON, SPELLS, THEN } from './effectFiles';
import { effect, setVoiceLevel, wakeVoices } from './voice';

const FILES = import.meta.glob<string>('./sounds/*.mp3', { eager: true, query: '?url', import: 'default' });

const LEVEL = {
  hover: 0.3, draw: 0.6, select: 0.7, unselect: 0.6, shuffle: 0.6, burn: 0.7, coin: 0.8, mana: 0.7, refill: 0.35, overload: 0.6,
  light: 0.6, medium: 0.8, heavy: 1, hit: 0.75, smash: 1, death: 0.75, poison: 0.8, taunt: 0.6, bubble: 0.55, pop: 0.7, equip: 0.7, slash: 0.8,
  break: 0.7, armor: 0.6, hurt: 0.95, secret: 0.6, reveal: 0.8, fire: 0.85, frost: 0.8, frozen: 0.6, arcane: 0.75, holy: 0.7, heal: 0.65,
  shadow: 0.8, nature: 0.7, storm: 0.85, fel: 0.85, arrow: 0.65, clash: 0.9, turn: 0.7, end: 0.7, victory: 0.85, defeat: 0.8, shatter: 1,
  laurel: 0.7, firework: 0.55, button: 0.5,
};
export type Sound = keyof typeof LEVEL;
export const SOUNDS = Object.keys(LEVEL) as Sound[];
export const soundFile = (name: Sound) => FILES[`./sounds/${name}.mp3`];

// These are always the same. The others vary a little in pitch, so that repeats do not sound mechanical.
const STEADY = new Set<Sound>(['turn', 'victory', 'defeat', 'laurel', 'select', 'unselect', 'button']);
const LATE = 250;

let context: AudioContext | null = null;
let master: GainNode | null = null;
let gain = 1;
const buffers = new Map<Sound, Promise<AudioBuffer | null>>();
const last = new Map<Sound, number>();

export function setVolume(volume: number): void {
  gain = (volume / 100) ** 2 * 1.4;
  if (master) master.gain.value = gain;
  setVoiceLevel(gain);
}

function wake(): void {
  wakeVoices();
  if (!context) {
    if (!('AudioContext' in window)) return;
    const ctx = context = new AudioContext();
    master = ctx.createGain();
    master.gain.value = gain;
    const limit = ctx.createDynamicsCompressor(); // many sounds at once must not distort
    master.connect(limit).connect(ctx.destination);
    for (const name of SOUNDS) buffers.set(name, fetch(soundFile(name)).then((r) => r.arrayBuffer()).then((data) => ctx.decodeAudioData(data)).catch(() => null));
  }
  if (context.state !== 'running') void context.resume().catch(() => undefined);
}
export function watchSound(): void {
  for (const type of ['pointerdown', 'pointerup', 'click']) addEventListener(type, wake, true);
}

export function sound(name: Sound, { volume = 1, delay = 0 } = {}): void {
  const asked = performance.now();
  if (!context || !master || !gain || document.hidden || asked + delay - (last.get(name) ?? -1e9) < 40) return;
  last.set(name, asked + delay);
  const wiki = INTERFACE[name];
  if (!wiki) return recording(name, volume, delay);
  effect(wiki[Math.floor(Math.random() * wiki.length)], { volume: LEVEL[name] * volume, delay, hover: name === 'hover' }, () => recording(name, volume, 0));
  const then = THEN[name];
  if (then) effect(then.file, { volume: LEVEL[name] * volume, delay: delay + then.after });
}

export function buttonHover(): void {
  effect(BUTTON_HOVER, { volume: 0.5, hover: true });
}

export function enemyPass(): void {
  effect(ENEMY_PASS, { volume: LEVEL.turn });
}

export function crackSound(): void {
  effect(CRACK, { volume: 0.9 });
}

export function battlecrySound(): void {
  effect(BATTLECRY, { volume: 0.6 });
}

// For the Joust that works, whoever plays it.
export function joustWon(): void {
  effect(JOUST_WON, { volume: 0.8 });
}

// A spell or hero power's own effect. Where the wiki has none, or it does not come in time, `fallback` is heard.
export function spellSound(cardName: string, moment: 'cast' | 'hit', fallback?: Sound): void {
  const file = SPELLS[cardName]?.[moment];
  if (file) effect(file, { volume: 0.8 }, () => { if (fallback) sound(fallback); });
  else if (fallback) sound(fallback);
}

function recording(name: Sound, volume: number, delay: number): void {
  if (!context || !master || !gain || document.hidden) return; // the volume may have changed while the wiki was tried
  const asked = performance.now();
  const [ctx, out] = [context, master];
  void buffers.get(name)!.then((buffer) => {
    const late = performance.now() - asked - delay;
    if (!buffer || late > LATE) return;
    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    source.buffer = buffer;
    if (!STEADY.has(name)) source.playbackRate.value = 1 + (Math.random() - 0.5) * 0.09;
    level.gain.value = LEVEL[name] * volume;
    source.connect(level).connect(out);
    source.start(ctx.currentTime + Math.max(0, -late) / 1000);
  });
}
