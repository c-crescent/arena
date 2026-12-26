import { chooseMulligan } from '../ai/evaluate';
import { defaultPolicy } from '../ai/planner';
import { chooseClass, newRun, nextMatch, pickCard, recordResult, type RunState } from '../draft/run';
import { apply, cardDef, effectiveCost, HERO_ATTACKER, legalActions, newGame } from '../engine/game';
import { cloneState } from '../engine/state';
import type { Action, CardClass, GameState } from '../engine/types';
import { watchArt } from './art';
import { arrowSvg } from './arrow';
import { watchDrag } from './drag';
import { dragAims, dropPosition, nextStep, withTarget, type Selection } from './interaction';
import { applyBeat, toBeats, type Beat, type Hit } from './playback';
import { cardFace, currentTip, FOE, ME, placedMinion, render, type View } from './render';
import { parseSettings, SPEEDS, type Settings, type Speed, type Tip } from './settings';
import { narrate, type LogLine } from './text';

const SAVE_KEY = 'classic-arena:v2';
const SETTINGS_KEY = 'classic-arena:settings';
const AI_DELAY = 500;
const app = document.getElementById('app')!;
const preview = document.getElementById('preview')!;
const fx = document.getElementById('fx')!;
const say = document.getElementById('say')!;
const still = matchMedia('(prefers-reduced-motion: reduce)');

function loadSettings(): Settings {
  try { return parseSettings(localStorage.getItem(SETTINGS_KEY)); } catch { return parseSettings(null); }
}

const v: View = { run: null, game: null, sel: null, peek: null, dragging: false, mulligan: [], log: [], logOpen: false, reveal: null, hint: '', busy: false, menu: false, settings: loadSettings() };
let hintTimer = 0;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keyEl = (key: string) => app.querySelector<HTMLElement>(`[data-key="${key}"]`);

function save(game = v.game, log = v.log): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ run: v.run, game, log: log.slice(-60) })); } catch { /* storage unavailable: play on without saving */ }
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
  const menuScroll = app.querySelector('.menu-panel')?.scrollTop ?? 0;
  app.innerHTML = render(v);
  if (!v.dragging && !placed()) carried.remove();
  const list = app.querySelector('.deck ul');
  if (list) list.scrollTop = scroll;
  const menu = app.querySelector('.menu-panel');
  if (menu) menu.scrollTop = menuScroll;
  preview.hidden = true;
  if (focused?.act) app.querySelector<HTMLElement>(`[data-act="${focused.act}"][data-arg="${focused.arg ?? ''}"]`)?.focus({ preventScroll: true });
  if (keyboard) keepFocus();
}

// Redrawing can remove the focused button. Keyboard players are moved to the next useful one instead of the page's start.
let keyboard = false;
function keepFocus(): void {
  if (v.menu) return;
  const now = document.activeElement;
  const lost = now === null || now === document.body;
  const focusFirst = (...selectors: string[]) => {
    for (const s of selectors) {
      const el = app.querySelector<HTMLElement>(s);
      if (el) { el.focus({ preventScroll: v.game !== null }); return; }
    }
  };
  if (app.querySelector('.modal')) { if (!now?.closest('.modal')) focusFirst('.modal button'); return; }
  if (v.sel && playing()) {
    const choosing = app.querySelector('.targetable, .slot') !== null;
    if (choosing ? !now?.matches('.targetable, .slot, [data-act="cancel"]') : lost) focusFirst('.targetable, .slot', '[data-act="confirm"]');
    return;
  }
  if (!lost || (v.game?.phase === 'PLAY' && !playing())) return;
  if (v.game?.phase === 'PLAY') focusFirst('.hand-card.playable', 'button.minion.ready', '.end-turn');
  else focusFirst('.pick', '.hero-pick', '.btn.primary');
}

function hint(text: string): void {
  say.textContent = text;
  v.hint = text;
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => { v.hint = ''; if (v.game) draw(); }, 1600);
  draw();
}

// Waits, unless the player has clicked ahead.
let rushing = false;
let rush: (() => void) | null = null;
let queued: [string, string] | null = null;
let pace = 1;
async function pause(ms: number): Promise<void> {
  if (rushing || ms <= 0) return;
  await new Promise<void>((r) => { rush = r; setTimeout(r, ms * pace); });
  await menuClosed();
}

// The match holds still while the help is open.
let resume: (() => void) | null = null;
async function menuClosed(): Promise<void> {
  while (v.menu) await new Promise<void>((r) => { resume = r; });
}

function move(el: Element | null | undefined, frames: Keyframe[], duration: number): void {
  if (el && !still.matches && !rushing) el.animate(frames, { duration: duration * Math.min(1, pace), easing: 'ease-out', fill: 'backwards' });
}

function floats(hits: Hit[]): void {
  for (const h of hits) {
    const box = keyEl(h.key)?.getBoundingClientRect();
    if (!box) continue;
    const el = document.createElement('div');
    el.className = `float ${h.type}`;
    el.textContent = h.type === 'shield' ? 'Blocked' : `${h.type === 'damage' ? '−' : '+'}${h.amount}`;
    el.style.left = `${box.left + box.width / 2}px`;
    el.style.top = `${box.top + box.height / 2}px`;
    el.addEventListener('animationend', () => el.remove());
    fx.append(el);
  }
}

async function aim(from: string, to: string, ms: number): Promise<void> {
  const [a, b] = [keyEl(from)?.getBoundingClientRect(), keyEl(to)?.getBoundingClientRect()];
  if (!a || !b || ms <= 0) return;
  const [x1, y1, x2, y2] = [a.left + a.width / 2, a.top + a.height / 2, b.left + b.width / 2, b.top + b.height / 2];
  const line = document.createElement('div');
  line.className = 'aim';
  line.innerHTML = arrowSvg(x1, y1, x2, y2, Math.max(b.width, b.height) / 2 + 4);
  fx.append(line);
  await pause(ms);
  line.remove();
}

async function showCard(cardId: string | null, label: string, ms: number): Promise<void> {
  v.reveal = { cardId, label };
  draw();
  move(app.querySelector('.reveal'), [{ opacity: 0, scale: '.8' }, { opacity: 1, scale: '1' }], 160);
  await pause(ms);
  v.reveal = null;
}

// Plays one beat. The opponent's beats are slower, since the player already knows what they did themselves.
async function show(beat: Beat, shown: GameState, after: GameState, slow: boolean): Promise<void> {
  const step = () => { if (v.game === shown) { applyBeat(shown, beat, after); draw(); } };
  switch (beat.kind) {
    case 'card':
      step();
      if (slow) await showCard(beat.cardId, 'Opponent plays', 1100);
      if (v.game !== shown) return;
      draw();
      if (beat.target) await aim(`h:${beat.who}`, beat.target, slow ? 600 : 200);
      return;
    case 'power':
      step();
      move(app.querySelector(`.hero-row.${beat.who === ME ? 'mine' : 'foe'} .power`), [{ scale: '1.25' }, { scale: '1' }], 350);
      if (beat.target) await aim(`h:${beat.who}`, beat.target, slow ? 600 : 200);
      else await pause(slow ? 450 : 100);
      return;
    case 'aim':
      if (beat.battlecry) await aim(keyEl(beat.from) ? beat.from : `h:${beat.who}`, beat.to, slow ? 600 : 200);
      else if (slow) await aim(beat.from, beat.to, 450);
      return;
    case 'attack': {
      const [from, to] = [keyEl(beat.from), keyEl(beat.to)];
      if (!from || !to || still.matches) return;
      const [a, b] = [from.getBoundingClientRect(), to.getBoundingClientRect()];
      from.style.zIndex = '5';
      move(from, [{ translate: '0 0' }, { translate: `${(b.left - a.left) * 0.8}px ${(b.top - a.top) * 0.8}px` }], 170);
      await pause(165);
      return;
    }
    case 'secret':
      step();
      await showCard(beat.cardId, beat.who === ME ? 'Your secret triggers' : 'Enemy secret triggers', 1400);
      if (v.game === shown) draw();
      return;
    case 'lost':
      step();
      await showCard(beat.cardId, `${beat.who === ME ? 'Your card is' : "Opponent's card is"} ${beat.how}`, 1000);
      if (v.game === shown) draw();
      return;
    case 'hits':
      step();
      floats(beat.hits);
      for (const h of beat.hits) if (h.type === 'damage') move(keyEl(h.key), [{ translate: '-5px 0' }, { translate: '5px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], 220);
      await pause(slow ? 450 : 220);
      return;
    case 'deaths': case 'leave':
      for (const iid of beat.kind === 'deaths' ? beat.iids : [beat.iid]) {
        const el = keyEl(`m:${iid}`);
        move(el, [{ opacity: 1, scale: '1' }, { opacity: 0, scale: '.6' }], 260);
      }
      await pause(250);
      step();
      return;
    case 'summon':
      step();
      move(keyEl(`m:${beat.iid}`), [{ opacity: 0, scale: '1.35' }, { opacity: 1, scale: '1' }], 200);
      await pause(slow ? 280 : 100);
      return;
    case 'draw':
      step();
      if (beat.who === ME) move(app.querySelector('.hand-card:last-child .face'), [{ opacity: 0, translate: '70px -50px' }, { opacity: 1, translate: '0 0' }], 260);
      else move(app.querySelector('.hero-row.foe .count'), [{ color: '#fff', scale: '1.2' }, { scale: '1' }], 300);
      await pause(beat.who === ME ? 240 : 180);
      return;
    case 'steal': case 'transform': case 'weapon': step(); await pause(slow ? 350 : 120); return;
    case 'secretSet': case 'turn': step();
  }
}

// Plays an action out on a display copy of the match. The result is saved first, so reloading never undoes it.
// Resolves to false if the match was left meanwhile.
async function perform(action: Action): Promise<boolean> {
  const before = v.game!;
  rushing = false;
  pace = action.player === FOE ? SPEEDS[v.settings.speed] : 1;
  const tip = currentTip(v);
  if (tip && action.player === ME) markSeen(tip);
  v.sel = null;
  v.hint = '';
  const result = apply(before, action);
  const after = { ...result.state, log: [] };
  const lines = narrate(result.events, before, after, ME, action);
  save(after, [...v.log, ...lines]);
  if (action.type !== 'MULLIGAN') {
    const shown = cloneState(before);
    v.game = shown;
    for (const beat of toBeats(result.events, action, ME)) {
      await show(beat, shown, after, action.player === FOE);
      if (v.game !== shown) return false;
    }
  }
  v.game = after;
  v.log.push(...lines);
  if (lines.length) say.textContent = lines.map((l) => l.text).join('. ');
  v.reveal = null;
  v.busy = after.phase === 'PLAY' && after.active === FOE;
  draw();
  return true;
}

async function opponentTurn(): Promise<void> {
  while (v.game?.phase === 'PLAY' && v.game.active === FOE) {
    const seen = v.game;
    v.busy = true;
    await wait(AI_DELAY * SPEEDS[v.settings.speed]);
    await menuClosed();
    if (v.game !== seen) return;
    queued = null;
    if (!await perform(defaultPolicy(seen, { rngState: seen.rngState ^ 0x5bd1e995 }))) return;
  }
  const next = queued;
  queued = null;
  if (next && playing()) matchClick(...next);
}

async function act(action: Action): Promise<void> {
  if (v.busy) return;
  v.busy = true;
  if (await perform(action)) await opponentTurn();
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
  if (v.busy && v.game?.phase === 'PLAY' && v.game.active === ME) {
    queued = [name, arg];
    rushing = true;
    rush?.();
    return;
  }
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
  queued = null;
  fx.replaceChildren();
}

function saveSettings(): void {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(v.settings)); } catch { /* storage unavailable: keep them for this visit */ }
}

function markSeen(tip: Tip): void {
  if (!v.settings.seen.includes(tip)) v.settings.seen.push(tip);
  saveSettings();
}

function toggleMenu(): void {
  v.menu = !v.menu;
  draw();
  app.querySelector<HTMLElement>(v.menu ? '.menu [data-act="menu"]' : '.menu-button')?.focus({ preventScroll: true });
  if (!v.menu) resume?.();
}

// Buttons that change the page around the game, never the run itself.
function clickPage(name: string, arg: string): boolean {
  if (name === 'log') toggleLog();
  else if (name === 'menu') toggleMenu();
  else {
    if (name === 'speed') v.settings.speed = arg as Speed;
    else if (name === 'tips-again') v.settings.seen = [];
    else if (name === 'tip') markSeen(arg as Tip);
    else return false;
    saveSettings();
    draw();
  }
  return true;
}

function toggleLog(): void {
  v.logOpen = !v.logOpen;
  draw();
  if (!still.matches) app.querySelector('.log-panel')?.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
}

function click(name: string, arg: string): void {
  v.peek = null;
  if (clickPage(name, arg)) return;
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

// Tapping or clicking a card only reads it. Playing takes a drag, or Enter on the focused card for keyboards.
function readCard(iid: number): void {
  v.peek = v.peek === iid ? null : iid;
  v.sel = null;
  if (!playing()) { draw(); return; }
  const sel: Selection = { src: 'card', iid };
  const step = nextStep(v.game!, ME, legalActions(v.game!, ME), sel);
  hint(step.need === 'none' ? "You can't play that right now" : dragAims(v.game!, ME, sel, step) ? 'Drag it onto a target to play it' : 'Drag it onto the board to play it');
}

let holdTimer = 0;
let held = false;

app.addEventListener('click', (e) => {
  if (held) { held = false; return; }
  const el = (e.target as Element).closest<HTMLElement>('[data-act]');
  if (el?.dataset.act === 'card' && e.detail > 0) readCard(Number(el.dataset.arg));
  else if (el && !el.hasAttribute('disabled')) click(el.dataset.act!, el.dataset.arg ?? '');
  if (v.peek !== null && !el?.matches('.hand-card')) { v.peek = null; draw(); }
});

// The card that follows the pointer, or the line from the attacker or hero to it.
const carried = document.createElement('div');

function targetAt(x: number, y: number): HTMLElement | undefined {
  return [...app.querySelectorAll<HTMLElement>('.targetable')].find((el) => {
    const b = el.getBoundingClientRect();
    return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
  });
}

function dragStep(): { aims: boolean; minion: boolean } {
  const step = nextStep(v.game!, ME, legalActions(v.game!, ME), v.sel!);
  const id = v.sel!.src === 'card' ? v.game!.players[ME].hand.find((h) => h.iid === (v.sel as { iid: number }).iid)!.cardId : null;
  return { aims: dragAims(v.game!, ME, v.sel!, step), minion: id !== null && cardDef(id).type === 'MINION' };
}

const placed = () => (v.sel?.src === 'card' && playing() ? placedMinion(v, nextStep(v.game!, ME, legalActions(v.game!, ME), v.sel)) : null);

function aimAt(x: number, y: number): void {
  const sel = v.sel!;
  const minion = sel.src === 'attack' && sel.attacker !== HERO_ATTACKER ? sel.attacker : placed()?.iid;
  const from = keyEl(minion === undefined ? `h:${ME}` : `m:${minion}`)!.getBoundingClientRect();
  const over = targetAt(x, y);
  app.querySelectorAll('.targetable').forEach((el) => el.classList.toggle('hovered', el === over));
  carried.className = 'aim';
  carried.removeAttribute('style');
  carried.innerHTML = arrowSvg(from.left + from.width / 2, from.top + from.height / 2, x, y);
  fx.append(carried);
}

// A mouse aims a placed minion without holding a button. A finger drags from the minion or taps the target.
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || v.dragging || v.menu) return;
  const minion = placed();
  if (!minion) return;
  const b = keyEl(`m:${minion.iid}`)!.getBoundingClientRect();
  if (e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom) carried.remove();
  else aimAt(e.clientX, e.clientY);
});

const overBoard = (y: number) => y < app.querySelector('.hand')!.getBoundingClientRect().top;
const myCenters = () => [...app.querySelectorAll('.board.mine button.minion')].map((el) => { const b = el.getBoundingClientRect(); return b.left + b.width / 2; });

const cancelDrag = watchDrag(app, {
  press() {
    if (v.busy && v.game?.phase === 'PLAY' && v.game.active === ME) { rushing = true; rush?.(); }
  },
  begin(el) {
    if (!playing()) return v.busy && v.game?.active === ME ? 'wait' : 'no';
    if (el.matches('.placed')) {
      if (v.sel?.src !== 'card') return 'no';
      v.sel = { ...v.sel, position: v.sel.position ?? 0 };
      v.dragging = true;
      draw();
      return 'yes';
    }
    if (placed() && !el.matches('.hand-card')) return 'no'; // a shaky click on a target is still a click
    const arg = el.dataset.arg ?? '';
    const sel: Selection = el.classList.contains('hand-card') ? { src: 'card', iid: Number(arg) }
      : el.classList.contains('power') ? { src: 'power' }
        : { src: 'attack', attacker: arg.startsWith('h:') ? HERO_ATTACKER : Number(arg.slice(2)) };
    const step = nextStep(v.game!, ME, legalActions(v.game!, ME), sel);
    if (sel.src === 'power' && step.need !== 'target') return 'no';
    clearTimeout(holdTimer);
    if (step.need === 'none') {
      v.sel = null;
      hint(sel.src === 'card' ? "You can't play that right now" : "That can't attack right now");
      return 'no';
    }
    Object.assign(v, { sel, peek: null, dragging: true, hint: '' });
    draw();
    return 'yes';
  },
  move(x, y, touch) {
    const sel = v.sel!;
    const { aims, minion } = dragStep();
    if (aims && (sel.src !== 'card' || minion || overBoard(y))) { aimAt(x, y); return; }
    app.querySelectorAll('.hovered').forEach((el) => el.classList.remove('hovered'));
    fx.append(carried);
    if (!carried.classList.contains('carried') && sel.src === 'card') {
      const card = v.game!.players[ME].hand.find((h) => h.iid === sel.iid)!;
      carried.className = 'carried';
      carried.innerHTML = cardFace(card.cardId, effectiveCost(v.game!, ME, card));
    }
    carried.classList.toggle('landing', minion && overBoard(y));
    carried.style.left = `${x}px`;
    carried.style.top = `${touch ? y - 50 : y}px`;
  },
  end(at) {
    const sel = v.sel;
    const { aims, minion } = sel ? dragStep() : { aims: false, minion: false };
    const target = at && aims ? targetAt(at.x, at.y)?.dataset.key : undefined;
    const onBoard = at !== null && overBoard(at.y);
    const position = at && minion ? dropPosition(myCenters(), at.x) : undefined;
    carried.remove();
    carried.className = '';
    v.dragging = false;
    v.sel = null;
    held = true; // the click some browsers send after a drag is not a tap
    setTimeout(() => { held = false; }, 50);
    if (sel && aims) {
      const action = target ? withTarget(legalActions(v.game!, ME), sel, target) : undefined;
      if (action) void act(action);
      else if (minion && at) { v.sel = sel; draw(); } // keep the minion in place to try again
      else if (onBoard && sel.src === 'card') hint('Release it on a target to play it');
      else draw();
    } else if (sel?.src === 'card' && onBoard) advance({ ...sel, position }, true);
    else draw();
  },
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
  if (e.pointerType === 'touch' || v.dragging) return;
  const el = cardAt(e);
  if (el && !placed() && !(v.sel && el.classList.contains('hand-card'))) showPreview(el);
  else preview.hidden = true;
});
app.addEventListener('pointerleave', () => { preview.hidden = true; });
app.addEventListener('pointerdown', (e) => {
  held = false;
  const el = cardAt(e);
  if (e.pointerType === 'touch' && el) holdTimer = window.setTimeout(() => { if (v.dragging) return; held = true; showPreview(el); }, 300);
});
for (const type of ['pointerup', 'pointercancel'] as const) {
  addEventListener(type, (e) => {
    clearTimeout(holdTimer);
    if (e.pointerType === 'touch') preview.hidden = true;
  });
}
addEventListener('keydown', (e) => { if (e.key !== 'Shift' && !e.ctrlKey && !e.metaKey && !e.altKey) keyboard = true; }, true);
addEventListener('pointerdown', () => { keyboard = false; }, true);
// The keyboard's version of hovering.
app.addEventListener('focusin', (e) => {
  const el = keyboard ? cardAt(e) : null;
  if (el?.matches('button')) showPreview(el);
  else preview.hidden = true;
});
app.addEventListener('contextmenu', (e) => { if (cardAt(e)) e.preventDefault(); });

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && v.menu) { toggleMenu(); return; }
  if (e.key !== 'Escape' || !v.game) return;
  if (v.dragging) { cancelDrag(); return; }
  if (v.sel) { v.sel = null; draw(); } else if (v.logOpen) toggleLog();
});

watchArt(app);
watchArt(preview);
load();
draw();
if (v.game?.phase === 'PLAY' && v.game.active === FOE) void opponentTurn();
