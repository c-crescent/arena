// What minions say or sound like when played, attacking and dying, and a legendary's entrance music: recordings
// linked from hearthstone.wiki.gg.
// The wiki does not let another site read its files, so they play in audio elements rather than through Web Audio.
import VOICES from '../../data/voices.json';

export type Voice = 'play' | 'attack' | 'death' | 'music';
const KINDS: Voice[] = ['play', 'attack', 'death', 'music'];
const UNDER = 0.6; // the music's level beside the quote
const LATE = 1200; // one still loading after this long would no longer match what is on screen
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

export function voiceUrl(id: string, kind: Voice): string | undefined {
  const file = (VOICES as Record<string, string[]>)[id]?.[KINDS.indexOf(kind)];
  return file ? `https://hearthstone.wiki.gg/images/${encodeURIComponent(file)}` : undefined;
}

let players: HTMLAudioElement[] = [];
let unlocked = false;
let level = 1;
const recent = new Map<string, number>(); // so that several of one token are heard once
const started = new WeakMap<HTMLAudioElement, number>();
const mix = new WeakMap<HTMLAudioElement, number>();

export function setVoiceLevel(value: number): void {
  level = Math.min(1, value);
  for (const p of players) { p.volume = level * (mix.get(p) ?? 1); if (!level) p.pause(); }
}

// Phones only let an element play later if it was first started by a tap, so a few are made then and used again.
export function wakeVoices(): void {
  if (unlocked || !('Audio' in window)) return;
  if (!players.length) players = Array.from({ length: 6 }, () => new Audio());
  for (const p of players) {
    if (!p.paused) continue;
    p.src = SILENCE;
    void p.play().then(() => { unlocked = true; }).catch(() => undefined);
  }
}

// Fetched ahead into the browser's cache, so that it starts on time.
const fetched = new Set<string>();
export function preloadVoices(id: string): void {
  for (const kind of KINDS) {
    const url = voiceUrl(id, kind);
    if (!url || fetched.has(url) || !level) continue;
    fetched.add(url);
    void fetch(url, { mode: 'no-cors', referrerPolicy: 'no-referrer' }).catch(() => fetched.delete(url));
  }
}

export function voice(id: string, kind: Voice, delay = 0): void {
  const url = voiceUrl(id, kind);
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
