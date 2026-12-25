import { chooseMulligan } from '../ai/evaluate';
import { defaultPolicy } from '../ai/planner';
import { chooseClass, newRun, nextMatch, pickCard, recordResult, type RunState } from '../draft/run';
import { apply, HERO_ATTACKER, legalActions, newGame } from '../engine/game';
import type { Action, CardClass, GameEvent, GameState } from '../engine/types';
import { watchArt } from './art';
import { nextStep, targetKey, withTarget, type Selection } from './interaction';
import { cardFace, FOE, ME, render, type View } from './render';
import { narrate, type LogLine } from './text';

const SAVE_KEY = 'classic-arena:v2';
const AI_DELAY = 850;
const app = document.getElementById('app')!;
const preview = document.getElementById('preview')!;
const fx = document.getElementById('fx')!;
const still = matchMedia('(prefers-reduced-motion: reduce)');

const v: View = { run: null, game: null, sel: null, peek: null, mulligan: [], log: [], logOpen: false, reveal: null, hint: '', busy: false };
let hintTimer = 0;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keyEl = (key: string) => app.querySelector<HTMLElement>(`[data-key="${key}"]`);

function save(): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ run: v.run, game: v.game, log: v.log.slice(-60) })); } catch { /* storage unavailable: play on without saving */ }
}

function load(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { run: RunState | null; game: GameState | null; log: LogLine[] } | null;
    if (saved) Object.assign(v, { run: saved.run, game: saved.game, log: saved.log });
    render(v);
  } catch {
    Object.assign(v, { run: null, game: null, log: [] });
  }
}

function draw(): void {
  const focused = document.activeElement instanceof HTMLElement && app.contains(document.activeElement) ? document.activeElement.dataset : null;
  const scroll = app.querySelector('.deck ul')?.scrollTop ?? 0;
  app.innerHTML = render(v);
  const list = app.querySelector('.deck ul');
  if (list) list.scrollTop = scroll;
  preview.hidden = true;
  if (focused?.act) app.querySelector<HTMLElement>(`[data-act="${focused.act}"][data-arg="${focused.arg ?? ''}"]`)?.focus({ preventScroll: true });
}

function hint(text: string): void {
  v.hint = text;
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => { v.hint = ''; if (v.game) draw(); }, 1600);
  draw();
}

function centers(): Map<string, DOMRect> {
  return new Map([...app.querySelectorAll<HTMLElement>('[data-key]')].map((el) => [el.dataset.key!, el.getBoundingClientRect()]));
}

function floats(events: GameEvent[], before: Map<string, DOMRect>): void {
  const now = centers();
  const stacked = new Map<string, number>();
  for (const e of events) {
    if (e.type !== 'damage' && e.type !== 'heal') continue;
    const key = e.kind === 'hero' ? `h:${String(e.player)}` : `m:${String(e.iid)}`;
    const box = now.get(key) ?? before.get(key);
    if (!box) continue;
    const n = stacked.get(key) ?? 0;
    stacked.set(key, n + 1);
    const el = document.createElement('div');
    el.className = `float ${e.type}`;
    el.textContent = `${e.type === 'heal' ? '+' : '−'}${String(e.amount)}`;
    el.style.left = `${box.left + box.width / 2 + n * 26}px`;
    el.style.top = `${box.top + box.height / 2}px`;
    el.addEventListener('animationend', () => el.remove());
    fx.append(el);
  }
}

async function lunge(action: Action): Promise<void> {
  if (action.type !== 'ATTACK' || still.matches) return;
  const from = keyEl(action.attacker === HERO_ATTACKER ? `h:${action.player}` : `m:${action.attacker}`);
  const to = keyEl(targetKey(action.target));
  if (!from || !to) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  from.style.zIndex = '5';
  await from.animate([{ transform: 'none' }, { transform: `translate(${(b.left - a.left) * 0.8}px, ${(b.top - a.top) * 0.8}px)` }], { duration: 170, easing: 'ease-in' }).finished;
}

async function perform(action: Action): Promise<void> {
  const before = v.game!;
  v.sel = null;
  v.hint = '';
  await lunge(action);
  if (v.game !== before) return;
  const { state, events } = apply(before, action);
  const lines = narrate(events, before, state, ME);
  v.game = { ...state, log: [] };
  v.log.push(...lines);
  v.reveal = action.player === FOE && action.type === 'PLAY' ? lines.find((l) => l.who === FOE && l.cardId)?.cardId ?? null : null;
  v.busy = v.game.phase === 'PLAY' && v.game.active === FOE;
  const rects = centers();
  save();
  draw();
  floats(events, rects);
}

async function opponentTurn(): Promise<void> {
  while (v.game?.phase === 'PLAY' && v.game.active === FOE) {
    const seen = v.game;
    v.busy = true;
    await wait(v.reveal ? AI_DELAY + 600 : AI_DELAY);
    if (v.game !== seen) return;
    await perform(defaultPolicy(seen, { rngState: seen.rngState ^ 0x5bd1e995 }));
  }
  if (v.reveal) {
    const seen = v.game;
    await wait(1200);
    if (v.game === seen) { v.reveal = null; draw(); }
  }
}

async function act(action: Action): Promise<void> {
  if (v.busy) return;
  v.busy = true;
  await perform(action);
  await opponentTurn();
}

function advance(sel: Selection, go: boolean): void {
  const step = nextStep(v.game!, ME, legalActions(v.game!, ME), sel);
  if (step.need === 'go' && go) { void act(step.action); return; }
  v.sel = step.need === 'none' ? null : sel;
  draw();
}

function clickCard(iid: number): void {
  if (v.sel?.src === 'card' && v.sel.iid === iid) { advance(v.sel, true); return; }
  if (nextStep(v.game!, ME, legalActions(v.game!, ME), { src: 'card', iid }).need === 'none') { v.sel = null; v.peek = iid; hint("You can't play that right now"); return; }
  advance({ src: 'card', iid }, false);
}

function clickAttacker(key: string): void {
  const attacker = key.startsWith('h:') ? HERO_ATTACKER : Number(key.slice(2));
  if (v.sel?.src === 'attack' && v.sel.attacker === attacker) { v.sel = null; draw(); return; }
  if (nextStep(v.game!, ME, legalActions(v.game!, ME), { src: 'attack', attacker }).need === 'none') { v.sel = null; hint("That can't attack right now"); return; }
  advance({ src: 'attack', attacker }, false);
}

const playing = () => v.game?.phase === 'PLAY' && v.game.active === ME && !v.busy;

function matchClick(name: string, arg: string): void {
  if (!playing()) {
    if (name === 'card') { v.peek = Number(arg); draw(); }
    return;
  }
  if (name === 'card') clickCard(Number(arg));
  else if (name === 'attacker') clickAttacker(arg);
  else if (name === 'power') {
    if (v.sel?.src === 'power') { v.sel = null; draw(); } else if (nextStep(v.game!, ME, legalActions(v.game!, ME), { src: 'power' }).need === 'none') hint("You can't use your hero power right now");
    else advance({ src: 'power' }, true);
  } else if (name === 'cancel') { v.sel = null; draw(); }
  else if (name === 'confirm' && v.sel) advance(v.sel, true);
  else if (name === 'choice' && v.sel?.src === 'card') advance({ ...v.sel, choice: Number(arg) }, true);
  else if (name === 'slot' && v.sel?.src === 'card') advance({ ...v.sel, position: Number(arg) }, true);
  else if (name === 'target' && v.sel) {
    const action = withTarget(legalActions(v.game!, ME), v.sel, arg);
    if (action) void act(action);
  } else if (name === 'end') void act({ type: 'END_TURN', player: ME });
}

function finish(winner: 0 | 1 | null): void {
  Object.assign(v, { run: recordResult(v.run!, winner), game: null, sel: null, peek: null, log: [], reveal: null, busy: false });
}

function toggleLog(): void {
  v.logOpen = !v.logOpen;
  draw();
  if (!still.matches) app.querySelector('.log-panel')?.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
}

function click(name: string, arg: string): void {
  v.peek = null;
  if (name === 'log') { toggleLog(); return; }
  if (name === 'new-run') v.run = newRun(crypto.randomUUID());
  else if (name === 'abandon') { if (!confirm('Abandon this run? Your deck and record will be lost.')) return; v.run = null; }
  else if (name === 'class') v.run = chooseClass(v.run!, arg as CardClass);
  else if (name === 'pick') v.run = pickCard(v.run!, Number(arg));
  else if (name === 'fight') Object.assign(v, { game: { ...newGame(nextMatch(v.run!)), log: [] }, log: [], mulligan: [], sel: null, peek: null, reveal: null, busy: false });
  else if (name === 'toggle') v.mulligan = v.mulligan.includes(Number(arg)) ? v.mulligan.filter((i) => i !== Number(arg)) : [...v.mulligan, Number(arg)];
  else if (name === 'mulligan') {
    const game = apply(v.game!, { type: 'MULLIGAN', player: FOE, replace: chooseMulligan(v.game!, FOE) }).state;
    v.game = game;
    void act({ type: 'MULLIGAN', player: ME, replace: v.mulligan });
    return;
  } else if (name === 'concede') { if (!confirm('Concede this match? It counts as a loss.')) return; finish(FOE); }
  else if (name === 'finish') finish(v.game!.winner);
  else { matchClick(name, arg); return; }
  save();
  draw();
}

let holdTimer = 0;
let held = false;

app.addEventListener('click', (e) => {
  if (held) { held = false; return; }
  const el = (e.target as Element).closest<HTMLElement>('[data-act]');
  if (el && !el.hasAttribute('disabled')) click(el.dataset.act!, el.dataset.arg ?? '');
  if (v.peek !== null && !el?.matches('.hand-card')) { v.peek = null; draw(); }
});

function showPreview(el: HTMLElement): void {
  const box = (el.querySelector('.face') ?? el).getBoundingClientRect();
  preview.innerHTML = cardFace(el.dataset.card!);
  preview.hidden = false;
  const w = preview.offsetWidth;
  const h = preview.offsetHeight;
  const above = el.classList.contains('hand-card');
  const left = above ? box.left + box.width / 2 - w / 2 : box.right + 12 + w > innerWidth ? box.left - w - 12 : box.right + 12;
  preview.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, left))}px`;
  preview.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, above ? box.top - h - 12 : box.top + box.height / 2 - h / 2))}px`;
}

const cardAt = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-card]');

app.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch') return;
  const el = cardAt(e);
  if (el && !(v.sel && el.classList.contains('hand-card'))) showPreview(el);
  else preview.hidden = true;
});
app.addEventListener('pointerleave', () => { preview.hidden = true; });
app.addEventListener('pointerdown', (e) => {
  held = false;
  const el = cardAt(e);
  if (e.pointerType === 'touch' && el) holdTimer = window.setTimeout(() => { held = true; showPreview(el); }, 300);
});
for (const type of ['pointerup', 'pointercancel'] as const) {
  addEventListener(type, (e) => {
    clearTimeout(holdTimer);
    if (e.pointerType === 'touch') preview.hidden = true;
  });
}
app.addEventListener('contextmenu', (e) => { if (cardAt(e)) e.preventDefault(); });

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !v.game) return;
  if (v.sel) { v.sel = null; draw(); } else if (v.logOpen) toggleLog();
});

watchArt(app);
watchArt(preview);
load();
draw();
if (v.game?.phase === 'PLAY' && v.game.active === FOE) void opponentTurn();
