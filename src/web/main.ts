import { trackerPanel } from './tracker';
import { watchBack } from './back';
import { chooseMulligan } from '../ai/mulligan';
import { defaultPolicy } from '../ai/planner';
import { chooseClass, newRun, nextMatch, pickCard, recordResult, upgradeMatch, upgradeRun, type RunState } from '../draft/run';
import type { PoolId } from '../draft/cardPool';
import { apply, cardDef, effectiveCost, HERO_ATTACKER, legalActions, newGame } from '../engine/game';
import { cloneState, findMinion } from '../engine/state';
import type { Action, CardClass, CardInstance, GameEvent, GameState, PlayerId } from '../engine/types';
import { cardUrl, preloadArt, watchArt } from './art';
import { arrowSvg } from './arrow';
import { watchDrag } from './drag';
import { dragAims, dropPosition, nextStep, targetKey, withTarget, type Selection } from './interaction';
import {
  armorUp, becomeHero, boom, COLORS, GOLD, glow, pillar, breakIce, burstBubble, carry, castCard, closeBubble, closeRing, crossCuts, dropIn, fadeIn, FLARE, flare, fold, gather, growIce, healingRing, mend, pop, puff, rise, seize,
  riseBack, settleMark, slam, strip, swell, turnOver, unveil, vortex, whirl,
} from './effects';
import { destroys, hitsAll, lookOf, poisons, splits } from './looks';
import { SUMMONED } from './effectFiles';
import { ANSWERS_SPELL, AREAS, CASTS, STRIKES } from './signatures';
import { arriveAs, hasArea, perform as performCard, strikeAs, sweepAs, type Stage } from './spectacle';
import { moment, setVolume, sound, spellSound, watchSound, type Sound } from './sound';
import { preloadScreen, preloadSounds, voice, voiceUrl } from './voice';
import { appear, closeFan, fadeOut, lightRow, presentHero, riseIn, sendHero, shine, sink, swellHero, takeCard, tick, wordsOf, type Shown } from './drafting';
import { setUpInstall, updateIfSafe } from './install';
import { battlecry, arriveInLight, banner, callDown, celebrate, clash, coat, fall, flip, hammer, joust, lightUp, lock, owe, powerBack, refill, rootUp, showResult, spend, spinDagger, spinIn, usePower, type Fighter } from './moments';
import { applyBeat, changes, chosenCard, heft, isSecretCard, newCards, putInPiles, REPLACES_ALL, toBeats, type Beat, type Cause, type Hit } from './playback';
import { burn, burst, CARD, clang, dropHold, dropTime, equip, finishMotions, fly, force, homeward, hurtFlash, impact, lift, lunge, quake, resume as resumeMotions, run, settle, shatter, slash, spotOf, STEEL, tear, tempo, thump, type Blow, type Spot } from './motion';
import { cardsOf, chosenDeck, chosenFoe, newBuilding, newShelf, playable, shelfOf, WHY, type Duel, type Playable } from './building';
import { DECKS_KEY, deleteDeck, loadDecks, saveDeck, updateDeck } from './deckStore';
import { eraPool, type EraId } from '../decks/eras';
import { addCard as withCard, newDeck, refusal, removeCard, renameDeck, trimName, withResult, type Deck } from '../decks/deck';
import { pageAt } from '../decks/browse';
import { cardBack, cardFace, inHand, portrait } from './pieces';
import { COIN, currentTip, discovering, FOE, hiddenFace, ME, minionTile, placedMinion, render, resultKind, type Place, type View } from './render';
import { paceOf, parseSettings, type Picks, type Settings, type Speed, type Tip } from './settings';
import { cardName, className, narrate, type LogLine } from './text';
import { CTHUN, cthunStats } from '../engine/cthun';

const SAVE_KEY = 'classic-arena:v2';
const SETTINGS_KEY = 'classic-arena:settings';
const AI_DELAY = 500;
const app = document.getElementById('app')!;
const preview = document.getElementById('preview')!;
const fx = document.getElementById('fx')!;
const say = document.getElementById('say')!;

function loadSettings(): Settings {
  try { return parseSettings(localStorage.getItem(SETTINGS_KEY)); } catch { return parseSettings(null); }
}

const v: View = { run: null, place: 'menu', game: null, duel: null, sel: null, peek: null, dragging: false, mulligan: [], log: [], logOpen: false, foeOpen: false, reveal: null, hint: '', looking: false, busy: false, next: null, waiting: [], menu: '', settings: loadSettings(), building: newBuilding() };
let hintTimer = 0;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keyEl = (key: string) => app.querySelector<HTMLElement>(`[data-key="${key}"]`);

function save(game = v.game, log = v.log): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ run: v.run, game, duel: v.duel, log: log.slice(-60) })); } catch { /* storage unavailable: play on without saving */ }
}

function load(): void {
  v.building.decks = loadDecks();
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as { run: RunState | null; game: GameState | null; duel?: Duel | null; log: LogLine[] } | null;
    // A match under way comes straight back. Anything else waits behind the main menu.
    if (saved) Object.assign(v, { run: upgradeRun(saved.run), game: upgradeMatch(saved.game), duel: saved.duel ?? null, place: !saved.game ? 'menu' : saved.duel ? 'constructed' : 'arena', log: saved.log });
    render(v);
  } catch {
    Object.assign(v, { run: null, game: null, duel: null, place: 'menu', log: [] });
  }
}

// Cards and minions slide to their new places instead of jumping there.
function places(): Map<string, DOMRect> {
  return new Map([...app.querySelectorAll<HTMLElement>('.table .minion[data-key], .table .hand-card, .table .hero, .opening .pick')].filter((el) => el.style.visibility !== 'hidden').map((el) => [el.dataset.key!, el.getBoundingClientRect()]));
}
let blow: Blow | null = null;
let lunging = false;
let duel: { from: string; to: string } | null = null; // the last attack, also when nothing moves
let lunger: string | null = null; // on its way to its target, also across redraws
function slide(before: Map<string, DOMRect>): void {
  const moves = [...before].flatMap(([key, a]) => {
    const el = keyEl(key);
    const b = el?.getBoundingClientRect();
    const [x, y] = b ? [a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2] : [0, 0];
    return el && key !== lunger && Math.hypot(x, y) > 2 ? [{ el, key, x, y }] : [];
  });
  for (const { el, key, x, y } of moves) if (lunging && blow?.from === key) homeward(el, blow, x, y);
  else el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 260 * Math.min(1, tempo.pace), easing: 'ease-out' });
}

// What the table shows, to animate what changed since the last redraw: turns, mana and hero powers.
interface Side { mana: number; max: number; locked: number; owed: number; used: boolean; power: string; }
interface Table { active: number; idle: boolean; end: string; sides: { side: Side; power: string }[]; atk: string[]; }
let table: Table | null = null;
let firing: number | null = null;
// Only the face of the button turns over, so the button itself can always be clicked.
const endTurn = () => app.querySelector<HTMLElement>('.end-turn .lid');
function watchTable(): void {
  if (firing !== null) keyEl(`p:${firing}`)?.classList.remove('used');
  const g = v.game?.phase === 'PLAY' ? v.game : null;
  const old = table;
  table = g && {
    active: g.active, idle: endTurn()!.classList.contains('idle'), end: endTurn()!.outerHTML,
    sides: g.players.map((pl, p) => ({ side: { mana: pl.mana, max: pl.maxMana, locked: pl.overloadLocked, owed: pl.overloadPending, used: pl.heroPowerUsed && firing !== p, power: pl.heroPowerId }, power: inert(keyEl(`p:${p}`)!.outerHTML) })),
    atk: g.players.map((_, p) => keyEl(`h:${p}`)?.querySelector('b.atk')?.textContent ?? ''),
  };
  if (!old || !table) return;
  const turned = old.active !== table.active;
  table.sides.forEach(({ side: now }, p) => {
    const { side: was } = old.sides[p];
    const volume = p === ME ? 1 : 0.6;
    if (!turned && now.mana < was.mana && now.max >= was.max) moment('spendMana', { volume });
    if (now.used !== was.used && now.power === was.power) moment(now.used ? 'powerUsed' : 'powerReady', { volume });
    if (now.owed > was.owed) sound('overload');
    if (!turned && was.max && (now.max > was.max || now.mana > was.mana) && shownCard !== COIN) sound('mana');
  });
  if (turned && table.active === ME) for (let i = 0; i < Math.min(3, table.sides[ME].side.mana); i++) sound('refill', { delay: 500 + i * 100 });
  if (tempo.calm) return;
  if (turned || (table.idle && !old.idle)) turnAround(old.end, endTurn, 'X');
  table.sides.forEach(({ side: now }, p) => {
    const { side: was, power } = old.sides[p];
    const row = `.hero-row.${p === ME ? 'mine' : 'foe'}`;
    const find = (selector: string) => () => app.querySelector<HTMLElement>(`${row} ${selector}`);
    const gem = (i: number) => find(`.mana i:nth-of-type(${i + 1})`)();
    const count = find('.mana span');
    if (turned && table!.active === p) {
      refill(gem, 0, now.mana, count);
      if (now.locked) lock(gem, now.max - now.locked, now.max);
    } else if (now.mana > was.mana) refill(gem, was.mana, now.mana, count);
    else if (now.mana < was.mana) spend(gem, was.mana, now.mana, count);
    if (now.owed > was.owed) owe(count);
    if (now.used !== was.used && now.power === was.power) {
      const el = () => keyEl(`p:${p}`);
      turnAround(power, el, 'Y');
      if (!now.used) powerBack(spotOf(el())!);
    }
    if (Number(table!.atk[p]) > Number(old.atk[p])) pop(find('.hero b.atk'));
  });
}
function turnAround(old: string, find: () => HTMLElement | null, axis: 'X' | 'Y'): void {
  const el = find();
  const at = spotOf(el);
  if (at) flip(old, at, el!.offsetHeight, find, axis);
}

const CHOICES = ['.own .choices', '.rival .choices'];
const LISTS = ['.deck:not(.tracker) ul', '.tracker ul', ...CHOICES];
function draw(): void {
  const before = tempo.calm ? null : places();
  const scrolls = LISTS.map((list) => app.querySelector(list)?.scrollTop);
  const menuScroll = app.querySelector('.menu-panel')?.scrollTop ?? 0;
  v.building.size = pageSize();
  app.innerHTML = render(v);
  hold?.();
  v.game?.players[ME].hand.forEach((card) => { preloadArt(card.cardId); preloadSounds(card.cardId, cardDef(card.cardId).name); });
  v.game?.players.forEach(({ heroPowerId }) => preloadSounds(heroPowerId, cardName(heroPowerId)));
  if (!v.game && ['collection', 'decks', 'hero', 'editor'].includes(v.place)) preloadScreen('collection');
  if (!v.game && v.place === 'arena') preloadScreen('draft');
  hideArriving();
  if (before) slide(before);
  resumeMotions();
  watchTable();
  lunging = false;
  if (!v.dragging && !placed()) carried.remove();
  LISTS.forEach((name, i) => { const list = app.querySelector(name); if (list) list.scrollTop = scrolls[i] ?? 0; });
  // The decks chosen last are in view when the screen opens.
  CHOICES.forEach((name) => { if (scrolls[LISTS.indexOf(name)] === undefined) one(`${name} [aria-pressed=true]`)?.scrollIntoView({ block: 'nearest' }); });
  const menu = app.querySelector('.menu-panel');
  if (menu) menu.scrollTop = menuScroll;
  preview.hidden = true;
  syncBack();
  loadNextPage();
  updateIfSafe();
}

// Shows a new selection. While something is playing out only the marks change, because replacing an element would cut its
// motion short, unless something has to be added or removed.
const MARKS = ['targetable', 'hovered', 'ready', 'selected', 'playable', 'dragged', 'queued'];
function update(): void {
  const page = document.createElement('template');
  page.innerHTML = render(v);
  const now = page.content;
  if (!v.busy || v.game?.phase !== 'PLAY' || ['.placed', '.reader', '.modal'].some((s) => !now.querySelector(s) !== !app.querySelector(s))) { draw(); return; }
  now.querySelectorAll<HTMLElement>('[data-key]').forEach((to) => {
    const el = keyEl(to.dataset.key!);
    if (!el) return;
    for (const mark of MARKS) el.classList.toggle(mark, to.classList.contains(mark));
    if (to.dataset.act) el.dataset.act = to.dataset.act;
  });
  one('.match')!.classList.toggle('targeting', now.querySelector('.targeting') !== null);
  one('.end-turn')!.toggleAttribute('disabled', now.querySelector('.end-turn:disabled') !== null);
  for (const s of ['.prompt', '.reader']) {
    const [el, to] = [one(s), now.querySelector(s)];
    if (el && to) el.innerHTML = to.innerHTML;
  }
  preview.hidden = true;
  if (!v.dragging && !placed()) carried.remove();
}

function hint(text: string): void {
  say.textContent = text;
  v.hint = text;
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => { v.hint = ''; if (v.game) update(); }, 1600);
  update();
}

// Says why something cannot be done now.
function refuse(why: string): void {
  moment('refused');
  hint(why);
}

// What was picked up goes back, or the aim is given up.
function letBe(): void {
  if (v.sel) moment('putBack');
  v.sel = null;
}

async function pause(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise<void>((r) => { setTimeout(r, ms * tempo.pace); });
  await menuClosed();
}

// The match holds still while the help is open, or while an upright phone is asked to turn.
const upright = matchMedia('(max-width: 560px) and (orientation: portrait)');
upright.addEventListener('change', () => resume?.());
let resume: (() => void) | null = null;
async function menuClosed(): Promise<void> {
  while (v.menu || upright.matches) await new Promise<void>((r) => { resume = r; });
}

function move(el: Element | null | undefined, frames: Keyframe[], duration: number): void {
  if (el && !tempo.calm) el.animate(frames, { duration: duration * Math.min(1, tempo.pace), easing: 'ease-out', fill: 'backwards' });
}

async function aim(from: string, to: string, ms: number): Promise<void> {
  const [a, b] = [keyEl(from)?.getBoundingClientRect(), keyEl(to)?.getBoundingClientRect()];
  if (!a || !b || ms <= 0) return;
  const [x1, y1, x2, y2] = [a.left + a.width / 2, a.top + a.height / 2, b.left + b.width / 2, b.top + b.height / 2];
  const line = document.createElement('div');
  line.className = 'aim';
  line.innerHTML = arrowSvg(x1, y1, x2, y2);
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

// Real cards and minions stay hidden while their double is on its way to them.
const arriving = new Set<string>();
async function arrive(key: string | null, motion: Promise<void>): Promise<void> {
  if (key) { arriving.add(key); hideArriving(); }
  await motion;
  if (!key) return;
  arriving.delete(key);
  const el = keyEl(key);
  if (!el) return;
  el.style.visibility = '';
  if (tempo.calm) el.animate([{ opacity: 0 }, { opacity: 1 }], 200);
}
function hideArriving(): void {
  for (const key of arriving) keyEl(key)?.style.setProperty('visibility', 'hidden');
}

// A minion lands with the weight of its cost.
function land(key: string, cardId: string): void {
  thump(keyEl(key), heft(cardId));
  const { cost } = cardDef(cardId);
  sound(cost >= 7 ? 'heavy' : cost >= 4 ? 'medium' : 'light');
}
const MAGIC: Record<ReturnType<typeof lookOf>, Sound> = {
  fire: 'fire', frost: 'frost', arcane: 'arcane', holy: 'holy', shadow: 'shadow', nature: 'nature', lightning: 'storm', fel: 'fel', arrow: 'arrow', knife: 'arrow', slash: 'slash',
};

const handSpot = (iid: number) => spotOf(keyEl(`c:${iid}`)?.querySelector('.face'));
const pileSpot = (kind: 'deck' | 'fan', who: number) => spotOf(app.querySelector(`[data-pile="${kind}-${who}"]`));
const inert = (html: string) => html.replace(/data-(key|act|arg|card)="[^"]*"/g, '').replace('<button', '<div').replace('</button>', '</div>');
function centreSpot(): Spot {
  const b = app.querySelector('.table')!.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height * 0.45, w: Math.min(235, b.width * 0.46, b.height * 0.36) };
}

// Where the card being played was let go, and where a played minion's card is when the minion appears.
interface Drop { iid: number; spot: Spot | null; }
let dropped: Drop | null = null;
let played: { who: number; cardId: string | null; spot: Spot | null } | null = null;
// Where the player's own card flared, and where minions that have since left the board stood.
let castAt: Spot | null = null;
const SHADOWFLAME = 'VAN_EX1_303';
let burning: Spot | null = null; // the minion Shadowflame bursts out of
const gone = new Map<string, { spot: Spot; cardId: string }>();

// The table as a card's own animation sees it, from the side of whoever plays it.
let countered = false;
let provoked: string | undefined; // whose attack, or which minion played, a secret answers
function stageOf(who: PlayerId, from: string, target?: string): Stage | null {
  const hero = spotOf(keyEl(from)) ?? heroSpot(who);
  const foe = heroSpot(1 - who);
  if (!hero || !foe) return null;
  const row = (p: number) => (v.game?.players[p].board ?? []).flatMap((m) => placeOf(`m:${m.iid}`)() ?? []);
  return {
    hero, foe, target: target ? placeOf(target)() : null, mine: row(who), theirs: row(1 - who), deck: pileSpot('deck', who), foeHand: pileSpot('fan', 1 - who),
    foeWeapon: spotOf(keyEl(`w:${1 - who}`)), mana: spotOf(one(`.hero-row.${who === ME ? 'mine' : 'foe'} .mana`)),
  };
}
// Resolves once what the card does should show.
async function performIn(shown: GameState | null, cardId: string, who: PlayerId, from: string, target?: string): Promise<void> {
  if (await performCard(cardId, () => (v.game === shown ? stageOf(who, from, target) : null))) await menuClosed();
}

async function showPlay(beat: Extract<Beat, { kind: 'card' }>, step: () => void, slow: boolean): Promise<void> {
  const shown = v.game;
  const { cardId } = beat;
  const face = cardId ? cardFace(cardId) : hiddenFace();
  const minion = cardId !== null && cardDef(cardId).type === 'MINION';
  let at: Spot | null = dropped?.iid === beat.iid ? dropped.spot : handSpot(beat.iid);
  // One that waited on the board for its target was heard when it was put there.
  if (cardId !== COIN && !(dropped?.iid === beat.iid && !dropped.spot)) moment('playCard', { volume: beat.who === ME ? 1 : 0.6 });
  dropped = null;
  const from = slow ? pileSpot('fan', FOE) : null;
  step();
  if (slow) {
    if (cardId) { preloadArt(cardId); preloadSounds(cardId, cardDef(cardId).name); }
    v.reveal = { cardId, label: 'Opponent plays' };
    draw();
    const shownFace = () => app.querySelector<HTMLElement>('.reveal .face');
    if (from && !tempo.calm) {
      shownFace()!.style.visibility = 'hidden';
      await fly(face, cardBack(), { ...from, turn: 14 }, () => spotOf(shownFace()), 310, { land: true });
      shownFace()?.style.removeProperty('visibility');
      await menuClosed();
    } else await pause(310);
    await pause(minion ? 800 : 690);
    if (v.game !== shown) return;
    at = spotOf(shownFace());
    v.reveal = null;
    draw();
  }
  if (cardId === COIN) sound('coin');
  if (!cardId || minion || isSecretCard(cardId) || cardDef(cardId).type === 'WEAPON') { played = { who: beat.who, cardId, spot: at }; return; }
  if (!slow) {
    const hero = beat.target ? spotOf(keyEl(`h:${ME}`)) : null;
    castAt = at = hero ? { ...hero, w: hero.w * 0.8 } : at;
  }
  spellSound(cardDef(cardId).name, 'cast');
  if (at) void castCard(face, at, lookOf(cardId));
  if (beat.target && (slow || tempo.calm)) await aim(`h:${beat.who}`, beat.target, slow ? 600 : 220);
  else await pause(FLARE);
  if (cardId === SHADOWFLAME && beat.target) burning = placeOf(beat.target)();
  if (!countered) await performIn(shown, cardId, beat.who, `h:${beat.who}`, beat.target);
}

// C'Thun appears beside the board as he was, and grows before everyone's eyes.
async function showCthun(beat: Extract<Beat, { kind: 'cthun' }>, step: () => void, shown: GameState): Promise<void> {
  const was = cthunStats(shown.players[beat.who]);
  const whose = beat.who === ME ? 'Your' : "Opponent's";
  const { attack, health, taunt } = beat;
  v.reveal = { cardId: CTHUN, label: `${whose} C'Thun`, held: { ...was, blood: false }, cls: 'cthun' };
  step();
  const face = () => one('.reveal.cthun .face');
  move(one('.reveal'), [{ opacity: 0, scale: '.7', filter: 'brightness(.2)' }, { opacity: 1, scale: '1', filter: 'none' }], 200);
  moment('cthun');
  await pause(260);
  if (v.game !== shown) return;
  v.reveal = { cardId: CTHUN, label: `${whose} C'Thun: ${attack}/${health}${taunt ? ', Taunt' : ''}`, held: { attack, health, blood: false }, cls: 'cthun' };
  draw();
  const at = spotOf(face());
  if (at && !tempo.calm) { void glow(at, at.w * 1.9, COLORS.shadow, 420); puff({ ...at, w: 95 }, 30, COLORS.shadow, { speed: 260, r: 4 }); }
  if (attack !== was.attack) pop(() => one('.reveal.cthun .now.atk'));
  if (health !== was.health) pop(() => one('.reveal.cthun .now.hp'));
  if (taunt && !was.taunt) sound('taunt');
  await pause(850);
  if (v.game !== shown) return;
  v.reveal = null;
  draw();
}

// One of the spells that Yogg-Saron casts: shown, aimed, and gone in a flare. What it does follows.
async function showCast(beat: Extract<Beat, { kind: 'cast' }>, step: () => void, shown: GameState): Promise<void> {
  const { cardId, nth, of } = beat;
  if (nth === 1) {
    if (of > 1) moment('yogg');
    tempo.pace *= Math.max(0.45, Math.min(1, 1.15 - of * 0.05)); // up to thirty of them
  }
  const by = `${cardName(beat.by).split(',')[0]} casts`;
  v.reveal = { cardId, label: of > 1 ? `${by} ${nth} of ${of}` : by, cls: `cast ${beat.fizzled ? 'fizzled' : ''}` };
  step();
  draw();
  const from = keyEl(beat.from) ? beat.from : `h:${beat.who}`;
  move(one('.reveal'), [{ opacity: 0, scale: '.8' }, { opacity: 1, scale: '1' }], 140);
  if (!tempo.calm) { const at = spotOf(keyEl(from)); if (at) puff(at, 14, COLORS.shadow, { speed: 180, r: 3 }); }
  await pause(620);
  if (v.game !== shown) return;
  const at = spotOf(one('.reveal .face'));
  if (beat.fizzled) await pause(280);
  else if (cardId && beat.target) await aim(from, beat.target, 420);
  if (v.game !== shown) return;
  v.reveal = null;
  draw();
  if (beat.fizzled || !at) return;
  if (!cardId || isSecretCard(cardId)) { played = { who: beat.who, cardId, spot: at }; return; }
  spellSound(cardDef(cardId).name, 'cast');
  void castCard(cardFace(cardId), at, lookOf(cardId));
  await pause(FLARE);
  await performIn(shown, cardId, beat.who, from, beat.target);
}

const placeOf = (key: string) => () => { const el = keyEl(key); return el?.style.visibility === 'hidden' ? null : spotOf(el); };
const later = (shown: GameState, ms: number, then: () => void) => void (ms > 0 ? run(ms, () => undefined) : Promise.resolve()).then(() => { if (v.game === shown || !v.game) then(); });

// Which card made something happen, how that looks, and where it comes from.
function originOf(cause: Cause, shown: GameState): { cardId: string; look: ReturnType<typeof lookOf>; from: Spot | null } | null {
  const minion = cause.from.startsWith('m:') ? findMinion(shown, Number(cause.from.slice(2))) : null;
  const cardId = cause.cardId ?? minion?.cardId ?? gone.get(cause.from)?.cardId;
  if (!cardId) return null;
  const from = (cardId === SHADOWFLAME ? burning : null) ?? (cause.from === `h:${ME}` && !isSecretCard(cardId) ? castAt : null) ?? (cause.from.startsWith('d:') ? pileSpot('deck', cause.who) : cause.from.startsWith('f:') ? spotOf(cause.who === ME ? one(`.hand-card[data-card="${cardId}"] .face`) : null) ?? pileSpot('fan', cause.who) : spotOf(keyEl(cause.from))) ?? gone.get(cause.from)?.spot ?? spotOf(keyEl(`h:${cause.who}`));
  return { cardId, look: lookOf(cardId), from };
}

const RENO = 'LOE_011';
const HUHURAN = 'OG_309'; // sets off a Deathrattle
const BOOGEYMONSTER = 'OG_300';
const iced = (g: GameState) => g.players.flatMap((pl, who) => [...(pl.heroFrozen ? [`h:${who}`] : []), ...pl.board.filter((m) => m.frozen).map((m) => `m:${m.iid}`)]);
let missiles = 0;
let swept: string | null = null; // the card whose wave has already gone over the table
async function showHits(beat: Extract<Beat, { kind: 'hits' }>, step: () => void, shown: GameState, after: GameState, slow: boolean): Promise<void> {
  const landing = lunging && beat.hits.some((h) => h.key === blow?.to) ? blow : null;
  const hero = landing?.from.startsWith('h:');
  if (hero && v.game === shown) breakWeapon(Number(landing!.from.slice(2)), shown, after);
  const origin = beat.cause && !landing ? originOf(beat.cause, shown) : null;
  const harm = beat.hits.filter((h) => h.type === 'damage' || h.type === 'shield');
  const thrown = harm.filter((h) => h.key !== beat.cause?.from && !(beat.cause?.from.startsWith('p:') && h.key === `h:${beat.cause.who}`));
  const delays = new Map<string, number>();
  let rest = 0;
  if (origin && thrown.length) spellSound(cardName(origin.cardId), 'hit', MAGIC[origin.look]);
  if (origin?.from && thrown.length && !tempo.calm) {
    if (hasArea(origin.cardId) || (hitsAll(origin.cardId) && !STRIKES.has(origin.cardId))) {
      const row = (key: string) => { const m = key.startsWith('m:') ? findMinion(shown, Number(key.slice(2))) : null; return m ? String(m.owner) : null; };
      swept = origin.cardId;
      const times = sweepAs(origin.cardId, origin.look, origin.from, thrown.map((h) => ({ place: placeOf(h.key), row: row(h.key), f: force(h.amount) })));
      const first = Math.min(...times);
      rest = Math.max(...times) - first;
      thrown.forEach((h, i) => delays.set(h.key, times[i] - first));
      await run(first, () => undefined);
    } else {
      const from = origin.from;
      await Promise.all(thrown.map((h) => strikeAs(origin.cardId, origin.look, from, placeOf(h.key), force(h.amount), splits(origin.cardId) ? missiles++ : 0)));
    }
    await menuClosed();
  }
  const healed = beat.hits.filter((h) => h.type === 'heal');
  if (healed.length > 1 && !landing) {
    healingRing(app.querySelector('.table')!, healed.map((h) => placeOf(h.key))).forEach((ms, i) => delays.set(healed[i].key, ms));
    rest = Math.max(rest, 300);
  }
  const shields = new Map(harm.filter((h) => h.type === 'shield').map((h) => [h.key, placeOf(h.key)()]));
  const frozen = new Set(iced(shown));
  step();
  if (v.game !== shown) return;
  if (iced(shown).some((key) => !frozen.has(key))) sound('frozen');
  for (const key of iced(shown)) if (!frozen.has(key)) growIce(() => keyEl(key)?.querySelector<HTMLElement>('.ice'));
  if (landing) impact(keyEl(landing.to), landing);
  if (hero) void slash(spotOf(keyEl(landing!.to)) ?? landing!.at);
  const damaged = harm.filter((h) => h.type === 'damage');
  // Life Tap's own sound is enough for the damage it does to its hero.
  const struck = damaged.filter((h) => !h.quiet);
  if (landing) sound(hero ? 'slash' : landing.force >= 0.5 ? 'smash' : 'hit');
  else if (struck.some((h) => h.fatigue)) moment('fatigue');
  else if (struck.length && !(origin && thrown.length)) sound('hit');
  if (shields.size) sound('pop');
  if (healed.length) sound('heal');
  if (healed.length && origin?.cardId === RENO) {
    const at = placeOf(healed[0].key)();
    moment('reno');
    if (at && !tempo.calm) { void pillar(at); void glow(at, at.w * 2.6, GOLD, 700); }
  }
  if (beat.hits.some((h) => h.type === 'armor')) sound('armor');
  const worst = force(Math.max(0, ...damaged.map((h) => h.amount)));
  if (!landing && damaged.length > 2) quake(1 + 12 * worst, 180 + 240 * worst);
  for (const h of beat.hits) later(shown, delays.get(h.key) ?? 0, () => showHit(h, origin && thrown.includes(h) ? origin.look : null, h.key === landing?.to, shields.get(h.key) ?? null));
  if (rest && !tempo.calm) await pause(rest);
  if (!beat.more) await pause(slow ? 450 : 220);
}

function showHit(h: Hit, look: ReturnType<typeof lookOf> | null, struck: boolean, shield: Spot | null): void {
  const find = () => keyEl(h.key);
  const at = spotOf(find());
  if (h.type === 'heal') { mend(find, h.amount); return; }
  if (h.type === 'armor') { if (at) armorUp(at, h.amount); return; }
  if (look) boom(find(), force(h.amount), look);
  else if (!struck) move(find(), [{ translate: '-5px 0' }, { translate: '5px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], 220);
  if (h.type === 'shield') { if (shield) { rise('Blocked', 'word', shield); burstBubble(shield); } return; }
  burst(h.amount, placeOf(h.key));
  if (h.key === `h:${ME}`) hurtFlash(h.amount);
}

// Buffs, silence, freezing and shields, which the engine does not report. `apply` puts the new state on the screen.
async function showChanges(shown: GameState, after: GameState, action: Action, apply: () => void): Promise<void> {
  const found = changes(shown, after);
  const find = (key: string, part = '') => () => (part ? keyEl(key)?.querySelector<HTMLElement>(part) : keyEl(key));
  const cast = action.type === 'PLAY' ? shownCard : null;
  const chosen = (key: string) => cast !== null && (cardDef(cast).type === 'SPELL' || ('target' in action && action.target?.kind === 'minion' && key === `m:${action.target.iid}`));
  const spots = new Map(found.map((c) => [c.key, spotOf(keyEl(c.key))]));
  const armed = shown.players.flatMap(({ weapon: a }, p) => {
    const b = after.players[p].weapon;
    return a && b && a.cardId === b.cardId && (b.attack > a.attack || b.durability > a.durability) ? [{ key: `w:${p}`, atk: b.attack > a.attack, hp: b.durability > a.durability }] : [];
  });
  for (const w of armed) {
    if (cast === 'VAN_CS2_074') await coat(find(w.key), castAt);
    else if (cast === 'VAN_EX1_409') await hammer(find(w.key));
  }
  await Promise.all(found.map((c) => {
    const at = spots.get(c.key);
    return !at ? undefined : c.silenced ? closeRing(at) : c.raised && chosen(c.key) && !CASTS.has(cast!) ? gather(at) : undefined;
  }));
  if (v.game !== shown) return;
  const cold = [ME, FOE].filter((who) => shown.players[who].heroFrozen);
  if (found.some((c) => c.frozen) || [ME, FOE].some((who) => after.players[who].heroFrozen && !cold.includes(who))) sound('frozen');
  if (found.some((c) => c.shielded)) sound('bubble');
  if (found.some((c) => c.raised && findMinion(shown, Number(c.key.slice(2)))?.cardId === BOOGEYMONSTER)) moment('tasty');
  if (found.some((c) => c.bared && !c.silenced)) sound('pop');
  if (shown.players.some((pl) => pl.board.some((m) => !m.taunt && findMinion(after, m.iid)?.taunt))) sound('taunt');
  if (shown.players.some((pl) => pl.board.some((m) => { const left = m.taunt && findMinion(after, m.iid); return left && left.cardId === m.cardId && !left.taunt; }))) moment('tauntLost');
  apply();
  for (const who of [ME, FOE]) {
    const at = heroSpot(who);
    if (after.players[who].heroFrozen && !cold.includes(who)) growIce(find(`h:${who}`, '.ice'));
    else if (!after.players[who].heroFrozen && cold.includes(who) && at) breakIce(at, true);
  }
  for (const w of armed) {
    if (cast !== 'VAN_CS2_074' && cast !== 'VAN_EX1_409') clang(keyEl(w.key));
    if (w.atk) pop(find(w.key, 'b.atk'));
    if (w.hp) pop(find(w.key, 'b.hp'));
  }
  for (const c of found) {
    const at = spots.get(c.key);
    if (tempo.calm) { if (at) fadeIn(find(c.key)); continue; }
    if (c.silenced) strip(find(c.key), c.bared);
    else if (c.raised && chosen(c.key)) swell(find(c.key));
    if (c.atk) pop(find(c.key, '.atk'));
    if (c.hp) pop(find(c.key, 'b.hp'));
    if (c.shielded) closeBubble(find(c.key, '.bubble'));
    if (c.bared && !c.silenced && at) burstBubble(at);
    if (c.frozen) growIce(find(c.key, '.ice'));
    if (c.thawed && at) breakIce(at);
  }
}
let shownCard: string | null = null;
let lastDrawn: number | null = null;

// A minion that destroys by itself, such as Doomsayer, is known only by its trigger lighting up.
function destroyer(lit: string[] | undefined, shown: GameState): Cause | undefined {
  for (const from of lit ?? []) {
    const m = from.startsWith('m:') ? findMinion(shown, Number(from.slice(2))) : null;
    if (m && destroys(m.cardId) && (AREAS.has(m.cardId) || STRIKES.has(m.cardId))) return { who: m.owner, cardId: null, from };
  }
  return undefined;
}

// Minions that are destroyed rather than hurt are struck first, in the way of the card that does it.
async function doom(keys: string[], cause: Cause, shown: GameState): Promise<boolean> {
  const origin = originOf(cause, shown);
  const whole = keys.filter((key) => { const m = findMinion(shown, Number(key.slice(2))); return m && m.maxHealth > m.damage && key !== cause.from; });
  if (origin && whole.length) spellSound(cardName(origin.cardId), 'hit', MAGIC[origin.look]);
  if (!origin?.from || !whole.length || tempo.calm) return false;
  if (origin.cardId === 'VAN_EX1_312' || origin.cardId === 'OG_239') {
    const all = keys.flatMap((key) => { const el = keyEl(key); const at = spotOf(el); return el && at ? [{ html: inert(el.outerHTML), at }] : []; });
    keys.forEach((key) => arriving.add(key));
    hideArriving();
    await vortex(all, app);
    return true;
  }
  if (hasArea(origin.cardId)) {
    if (swept === origin.cardId) return false; // Shadowflame: the minion it burned was the source
    const row = (key: string) => String(findMinion(shown, Number(key.slice(2)))!.owner);
    const times = sweepAs(origin.cardId, origin.look, origin.from, whole.map((key) => ({ place: placeOf(key), row: row(key), f: 0.5 })));
    await Promise.all(whole.map((key, i) => run(times[i], () => undefined).then(() => boom(keyEl(key), 0.5, origin.look))));
    return false;
  }
  await Promise.all(whole.map(async (key) => {
    const at = placeOf(key)();
    if (at && origin.look === 'slash' && !STRIKES.has(origin.cardId)) return crossCuts(at);
    await strikeAs(origin.cardId, origin.look, origin.from!, placeOf(key), 0.5);
    boom(keyEl(key), 0.5, origin.look);
  }));
  return false;
}

// The engine does not report a weapon breaking. It has when the result no longer holds the weapon on show.
// Also wears down one that lost durability and is still whole.
function breakWeapon(who: number, shown: GameState, after: GameState, replaced = false): void {
  const { weapon } = shown.players[who];
  if (!weapon) return;
  const kept = after.players[who].weapon;
  if (!replaced && kept?.cardId === weapon.cardId) {
    if (kept.durability < weapon.durability) { weapon.durability = kept.durability; moment('weaponWorn'); }
    return;
  }
  const el = keyEl(`w:${who}`);
  const at = spotOf(el);
  shown.players[who].weapon = null;
  if (!replaced) sound('break');
  if (at) void shatter(`<div class="weapon">${el!.querySelector('.oval')!.outerHTML}</div>`, at, 1, { f: 0.15, count: 7, colors: STEEL });
}

// Plays one beat. The opponent's beats are slower, since the player already knows what they did themselves.
async function show(beat: Beat, shown: GameState, after: GameState, slow: boolean, action: Action): Promise<void> {
  const step = () => { if (v.game === shown) { applyBeat(shown, beat, after); draw(); } };
  for (const key of beat.lit ?? []) flare(() => keyEl(key)?.querySelector<HTMLElement>('.bolt'));
  switch (beat.kind) {
    case 'card': return showPlay(beat, step, slow);
    case 'power':
      firing = tempo.calm ? null : beat.who; // it turns over once it is done
      spellSound(cardName(shown.players[beat.who].heroPowerId), 'cast');
      step();
      if (beat.target && (slow || tempo.calm)) await aim(`p:${beat.who}`, beat.target, slow ? 600 : 200);
      else if (slow) await pause(300);
      await usePower(shown.players[beat.who].heroPowerId, () => keyEl(`p:${beat.who}`), spotOf(keyEl(`h:${beat.who}`)?.querySelector('.portrait')), pileSpot('deck', beat.who));
      await menuClosed();
      return;
    case 'cthun': return showCthun(beat, step, shown);
    case 'cast': return showCast(beat, step, shown);
    case 'aim':
      if (beat.battlecry && shownCard === HUHURAN) pop(() => keyEl(beat.to)?.querySelector<HTMLElement>('.skull'));
      if (beat.battlecry && (slow || tempo.calm || !beat.strikes)) await aim(keyEl(beat.from) ? beat.from : `h:${beat.who}`, beat.to, slow ? 600 : 200);
      else if (slow && !beat.battlecry) await aim(beat.from, beat.to, 450);
      return;
    case 'health': { // Alexstrasza: her fire takes a hero's Health down, or builds it up
      const find = () => keyEl(`h:${beat.who}`);
      const origin = originOf({ who: action.player, cardId: null, from: beat.from }, shown);
      const loss = shown.players[beat.who].hp - beat.hp;
      const f = force(Math.abs(loss));
      if (origin) spellSound(cardName(origin.cardId), 'hit', MAGIC[origin.look]);
      if (origin?.from) await strikeAs(origin.cardId, origin.look, origin.from, placeOf(`h:${beat.who}`), f);
      await menuClosed();
      step();
      if (v.game !== shown) return;
      if (tempo.calm) fadeIn(find);
      else if (loss > 0) boom(find(), f, origin?.look ?? 'fire');
      else swell(find);
      if (loss < 0) sound('heal');
      if (loss > 0 && beat.who === ME) hurtFlash(loss);
      pop(() => find()?.querySelector<HTMLElement>('b.hp'));
      await pause(slow ? 450 : 220);
      return;
    }
    case 'attack': {
      if (v.game === shown) draw(); // clears the aiming marks
      const [from, to] = [keyEl(beat.from), keyEl(beat.to)];
      duel = beat;
      if (!from || !to) return;
      lunger = beat.from;
      if (beat.from.startsWith('m:')) voice(findMinion(shown, Number(beat.from.slice(2)))?.cardId ?? '', 'attack');
      moment('lunge', { delay: tempo.calm ? 0 : (50 + 150 * force(beat.damage)) * tempo.pace }); // as it springs forward
      blow = await lunge(() => keyEl(beat.from), to, beat.from, beat.to, force(beat.damage));
      lunger = null;
      lunging = blow !== null;
      await menuClosed();
      return;
    }
    case 'secret': {
      const label = beat.drawn ? `${beat.who === ME ? 'You draw' : 'Opponent draws'} this` : beat.who === ME ? 'Your secret triggers' : 'Enemy secret triggers';
      const mark = beat.drawn ? pileSpot('deck', beat.who) : spotOf(keyEl(`s:${beat.who}-${Math.max(0, shown.players[beat.who].secrets.indexOf(beat.cardId))}`));
      step();
      sound('reveal');
      spellSound(cardDef(beat.cardId).name, 'cast');
      if (tempo.calm || !mark) await showCard(beat.cardId, label, 1400);
      else await unveil(cardFace(beat.cardId), cardBack(), mark, centreSpot(), label, () => spotOf(keyEl(`h:${beat.who}`)));
      await performIn(shown, beat.cardId, beat.who, `h:${beat.who}`, provoked);
      await menuClosed();
      if (v.game === shown) draw();
      return;
    }
    case 'joust': {
      step();
      sound('reveal');
      const side = (cardId: string | null, who: 0 | 1) => cardId && { face: cardFace(cardId), back: cardBack(), deck: () => pileSpot('deck', who) };
      const [mine, theirs] = beat.who === ME ? [beat.mine, beat.theirs] : [beat.theirs, beat.mine];
      await joust(side(theirs, FOE) || null, side(mine, ME) || null, !beat.won ? null : beat.who === ME ? 'me' : 'foe', () => moment('joustWon'));
      await menuClosed();
      return;
    }
    case 'lost': {
      const label = beat.how === 'exploded' ? `${beat.who === ME ? 'Your' : "Opponent's"} Mine explodes` : `${beat.who === ME ? 'Your card is' : "Opponent's card is"} ${beat.how}`;
      const held = () => shown.players[beat.who].hand.map((h) => h.iid);
      const hand = held();
      const spots = new Map(hand.map((iid) => [iid, handSpot(iid)]));
      const from = beat.how === 'burned' ? pileSpot('deck', beat.who) : beat.who === FOE ? pileSpot('fan', FOE) : null;
      step();
      if (beat.how === 'burned') sound('burn', { delay: tempo.calm ? 0 : 440 * tempo.pace });
      const gone = hand.find((iid) => !held().includes(iid));
      const start = from ?? (gone === undefined ? null : spots.get(gone));
      if (tempo.calm || !start) await showCard(beat.cardId, label, 1000);
      else if (beat.how === 'burned') await burn(cardFace(beat.cardId), cardBack(), start, centreSpot(), label);
      else await tear(cardFace(beat.cardId), beat.who === ME ? null : cardBack(), start, centreSpot(), label);
      await menuClosed();
      if (v.game === shown) draw();
      return;
    }
    case 'hits': return showHits(beat, step, shown, after, slow);
    case 'deaths': {
      const keys = beat.iids.map((iid) => `m:${iid}`);
      const cause = beat.cause ?? destroyer(beat.lit, shown);
      const swallowed = cause ? await doom(keys, cause, shown) : false;
      if (v.game !== shown) return;
      // A poisonous minion destroys what the blow alone would have left alive.
      const foeOf: Record<string, string> = duel ? { [duel.from]: duel.to, [duel.to]: duel.from } : {};
      const idOf = (key = '') => (key.startsWith('m:') ? findMinion(shown, Number(key.slice(2)))?.cardId ?? gone.get(key)?.cardId : undefined);
      const venom = new Set(keys.filter((key) => { const m = findMinion(shown, Number(key.slice(2))); const by = idOf(foeOf[key]); return m && m.maxHealth > m.damage && by && poisons(by); }));
      const poisoned = venom.size > 0;
      if (poisoned) sound('poison');
      for (let i = 0; i < Math.min(3, keys.length); i++) sound('death', { delay: (poisoned ? 160 : 0) + i * 70, volume: i ? 0.6 : 1 });
      // Two voices at most, so that a cleared board is not a din.
      [...new Set(keys.map((key) => idOf(key)))].filter((id) => id && voiceUrl(id, 'death')).slice(0, 2).forEach((id, i) => voice(id!, 'death', i * 250));
      const gap = Math.min(50, 200 / keys.length);
      keys.forEach((key, i) => {
        const el = keyEl(key);
        const at = spotOf(el);
        if (!el || !at) return;
        gone.set(key, { spot: at, cardId: findMinion(shown, Number(key.slice(2)))!.cardId });
        if (swallowed) return;
        const thrown = blow?.to === key ? { angle: blow.angle, f: Math.max(0.3, blow.force) } : blow?.from === key ? { angle: blow.angle + Math.PI, f: 0.3 } : {};
        const states = ['taunt', 'shield', 'stealth', 'frozen'].filter((s) => el.classList.contains(s)).join(' ');
        void shatter(`<div class="minion ${states}">${el.querySelector('.oval')!.outerHTML}</div>`, { ...at, turn: 0 }, 1.18, { ...thrown, delay: i * gap, count: keys.length > 5 ? 7 : 11, ...(venom.has(key) && { colors: VENOM }) });
        arriving.add(key);
      });
      hideArriving();
      await pause(swallowed ? 100 : 250);
      keys.forEach((key) => arriving.delete(key));
      step();
      return;
    }
    case 'leave': {
      const m = findMinion(shown, beat.iid);
      const from = spotOf(keyEl(`m:${beat.iid}`));
      if (!m || !from) { step(); return; }
      const size = shown.players[m.owner].hand.length;
      const tile = minionTile(m, '', 'none');
      const deck = [ME, FOE].find((p) => intoDeck(m.cardId, shown, after, p));
      if (deck !== undefined) shown.players[deck].deck.push(intoDeck(m.cardId, shown, after, deck)!);
      step();
      if (deck !== undefined) {
        sound('shuffle');
        await lift(inert(tile), cardFace(m.cardId), from, () => pileSpot('deck', deck), innerHeight * 0.1, 680);
        await menuClosed();
        return;
      }
      const card = shown.players[m.owner].hand[size];
      const mine = m.owner === ME;
      const to = !card ? null : mine ? () => handSpot(card.iid) : () => pileSpot('fan', FOE);
      if (to) void arrive(mine ? `c:${card!.iid}` : null, lift(inert(tile), cardFace(m.cardId), from, to, innerHeight * 0.1, 680));
      await pause(250);
      return;
    }
    case 'summon': {
      const from = played?.who === beat.who && played.cardId === beat.cardId ? played : null;
      if (from) played = null;
      const way = from ? null : arrival(beat, shown, after, action);
      step();
      if (way?.card && v.game === shown) {
        for (const pile of [shown.players[beat.who].hand, shown.players[beat.who].deck]) { const i = pile.indexOf(way.card); if (i >= 0) pile.splice(i, 1); }
        draw();
      }
      const key = `m:${beat.iid}`;
      const weight = heft(beat.cardId);
      const m = findMinion(shown, beat.iid);
      const facing = after.players[1 - beat.who];
      const replaced = facing.heroPowerId === 'VAN_EX1_tk33' || facing.heroPowerId === 'BRM_027p';
      voice(beat.cardId, 'play', 0, replaced ? undefined : facing.heroClass);
      voice(beat.cardId, 'music');
      if (SUMMONED[beat.cardId]) moment(SUMMONED[beat.cardId]);
      let landed: Promise<unknown> | undefined;
      const power = action.type === 'POWER' && m ? shown.players[beat.who].heroPowerId : '';
      if (way?.from && m) landed = arrive(key, settle(cardFace(beat.cardId), inert(minionTile(m, '', 'none')), way.from, () => spotOf(keyEl(key)), weight)).then(() => land(key, beat.cardId));
      else if (way?.how === 'risen') { riseBack(() => keyEl(key)); sound('shadow', { volume: 0.6 }); }
      else if (way?.how === 'huge') { slam(() => keyEl(key)); sound('heavy', { delay: 330 * tempo.pace }); }
      else if (from?.spot && m) landed = arrive(key, settle(cardFace(beat.cardId), inert(minionTile(m, '', 'none')), from.spot, () => spotOf(keyEl(key)), weight)).then(() => land(key, beat.cardId));
      else if (power.startsWith('VAN_HERO_04')) void arrive(key, callDown(spotOf(keyEl(key))!)).then(() => arriveInLight(() => keyEl(key)));
      else if (power.startsWith('VAN_HERO_02')) rootUp(() => keyEl(key));
      else if (!from && !arriveAs(beat.cardId, () => keyEl(key))) move(keyEl(key), [{ opacity: 0, scale: '1.35' }, { opacity: 1, scale: '1' }], 200);
      if (!from && !way?.from && way?.how !== 'huge') sound('light', { volume: 0.7 });
      grow(shown, after);
      const settled = from?.spot ? dropTime(weight) * tempo.pace + 120 : 100;
      if (m?.taunt) sound('taunt', { delay: settled });
      if (m?.divineShield) sound('bubble', { delay: settled });
      if (from?.spot || way?.from) await pause(slow ? Math.max(240, dropHold(weight)) : dropHold(weight));
      else if (way?.how === 'huge' || way?.how === 'risen') await pause(slow ? 560 : 420);
      else await pause(power || slow ? 280 : 100);
      const own = m && findMinion(after, m.iid);
      const gained = own && (own.charge && !m.charge || changes(shown, after).some((c) => c.key === key && (c.raised || c.shielded)));
      if (beat.cry === 'yes' || (beat.cry && gained)) {
        await landed;
        await menuClosed();
        if (v.game !== shown) return;
        moment('battlecry');
        await battlecry(() => keyEl(key));
        await performIn(shown, beat.cardId, beat.who, key, action.type === 'PLAY' && action.target ? targetKey(action.target) : undefined);
      }
      return;
    }
    case 'draw': {
      const size = shown.players[beat.who].hand.length;
      const from = pileSpot('deck', beat.who);
      lastDrawn = beat.iid;
      step();
      const card = shown.players[beat.who].hand[size];
      sound('draw', { volume: beat.who === ME ? 1 : 0.6 });
      if (beat.who === ME && card) lightRow(() => one(`.tracker li[data-card="${card.cardId}"]`), card.cardId, null);
      if (from && beat.who === FOE) void fly(cardBack(), null, from, () => pileSpot('fan', FOE), 380);
      else if (from && card) void arrive(`c:${card.iid}`, fly(cardFace(card.cardId, effectiveCost(shown, ME, card), inHand(shown.players[ME], card)), cardBack(), { ...from, turn: 10 }, () => handSpot(card.iid), 430, { lift: innerHeight * 0.08 }));
      await pause(beat.who === ME ? 240 : 180);
      return;
    }
    case 'weapon': {
      const from = played?.who === beat.who && played.cardId === beat.cardId ? played.spot : null;
      if (from) played = null;
      if (v.game === shown) breakWeapon(beat.who, shown, after, true);
      step();
      spellSound(cardDef(beat.cardId).name, 'cast');
      const key = `w:${beat.who}`;
      const el = keyEl(key);
      if (from && el) void arrive(key, equip(cardFace(beat.cardId), inert(el.outerHTML), from, () => spotOf(keyEl(key)))).then(() => { clang(keyEl(key)); sound('equip'); });
      else if (action.type === 'POWER') spinDagger(() => keyEl(key), spotOf(keyEl(`p:${beat.who}`)));
      else clang(el);
      if (!from || !el) sound('equip');
      await pause((slow ? 350 : 120) + (!from ? 0 : slow ? 100 : 220));
      return;
    }
    case 'transform': {
      const keys = beat.into.map(({ iid }) => `m:${iid}`);
      await Promise.all(keys.map((key) => whirl(keyEl(key))));
      step();
      for (const key of keys) { if (tempo.calm) fadeIn(() => keyEl(key)); dropIn(() => keyEl(key)); }
      await pause(slow ? 350 : 120);
      return;
    }
    case 'recast': {
      const keys = beat.into.map(({ iid }) => `c:${iid}`);
      if (lastDrawn !== null && keys.includes(`c:${lastDrawn}`)) await pause(slow ? 800 : 600); // the card drawn is read before it changes
      await Promise.all(keys.map((key) => whirl(keyEl(key))));
      step();
      for (const key of keys) { if (tempo.calm) fadeIn(() => keyEl(key)); dropIn(() => keyEl(key)); }
      if (keys.length === 1) voice(beat.into[0].cardId, 'play');
      await pause(slow ? 500 : 250);
      return;
    }
    case 'steal': {
      const key = `m:${beat.iid}`;
      const from = spotOf(keyEl(key));
      await seize(keyEl(key));
      step();
      const m = findMinion(shown, beat.iid);
      if (from && m) void arrive(key, carry(inert(minionTile(m, '', 'none')), from, () => spotOf(keyEl(key)))).then(() => { thump(keyEl(key), 0); sound('light'); });
      await pause(tempo.calm ? 120 : 520);
      return;
    }
    case 'secretSet': {
      const from = played?.spot;
      played = null;
      step();
      sound('secret');
      const key = `s:${beat.who}-${shown.players[beat.who].secrets.length - 1}`;
      if (from) void arrive(key, fold(beat.cardId ? cardFace(beat.cardId) : hiddenFace(), from, () => spotOf(keyEl(key)))).then(() => settleMark(keyEl(key)));
      await pause(slow ? 100 : 220);
      return;
    }
    case 'hero': {
      const at = spotOf(keyEl(`h:${beat.who}`)?.querySelector('.portrait'));
      const from = played?.spot;
      played = null;
      const arrived = () => { step(); sound('heavy'); sound('fel'); };
      if (!from || !at || tempo.calm) arrived();
      else {
        const pl = shown.players[beat.who];
        await becomeHero(cardFace(beat.cardId), portrait(pl.heroClass, after.players[beat.who].heroPowerId), portrait(pl.heroClass, pl.heroPowerId), from, at, arrived);
        void turnOver(keyEl(`p:${beat.who}`));
        pop(() => keyEl(`h:${beat.who}`)?.querySelector<HTMLElement>('b.hp'));
      }
      await pause(slow ? 450 : 220);
      return;
    }
    case 'changes': return showChanges(shown, after, action, step);
    case 'triggers': return pause(action.type !== 'END_TURN' ? 100 : slow ? 600 : 450);
    case 'turn':
      step();
      if (beat.who === ME) sound('turn');
      if (action.type === 'END_TURN' && action.player === FOE) moment('enemyPass');
      if (beat.who === ME) void banner('Your turn', bannerSpot());
      else lightUp(() => keyEl(`h:${FOE}`));
      grow(shown, after);
  }
}

// The card a minion becomes when it is shuffled into a deck.
const intoDeck = (cardId: string, shown: GameState, after: GameState, p: number): CardInstance | undefined =>
  structuredClone(after.players[p].deck.find((c) => c.cardId === cardId && !shown.players.some((pl) => [...pl.deck, ...pl.hand].some((x) => x.iid === c.iid))));

// Where a minion summoned without being played comes from: a deck or a hand, the dead of this turn, or above when it is huge.
const VENOM = ['#e7ffb0', '#7ddf3a', '#2f7a1c'];
const KEL_THUZAD = 'FP1_013';
const RAISES = new Set(['LOE_026', 'LOEA16_5', 'OG_133']); // Anyfin Can Happen, Mirror of Doom and N'Zoth
function arrival(beat: Extract<Beat, { kind: 'summon' }>, shown: GameState, after: GameState, action: Action): { from?: Spot | null; how: string; card?: CardInstance } | null {
  const [was, now] = [shown.players[beat.who], after.players[beat.who]];
  const left = (pile: 'deck' | 'hand') => was[pile].find((c) => c.cardId === beat.cardId && !now[pile].some((x) => x.iid === c.iid));
  const fromDeck = left('deck');
  if (fromDeck) return { from: pileSpot('deck', beat.who), how: 'deck', card: fromDeck };
  const fromHand = left('hand');
  if (fromHand) return { from: beat.who === ME ? handSpot(fromHand.iid) : pileSpot('fan', FOE), how: 'hand', card: fromHand };
  if (action.type === 'END_TURN' && (was.diedThisTurn ?? []).includes(beat.cardId) && now.board.some((m) => m.cardId === KEL_THUZAD)) return { how: 'risen' };
  if (action.type === 'PLAY' && shownCard && RAISES.has(shownCard)) return { how: 'risen' };
  if (heft(beat.cardId) >= 0.8) return { how: 'huge' };
  return null;
}

// Minions that grow by themselves, at the start of a turn or when another is summoned, swell as they do.
const GROWS = new Set(['FP1_005', 'FP1_028', 'GVG_067', 'GVG_068', 'GVG_103', 'GVG_106', 'OG_113', 'OG_200', 'OG_271']);
function grow(shown: GameState, after: GameState): void {
  if (v.game !== shown) return;
  const grown = shown.players.flatMap((pl) => pl.board).filter((m) => GROWS.has(m.cardId) && (findMinion(after, m.iid)?.attack ?? 0) > m.attack);
  if (!grown.length) return;
  for (const pl of shown.players) pl.board = pl.board.map((m) => (grown.includes(m) ? structuredClone(findMinion(after, m.iid)!) : m));
  draw();
  for (const m of grown) {
    const key = `m:${m.iid}`;
    if (tempo.calm) { fadeIn(() => keyEl(key)); continue; }
    swell(() => keyEl(key));
    pop(() => keyEl(key)?.querySelector<HTMLElement>('.atk') ?? null);
    pop(() => keyEl(key)?.querySelector<HTMLElement>('b.hp') ?? null);
  }
}

// The middle of the board, or the enemy's half on an upright phone, where a gap in the middle holds the buttons.
function bannerSpot(): Spot {
  const gap = getComputedStyle(one('.middle')!).position === 'relative';
  const b = one(gap ? '.board.foe' : '.field')!.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: (keyEl(`h:${ME}`)?.offsetWidth ?? 80) };
}

// The match opens or ends: nothing can be played meanwhile.
let scene = false;
async function play(live: () => boolean, parts: () => Promise<void>): Promise<void> {
  scene = true;
  await parts();
  if (!live()) return;
  scene = false;
  fx.classList.remove('front');
}
function clearTable(): void {
  scene = false;
  for (const { ghost } of plays.splice(0)) ghost?.remove();
  Object.assign(v, { next: null, waiting: [] });
  telling = [];
  firing = null;
  finishMotions();
  arriving.clear();
  fx.replaceChildren();
  fx.classList.remove('front');
}

// ---- drafting. The run is saved before anything moves, and the new screen is already there but hidden, so a reload or a
// quick click never loses a pick. `hold` hides what has not arrived yet, on every redraw.
let hold: (() => void) | null = null;
let drafting = 0;
let turn = 0;
const all = (selector: string) => [...app.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string) => app.querySelector<HTMLElement>(selector);
const hide = (selector: string) => all(selector).forEach((el) => { el.style.visibility = 'hidden'; });
const shownAt = (el: HTMLElement): Shown => ({ html: inert(el.outerHTML), at: spotOf(el)!, ratio: el.offsetHeight / el.offsetWidth });

// What is on the way arrives at once.
function stopDraft(): void {
  if (!drafting) return;
  drafting = 0;
  hold = null;
  finishMotions();
  fx.replaceChildren();
}

function animateDraft(name: string, arg: string): (() => void) | null {
  if (name === 'new-run') {
    const fan = all('.fan .face').map((el) => ({ ...shownAt(el), at: { ...spotOf(el)!, turn: spotOf(el.parentElement)!.turn } }));
    const words = fan.length && !tempo.calm ? all('.start h1, .start .btn').map(wordsOf) : [];
    return () => void moveDraft((live) => { words.forEach((w) => void fadeOut(w)); return enterArena(fan, live); });
  }
  if (name === 'pool' || name === 'redraft') return () => void moveDraft(async () => { arriveDraft(); if (tempo.calm) fadeIn(() => one('.screen')); else riseIn(all('.hero-pick')); });
  if (name === 'class') {
    const heroes = all('.hero-pick').map((el) => ({ ...shownAt(el), cls: el.dataset.arg, portrait: el.querySelector('.portrait')!.outerHTML, face: spotOf(el.querySelector('.portrait'))! }));
    return () => void moveDraft((live) => chooseHero(heroes, heroes.findIndex((h) => h.cls === arg), live));
  }
  if (name === 'pick') {
    const cards = all('.draft .face').map(shownAt);
    const rows = new Map(all('.deck li').map((el) => [el.dataset.card!, el.getBoundingClientRect().top + el.parentElement!.scrollTop]));
    const bars = all('.curve i').map((el) => el.offsetHeight);
    return () => void moveDraft((live) => addCard(cards, Number(arg), rows, bars, live));
  }
  return null;
}

async function moveDraft(parts: (live: () => boolean) => Promise<void>): Promise<void> {
  const mine = drafting = ++turn;
  tempo.pace = paceOf(v.settings.mySpeed);
  await parts(() => drafting === mine);
  if (drafting !== mine) return;
  drafting = 0;
}

// Shows what was held back.
function arriveDraft(): void {
  hold = null;
  draw();
}

async function enterArena(fan: Shown[], live: () => boolean): Promise<void> {
  if (fan.length && !tempo.calm) {
    (hold = () => hide('.screen > *'))();
    await closeFan(fan);
    if (!live()) return;
  }
  arriveDraft();
  if (tempo.calm) fadeIn(() => one('.screen'));
  else riseIn(all('.hero-pick, .pool-pick'));
}

const draftHero = () => one('.summary .portrait');
function offer(): void {
  moment('offer');
  all('.pick').forEach((el) => appear(el.dataset.id!, el));
}
async function chooseHero(heroes: (Shown & { portrait: string; face: Spot })[], chosen: number, live: () => boolean): Promise<void> {
  const { portrait: face, face: from } = heroes[chosen];
  if (tempo.calm) { fadeIn(() => one('.screen')); offer(); return; }
  (hold = () => hide('.screen > *'))();
  heroes.forEach((h, i) => { if (i !== chosen) void sink(h, 0, 260); });
  await swellHero(face, from);
  if (!live()) return;
  hold = () => { hide('.offer'); draftHero()!.style.visibility = 'hidden'; };
  draw();
  move(one('.deck'), [{ opacity: 0, transform: 'translateX(60px)' }, { opacity: 1, transform: 'none' }], 260);
  for (const el of [one('h1'), one('.curve')]) move(el, [{ opacity: 0 }, { opacity: 1 }], 240);
  const landed = sendHero(face, from, () => spotOf(draftHero()), 400, true);
  await run(230, () => undefined);
  if (!live()) return;
  // Shown without a redraw, which could swallow a click on them.
  hold = () => { draftHero()!.style.visibility = 'hidden'; };
  one('.offer')!.style.visibility = '';
  offer();
  await landed;
  if (!live()) return;
  hold = null;
  draftHero()!.style.visibility = '';
}

const deckRow = (id: string) => one(`.deck li[data-card="${id}"]`);
// Where a picked card goes: its line in the list, or the deck's heading or the screen's edge if that is out of sight.
function deckSpot(id: string): Spot | null {
  const spots = [deckRow(id), one('.deck h2')].map(spotOf);
  const at = spots.find((s) => s && s.y < innerHeight) ?? spots[1];
  return at && { x: at.x - at.w * 0.3, y: Math.min(at.y, innerHeight - 12), w: 34 };
}

async function addCard(cards: Shown[], chosen: number, rows: Map<string, number>, bars: number[], live: () => boolean): Promise<void> {
  const { deck } = v.run!;
  const id = deck[deck.length - 1];
  const copies = deck.filter((c) => c === id).length;
  const last = v.run!.phase !== 'DRAFT';
  const row = () => deckRow(id);
  const holdOffer = () => {
    hide(last ? '.progress' : '.offer');
    if (!last) one('h1')!.textContent = `Pick ${deck.length} of 30`;
  };
  hold = () => {
    holdOffer();
    one('.deck .count')!.textContent = `${deck.length - 1}/30`;
    if (copies === 1) row()!.style.visibility = 'hidden';
    else row()!.querySelector('em')!.textContent = copies > 2 ? String(copies - 1) : '';
    all('.curve i').forEach((el, i) => { el.style.height = `${bars[i]}px`; });
    const total = all('.curve em')[Math.min(7, cardDef(id).cost)];
    total.textContent = Number(total.textContent) > 1 ? String(Number(total.textContent) - 1) : '';
  };
  hold();
  const list = one('.deck ul')!;
  const [line, frame] = [row()!.getBoundingClientRect(), list.getBoundingClientRect()];
  if (line.top < frame.top || line.bottom > frame.bottom) list.scrollTop += line.top - frame.top - frame.height / 2;
  for (const el of all('.deck li')) {
    const was = rows.get(el.dataset.card!);
    const by = was === undefined ? 0 : was - el.getBoundingClientRect().top - list.scrollTop;
    if (Math.abs(by) > 1) move(el, [{ transform: `translateY(${by}px)` }, { transform: 'none' }], 200);
  }
  const { html, at } = cards[chosen];
  if (!tempo.calm) {
    cards.forEach((c, i) => { if (i !== chosen) void sink(c, i < chosen ? -7 : 7, 190); });
    await takeCard(html, id, at, () => deckSpot(id));
    if (!live()) return;
  }
  hold = holdOffer;
  draw();
  if (tempo.calm) fadeIn(row);
  else {
    const seen = spotOf(row());
    lightRow(seen && seen.y < innerHeight ? row : () => one('.deck h2'), id, deckSpot(id));
    tick(() => one('.deck .count'));
    if (copies > 1) pop(() => row()?.querySelector('em'));
    all('.curve i').forEach((el, i) => {
      if (el.offsetHeight && el.offsetHeight !== bars[i]) move(el, [{ transform: `scaleY(${bars[i] / el.offsetHeight})` }, { transform: 'scaleY(1.12)', offset: 0.7 }, { transform: 'none' }], 260);
    });
  }
  await pause(tempo.calm ? 200 : 110);
  if (!live()) return;
  if (last) { await finishDeck(live); return; }
  arriveDraft();
  offer();
}

async function finishDeck(live: () => boolean): Promise<void> {
  if (!live()) return;
  moment('deckReady');
  if (!tempo.calm) await shine(one('.deck')!);
  if (!live()) return;
  arriveDraft();
  if (tempo.calm) fadeIn(() => one('.progress'));
  else presentHero(draftHero()!, all('.progress > *'));
}

const faceSpot = (iid: number) => spotOf(keyEl(`o:${iid}`)?.querySelector('.face'));
const heroSpot = (who: number) => spotOf(keyEl(`h:${who}`)?.querySelector('.portrait'));

// The heroes clash, then the opening hand is dealt from the deck.
function openMatch(): void {
  const game = v.game!;
  const hand = game.players[ME].hand.filter((h) => h.cardId !== COIN).map((h) => h.iid);
  const live = () => v.game === game;
  tempo.pace = paceOf(v.settings.mySpeed);
  const reveal = (keys: string[]) => { for (const key of keys) { arriving.delete(key); keyEl(key)?.style.removeProperty('visibility'); } };
  const hidden = ['opening', `h:${ME}`, `h:${FOE}`];
  for (const key of [...hidden, ...hand.map((iid) => `o:${iid}`)]) arriving.add(key);
  hideArriving();
  const fighter = (who: number): Fighter => { const cls = game.players[who].heroClass; return { html: portrait(cls), name: className(cls), home: () => heroSpot(who) }; };
  void play(live, async () => {
    await clash(fighter(FOE), fighter(ME));
    await menuClosed();
    if (!live()) return;
    reveal(hidden);
    keyEl('opening')?.animate([{ opacity: 0 }, { opacity: 1 }], 200);
    await Promise.all(hand.map(async (iid, i) => {
      await run(i * 90, () => undefined);
      const from = pileSpot('deck', ME);
      const card = game.players[ME].hand.find((h) => h.iid === iid)!;
      if (live()) sound('draw');
      if (live() && from) await arrive(`o:${iid}`, fly(cardFace(card.cardId), cardBack(), from, () => faceSpot(iid), 420, { lift: innerHeight * 0.05 }));
    }));
  });
}

// Replaced cards go back into the deck and others come out, The Coin spins in, and all of them drop into the hand.
async function takeHand(before: GameState, after: GameState, replace: number[]): Promise<GameState | null> {
  const row = cloneState(before);
  const mine = row.players[ME].hand;
  const kept = mine.length - replace.length;
  const taken = after.players[ME].hand.slice(0, mine.length);
  const coin = mine.findIndex((h) => h.cardId === COIN);
  const coins = coin < 0 ? [] : mine.splice(coin, 1);
  const live = () => v.game === row;
  scene = true;
  v.game = row;
  draw();
  const deck = () => pileSpot('deck', ME);
  const back = replace.map((i) => {
    const { iid, cardId } = mine[i];
    const from = faceSpot(iid);
    arriving.add(`o:${iid}`);
    return from && fly(cardBack(), cardFace(cardId), from, deck, 300);
  });
  hideArriving();
  if (replace.length) sound('shuffle');
  await Promise.all(back);
  await menuClosed();
  if (!live()) return null;
  if (replace.length) move(app.querySelector(`[data-pile="deck-${ME}"]`), [{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '6deg' }, { rotate: '0deg' }], 200);
  arriving.clear();
  v.mulligan = [];
  replace.forEach((i, n) => { mine[i] = structuredClone(taken[kept + n]); arriving.add(`o:${mine[i].iid}`); });
  draw();
  replace.forEach((_, i) => sound('draw', { delay: i * 60 }));
  await Promise.all(replace.map((i) => arrive(`o:${mine[i].iid}`, fly(cardFace(mine[i].cardId), cardBack(), deck()!, () => faceSpot(mine[i].iid), 340, { lift: innerHeight * 0.05 }))));
  if (replace.length) await pause(280);
  if (!live()) return null;
  if (coins.length) {
    mine.push(...coins);
    arriving.add(`o:${coins[0].iid}`);
    draw();
    await arrive(`o:${coins[0].iid}`, spinIn(cardFace(COIN), () => faceSpot(coins[0].iid), CARD));
    sound('coin');
    await pause(450);
  }
  await menuClosed();
  if (!live()) return null;
  const spots = mine.map((h) => ({ ...h, from: faceSpot(h.iid) }));
  const shown = cloneState(before);
  shown.phase = 'PLAY';
  shown.players[ME].hand = structuredClone(taken);
  v.game = shown;
  for (const h of spots) arriving.add(`c:${h.iid}`);
  draw();
  await Promise.all(spots.map((h, i) => (h.from ? arrive(`c:${h.iid}`, run(i * 35, () => undefined).then(() => fly(cardFace(h.cardId), null, h.from!, () => handSpot(h.iid), 360))) : arrive(`c:${h.iid}`, Promise.resolve()))));
  if (v.game !== shown) return null;
  scene = false;
  return shown;
}

// Whoever lost breaks apart before the result shows.
async function endMatch(shown: GameState, after: GameState): Promise<void> {
  scene = true;
  const losers = after.winner === null ? [ME, FOE] : [after.winner === ME ? FOE : ME];
  await Promise.all(losers.map(async (who) => {
    const hero = keyEl(`h:${who}`);
    const at = heroSpot(who);
    const hide = () => { arriving.add(`h:${who}`); hideArriving(); };
    if (hero && at) await fall(hero, hero.querySelector('.portrait')!.outerHTML, at, who === ME, hide);
  }));
  await menuClosed();
  if (v.game === shown) return;
  scene = false;
}

// Actions are settled at once and then played out one after another, so more can be added while something is still moving.
// `v.next` is the match after all of them: what is allowed is always decided by that, never by what the board shows so far.
interface Play { action: Action; events: GameEvent[]; after: GameState; lines: LogLine[]; drop: Drop | null; ghost: HTMLElement | null; }
const plays: Play[] = [];
const now = () => v.next ?? v.game!;
let letGo: Drop | null = null; // where the player let go of the card they are playing
let telling: LogLine[] = []; // the log of what is playing out now

// The result is saved first, so reloading never undoes it.
function settleAction(action: Action): void {
  const before = now();
  const result = apply(before, action, { showTriggers: true });
  const after = { ...result.state, log: [] };
  const drop = action.type === 'PLAY' && letGo?.iid === action.iid ? letGo : null;
  if (drop) letGo = null;
  plays.push({ action, events: result.events, after, lines: narrate(result.events, before, after, ME, action), drop, ghost: v.busy && action.type === 'PLAY' && action.player === ME ? waitingCard(action.iid, drop) : null });
  v.next = after;
  v.waiting = plays.flatMap((p) => (p.action.type === 'PLAY' ? [p.action.iid] : []));
  save(after, [...v.log, ...telling, ...plays.flatMap((p) => p.lines)]);
}

// A card that has to wait its turn stays where it was let go.
function waitingCard(iid: number, drop: Drop | null): HTMLElement | null {
  const tile = keyEl(`m:${iid}`); // a minion that already stood on the board to choose its target
  const at = drop?.spot ?? spotOf(tile);
  const card = v.game!.players[ME].hand.find((h) => h.iid === iid);
  if (!at || !card) return null;
  const el = document.createElement('div');
  el.className = `ghost ${tile ? '' : 'card'}`;
  el.style.cssText = `left:${at.x}px;top:${at.y}px;--w:${at.w}px`;
  el.innerHTML = tile ? inert(tile.outerHTML).replace('visibility: hidden', '') : cardFace(card.cardId);
  fx.append(el);
  return el;
}

// ---- Discover

// The cards to choose from come out of the one that asks, or out of the hero for a spell.
let dealt = 0;
function dealOptions(): void {
  const cards = all('.discover .pick');
  const { action, from } = v.game!.discovery!;
  const iid = action.type === 'PLAY' ? v.game!.players[ME].board.find((m) => !from.players.some((pl) => pl.board.some((x) => x.iid === m.iid)) && m.cardId === from.players[ME].hand.find((h) => h.iid === action.iid)?.cardId)?.iid : undefined;
  const source = (iid === undefined ? null : spotOf(keyEl(`m:${iid}`))) ?? spotOf(keyEl(`h:${ME}`));
  const pace = Math.min(1, tempo.pace);
  dealt = performance.now() + 300 * pace;
  moment('discover');
  sound('draw');
  if (tempo.calm || !source) { cards.forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], 180)); return; }
  cards.forEach((el, i) => {
    const at = spotOf(el)!;
    el.animate([{ opacity: 0, transform: `translate(${source.x - at.x}px, ${source.y - at.y}px) scale(.15)` }, { opacity: 1, transform: 'translateY(-6px) scale(1.03)', offset: 0.8 }, { opacity: 1, transform: 'none' }], { duration: 280 * pace, delay: 60 * i * pace, easing: 'ease-out', fill: 'backwards' });
  });
}

let options: Shown[] = []; // as they lay when one was chosen
function choose(index: number): void {
  // A tap meant for the board, just as the cards appear, must not choose one.
  if (!discovering(v) || scene || performance.now() < dealt) return;
  options = all('.discover .pick .face').map(shownAt);
  v.looking = false;
  sound('select');
  act({ type: 'DISCOVER', player: ME, index });
}

// The chosen card goes to the hand and the others sink away. The opponent's stay face down, and it is always the middle one
// that goes: Rafaam's artifacts come in a fixed order, so the place would tell which it was.
async function takeChoice(before: GameState, shown: GameState, after: GameState, action: Extract<Action, { type: 'DISCOVER' }>): Promise<void> {
  const { player } = action;
  const mine = player === ME;
  const { id, card } = chosenCard(before, after, action);
  const from = mine ? options[action.index]?.at : spotOf(one('.choosing .backs'));
  const cards = options.splice(0);
  const pl = shown.players[player];
  delete shown.discovery;
  if (card) pl.hand.push(structuredClone(card));
  const power = cardDef(id).type === 'HERO_POWER';
  const key = card && mine ? `c:${card.iid}` : null;
  if (key) arriving.add(key);
  draw();
  cards.forEach((c, i) => { if (!tempo.calm && (i !== action.index || !(card || power))) void sink(c, (i - 1) * 6, 260); });
  if (power) {
    if (from) await fly(cardFace(id), mine ? null : cardBack(), from, () => spotOf(keyEl(`p:${player}`)), 460, { lift: innerHeight * 0.04 });
    if (v.game !== shown) return;
    Object.assign(pl, { heroPowerId: id, heroPowerUsed: after.players[player].heroPowerUsed, powerUses: after.players[player].powerUses });
    draw();
    sound('equip');
    if (tempo.calm) fadeIn(() => keyEl(`p:${player}`));
    else void turnOver(keyEl(`p:${player}`));
  } else if (card) {
    sound('draw', { volume: mine ? 1 : 0.6 });
    const flight = !from ? Promise.resolve() : mine ? takeCard(cardFace(id), id, from, () => handSpot(card.iid)) : fly(cardBack(), null, from, () => pileSpot('fan', FOE), 380);
    await (key ? arrive(key, flight) : flight);
  }
  await pause(mine ? 80 : 200);
  await menuClosed();
}

// Cards that a play put into a deck or hand go there in sight, and Golden Monkey turns over the whole hand.
async function showGifts(shown: GameState, after: GameState, by: number): Promise<void> {
  for (const { who, pile, cards } of putInPiles(shownCard, shown, after)) {
    const from = spotOf(keyEl(`h:${by}`));
    const to = pile === 'hand' && who === ME ? () => handSpot(cards[0].iid) : () => pileSpot(pile === 'hand' ? 'fan' : 'deck', who);
    shown.players[who][pile].push(...structuredClone(cards));
    const keys = pile === 'hand' && who === ME ? cards.map((c) => `c:${c.iid}`) : [];
    keys.forEach((key) => arriving.add(key));
    draw();
    sound(pile === 'deck' ? 'shuffle' : 'draw');
    const flight = from ? fly(cardFace(cards[0].cardId), null, { ...from, w: from.w * 1.1 }, to, 620, { lift: innerHeight * 0.12 }) : Promise.resolve();
    await Promise.all(keys.length ? keys.map((key) => arrive(key, flight)) : [flight]);
    await menuClosed();
    if (v.game !== shown) return;
  }
  if (shownCard !== REPLACES_ALL) return;
  sound('shuffle');
  const hand = by === ME ? shown.players[ME].hand.map((h) => `c:${h.iid}`) : [];
  await Promise.all(hand.map((key) => whirl(keyEl(key))));
  if (v.game !== shown) return;
  shown.players[by].hand = structuredClone(after.players[by].hand);
  shown.players[by].deck = structuredClone(after.players[by].deck);
  draw();
  if (by === ME) for (const { iid } of shown.players[ME].hand) if (tempo.calm) fadeIn(() => keyEl(`c:${iid}`)); else dropIn(() => keyEl(`c:${iid}`));
  await pause(200);
}

// Cards that came into a hand without being drawn fly there: out of the minion that was played, the hero or the deck.
async function showNew(shown: GameState, after: GameState, action: Action): Promise<void> {
  const cards = newCards(shown, after);
  if (!cards.length || action.type === 'MULLIGAN') return;
  const giver = shownCard && cardDef(shownCard).type === 'MINION' ? shown.players[action.player].board.find((m) => m.cardId === shownCard) : undefined;
  if (cards.some(({ card }) => card.cardId === 'EX1_014t')) moment('bananas');
  const from = new Map(cards.map(({ who, card, fromDeck }) => [card.iid, fromDeck ? pileSpot('deck', who) : spotOf(giver ? keyEl(`m:${giver.iid}`) : null) ?? spotOf(keyEl(`h:${who}`))]));
  for (const who of [ME, FOE]) {
    const pl = shown.players[who];
    pl.deck = pl.deck.filter((c) => !cards.some(({ card }) => card.iid === c.iid));
    pl.hand.push(...cards.filter((c) => c.who === who).map(({ card }) => structuredClone(card)));
  }
  for (const { who, card } of cards) if (who === ME) arriving.add(`c:${card.iid}`);
  draw();
  await Promise.all(cards.map(async ({ who, card, fromDeck }, i) => {
    const start = from.get(card.iid);
    await run(i * 110, () => undefined);
    sound('draw', { volume: who === ME ? 1 : 0.6 });
    const back = who === FOE || fromDeck ? cardBack() : null;
    const flight = !start ? Promise.resolve()
      : who === FOE ? fly(cardBack(), null, start, () => pileSpot('fan', FOE), 380)
        : fly(cardFace(card.cardId, effectiveCost(after, ME, card), inHand(after.players[ME], card)), back, start, () => handSpot(card.iid), 430, { lift: innerHeight * 0.08 });
    await arrive(who === ME ? `c:${card.iid}` : null, flight);
  }));
  await menuClosed();
}

// Secrets that were taken away burst, and a new Hero Power turns over.
async function showLosses(shown: GameState, after: GameState, events: GameEvent[]): Promise<void> {
  for (const who of [ME, FOE]) {
    const [was, now] = [shown.players[who], after.players[who]];
    if (was.secrets.length > now.secrets.length && !events.some((e) => e.type === 'secretStolen')) {
      was.secrets.forEach((_, i) => { const at = spotOf(keyEl(`s:${who}-${i}`)); if (at && !tempo.calm) puff({ ...at, w: 95 }, 18, COLORS.arcane, { speed: 200, r: 3.5 }); });
      sound('pop');
      was.secrets = [...now.secrets];
      draw();
      await pause(200);
      if (v.game !== shown) return;
    }
    if (was.heroPowerId === now.heroPowerId) continue;
    Object.assign(was, { heroPowerId: now.heroPowerId, heroPowerUsed: now.heroPowerUsed, powerUses: now.powerUses });
    draw();
    sound('equip');
    if (tempo.calm) fadeIn(() => keyEl(`p:${who}`));
    else void turnOver(keyEl(`p:${who}`));
    await pause(260);
    if (v.game !== shown) return;
  }
}

// Plays an action out on a display copy of the match. Resolves to false if the match was left meanwhile.
async function perform({ action, events: all, after, lines, drop, ghost }: Play): Promise<boolean> {
  const before = v.game!;
  tempo.pace = paceOf(v.settings[action.player === FOE ? 'speed' : 'mySpeed']);
  const tip = currentTip(v);
  if (tip && action.player === ME) markSeen(tip);
  ghost?.remove();
  dropped = drop;
  telling = lines;
  played = null;
  blow = null;
  duel = null;
  castAt = null;
  burning = null;
  gone.clear();
  missiles = 0;
  swept = null;
  lastDrawn = null;
  shownCard = action.type === 'PLAY' ? before.players[action.player].hand.find((h) => h.iid === action.iid)?.cardId ?? null : null;
  // The mulligan ends by starting the first turn, which plays out like any other.
  const opening = action.type === 'MULLIGAN';
  const shown = opening ? await takeHand(before, after, action.replace) : cloneState(before);
  if (!shown) return false;
  v.game = shown;
  if (action.type === 'DISCOVER') {
    await takeChoice(before, shown, after, action);
    if (v.game !== shown) return false;
  }
  const events = opening ? all.slice(all.findIndex((e) => e.type === 'mulligan') + 1) : all;
  const beats = toBeats(events, action, ME);
  countered = beats.some((b) => b.kind === 'secret' && ANSWERS_SPELL.has(b.cardId));
  provoked = action.type === 'ATTACK' ? (action.attacker === HERO_ATTACKER ? `h:${action.player}` : `m:${action.attacker}`)
    : action.type === 'PLAY' ? `m:${events.find((e) => e.type === 'minionSummoned')?.iid}` : undefined;
  for (const b of beats) if (b.kind === 'cast' && b.cardId) { new Image().src = cardUrl(b.cardId); preloadSounds(b.cardId, cardDef(b.cardId).name); }
  if (beats.some((b) => b.kind === 'cthun')) new Image().src = cardUrl(CTHUN);
  for (const beat of beats) {
    if (beat.kind === 'draw') await showGifts(shown, after, action.player); // the Map shuffles its Monkey before it draws
    if (v.game !== shown) return false;
    if (beat.kind === 'summon' && beat.cry && after.discovery) beat.cry = 'yes'; // its condition was met
    await show(beat, shown, after, action.player === FOE, action);
    if (v.game !== shown) return false;
  }
  await showGifts(shown, after, action.player);
  if (v.game !== shown) return false;
  await showNew(shown, after, action);
  if (v.game !== shown) return false;
  await showLosses(shown, after, events);
  if (v.game !== shown) return false;
  for (const who of [ME, FOE]) breakWeapon(who, shown, after);
  let left = true;
  const over = after.phase === 'ENDED';
  await showChanges(shown, after, action, () => { left = false; if (over) return; firing = null; v.game = after; draw(); });
  if (left) return false;
  if (over) {
    await endMatch(shown, after);
    if (v.game !== shown) return false;
  }
  const home = heroSpot(ME);
  if (after.phase === 'ENDED' && after.winner === ME) arriving.add(`h:${ME}`); // it rises into the result
  firing = null;
  v.game = after;
  v.log.push(...lines);
  telling = [];
  if (lines.length) say.textContent = lines.map((l) => l.text).join('. ');
  v.reveal = null;
  if (!plays.length) Object.assign(v, { next: null, waiting: [] });
  v.busy = plays.length > 0 || (after.phase === 'PLAY' && after.active === FOE);
  draw();
  if (discovering(v)) dealOptions();
  const modal = app.querySelector<HTMLElement>('.result');
  if (modal) await play(() => v.game === after, () => showResult(modal, resultKind(after.winner), home));
  return true;
}

// Plays out what is waiting, and then the opponent's turn. Plays added meanwhile join the end.
async function playOut(): Promise<void> {
  v.busy = true;
  for (;;) {
    while (plays.length) {
      const play = plays.shift()!;
      if (!await perform(play)) return;
    }
    const seen = v.game;
    if (seen?.phase !== 'PLAY' || seen.active !== FOE) return;
    await wait(AI_DELAY * paceOf(v.settings.speed));
    await menuClosed();
    if (v.game !== seen) return;
    settleAction(defaultPolicy(seen, { rngState: seen.rngState ^ 0x5bd1e995 }));
  }
}

function act(action: Action): void {
  settleAction(action);
  v.sel = null;
  v.hint = '';
  if (v.busy) update();
  else void playOut();
}

function advance(sel: Selection, go: boolean): void {
  const step = nextStep(now(), ME, legalActions(now(), ME), sel);
  if (step.need === 'go' && go) { act(step.action); return; }
  v.sel = step.need === 'none' ? null : sel;
  update();
}

function clickAttacker(key: string): void {
  const attacker = key.startsWith('h:') ? HERO_ATTACKER : Number(key.slice(2));
  if (v.sel?.src === 'attack' && v.sel.attacker === attacker) { letBe(); update(); return; }
  if (nextStep(now(), ME, legalActions(now(), ME), { src: 'attack', attacker }).need === 'none') { v.sel = null; refuse("That can't attack right now"); return; }
  advance({ src: 'attack', attacker }, false);
}

// Your turn both on the board and once everything waiting has been played.
const playing = () => !scene && [v.game, v.next ?? v.game].every((g) => g?.phase === 'PLAY' && g.active === ME && !g.discovery);

function matchClick(name: string, arg: string): void {
  if (name === 'discover') { choose(Number(arg)); return; }
  if (name === 'look') { sound('button'); v.looking = !v.looking; draw(); return; }
  if (!playing()) return;
  if (name === 'attacker') clickAttacker(arg);
  else if (name === 'power') {
    if (v.sel?.src === 'power') { letBe(); update(); } else if (nextStep(now(), ME, legalActions(now(), ME), { src: 'power' }).need === 'none') refuse("You can't use your hero power right now");
    else advance({ src: 'power' }, true);
  } else if (name === 'cancel') { letBe(); update(); }
  else if (name === 'choice' && v.sel && v.sel.src !== 'attack') advance({ ...v.sel, choice: Number(arg) }, true);
  else if (name === 'target' && v.sel) {
    const action = withTarget(legalActions(now(), ME), v.sel, arg);
    if (action) act(action);
  } else if (name === 'end') { sound('end'); act({ type: 'END_TURN', player: ME }); }
}

// The match gives its result to where it came from: the run, or the deck it was played with.
function finish(winner: 0 | 1 | null): void {
  const { duel } = v;
  if (duel) {
    const edit = (d: Deck) => withResult(d, duel.lists[ME], ME, winner);
    refreshDecks();
    // An AI deck keeps no record.
    if (v.building.decks.some((d) => d.id === duel.deckId)) keepDecks(v.building.decks.map((d) => (d.id === duel.deckId ? edit(d) : d)), updateDeck(duel.deckId, edit));
  }
  Object.assign(v, { run: duel ? v.run : recordResult(v.run!, winner), game: null, duel: null, foeOpen: false, looking: false, sel: null, peek: null, log: [], reveal: null, busy: false });
  clearTable();
}

function saveSettings(): void {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(v.settings)); } catch { /* storage unavailable: keep them for this visit */ }
}

function markSeen(tip: Tip): void {
  if (!v.settings.seen.includes(tip)) v.settings.seen.push(tip);
  saveSettings();
}

// The gear closes whatever is open.
function openMenu(kind: string): void {
  const was = v.menu;
  v.menu = kind === 'help' || kind === 'concede' || kind === 'abandon' || kind === 'redraft' || kind === 'delete' ? kind : kind === 'settings' && !v.menu ? 'settings' : '';
  if (v.menu || was) moment(v.menu ? 'windowOpens' : 'windowCloses');
  draw();
  if (v.menu) move(one('.menu-panel'), [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 140);
  else resume?.();
}

// Buttons that change the page around the game, never the run itself.
function clickPage(name: string, arg: string): boolean {
  if (name === 'log' || name === 'foe') toggleLog(name);
  else if (name === 'tracker') toggleTracker();
  else if (name === 'menu') openMenu(arg);
  else {
    if (name === 'tips-again') v.settings.seen = [];
    else if (name === 'tip') markSeen(arg as Tip);
    else return false;
    sound('button');
    saveSettings();
    draw();
  }
  return true;
}

function toggleLog(kind: 'log' | 'foe'): void {
  Object.assign(v, { logOpen: kind === 'log' && !v.logOpen, foeOpen: kind === 'foe' && !v.foeOpen });
  moment(v.logOpen || v.foeOpen ? 'panelIn' : 'panelOut');
  foldTracker(); // on a small screen it lies in the same place
  draw();
  if (!tempo.calm) app.querySelector('.log-panel')?.animate([{ transform: 'translateX(-100%)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
}

// Changes only the panel, so nothing that is playing out is cut short. The table moves over where it needs the room.
function toggleTracker(): void {
  if (!roomy.matches && (v.logOpen || v.foeOpen)) toggleLog(v.logOpen ? 'log' : 'foe');
  const open = v.settings.tracker = !v.settings.tracker;
  moment(open ? 'panelIn' : 'panelOut');
  saveSettings();
  const left = () => one('.field')!.getBoundingClientRect().left;
  const was = left();
  if (open) one('.tracker-toggle')!.insertAdjacentHTML('beforebegin', trackerPanel(v));
  else one('.tracker')!.remove();
  one('.tracker-toggle')!.setAttribute('aria-expanded', String(open));
  preview.hidden = true;
  syncBack();
  if (tempo.calm) return;
  one('.table')!.animate([{ transform: `translateX(${was - left()}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
  one('.tracker')?.animate([{ opacity: 0, transform: `translateX(${roomy.matches ? 40 : -40}px)` }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
}

// Where the tracker has to lie over the board, no match starts with it open. The size is also in decks.css.
const roomy = matchMedia('(min-width: 1260px) and (min-height: 501px)');
function foldTracker(): void {
  if (!roomy.matches) v.settings.tracker = false;
}

function beginMatch(game: GameState, duel: Duel | null): void {
  foldTracker();
  Object.assign(v, { game: { ...game, log: [] }, duel, log: [], logOpen: false, foeOpen: false, looking: false, mulligan: [], sel: null, peek: null, reveal: null, busy: false });
}

// ---- the Collection, Deck Building and Constructed

// As many cards as fit: one row on a phone, two elsewhere.
function pageSize(): number {
  const editing = v.place === 'editor';
  if (innerHeight <= 500) return editing ? (innerWidth < 760 ? 3 : 4) : 5;
  if (innerWidth <= 860) return editing ? 4 : 8;
  return editing ? 8 : 10;
}

// While the browser refuses to save, what is on screen is the only copy.
function refreshDecks(): void {
  if (!v.building.unsaved) v.building.decks = loadDecks();
}

// `saved` says whether the latest change was. After a failure every deck is saved again, so nothing changed meanwhile is lost.
function keepDecks(decks: Deck[], saved: boolean): void {
  const b = v.building;
  b.decks = decks;
  b.unsaved = !saved || (b.unsaved && ![...decks].reverse().map((d) => saveDeck(d)).every(Boolean));
}

function keepDeck(deck: Deck): void {
  v.building.deck = deck;
  keepDecks([deck, ...v.building.decks.filter((d) => d.id !== deck.id)], saveDeck(deck));
}

let noticeTimer = 0;
function notify(text: string, undo: string | null = null): void {
  Object.assign(v.building, { notice: text, undo });
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { v.building.notice = ''; const el = one('.notice'); if (el) el.innerHTML = ''; }, undo ? 5000 : 2200);
}

function go(place: Place): void {
  v.building.via = ['decks', 'hero', 'editor'].includes(place) && (v.place === 'constructed' || v.building.via);
  Object.assign(v, { place });
  Object.assign(v.building, { deck: place === 'editor' ? v.building.deck : null, zoom: null, listOpen: null, curveOpen: false, notice: '' });
  refreshDecks();
}

function editDeck(deck: Deck): void {
  v.building.deck = deck;
  v.building.picks = newShelf();
  go('editor');
}

function pickForDuel(pick: Picks): void {
  const { duels, era } = v.settings;
  duels[era] = { ...duels[era], ...pick };
  saveSettings();
}

function startDuel(deck: Playable): void {
  v.settings.era = deck.era;
  const foe = chosenFoe(v);
  const lists: Duel['lists'] = [[...deck.cards], [...foe.cards]];
  pickForDuel({ deck: deck.id });
  v.place = 'constructed';
  beginMatch(newGame({ life: v.settings.life, seed: crypto.randomUUID(), pool: eraPool(deck.era), openLists: true, deckIds: [deck.id, foe.id], classes: [deck.heroClass, foe.heroClass], decks: [[...deck.cards], [...foe.cards]] }), { deckId: deck.id, lists });
  save();
  draw();
  openMatch();
}

function turnPage(by: number): void {
  const shelf = shelfOf(v);
  const { from, page, pages } = pageAt(cardsOf(v).length, shelf.at, v.building.size);
  if (page + by < 0 || page + by >= pages) return;
  moment(by > 0 ? 'pageForward' : 'pageBack');
  shelf.at = from + by * v.building.size;
}

// Shows the card on its way to its line, which is already there.
function flyToDeck(id: string, from: Shown | null): void {
  tempo.pace = paceOf(v.settings.mySpeed);
  const row = () => deckRow(id);
  const list = one('.deck ul')!;
  const [line, frame] = [row()!.getBoundingClientRect(), list.getBoundingClientRect()];
  if (line.top < frame.top || line.bottom > frame.bottom) list.scrollTop += line.top - frame.top - frame.height / 2;
  if (tempo.calm || !from) { fadeIn(row); return; }
  void takeCard(from.html, id, from.at, () => deckSpot(id)).then(() => { if (row()) lightRow(row, id, deckSpot(id)); });
}

const BUILDING = new Set(['go', 'tab', 'cost', 'filters', 'clear', 'page', 'zoom', 'unzoom', 'step', 'hear', 'deck-class', 'edit', 'copy', 'delete', 'add', 'remove', 'curve', 'done', 'use', 'opponent', 'list', 'duel', 'again', 'back', 'undo']);
// False for a button that belongs to the rest of the game.
function clickBuilding(name: string, arg: string): boolean {
  if (!BUILDING.has(name)) return false;
  const b = v.building;
  if (name === 'hear') { voice(arg, 'play'); return true; }
  if (name === 'deck-class') moment('deckHero');
  else if (name === 'go' && arg === 'collection') moment('bookOpens');
  else if (name === 'delete' && arg === 'yes') moment('deckDeleted');
  else if (!['add', 'back', 'page', 'delete'].includes(name)) sound(['use', 'opponent', 'zoom', 'step', 'undo'].includes(name) ? 'select' : name === 'remove' ? 'unselect' : 'button'); // those have sounds of their own
  if (name === 'duel' || name === 'again') {
    const id = v.duel?.deckId;
    if (name === 'again') finish(v.game!.winner);
    const deck = name === 'again' ? playable(v, id) : chosenDeck(v);
    if (deck) { startDuel(deck); return true; }
    save();
  } else if (name === 'go') {
    stopDraft();
    go(arg as Place);
  } else if (name === 'back') { stepBack(); return true; }
  else if (name === 'done') go('decks');
  else if (name === 'use') pickForDuel({ deck: arg });
  else if (name === 'opponent') pickForDuel({ opponent: arg });
  else if (name === 'list') b.listOpen = arg === '' ? null : arg === '0' ? ME : FOE;
  else if (name === 'deck-class') editDeck(newDeck(crypto.randomUUID(), arg as CardClass, v.settings.era, b.decks));
  else if (name === 'edit') editDeck(b.decks.find((d) => d.id === arg)!);
  else if (name === 'copy') {
    const { name: title, heroClass, era, cards } = b.decks.find((d) => d.id === arg)!;
    keepDeck({ id: crypto.randomUUID(), name: trimName(`${title.slice(0, 19)} copy`), heroClass, era, cards });
    b.deck = null;
  } else if (name === 'delete') {
    if (arg !== 'yes') { b.doomed = arg; openMenu('delete'); return true; }
    v.menu = '';
    keepDecks(b.decks.filter((d) => d.id !== b.doomed), deleteDeck(b.doomed!));
  } else if (name === 'add') {
    const reason = refusal(b.deck!, arg);
    if (reason) moment('refused');
    else sound('select');
    if (reason) { notify(WHY[reason]); draw(); return true; }
    const face = one(`.shelved[data-arg="${arg}"] .face`);
    const from = face && shownAt(face);
    b.notice = '';
    keepDeck(withCard(b.deck!, arg));
    draw();
    flyToDeck(arg, from);
    return true;
  } else if (name === 'remove') { keepDeck(removeCard(b.deck!, arg)); notify(`${cardDef(arg).name} removed`, arg); }
  else if (name === 'undo') { b.notice = ''; if (!refusal(b.deck!, arg)) keepDeck(withCard(b.deck!, arg)); }
  else if (name === 'curve') b.curveOpen = !b.curveOpen;
  else if (name === 'zoom') b.zoom = arg;
  else if (name === 'unzoom') b.zoom = null;
  else if (name === 'step') {
    const ids = cardsOf(v);
    const at = ids.indexOf(b.zoom!) + Number(arg);
    if (ids[at]) { b.zoom = ids[at]; shelfOf(v).at = at; }
  } else browseBy(name, arg);
  draw();
  return true;
}

function browseBy(name: string, arg: string): void {
  const shelf = shelfOf(v);
  if (name === 'page') { turnPage(Number(arg)); return; }
  if (name === 'filters') { shelf.open = !shelf.open; return; }
  shelf.at = 0;
  if (name === 'clear') Object.assign(shelf, { ...newShelf(), open: shelf.open });
  else if (name === 'tab') shelf.cls = arg as CardClass | '';
  else shelf.costs = shelf.costs.includes(Number(arg)) ? shelf.costs.filter((n) => n !== Number(arg)) : [...shelf.costs, Number(arg)];
}

// Typing changes only the cards, so the box keeps its place and an open phone keyboard stays.
app.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.dataset.filter !== 'search') return;
  Object.assign(shelfOf(v), { search: el.value, at: 0 });
  const page = document.createElement('template');
  page.innerHTML = render(v);
  for (const part of ['.pages', '.pager']) one(part)!.replaceWith(page.content.querySelector(part)!);
  loadNextPage();
});

function filterBy(el: HTMLSelectElement | HTMLInputElement): void {
  const kind = el.dataset.filter!;
  if (kind === 'search') return;
  if (kind === 'name') {
    // No redraw: it would swallow the click that took the focus away.
    const deck = renameDeck(v.building.deck!, el.value);
    el.value = deck.name;
    if (deck.name === v.building.deck!.name) return;
    if (deck.cards.length || v.building.decks.some((d) => d.id === deck.id)) keepDeck(deck);
    else v.building.deck = deck; // saved with its first card
    return;
  }
  if (kind === 'era') {
    v.settings.era = el.value as EraId;
    saveSettings();
    CHOICES.forEach((list) => one(list)?.remove()); // so that the new lists open at the chosen decks
  }
  else Object.assign(shelfOf(v), { [kind]: el.value, at: 0 });
  moment('option');
  draw();
}

// The next page's pictures are fetched ahead, and no others.
const fetched = new Set<string>();
function loadNextPage(): void {
  if (v.game || (v.place !== 'collection' && v.place !== 'editor')) return;
  const ids = cardsOf(v);
  const { from } = pageAt(ids.length, shelfOf(v).at, v.building.size);
  for (const id of ids.slice(from + v.building.size, from + 2 * v.building.size)) {
    if (fetched.has(id)) continue;
    fetched.add(id);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = cardUrl(id);
  }
}

// Another tab changed the decks. The one being edited stays as it is here.
addEventListener('storage', (e) => {
  if (e.key !== DECKS_KEY) return;
  refreshDecks();
  if (!v.game && !v.menu && (v.place === 'decks' || v.place === 'constructed')) draw();
});

addEventListener('resize', () => {
  if (!v.game && (v.place === 'collection' || v.place === 'editor') && pageSize() !== v.building.size) draw();
});

// A sideways swipe turns the page.
let swipe: { x: number; y: number } | null = null;
app.addEventListener('pointerdown', (e) => { swipe = e.pointerType === 'touch' && (e.target as Element).closest('.shelf') ? { x: e.clientX, y: e.clientY } : null; });
addEventListener('pointerup', (e) => {
  if (!swipe) return;
  const [x, y] = [e.clientX - swipe.x, e.clientY - swipe.y];
  swipe = null;
  if (Math.abs(x) < 50 || Math.abs(x) < 2 * Math.abs(y)) return;
  held = true; // the click some browsers send after it is not a tap
  setTimeout(() => { held = false; }, 50);
  turnPage(x < 0 ? 1 : -1);
  draw();
});

// A question opens a window, which has its own sound. A new draft asks only once there is a record to lose.
const asks = (name: string, arg: string) => arg !== 'yes' && (name !== 'redraft' || v.run!.phase === 'PLAY');

function click(name: string, arg: string): void {
  v.peek = null;
  if (clickPage(name, arg)) return;
  if (clickBuilding(name, arg)) return;
  if (v.busy && v.game?.phase === 'MULLIGAN') return; // the hand is already chosen
  if (name === 'toggle') sound(v.mulligan.includes(Number(arg)) ? 'unselect' : 'select');
  else if (name === 'choice') sound('select');
  else if (name === 'class') moment('draftHero');
  else if (name === 'pick') moment('draftPick');
  else if (name === 'home') moment(v.place === 'collection' ? 'bookCloses' : 'back');
  else if (['new-run', 'resume', 'pool', 'fight', 'finish'].includes(name) || (['abandon', 'redraft', 'concede'].includes(name) && !asks(name, arg))) sound('button');
  else if (name === 'mulligan') sound('end'); // the same click as End turn
  const animate = animateDraft(name, arg);
  if (['new-run', 'resume', 'home', 'pool', 'class', 'pick', 'fight', 'abandon', 'redraft'].includes(name)) stopDraft();
  if (name === 'new-run') Object.assign(v, { run: null, place: 'arena' });
  else if (name === 'resume') v.place = 'arena';
  else if (name === 'home') { v.place = 'menu'; v.building.via = false; }
  else if (name === 'pool') {
    v.run = newRun(crypto.randomUUID(), arg as PoolId);
    v.settings.pool = arg as PoolId;
    saveSettings();
  }
  else if (name === 'abandon') { if (asks(name, arg)) { openMenu('abandon'); return; } v.menu = ''; v.run = null; v.place = 'menu'; }
  else if (name === 'redraft') {
    // Picks alone go without a question, for a quick new start. A record is asked about first.
    if (asks(name, arg)) { openMenu('redraft'); return; }
    Object.assign(v, { run: newRun(crypto.randomUUID(), v.run!.pool), menu: '' });
  }
  else if (name === 'class') v.run = chooseClass(v.run!, arg as CardClass);
  else if (name === 'pick') v.run = pickCard(v.run!, Number(arg));
  else if (name === 'fight') beginMatch(newGame({ ...nextMatch(v.run!), life: v.settings.life }), null);
  else if (name === 'toggle') v.mulligan = v.mulligan.includes(Number(arg)) ? v.mulligan.filter((i) => i !== Number(arg)) : [...v.mulligan, Number(arg)];
  else if (name === 'mulligan') {
    const game = apply(v.game!, { type: 'MULLIGAN', player: FOE, replace: chooseMulligan(v.game!, FOE) }).state;
    v.game = game;
    clearTable();
    act({ type: 'MULLIGAN', player: ME, replace: v.mulligan });
    return;
  } else if (name === 'concede') { if (asks(name, arg)) { openMenu('concede'); return; } v.menu = ''; finish(FOE); resume?.(); }
  else if (name === 'finish') finish(v.game!.winner);
  else { matchClick(name, arg); return; }
  save();
  draw();
  animate?.();
  if (v.run?.phase === 'DONE' && v.place === 'arena' && !v.game) { tempo.pace = paceOf(v.settings.mySpeed); void celebrate(one('.progress')!, v.run.wins); }
  if (name === 'fight') openMatch();
  if (name === 'toggle' && !tempo.calm) keyEl(`o:${v.game!.players[ME].hand[Number(arg)].iid}`)?.animate([{ scale: 2, opacity: 0 }, { scale: 0.9, opacity: 1, offset: 0.6 }, { scale: 1 }], { duration: 200, pseudoElement: '::after' });
}

// Tapping or clicking a card only reads it. Playing takes a drag.
function readCard(iid: number): void {
  v.peek = v.peek === iid ? null : iid;
  v.sel = null;
  if (!playing()) { update(); return; }
  const sel: Selection = { src: 'card', iid };
  const step = nextStep(now(), ME, legalActions(now(), ME), sel);
  hint(step.need === 'none' ? "You can't play that right now" : dragAims(now(), ME, sel, step) ? 'Drag it onto a target to play it' : 'Drag it onto the board to play it');
}

// A redraw between press and release replaces the button, and the browser then drops the click. The press still counts
// if it is released over the new one. A touch screen may also send no click for a tap soon after a drag, so the hero power
// and End turn always go by the release.
let pressed: HTMLElement | null = null;
let counted = 0;
let held = false;
app.addEventListener('pointerdown', (e) => {
  counted = 0; // a new press is never the click of the last one
  pressed = (e.target as Element).closest<HTMLElement>('.end-turn:enabled, .btn, .mine .power');
}, true);
addEventListener('pointerup', (e) => {
  const old = pressed;
  pressed = null;
  if (!old || (old.isConnected && !old.matches('.power, .end-turn')) || v.dragging || held) return; // aiming, or reading the card with a finger, is no click
  const { act: name, arg = '' } = old.dataset;
  const now = [...app.querySelectorAll<HTMLElement>(`button[data-act="${name}"]:enabled`)].find((el) => (el.dataset.arg ?? '') === arg);
  const b = now?.getBoundingClientRect();
  if (!b || e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return;
  counted = e.timeStamp;
  click(name!, arg);
}, true);

let holdTimer = 0;

app.addEventListener('click', (e) => {
  if (counted && e.isTrusted && e.timeStamp - counted < 100) { counted = 0; return; } // touch screens may still send it
  if (held) { held = false; return; }
  const el = (e.target as Element).closest<HTMLElement>('[data-act]');
  if (v.sel || el?.dataset.act === 'tracker') resting = { x: e.clientX, y: e.clientY };
  if (el?.dataset.act === 'card') readCard(Number(el.dataset.arg));
  else if (el && !el.hasAttribute('disabled')) click(el.dataset.act!, el.dataset.arg ?? '');
  if (v.peek !== null && !el?.matches('.hand-card')) { v.peek = null; update(); }
});

// The card that follows the pointer, or the line to it from the attacker, hero power or hero.
const carried = document.createElement('div');

function targetAt(x: number, y: number): HTMLElement | undefined {
  return [...app.querySelectorAll<HTMLElement>('.targetable')].find((el) => {
    const b = el.getBoundingClientRect();
    return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
  });
}

function dragStep(): { aims: boolean; minion: boolean } {
  const step = nextStep(now(), ME, legalActions(now(), ME), v.sel!);
  const id = v.sel!.src === 'card' ? now().players[ME].hand.find((h) => h.iid === (v.sel as { iid: number }).iid)!.cardId : null;
  return { aims: dragAims(now(), ME, v.sel!, step), minion: id !== null && cardDef(id).type === 'MINION' };
}

const placed = () => (v.sel?.src === 'card' && playing() ? placedMinion(v, nextStep(now(), ME, legalActions(now(), ME), v.sel)) : null);

function aimAt(x: number, y: number): void {
  const sel = v.sel!;
  const minion = sel.src === 'attack' && sel.attacker !== HERO_ATTACKER ? sel.attacker : placed()?.iid;
  const from = keyEl(minion !== undefined ? `m:${minion}` : `${sel.src === 'power' ? 'p' : 'h'}:${ME}`)!.getBoundingClientRect();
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
// The place among the minions that will be there: beside the nearest one on the left that is, or at the end.
function boardPosition(x: number): number {
  const board = now().players[ME].board.map((m) => m.iid);
  const tiles = [...app.querySelectorAll<HTMLElement>('.board.mine button.minion')].filter((el) => board.includes(Number(el.dataset.key!.slice(2))));
  const left = dropPosition(tiles.map((el) => { const b = el.getBoundingClientRect(); return b.left + b.width / 2; }), x);
  return left === tiles.length ? board.length : left ? board.indexOf(Number(tiles[left - 1].dataset.key!.slice(2))) + 1 : 0;
}

watchDrag(app, {
  begin(el) {
    if (!playing()) return v.busy && v.game?.active === ME && now().active === ME ? 'wait' : 'no';
    if (el.matches('.placed')) {
      if (v.sel?.src !== 'card') return 'no';
      v.sel = { ...v.sel, position: v.sel.position ?? 0 };
      v.dragging = true;
      update();
      return 'yes';
    }
    if (placed() && !el.matches('.hand-card')) return 'no'; // a shaky click on a target is still a click
    const arg = el.dataset.arg ?? '';
    const sel: Selection = el.classList.contains('hand-card') ? { src: 'card', iid: Number(arg) }
      : el.classList.contains('power') ? { src: 'power' }
        : { src: 'attack', attacker: arg.startsWith('h:') ? HERO_ATTACKER : Number(arg.slice(2)) };
    const step = nextStep(now(), ME, legalActions(now(), ME), sel);
    if (sel.src === 'power' && step.need !== 'target') return 'no';
    clearTimeout(holdTimer);
    if (step.need === 'none') {
      v.sel = null;
      refuse(sel.src === 'card' ? "You can't play that right now" : "That can't attack right now");
      return 'no';
    }
    if (sel.src === 'card') moment('pickUp');
    Object.assign(v, { sel, peek: null, dragging: true, hint: '' });
    update();
    return 'yes';
  },
  move(x, y, touch) {
    const sel = v.sel!;
    const { aims, minion } = dragStep();
    if (aims && (sel.src !== 'card' || minion || overBoard(y))) { aimAt(x, y); return; }
    app.querySelectorAll('.hovered').forEach((el) => el.classList.remove('hovered'));
    fx.append(carried);
    if (!carried.classList.contains('carried') && sel.src === 'card') {
      const card = now().players[ME].hand.find((h) => h.iid === sel.iid)!;
      carried.className = 'carried';
      carried.innerHTML = cardFace(card.cardId, effectiveCost(now(), ME, card), inHand(now().players[ME], card));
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
    const position = at && minion ? boardPosition(at.x) : undefined;
    const face = carried.classList.contains('carried') ? carried.querySelector('.face')!.getBoundingClientRect() : null;
    const spot = face && { x: face.left + face.width / 2, y: face.top + face.height / 2, w: face.width };
    resting = at;
    carried.remove();
    carried.className = '';
    v.dragging = false;
    v.sel = null;
    held = true; // the click some browsers send after a drag is not a tap
    setTimeout(() => { held = false; }, 50);
    if (sel && aims) {
      const action = target ? withTarget(legalActions(now(), ME), sel, target) : undefined;
      if (action) act(action);
      else if (minion && at) { v.sel = sel; update(); } // keep the minion in place to try again
      else {
        moment('putBack');
        if (onBoard && sel.src === 'card') hint('Release it on a target to play it');
        else update();
      }
    } else if (sel?.src === 'card' && onBoard) {
      letGo = { iid: sel.iid, spot };
      advance({ ...sel, position }, true);
      const waiting = placed();
      if (waiting && spot) {
        tempo.pace = paceOf(v.settings.mySpeed);
        const key = `m:${waiting.iid}`;
        letGo = { iid: sel.iid, spot: null };
        moment('playCard');
        const tile = keyEl(key)!;
        void arrive(key, settle(cardFace(waiting.cardId), inert(tile.outerHTML), spot, () => spotOf(keyEl(key)), heft(waiting.cardId))).then(() => land(key, waiting.cardId));
      }
    } else {
      if (sel) moment('putBack');
      update();
    }
  },
});

// A card in hand is shown over its own place. A finger would cover that, so for touch it goes above.
function showPreview(el: HTMLElement, touch = false): void {
  if (scene || (v.busy && v.game?.active === ME)) return; // it would cover what is happening
  const fromHand = el.classList.contains('hand-card');
  const box = (fromHand ? el : el.querySelector('.face') ?? el).getBoundingClientRect();
  const card = fromHand && v.game?.players[ME].hand.find((h) => h.iid === Number(el.dataset.arg));
  preview.innerHTML = cardFace(el.dataset.card!, card ? effectiveCost(v.game!, ME, card) : undefined, card ? inHand(v.game!.players[ME], card) : undefined);
  preview.classList.toggle('playable', el.classList.contains('playable'));
  preview.hidden = false;
  const w = preview.offsetWidth;
  const h = preview.offsetHeight;
  const face = fromHand ? el.querySelector<HTMLElement>('.face')!.offsetWidth : 0; // the button is narrower than its card
  let left = fromHand ? box.left + face / 2 - w / 2 : box.right + 12 + w > innerWidth ? box.left - w - 12 : box.right + 12;
  let top = fromHand ? (touch ? box.top - h - 12 : box.bottom + box.height * 0.1 - h) : box.top + box.height / 2 - h / 2;
  // A hero power's card must not cover the mana, so where there is no room beside the power it goes over the board.
  const supply = el.classList.contains('power') ? el.parentElement!.querySelector('.supply')!.getBoundingClientRect() : null;
  if (supply && left + w > supply.left - 6) {
    left = box.left + box.width / 2 - w / 2;
    top = el.closest('.foe') ? box.bottom + 12 : box.top - h - 12;
  }
  preview.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, left))}px`;
  preview.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, top))}px`;
}

const cardAt = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-card]');
// The editor's cards and those of a Discover are large enough to read with a mouse. On a phone they still need the press and hold.
const pointedAt = (e: Event) => { const el = cardAt(e); return el?.matches('.shelved, .discover .pick') ? null : el; };

// The minion that appears under the resting mouse once a card is played, or the deck tracker's line, is not previewed until the mouse moves.
let resting: { x: number; y: number } | null = null;
const nearRest = (e: PointerEvent) => Math.hypot(e.clientX - resting!.x, e.clientY - resting!.y) < 5;
app.addEventListener('pointermove', (e) => {
  if (!resting || nearRest(e)) return;
  resting = null;
  const el = pointedAt(e);
  if (e.pointerType !== 'touch' && el && !v.dragging && !v.sel) showPreview(el);
});
app.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch' || v.dragging || (resting && nearRest(e))) return;
  const el = pointedAt(e);
  if (el && !placed() && !(v.sel && el.classList.contains('hand-card'))) showPreview(el);
  else preview.hidden = true;
});
// A card or button is heard when the mouse comes to it, but not when a redraw only replaces the one already under it.
let rustled = '';
let touched = '';
app.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch') return;
  const el = (e.target as Element).closest<HTMLElement>('[data-card], .pick');
  const card = el ? `${el.dataset.card ?? el.dataset.id} ${el.dataset.key ?? el.dataset.arg ?? ''}` : '';
  if (card && card !== rustled && !v.dragging && !v.sel && !scene && !v.menu) sound('hover');
  rustled = card;
  const b = (e.target as Element).closest<HTMLElement>('.btn:enabled, .end-turn:enabled, .home-button, .menu-button');
  const at = b ? `${b.dataset.act} ${b.dataset.arg ?? ''}` : '';
  if (at && at !== touched && !v.dragging) moment('buttonHover');
  touched = at;
});
app.addEventListener('pointerleave', () => { preview.hidden = true; });
app.addEventListener('pointerdown', (e) => {
  held = false;
  const el = cardAt(e);
  if (e.pointerType === 'touch' && el) holdTimer = window.setTimeout(() => { if (v.dragging) return; held = true; showPreview(el, true); }, 300);
});
for (const type of ['pointerup', 'pointercancel'] as const) {
  addEventListener(type, (e) => {
    clearTimeout(holdTimer);
    if (e.pointerType === 'touch') preview.hidden = true;
  });
}
app.addEventListener('contextmenu', (e) => { if (cardAt(e)) e.preventDefault(); });

app.addEventListener('change', (e) => {
  const { dataset, value } = e.target as HTMLSelectElement;
  if (dataset.filter) { filterBy(e.target as HTMLSelectElement); return; }
  if (dataset.setting === 'volume') setVolume(v.settings.volume = Number(value));
  else if (dataset.setting === 'speed' || dataset.setting === 'mySpeed') v.settings[dataset.setting] = value as Speed;
  else if (dataset.setting === 'life' && (!v.game || v.game.phase === 'ENDED')) v.settings.life = value === '40' ? 40 : 30;
  else return;
  saveSettings();
  moment('option');
});

// ---- the Back button

const sieveOpen = () => ['collection', 'editor'].includes(v.place) && shelfOf(v).open;
function stepsIn(): number {
  const { zoom, listOpen, via } = v.building;
  const place = v.place === 'menu' ? 0 : ['decks', 'hero', 'editor'].includes(v.place) ? (v.place === 'decks' ? 1 : 2) + Number(via) : 1;
  const open = v.game ? [true, v.logOpen || v.foeOpen, v.settings.tracker && !roomy.matches] : [zoom !== null, listOpen !== null, sieveOpen()];
  return place + [v.menu !== '', ...open].filter(Boolean).length;
}
// Closes what lies on top, or else leaves the screen. A match is never left this way: it shows the menu with Concede.
function stepBack(): void {
  (document.activeElement as HTMLElement | null)?.blur(); // a deck name being typed is kept
  const b = v.building;
  if (v.menu) openMenu('close');
  else if (v.game?.phase === 'ENDED') { if (!scene && one('.result')) click('finish', ''); }
  else if (v.game && v.logOpen) toggleLog('log');
  else if (v.game && v.foeOpen) toggleLog('foe');
  else if (v.game && v.settings.tracker && !roomy.matches) toggleTracker();
  else if (v.game) openMenu('settings');
  else if (b.zoom !== null || b.listOpen !== null) { moment('back'); b.zoom = b.listOpen = null; draw(); }
  else if (sieveOpen()) { moment('back'); shelfOf(v).open = false; draw(); }
  else if (v.place === 'hero' || v.place === 'editor') { moment('back'); go('decks'); draw(); }
  else if (v.place === 'decks' && b.via) { moment('back'); go('constructed'); draw(); }
  else if (v.place !== 'menu') click('home', '');
}
const syncBack = watchBack(stepsIn, stepBack);
// Safari shows a pressed button only where the page listens for touches.
app.addEventListener('touchstart', () => undefined, { passive: true });

setVolume(v.settings.volume);
watchSound();
watchArt(app);
watchArt(preview);
watchArt(fx);
load();
foldTracker();
// Reloading for an update is safe outside a match, with nothing animating and no menu open.
setUpInstall(() => (!v.game || v.game.phase === 'ENDED') && !v.busy && !v.menu && v.place !== 'editor' && !v.building.unsaved);
draw();
if (v.game?.phase === 'PLAY' && v.game.active === FOE) void playOut();
