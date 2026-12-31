// Recordings linked from hearthstone.wiki.gg: what minions say or sound like when played, attacking and dying,
// a legendary's entrance music, and spell and interface effects.
// The wiki does not let another site read its files, so they play in audio elements rather than through Web Audio.
import VOICES from '../../data/voices.json';
import type { CardClass } from '../engine/types';
import { INTERFACE, MOMENTS, SPELLS, THEN, type Screen } from './effectFiles';

export type Voice = 'play' | 'attack' | 'death' | 'music';
const KINDS: Voice[] = ['play', 'attack', 'death', 'music'];
const UNDER = 0.6; // the music's level beside the quote
const LATE = 1200; // one still loading after this long would no longer match what is on screen
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

const wikiUrl = (file: string) => `https://hearthstone.wiki.gg/images/${encodeURIComponent(file.replace(/ /g, '_'))}`;
export const effectUrl = (file: string) => wikiUrl(`${file}.wav`);

export function voiceUrl(id: string, kind: Voice, against?: CardClass): string | undefined {
  const versus = kind === 'play' && against ? VERSUS[id]?.[against] : undefined;
  const file = versus ?? (VOICES as Record<string, string[]>)[id]?.[KINDS.indexOf(kind)];
  return file ? wikiUrl(file) : undefined;
}

let players: HTMLAudioElement[] = [];
let unlocked = false;
let level = 1;
const recent = new Map<string, number>(); // so that several of one token are heard once
const started = new WeakMap<HTMLAudioElement, number>();
const mix = new WeakMap<HTMLAudioElement, number>();

export function setVoiceLevel(value: number): void {
  level = Math.min(1, value);
  for (const p of [...players, ...effects, ...hovers]) { p.volume = level * (mix.get(p) ?? 1); if (!level) p.pause(); }
}

// iPhones play every element at full volume, whatever a page asks for.
let levels: boolean | null = null;
export function levelsWork(): boolean {
  if (levels === null) { const probe = new Audio(); probe.volume = 0.5; levels = probe.volume === 0.5; }
  return levels;
}

// Phones only let an element play later if it was first started by a tap, so a few are made then and used again.
export function wakeVoices(): void {
  if (unlocked || !('Audio' in window)) return;
  if (!players.length) {
    players = Array.from({ length: 6 }, () => new Audio());
    effects = Array.from({ length: 8 }, () => new Audio());
    hovers = Array.from({ length: 2 }, () => new Audio());
    // The end of a match is long to download and heard once, so it is left until it comes.
    const atTheEnd = ['victory', 'defeat', 'shatter'];
    preload(Object.entries(INTERFACE).filter(([name]) => !atTheEnd.includes(name)).flatMap(([, files]) => files.map(effectUrl)));
    preload([...Object.values(MOMENTS).filter((m) => !m.screen), ...Object.values(THEN)].flatMap(filesOf).map(effectUrl));
  }
  for (const p of [...players, ...effects, ...hovers]) {
    if (!p.paused) continue;
    p.src = SILENCE;
    void p.play().then(() => { unlocked = true; }).catch(() => undefined);
  }
}

// Nefarian arrives with a line for the class he faces. His plain one, in voices.json, is for a replaced hero.
const VERSUS: Record<string, Partial<Record<CardClass, string>>> = {
  BRM_030: {
    DRUID: 'VO_BRMA13_1_HP_DRUID_14.wav',
    HUNTER: 'VO_BRMA13_1_HP_HUNTER_12.wav',
    MAGE: 'VO_BRMA13_1_HP_MAGE_11.wav',
    PALADIN: 'VO_BRMA13_1_HP_PALADIN_07.wav',
    PRIEST: 'VO_BRMA13_1_HP_PRIEST_08.wav',
    ROGUE: 'VO_BRMA13_1_HP_ROGUE_15.wav',
    SHAMAN: 'VO_BRMA13_1_HP_SHAMAN_13.wav',
    WARLOCK: 'VO_BRMA13_1_HP_WARLOCK_10.wav',
    WARRIOR: 'VO_BRMA13_1_HP_WARRIOR_09.wav',
  },
};

// Fetched ahead into the browser's cache, so that it starts on time.
const fetched = new Set<string>();
function preload(urls: (string | undefined)[]): void {
  for (const url of urls) {
    if (!url || fetched.has(url) || !level) continue;
    fetched.add(url);
    void fetch(url, { mode: 'no-cors', referrerPolicy: 'no-referrer' }).catch(() => fetched.delete(url));
  }
}
export const filesOf = ({ file }: { file: string | string[] }) => [file].flat();
// What only one screen uses, once it is open and sound may play.
export function preloadScreen(screen: Screen): void {
  if (players.length) preload(Object.values(MOMENTS).filter((m) => m.screen === screen).flatMap(filesOf).map(effectUrl));
}
// Everything a card can be heard doing.
export function preloadSounds(id: string, name: string): void {
  preload([...KINDS.map((kind) => voiceUrl(id, kind)), ...Object.values(VERSUS[id] ?? {}).map(wikiUrl), ...Object.values(SPELLS[name] ?? {}).map(effectUrl)]);
}

export function voice(id: string, kind: Voice, delay = 0, against?: CardClass): void {
  const url = voiceUrl(id, kind, against);
  if (!url || !level || !players.length || document.hidden) return;
  const due = performance.now() + delay;
  if (due - (recent.get(url) ?? -1e9) < 1000) return;
  recent.set(url, due);
  setTimeout(() => {
    const player = players.find((p) => p.paused || p.ended) ?? players.reduce((a, b) => (started.get(a)! < started.get(b)! ? a : b));
    started.set(player, due);
    player.src = url;
    mix.set(player, kind === 'music' ? UNDER : 1);
    player.volume = level * mix.get(player)!;
    player.onplaying = () => { if (performance.now() - due > LATE) player.pause(); };
    void player.play().catch(() => undefined);
  }, delay);
}

// An effect has to be on time to be any use, so one that has not started by then gives way to the game's own recording.
const PATIENCE = 300;
let effects: HTMLAudioElement[] = [];
let hovers: HTMLAudioElement[] = []; // of their own, so that a mouse crossing the hand cuts nothing else short
const waiting = new WeakMap<HTMLAudioElement, number>();

export function effect(file: string, { volume = 1, delay = 0, hover = false } = {}, fallback: () => void = () => undefined): void {
  if (!level || document.hidden) return;
  if (!effects.length) { setTimeout(fallback, delay); return; }
  setTimeout(() => {
    const pool = hover ? hovers : effects;
    const player = pool.find((p) => p.paused || p.ended) ?? pool.reduce((a, b) => (started.get(a)! < started.get(b)! ? a : b));
    started.set(player, performance.now());
    clearTimeout(waiting.get(player));
    let gaveUp = false;
    const giveUp = () => {
      if (gaveUp) return;
      gaveUp = true;
      clearTimeout(timer);
      player.pause();
      fallback();
    };
    const timer = window.setTimeout(giveUp, PATIENCE);
    waiting.set(player, timer);
    player.onplaying = () => { if (!gaveUp) clearTimeout(timer); };
    player.src = effectUrl(file);
    mix.set(player, volume);
    player.volume = level * volume;
    void player.play().catch(() => { if (waiting.get(player) === timer) giveUp(); });
  }, delay);
}
