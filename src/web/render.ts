import { MAX_LOSSES, MAX_WINS, type RunState } from '../draft/run';
import { DEFAULT_POOL, POOLS, type PoolId } from '../draft/cardPool';
import { canUsePower, cardDef, effectiveCost, heroAttackValue, legalActions } from '../engine/game';
import { hasDef } from '../engine/data';
import { hasWindfury } from '../engine/keywords';
import { weaponAttack } from '../engine/state';
import type { Action, CardClass, GameState, Minion, PlayerId } from '../engine/types';
import { artClass, BUBBLE, HERO_ICE, ICE, artImg, BACK_URL, boardArt, cardUrl, fit, heroArt, PATCHES, SKULL, wind } from './art';
import { dragAims, nextStep, targetKey, type Selection, type Step } from './interaction';
import { askHtml, helpHtml, menuHtml, tipHtml } from './help';
import type { Settings, Tip } from './settings';
import { powerCost, TOTEM_CHOICES } from '../engine/power';
import { cardLabel, cardName, cardTextHtml, esc, plainText, choiceTexts, className, HERO_NAMES, type LogLine } from './text';

export interface View {
  run: RunState | null;
  choosingPool: boolean;
  home: boolean; // the main menu is up, whatever run waits behind it
  game: GameState | null;
  sel: Selection | null;
  peek: number | null;
  dragging: boolean;
  mulligan: number[];
  log: LogLine[];
  logOpen: boolean;
  reveal: { cardId: string | null; label: string } | null;
  hint: string;
  busy: boolean;
  next: GameState | null; // the match once everything that is still playing out is over
  waiting: number[]; // cards already played whose turn to move has not come
  menu: '' | 'settings' | 'help' | 'concede' | 'abandon' | 'redraft';
  settings: Settings;
}

export const ME: PlayerId = 0;
export const FOE: PlayerId = 1;
export const COIN = 'VAN_GAME_002';
export const resultKind = (winner: PlayerId | null) => (winner === null ? 'tie' : winner === ME ? 'won' : 'lost');

// While the player's own action plays out the board stays lit, and more can be played.
const waiting = (v: View) => v.busy && v.game?.active === FOE;

const button = (act: string, label: string, cls = '', arg = '') =>
  `<button class="btn ${cls}" data-act="${act}" data-arg="${arg}">${label}</button>`;

// Drawn in the picture's own measure (235 by 306), so that it stays in place at every size.
export function patch(id: string): string {
  const parts = PATCHES[id];
  if (!parts) return '';
  const def = cardDef(id);
  const number = (x: number, y: number, rim: string, fill: string, value: number) =>
    `<ellipse cx="${x}" cy="${y - 1}" rx="16" ry="18" fill="${rim}" opacity=".6"/><ellipse cx="${x}" cy="${y - 1}" rx="14" ry="17" fill="${fill}"/><text class="num" x="${x}" y="${y + 11}">${value}</text>`;
  const lines = parts.text ?? [];
  const text = lines.length ? `<rect x="47" y="208" width="145" height="50" rx="12" fill="#a8917c"/>${lines.map((line, i) =>
    `<text class="words" x="118" y="${236 + (i - (lines.length - 1) / 2) * 13}">${line}</text>`).join('')}` : '';
  return `<svg class="patch" viewBox="0 0 235 306" aria-hidden="true">${text}${parts.cost ? number(48, 55, '#376de7', '#2f62c4', def.cost) : ''}${parts.attack ? number(52, 270, '#debc4b', '#b8901f', def.attack!) : ''}${parts.health ? number(190, 270, '#c0362c', '#9c241c', def.health!) : ''}</svg>`;
}

// `grown` is what a card gained while in hand.
export function cardFace(id: string, cost?: number, grown?: { handAttack?: number; handHealth?: number }): string {
  const def = hasDef(id) ? cardDef(id) : null;
  const url = cardUrl(id);
  const printed = def?.cost ?? 2;
  const shown = cost ?? printed;
  const last = def?.type === 'WEAPON' ? def.durability : def?.health;
  const stats = def?.type === 'MINION' || def?.type === 'WEAPON' ? `<b class="atk">${def.attack ?? 0}</b><b class="hp">${last ?? 0}</b>` : '';
  const changed = shown === printed ? '' : `<b class="cost-now ${shown < printed ? 'less' : 'more'}">${shown}</b>`;
  return `<span class="face art ${artClass(url)} rarity-${(def?.rarity ?? 'FREE').toLowerCase()}">
    <span class="plain"><b class="cost">${printed}</b><strong>${cardName(id)}</strong><span>${cardTextHtml(id)}</span>${stats}</span>
    ${artImg(url).replace('<img', `<img${fit(id)}`)}${patch(id)}${changed}${grown?.handAttack || grown?.handHealth ? `<b class="grown">+${grown.handAttack ?? 0}/+${grown.handHealth ?? 0}</b>` : ''}</span>`;
}

export function cardBack(style = ''): string {
  return `<span class="back art ${artClass(BACK_URL)}" ${style && `style="${style}"`}>${artImg(BACK_URL)}</span>`;
}

// A deck gets thinner as it empties, one layer for every five cards. A hidden hand is a small fan.
function pile(kind: 'deck' | 'fan', p: PlayerId, count: number): string {
  const layers = kind === 'deck' ? Math.ceil(count / 5) : Math.min(3, count);
  return `<div class="pile ${kind}-pile" data-pile="${kind}-${p}" role="img" aria-label="${p === ME ? 'Your' : 'Enemy'} ${kind === 'deck' ? 'deck' : 'hand'}, ${count} ${count === 1 ? 'card' : 'cards'}">
    <span class="layers">${Array.from({ length: layers }, (_, i) => cardBack(`--i:${i}`)).join('')}</span><b>${count}</b></div>`;
}

function manaCurve(deck: string[]): string {
  const curve = Array<number>(8).fill(0);
  for (const id of deck) curve[Math.min(7, cardDef(id).cost)]++;
  const max = Math.max(1, ...curve);
  return `<div class="curve" role="img" aria-label="Mana curve: ${curve.map((n, i) => `${n} at ${i}${i === 7 ? '+' : ''}`).join(', ')}">
    ${curve.map((n, i) => `<div><em>${n || ''}</em><i style="height:calc(var(--bar) * ${(n / max).toFixed(3)})"></i><span>${i}${i === 7 ? '+' : ''}</span></div>`).join('')}</div>`;
}

// The hero and the mana curve keep their place from the first pick to the end of the run.
const summary = ({ deck, heroClass }: RunState) => `<div class="summary"><i aria-hidden="true">${portrait(heroClass!)}</i>${manaCurve(deck)}</div>`;

function deckTile(id: string, n: number): string {
  const { cost, rarity = 'FREE' } = cardDef(id);
  const art = boardArt(id);
  const mark = n > 1 ? `<em><span class="sr-only">times </span>${n}</em>` : rarity === 'LEGENDARY' ? '<em aria-hidden="true">★</em>' : '';
  return `<li data-card="${id}" class="rarity-${rarity.toLowerCase()}"><b>${cost}</b><strong>${cardName(id)}</strong><span class="strip art ${art.cls}" aria-hidden="true">${art.img}</span>${mark}</li>`;
}

function deckList({ deck }: RunState): string {
  const counts = new Map<string, number>();
  for (const id of deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  const rows = [...counts].sort(([a], [b]) => cardDef(a).cost - cardDef(b).cost || cardName(a).localeCompare(cardName(b)));
  return `<aside class="deck"><h2>Your deck <span class="count">${deck.length}/30</span></h2>
    <ul tabindex="0" aria-label="Cards in your deck">${rows.map(([id, n]) => deckTile(id, n)).join('')}</ul></aside>`;
}

export function portrait(cls: CardClass, heroPowerId?: string): string {
  const art = heroArt(cls, heroPowerId);
  return `<span class="portrait art cls-${cls} ${art.cls}"><span class="plain">${HERO_NAMES[cls][0]}</span>${art.img}</span>`;
}

// What the Arena button leads back to.
function waitingRun({ phase, deck, wins, losses, ties }: RunState): string {
  if (phase === 'CLASS') return 'Continue: choose your hero';
  if (phase === 'DRAFT') return `Continue draft: ${deck.length} of 30 cards`;
  return `${phase === 'DONE' ? 'Run over' : 'Continue run'}: ${tally(wins, losses, ties)}`;
}

const SOON = ['Constructed', 'Deck Building', 'Collection'];

function menuScreen(run: RunState | null): string {
  const fan = ['VAN_EX1_561', 'VAN_EX1_298', 'VAN_EX1_572'].map((id) => `<div>${cardFace(id)}</div>`).join('');
  return `<main class="screen start"><div class="fan" aria-hidden="true">${fan}</div><nav class="modes" aria-label="Main menu"><h1>Classic HS</h1>
    ${button(run ? 'resume' : 'new-run', `Arena${run ? `<small>${waitingRun(run)}</small>` : ''}`, 'primary')}
    ${SOON.map((name) => `<button class="btn" disabled>${name}<small>Coming soon</small></button>`).join('')}
    ${button('menu', 'How to play', '', 'help')}${button('menu', 'Settings', '', 'settings')}</nav></main>`;
}

// The pool chosen last comes first and is marked, so the usual choice is one click in the same place.
function poolScreen(tip: string, last: PoolId = DEFAULT_POOL): string {
  const pools = [...POOLS].sort((a, b) => Number(b.id === last) - Number(a.id === last));
  return `<main class="screen"><h1>Choose your card pool</h1>${tip}<div class="offer pools">
    ${pools.map((p) => `<button class="pool-pick ${p.id === last ? 'last' : ''}" data-act="pool" data-arg="${p.id}" ${p.ready ? '' : 'disabled'}><strong>${esc(p.name)}</strong><span>${esc(p.about)}</span>${p.id === last ? '<em>Your last choice</em>' : ''}</button>`).join('')}
    </div></main>`;
}

function classScreen(run: RunState, tip: string): string {
  return `<main class="screen"><h1>Choose your hero</h1>${tip}<div class="offer heroes">
    ${run.classOffer.map((c) => `<button class="hero-pick" data-act="class" data-arg="${c}">${portrait(c)}<strong>${HERO_NAMES[c]}</strong><span>${className(c)}</span></button>`).join('')}
    </div></main>`;
}

function cardKind(id: string): string {
  const def = cardDef(id);
  const kind = [(def.rarity ?? 'FREE') === 'FREE' ? 'COMMON' : def.rarity!, def.type].join(' ').toLowerCase();
  return kind[0].toUpperCase() + kind.slice(1);
}

// Starts with the words shown beside the card, so voice control matches what people see.
function pickLabel(id: string): string {
  const { cost, attack = 0, health = 0, durability = 0, type } = cardDef(id);
  const stats = type === 'SPELL' ? '' : `, ${attack} attack, ${type === 'WEAPON' ? `${durability} durability` : `${health} health`}`;
  return esc(`${cardName(id)} ${cardKind(id)} ${plainText(id)} ${cost} mana${stats}`);
}

function draftScreen(run: RunState, tip: string): string {
  return `<main class="screen with-deck"><section class="picking"><h1>Pick ${run.deck.length + 1} of 30</h1>${tip}<div class="offer cards draft">
    ${run.cardOffer.map((id, i) => `<button class="pick" data-act="pick" data-arg="${i}" data-id="${id}" aria-label="${pickLabel(id)}">${cardFace(id)}</button>`).join('')}
    </div>${summary(run)}</section>${deckList(run)}</main>`;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const tally = (wins: number, losses: number, ties: number) => `${count(wins, 'win', 'wins')}, ${count(losses, 'loss', 'losses')}${ties ? `, ${ties} tied` : ''}`;

function recordHtml(wins: number, losses: number, ties: number, latest = ''): string {
  const pips = (n: number, max: number, cls: string) => Array.from({ length: max }, (_, i) => `<i class="${cls} ${i < n ? 'on' : ''} ${latest === (cls === 'win' ? 'won' : 'lost') && i === n - 1 ? 'fresh' : ''}"></i>`).join('');
  return `<p class="score">${tally(wins, losses, ties)}</p>
    <div class="marks" aria-hidden="true"><div class="pips">${pips(wins, MAX_WINS, 'win')}</div><div class="pips">${pips(losses, MAX_LOSSES, 'loss')}</div></div>`;
}

function resultModal(v: View): string {
  const { winner } = v.game!;
  const { wins, losses, ties, heroClass } = v.run!;
  const cls = resultKind(winner);
  const title = { tie: 'Tie', won: 'Victory', lost: 'Defeat' }[cls];
  return `<div class="modal result ${cls}" role="dialog" aria-modal="true" aria-label="${title}">${cls === 'won' ? '<div class="rays"></div>' : ''}${portrait(heroClass!)}<h1>${title}</h1>
    ${winner === null ? '<p>This match does not count.</p>' : ''}${recordHtml(wins + Number(winner === ME), losses + Number(winner === FOE), ties + Number(winner === null), cls)}
    ${button('finish', 'Continue', 'primary')}</div>`;
}

// Two branches of gold leaves around the number of wins, with a star between their tips for a full run.
function laurel(wins: number): string {
  const leaf = (turn: number, lean: number, size: number) => {
    const a = (turn * Math.PI) / 180;
    return `<g transform="translate(${(100 - 74 * Math.sin(a)).toFixed(1)} ${(92 + 74 * Math.cos(a)).toFixed(1)}) rotate(${turn + 180 + lean}) scale(${size})"><path d="M0 0Q12-11 32 0 12 11 0 0z"/></g>`;
  };
  const branch = Array.from({ length: 9 }, (_, i) => leaf(14 + i * 16, -34, 1 - i * 0.03) + leaf(20 + i * 16, 30, 0.8 - i * 0.03)).join('') + leaf(160, 0, 0.75);
  return `<div class="laurel"><div class="rays"></div><svg viewBox="0 0 200 184" aria-hidden="true"><defs><linearGradient id="leaf" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff3b8"/><stop offset=".5" stop-color="#f0b53a"/><stop offset="1" stop-color="#a86a14"/></linearGradient></defs>
    <g>${branch}</g><g transform="matrix(-1 0 0 1 200 0)">${branch}</g>${wins === MAX_WINS ? '<g transform="translate(100 20)"><path class="star" d="M0-19 5.5-6.5 19-5.5 8.5 3.5 12 17 0 9.5-12 17-8.5 3.5-19-5.5-5.5-6.5z"/></g>' : ''}</svg>
    <p><b>${wins}</b><span>${wins === 1 ? 'win' : 'wins'}</span></p></div>`;
}

const congratulations = ({ wins, losses, ties, heroClass }: RunState) => `<h1>Congratulations!</h1>${laurel(wins)}
    <p class="score">${wins === MAX_WINS ? `${HERO_NAMES[heroClass!]} is the champion of the Arena` : `${HERO_NAMES[heroClass!]}’s run is complete`}: ${tally(wins, losses, ties)}</p>
    ${button('new-run', 'Start a new run', 'primary')}`;

function runScreen(run: RunState, tip: string): string {
  const done = run.phase === 'DONE';
  return `<main class="screen with-deck"><section class="picking"><div class="progress${done ? ' done' : ''}">
    ${done ? congratulations(run) : `<h1>${HERO_NAMES[run.heroClass!]}</h1>
    ${recordHtml(run.wins, run.losses, run.ties)}
    ${button('fight', 'Find an opponent', 'primary')}${button('abandon', 'Abandon run', 'quiet')}${tip}`}
    </div>${summary(run)}</section>${deckList(run)}</main>`;
}

const printedDeathrattle = (id: string) => (cardDef(id).mechanics ?? []).includes('DEATHRATTLE');
// Its own, or one given by Soul of the Forest or Ancestral Spirit.
const hasDeathrattle = (m: Minion) => !m.silenced && (printedDeathrattle(m.cardId) || m.soulOfForest > 0 || m.ancestralSpirit > 0);

// Green above what the card says, and red once damaged, even if it is still above it.
const statColor = (now: number, printed = 0, damaged = false) => (damaged ? 'hurt' : now > printed ? 'up' : '');

export function minionTile(m: Minion, cls: string, act: string): string {
  const art = boardArt(m.cardId);
  const def = cardDef(m.cardId);
  const hp = m.maxHealth - m.damage;
  const states = ([['taunt', m.taunt], ['shield', m.divineShield], ['stealth', m.stealth], ['frozen', m.frozen]] as const).filter(([, on]) => on).map(([n]) => n);
  const rattles = hasDeathrattle(m);
  const tags = [...states, ...(rattles ? ['deathrattle'] : []), ...(hasWindfury(m) ? ['windfury'] : []), ...(m.silenced ? ['silenced'] : [])];
  const health = m.cardId === 'VAN_EX1_165' ? Math.max(def.health!, m.baseHealth) : def.health; // Bear Form is a 4/6
  return `<button class="minion ${states.join(' ')} ${cls}" data-key="m:${m.iid}" data-card="${m.cardId}" data-act="${act}" data-arg="m:${m.iid}"
    aria-label="${m.owner === ME ? 'Your' : 'Enemy'} ${cardName(m.cardId)}, ${m.attack} attack, ${hp} health${tags.length ? `, ${tags.join(', ')}` : ''}${/\bready\b/.test(cls) ? ', can attack' : ''}${m.silenced || !def.text ? '' : `. ${esc(plainText(m.cardId))}`}">
    <span class="oval art ${def.type.toLowerCase()} ${art.cls}"><span class="plain">${cardName(m.cardId)}</span>${art.img}</span>${m.frozen ? ICE : ''}${m.divineShield ? BUBBLE : ''}
    ${hasWindfury(m) ? wind() : ''}${m.silenced ? '<em>silenced</em>' : ''}
    ${rattles ? SKULL : ''}<b class="atk ${statColor(m.attack, def.attack)}">${m.attack}</b>
    <b class="hp ${statColor(m.maxHealth, health, m.damage > 0)}">${hp}</b></button>`;
}

function heroRow(v: View, p: PlayerId, legal: Action[], step: Step | null): string {
  const g = v.game!;
  const pl = g.players[p];
  const mine = p === ME;
  const targeted = step?.need === 'target' && step.targets.some((t) => targetKey(t) === `h:${p}`);
  const canAttack = mine && !waiting(v) && legal.some((a) => a.type === 'ATTACK' && a.attacker === -1);
  const selected = mine && v.sel?.src === 'attack' && v.sel.attacker === -1;
  const atk = g.active === p ? heroAttackValue(g, p) : pl.heroAttack;
  const weaponArt = pl.weapon && boardArt(pl.weapon.cardId);
  const plain = pl.weapon && cardDef(pl.weapon.cardId);
  const weapon = pl.weapon && weaponArt && plain
    ? `<div class="weapon" data-key="w:${p}" data-card="${pl.weapon.cardId}" role="img" aria-label="${cardName(pl.weapon.cardId)}, ${weaponAttack(g, p)} attack, ${pl.weapon.durability} durability${printedDeathrattle(pl.weapon.cardId) ? ', deathrattle' : ''}">
      <span class="oval art ${weaponArt.cls}"><span class="plain">${cardName(pl.weapon.cardId)}</span>${weaponArt.img}</span>${printedDeathrattle(pl.weapon.cardId) ? SKULL : ''}<b class="atk ${statColor(weaponAttack(g, p), plain.attack)}">${weaponAttack(g, p)}</b><b class="hp ${statColor(pl.weapon.durability, plain.durability, pl.weapon.durability < (plain.durability ?? 0))}">${pl.weapon.durability}</b></div>` : '<div class="weapon none"></div>';
  const powerUsable = mine && !waiting(v) && canUsePower(v.next ?? g, p) && legal.some((a) => a.type === 'POWER');
  const powerUrl = cardUrl(pl.heroPowerId);
  const secrets = pl.secrets.map((id, i) => `<i class="secret" data-key="s:${p}-${i}" ${mine ? `data-card="${id}" title="${cardName(id)}"` : 'title="Secret"'}>?</i>`).join('');
  const overload = pl.overloadPending ? `<span class="overload">${pl.overloadPending} overloaded next turn</span>` : '';
  const crystals = Array.from({ length: 10 }, (_, i) => `<i class="${i < pl.mana ? 'on' : i >= pl.maxMana ? 'none' : i >= pl.maxMana - pl.overloadLocked ? 'lock' : ''}"></i>`).join('');
  return `<div class="hero-row ${mine ? 'mine' : 'foe'}">
    <div class="side left">${mine ? '' : pile('fan', p, pl.hand.length)}${weapon}</div>
    <button class="hero ${targeted ? 'targetable' : ''} ${canAttack && !v.sel ? 'ready' : ''} ${selected ? 'selected' : ''} ${pl.heroFrozen ? 'frozen' : ''}"
      data-key="h:${p}" data-act="${targeted ? 'target' : mine ? 'attacker' : 'none'}" data-arg="h:${p}" aria-label="${mine ? 'Your hero' : 'Enemy hero'}, ${pl.hp} health">
      ${portrait(pl.heroClass, pl.heroPowerId)}${pl.heroFrozen ? HERO_ICE : ''}${atk > 0 ? `<b class="atk">${atk}</b>` : ''}${pl.armor ? `<b class="armor">${pl.armor}</b>` : ''}
      <b class="hp ${pl.hp < pl.maxHp ? 'hurt' : ''}">${pl.hp}</b><span class="secrets">${secrets}</span></button>
    <div class="side right"><button class="power art ${artClass(powerUrl)} ${powerUsable && !v.sel ? 'ready' : ''} ${mine && v.sel?.src === 'power' ? 'selected' : ''} ${pl.heroPowerUsed ? 'used' : ''}"
      data-key="p:${p}" data-act="${mine ? 'power' : 'none'}" data-card="${pl.heroPowerId}" ${mine && !powerUsable ? 'aria-disabled="true"' : ''}
      aria-label="${mine ? 'Your' : 'Enemy'} hero power, ${cardName(pl.heroPowerId)}${pl.heroPowerUsed ? ', used' : ''}"><span class="plain">${cardName(pl.heroPowerId)}</span>${artImg(powerUrl)}${powerCost(pl) !== 2 ? `<b class="price ${powerCost(pl) < 2 ? 'cut' : 'taxed'}">${powerCost(pl)}</b>` : ''}</button>
      <span class="supply"><span class="mana" title="${pl.mana} of ${pl.maxMana} mana"><span>${pl.mana}/${pl.maxMana}</span>${crystals}</span>${overload}</span>${pile('deck', p, pl.deck.length)}</div></div>`;
}

// A minion whose battlecry still needs a target stands on the board while the player chooses.
export function placedMinion(v: View, step: Step | null): { iid: number; cardId: string; position: number } | null {
  if (step?.need !== 'target' || v.sel?.src !== 'card' || (v.dragging && v.sel.position === undefined)) return null;
  const { iid, position = 0 } = v.sel;
  const card = v.game!.players[ME].hand.find((h) => h.iid === iid);
  return card && cardDef(card.cardId).type === 'MINION' ? { iid, cardId: card.cardId, position } : null;
}

function placedTile({ iid, cardId }: { iid: number; cardId: string }): string {
  const art = boardArt(cardId);
  const def = cardDef(cardId);
  return `<div class="minion placed" data-key="m:${iid}" aria-hidden="true"><span class="oval art ${art.cls}"><span class="plain">${cardName(cardId)}</span>${art.img}</span>
    <b class="atk">${def.attack ?? 0}</b><b class="hp">${def.health ?? 0}</b></div>`;
}

function boardRow(v: View, p: PlayerId, legal: Action[], step: Step | null): string {
  const targets = new Set(step?.need === 'target' ? step.targets.map(targetKey) : []);
  const tiles = v.game!.players[p].board.map((m) => {
    const targeted = targets.has(`m:${m.iid}`);
    const ready = p === ME && !waiting(v) && !v.sel && legal.some((a) => a.type === 'ATTACK' && a.attacker === m.iid);
    const selected = v.sel?.src === 'attack' && v.sel.attacker === m.iid;
    return minionTile(m, `${targeted ? 'targetable' : ''} ${ready ? 'ready' : ''} ${selected ? 'selected' : ''}`, targeted ? 'target' : p === ME ? 'attacker' : 'none');
  });
  const placed = p === ME ? placedMinion(v, step) : null;
  if (placed) {
    // Minions that are about to die or to arrive make the board shown differ from the one its place was chosen on.
    const left = (v.next ?? v.game!).players[ME].board[placed.position - 1]?.iid;
    const shown = v.game!.players[ME].board.findIndex((m) => m.iid === left);
    tiles.splice(!placed.position ? 0 : shown < 0 ? tiles.length : shown + 1, 0, placedTile(placed));
  }
  return `<div class="board ${p === ME ? 'mine' : 'foe'}">${tiles.join('')}</div>`;
}

function promptBar(v: View, step: Step | null): string {
  const cancel = button('cancel', 'Cancel', 'small');
  if (v.hint) return `<span>${v.hint}</span>`;
  if (waiting(v)) return '<span class="thinking">Opponent is thinking…</span>';
  if (v.dragging) return `<span>${step?.need === 'target' ? 'Release on a target' : 'Release on the board to play it'}</span>`;
  if (!v.sel || !step) return '';
  if (step.need === 'target') return `<span>Choose a target</span>${cancel}`;
  return '';
}

function choiceModal(v: View, step: Step): string {
  if (step.need !== 'choice' || !v.sel || v.sel.src === 'attack') return '';
  const pl = (v.next ?? v.game!).players[ME];
  if (v.sel.src === 'power') return `<div class="modal" role="dialog" aria-modal="true" aria-label="${cardName(pl.heroPowerId)}"><h2>${cardName(pl.heroPowerId)}</h2><div class="offer cards">
    ${step.choices.map((c) => `<button class="pick" data-act="choice" data-arg="${c}" aria-label="${cardLabel(TOTEM_CHOICES[c])}">${cardFace(TOTEM_CHOICES[c])}</button>`).join('')}</div>
    ${button('cancel', 'Cancel', 'small')}</div>`;
  const iid = v.sel.iid;
  const id = pl.hand.find((h) => h.iid === iid)!.cardId;
  const tracking = id === 'VAN_DS1_184';
  const texts = choiceTexts(id);
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="${cardName(id)}"><h2>${cardName(id)}</h2><div class="offer ${tracking ? 'cards' : ''}">
    ${step.choices.map((c) => (tracking
      ? `<button class="pick" data-act="choice" data-arg="${c}" aria-label="${cardLabel(pl.deck[c].cardId)}">${cardFace(pl.deck[c].cardId)}</button>`
      : `<button class="choice" data-act="choice" data-arg="${c}">${texts[c]}</button>`)).join('')}</div>
    ${tracking ? '' : button('cancel', 'Cancel', 'small')}</div>`;
}

function handRow(v: View, legal: Action[], step: Step | null): string {
  const placed = placedMinion(v, step)?.iid;
  const g = v.game!;
  const hand = g.players[ME].hand;
  const mid = (hand.length - 1) / 2;
  return `<div class="hand" style="--n:${hand.length}">${hand.map((h, i) => {
    const playable = !waiting(v) && legal.some((a) => a.type === 'PLAY' && a.iid === h.iid);
    const selected = v.sel?.src === 'card' && v.sel.iid === h.iid;
    return `<button class="hand-card ${playable ? 'playable' : ''} ${selected ? 'selected' : ''} ${selected && v.dragging ? 'dragged' : ''} ${h.iid === placed ? 'on-board' : ''} ${v.waiting.includes(h.iid) ? 'queued' : ''}" data-key="c:${h.iid}" data-act="card" data-arg="${h.iid}" data-card="${h.cardId}" style="--t:${mid ? ((i - mid) / mid).toFixed(3) : 0}"
      aria-label="${cardLabel(h.cardId, effectiveCost(g, ME, h))}${playable ? '' : '. Not playable now'}">${cardFace(h.cardId, effectiveCost(g, ME, h), h)}</button>`;
  }).join('')}</div>`;
}

// Touch screens have no hover, so the tapped card is shown large, or as plain text while the board must stay visible.
function reader(v: View, step: Step | null): string {
  const iid = v.sel?.src === 'card' ? v.sel.iid : v.peek;
  const h = v.game!.players[ME].hand.find((c) => c.iid === iid);
  if (!h || v.dragging) return '';
  const def = cardDef(h.cardId);
  const cost = effectiveCost(v.game!, ME, h);
  const stats = def.type === 'MINION' || def.type === 'WEAPON' ? ` · ${def.attack ?? 0}/${(def.type === 'WEAPON' ? def.durability : def.health) ?? 0}` : '';
  return `<div class="reader ${step?.need === 'target' ? 'picking' : ''}" aria-hidden="true">${cardFace(h.cardId, cost, h)}
    <div class="rules"><strong>${cardName(h.cardId)}</strong><em>${cost} mana${stats}</em><span>${cardTextHtml(h.cardId)}</span></div></div>`;
}

// Lies over the table, so the cards come out of the deck. The Coin joins once the player has chosen, which sets `busy`.
function openingHand(v: View): string {
  const g = v.game!;
  const first = g.active === ME;
  return `<div class="opening" data-key="opening"><h1>${v.busy ? `You go ${first ? 'first' : 'second'}` : 'Your opening hand'}</h1>
    <p ${v.busy ? 'class="done"' : ''}>${first ? 'You go first.' : 'You go second, so you also get The Coin.'} Select any cards you want to replace.</p>
    <div class="offer cards mulligan">${g.players[ME].hand.map((h, i) => (h.cardId === COIN
      ? v.busy ? `<div class="pick" data-key="o:${h.iid}">${cardFace(h.cardId)}</div>` : ''
      : `<button class="pick ${v.mulligan.includes(i) ? 'rejected' : ''}" data-key="o:${h.iid}" data-act="toggle" data-arg="${i}" aria-pressed="${v.mulligan.includes(i)}" aria-label="Replace ${cardLabel(h.cardId)}">${cardFace(h.cardId)}</button>`)).join('')}</div>
    <button class="btn primary ${v.busy ? 'done' : ''}" data-act="mulligan" data-arg="">${v.mulligan.length ? `Replace ${v.mulligan.length}` : 'Keep all'}</button></div>`;
}

export function hiddenFace(): string {
  return '<span class="face"><span class="plain"><strong>Secret</strong><span>Hidden until it triggers.</span></span></span>';
}

function revealHtml({ cardId, label }: NonNullable<View['reveal']>): string {
  return `<div class="reveal"><em>${label}</em>${cardId ? cardFace(cardId) : hiddenFace()}</div>`;
}

function logPanel(v: View): string {
  return `<aside class="log-panel" aria-label="Match log"><header><h2>Match log</h2>${button('log', 'Close', 'small')}</header>
    <ol class="log">${v.log.slice(-60).reverse().map((l) => `<li class="${l.who === ME ? 'mine' : 'foe'} ${/ turn$/.test(l.text) ? 'turn' : ''}" ${l.cardId ? `data-card="${l.cardId}"` : ''}>${l.text}</li>`).join('')}</ol></aside>`;
}

function matchScreen(v: View): string {
  const g = v.game!;
  const ahead = v.next ?? g;
  const legal = legalActions(ahead, ME);
  const next = v.sel ? nextStep(ahead, ME, legal, v.sel) : null;
  const later = v.dragging && next && (next.need === 'choice' || next.need === 'slot' || (next.need === 'target' && !dragAims(ahead, ME, v.sel!, next)));
  const step = later ? null : next;
  const over = g.phase === 'ENDED';
  const myTurn = g.active === ME && !over && g.phase === 'PLAY';
  const idle = myTurn && !v.busy && legal.length === 1;
  const canEnd = myTurn && !waiting(v) && ahead.active === ME && ahead.phase === 'PLAY';
  const opening = g.phase === 'MULLIGAN';
  return `<main class="match ${step?.need === 'target' ? 'targeting' : ''} ${v.logOpen ? 'log-open' : ''} ${over ? resultKind(g.winner) : ''}">${v.logOpen ? logPanel(v) : ''}<section class="table" ${over || opening || step?.need === 'choice' ? 'inert' : ''}>${opening ? '' : '<h1 class="sr-only">Match</h1>'}
    ${heroRow(v, FOE, legal, step)}
    <div class="middle-row"><button class="btn log-toggle" data-act="log" data-arg="" aria-expanded="${v.logOpen}">Log</button>
    <div class="field">${boardRow(v, FOE, legal, step)}<div class="middle"><div class="prompt">${promptBar(v, step)}</div></div>${boardRow(v, ME, legal, step)}</div>
    <button class="end-turn" data-act="end" data-arg="" ${canEnd ? '' : 'disabled'}><span class="lid ${idle ? 'idle' : canEnd ? '' : 'off'}">${myTurn ? 'End turn' : 'Enemy turn'}</span></button></div>
    ${heroRow(v, ME, legal, step)}${opening ? '<div class="hand"></div>' : handRow(v, legal, step)}${reader(v, step)}
    ${v.reveal ? revealHtml(v.reveal) : ''}${tip(v)}</section>
    ${step ? choiceModal(v, step) : ''}
    ${over ? resultModal(v) : ''}${opening ? openingHand(v) : ''}</main>`;
}

const HOME = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11 12 3l9 8M5 9.5V21h5v-6h4v6h5V9.5"/></svg>';
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="5" stroke-width="3.4"/><circle cx="12" cy="12" r="8.4" stroke-width="3.4" stroke-dasharray="3.5 3.097"/></svg>';

function screen(v: View): string {
  if (v.game) return matchScreen(v);
  if (v.home) return menuScreen(v.run);
  if (!v.run) return poolScreen(tip(v), v.settings.pool);
  if (v.run.phase === 'CLASS') return classScreen(v.run, tip(v));
  if (v.run.phase === 'DRAFT') return draftScreen(v.run, tip(v));
  return runScreen(v.run, tip(v));
}

export function currentTip(v: View): Tip | null {
  const here = v.game ? (v.game.phase === 'PLAY' && v.game.active === ME && !v.busy && !v.sel ? 'match' : null)
    : v.home ? null : v.run?.phase === 'CLASS' ? 'class' : v.run?.phase === 'DRAFT' ? 'draft' : v.run?.phase === 'PLAY' ? 'record' : null;
  return here && !v.settings.seen.includes(here) ? here : null;
}

function tip(v: View): string {
  const t = currentTip(v);
  return t ? tipHtml(t) : '';
}

export function render(v: View): string {
  return `<div class="page" ${v.menu ? 'inert' : ''}>${screen(v)}</div>${v.menu === 'help' ? helpHtml(v.settings) : v.menu === 'concede' || v.menu === 'abandon' || v.menu === 'redraft' ? askHtml(v.menu) : v.menu ? menuHtml(v.settings, v.game !== null && v.game.phase !== 'ENDED', !v.game && !v.home && v.run !== null && v.run.phase !== 'CLASS') : ''}
    ${!v.game && !v.home ? `<button class="btn home-button" data-act="home" data-arg="" aria-label="Main menu" ${v.menu ? 'inert' : ''}>${HOME}</button>` : ''}
    ${v.home && !v.game && !v.menu ? '' : `<button class="btn menu-button" data-act="menu" data-arg="settings" aria-label="Settings" aria-expanded="${v.menu !== ''}">${GEAR}</button>`}`;
}
