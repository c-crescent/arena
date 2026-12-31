import { cardDef } from '../engine/data';
import { effectiveCost, HERO_ATTACKER, partOfHit } from '../engine/game';
import { powerCost, powerUsesAllowed } from '../engine/power';
import { createMinion, findMinion, sameTarget } from '../engine/state';
import { specForChoice } from '../engine/targets';
import type { CardInstance, Action, GameEvent, GameState, PlayerId, Target } from '../engine/types';
import { targetKey } from './interaction';
import { LIFE_TAP, dealsDamage, destroys, splits } from './looks';

// What made something happen. A null cardId is the minion at `from`, which the engine names only by its number.
export interface Cause { who: PlayerId; cardId: string | null; from: string; }
export interface Hit { key: string; amount: number; type: 'damage' | 'heal' | 'armor' | 'shield'; quiet?: true; }

// One visible moment of an action. A null cardId is a card the human may not see. `lit` are the minions and weapons whose
// triggers brought it about.
export type Beat = { lit?: string[] } & (
  | { kind: 'card'; who: PlayerId; iid: number; cardId: string | null; target?: string }
  | { kind: 'power'; who: PlayerId; target?: string }
  | { kind: 'aim'; who: PlayerId; from: string; to: string; battlecry?: true; strikes?: boolean }
  | { kind: 'attack'; who: PlayerId; from: string; to: string; damage: number }
  | { kind: 'joust'; who: PlayerId; mine: string | null; theirs: string | null; won: boolean }
  | { kind: 'secretSet'; who: PlayerId; cardId: string | null }
  | { kind: 'secret'; who: PlayerId; cardId: string; drawn?: true } // or a card that casts itself as it is drawn
  | { kind: 'lost'; who: PlayerId; cardId: string; how: 'burned' | 'discarded' | 'exploded' }
  | { kind: 'hits'; hits: Hit[]; cause?: Cause; more?: boolean }
  | { kind: 'deaths'; iids: number[]; cause?: Cause }
  | { kind: 'health'; who: PlayerId; hp: number; from: string } // a hero's Health set outright, by the minion at `from`
  | { kind: 'changes' }
  | { kind: 'hero'; who: PlayerId; cardId: string }
  | { kind: 'leave' | 'steal' | 'transform'; iid: number }
  | { kind: 'summon'; who: PlayerId; iid: number; cardId: string; cry?: 'yes' | 'if raised' }
  | { kind: 'weapon'; who: PlayerId; cardId: string }
  | { kind: 'draw'; who: PlayerId; cardId: string | null; iid: number }
  | { kind: 'recast'; iid: number; into: string } // a card that changes in your hand
  | { kind: 'triggers' } // some that show nothing until the end, such as a buff
  | { kind: 'turn'; who: PlayerId });

// How heavily a minion lands, from 0 for a cost of 1 or less to 1 for a cost of 9 or more.
export function heft(cardId: string): number {
  return Math.min(1, Math.max(0, ((cardDef(cardId).cost ?? 0) - 1) / 8));
}

const JARAXXUS = 'VAN_EX1_323';
export const isSecretCard = (id: string) => (cardDef(id).mechanics ?? []).includes('SECRET');

// The engine reports a battlecry or hero power's effects before the card or power itself, and an attack
// only after secrets have changed or stopped it. People need the cause first.
export function arrange(events: GameEvent[], action: Action): GameEvent[] {
  if (action.type === 'ATTACK') {
    const attacker = action.attacker === HERO_ATTACKER ? 'hero' : action.attacker;
    const redirected = (e: GameEvent) => e.type !== 'attack' || !sameTarget(e.target as Target, action.target);
    return [{ type: 'attackDeclared', player: action.player, attacker, target: action.target }, ...events.map((e) => (redirected(e) ? e : { ...e, declared: true }))];
  }
  const cause = action.type === 'PLAY' ? 'cardPlayed' : action.type === 'POWER' ? 'heroPower' : null;
  const i = events.findIndex((e) => e.type === cause);
  if (i < 0) return events;
  return [{ ...events[i], target: 'target' in action ? action.target : undefined }, ...events.slice(0, i), ...events.slice(i + 1)];
}

// What Cursed! does from the hand comes without its name: damage of a player to their own hero, by no minion, between the
// start of the turn and its draw. Fatigue is told apart by the event that follows it.
export const CURSED = 'LOE_007t';
export function curseDamage(events: GameEvent[]): Set<GameEvent> {
  const found = new Set<GameEvent>();
  let turn: unknown = null;
  events.forEach((e, i) => {
    if (e.type === 'turnStart') turn = e.player;
    else if (e.type === 'draw') turn = null;
    else if (e.type === 'damage' && turn !== null && e.kind === 'hero' && e.player === turn && e.sourcePlayer === turn && e.sourceIid === undefined
      && events[i + 1]?.type !== 'fatigue') found.add(e);
  });
  return found;
}

const JOINS = new Set(['damage', 'heal', 'armor', 'shield', 'minionDies']);

export function toBeats(events: GameEvent[], action: Action, human: PlayerId): Beat[] {
  const beats: Beat[] = [];
  let cried = -1;
  let battlecry: { iid: number; to: string } | null = null;
  // The card, hero power or secret being carried out, and the two sides of an attack.
  let acting: Cause | null = null;
  let fighting: string[] = [];
  let tapped = false;
  const lit: string[] = [];
  const hit = (h: Hit, e: GameEvent) => {
    const source = e.sourceIid === undefined ? null : `m:${String(e.sourceIid)}`;
    let cause: Cause | undefined;
    if (fighting.includes(h.key) && (source === null ? acting?.who !== e.sourcePlayer : fighting.includes(source))) cause = undefined;
    else if (source) cause = acting?.from === source ? acting : { who: e.sourcePlayer as PlayerId, cardId: null, from: source };
    else if (acting && (h.type === 'heal' || dealsDamage(acting.cardId!)) && (h.type === 'shield' || acting.who === e.sourcePlayer)) cause = acting;
    // Its damage comes before the card, so any after it is fatigue.
    if (acting?.cardId === LIFE_TAP && !source && h.key === `h:${acting.who}` && !tapped) h.quiet = tapped = true;
    const last = beats.at(-1);
    const same = last?.kind === 'hits' && last.cause?.from === cause?.from && last.cause?.cardId === cause?.cardId;
    const apart = cause?.cardId ? splits(cause.cardId) : false;
    if (same && !apart && !last.hits.some((x) => x.key === h.key)) { last.hits.push(h); return; }
    if (same && apart) last.more = true;
    beats.push({ kind: 'hits', hits: [h], ...(cause && { cause }) });
  };
  const curses = curseDamage(events);
  for (const e of arrange(events, action)) {
    const who = e.player as PlayerId;
    const cardId = e.cardId as string;
    const iid = e.iid as number;
    const target = e.target ? targetKey(e.target as Target) : undefined;
    const hidden = (id: string) => (who === human ? id : null);
    if (e.type === 'turnStart' && e.turn !== undefined && lit.length) beats.push({ kind: 'triggers', lit: lit.splice(0) });
    const n = beats.length;
    switch (e.type) {
      case 'triggered': if (!partOfHit(cardId)) lit.push(iid === undefined ? `w:${who}` : `m:${iid}`); break;
      case 'cardPlayed':
        if (action.type !== 'PLAY') break;
        acting = { who, cardId, from: cardDef(cardId).type === 'MINION' ? `m:${iid}` : `h:${who}` };
        cried = iid;
        // A battlecry is aimed by the minion, so its arrow waits until the minion is on the board.
        if (target && cardDef(cardId).type === 'MINION') battlecry = { iid, to: target };
        beats.push({ kind: 'card', who, iid: action.iid, cardId: isSecretCard(cardId) ? hidden(cardId) : cardId, target: battlecry ? undefined : target });
        break;
      case 'heroPower': acting = { who, cardId, from: `p:${who}` }; beats.push({ kind: 'power', who, target }); break;
      case 'attackDeclared': case 'attack': {
        const line = { who, from: e.attacker === 'hero' ? `h:${who}` : `m:${String(e.attacker)}`, to: target! };
        if (e.type === 'attack') fighting = [line.from, line.to];
        beats.push(e.type === 'attack' ? { kind: 'attack', ...line, damage: 0 } : { kind: 'aim', ...line });
        break;
      }
      case 'joust': beats.push({ kind: 'joust', who, mine: (e.mine as string) ?? null, theirs: (e.theirs as string) ?? null, won: e.won as boolean }); break;
      // Cast from the top of the deck: shown as it goes.
      case 'drawCast': acting = { who, cardId, from: `d:${who}` }; beats.push({ kind: 'secret', who, cardId, drawn: true }); break;
      case 'secretPlayed': beats.push({ kind: 'secretSet', who, cardId: hidden(cardId) }); break;
      case 'secretRevealed': acting = { who, cardId, from: `h:${who}` }; beats.push({ kind: 'secret', who, cardId }); break;
      case 'burn': beats.push({ kind: 'lost', who, cardId, how: 'burned' }); break;
      case 'explode': beats.push({ kind: 'lost', who, cardId, how: 'exploded' }); break;
      case 'shuffled': beats.push({ kind: 'leave', iid }); break;
      case 'discard': beats.push({ kind: 'lost', who, cardId, how: 'discarded' }); break;
      case 'damage': case 'heal': if (curses.has(e)) acting = { who, cardId: CURSED, from: `f:${who}` };
        hit({ key: e.kind === 'hero' ? `h:${who}` : `m:${iid}`, amount: e.amount as number, type: e.type }, e);
        if (acting && /^[df]:/.test(acting.from)) acting = null; // done with one blow
        break;
      case 'armor': {
        const h: Hit = { key: `h:${who}`, amount: e.amount as number, type: 'armor' };
        const last = beats.at(-1);
        if (last?.kind === 'hits' && !last.hits.some((x) => x.key === h.key)) last.hits.push(h);
        else beats.push({ kind: 'hits', hits: [h] });
        break;
      }
      case 'heroHealth': beats.push({ kind: 'health', who, hp: e.hp as number, from: `m:${iid}` }); break;
      case 'shield': hit({ key: `m:${iid}`, amount: 0, type: 'shield' }, e); break;
      case 'minionDies': {
        const last = beats.at(-1);
        if (last?.kind === 'deaths') last.iids.push(iid);
        else beats.push({ kind: 'deaths', iids: [iid], ...(acting && destroys(acting.cardId!) && { cause: acting }) });
        // The damage of a Deathrattle comes without its minion.
        if (dealsDamage(cardId)) { acting = { who, cardId, from: `m:${iid}` }; fighting = []; }
        break;
      }
      // So is a weapon's, after it breaks.
      case 'weaponDestroyed': if (dealsDamage(cardId)) { acting = { who, cardId, from: `w:${who}` }; fighting = []; } break;
      case 'return': beats.push({ kind: 'leave', iid }); break;
      case 'steal': case 'transform': beats.push({ kind: e.type, iid }); break;
      case 'minionSummoned':
        // Lord Jaraxxus never stands on the board: he becomes the hero.
        beats.push(cardId === JARAXXUS && action.type === 'PLAY' && acting?.from === `m:${iid}` ? { kind: 'hero', who, cardId } : { kind: 'summon', who, iid, cardId });
        if (battlecry?.iid === iid) beats.push({ kind: 'aim', who, from: `m:${iid}`, to: battlecry.to, battlecry: true });
        break;
      case 'weapon': beats.push({ kind: 'weapon', who, cardId }); break;
      case 'heroReplaced': beats.push({ kind: 'hero', who, cardId }); break;
      case 'draw': beats.push({ kind: 'draw', who, cardId: hidden(cardId), iid }); break;
      // The opponent's stays face down, so there is nothing to see.
      case 'handTransform': if (who === human) beats.push({ kind: 'recast', iid, into: e.into as string }); break;
      case 'turnStart': if (e.turn !== undefined) beats.push({ kind: 'turn', who }); break;
    }
    // They light up with the first thing that shows, which may have joined the beat before.
    const shows = beats[n] ?? (JOINS.has(e.type) ? beats.at(-1) : undefined);
    if (shows && lit.length) (shows.lit ??= []).push(...lit.splice(0));
  }
  for (const b of beats) if (b.kind === 'aim' && b.battlecry) b.strikes = beats.some((x) => (x.kind === 'health' && x.from === b.from) || (x.kind === 'hits' && x.cause?.from === b.from && x.hits.some((h) => h.type === 'damage' || h.type === 'shield')));
  if (action.type === 'PLAY') {
    const from = beats.findIndex((b) => b.kind === 'summon' && b.iid === cried);
    const crier = beats[from];
    if (crier?.kind === 'summon') crier.cry = cryOf(crier.cardId, beats.slice(from + 1), `m:${crier.iid}`, action);
  }
  // A spell that destroys strikes first, then draws or heals.
  const kill = beats.findIndex((b) => b.kind === 'deaths' && b.cause);
  if (kill > 1 && beats[0].kind === 'card' && beats.slice(1, kill).every((b) => b.kind === 'draw' || (b.kind === 'hits' && b.hits.every((h) => h.type === 'heal')))) beats.splice(1, 0, ...beats.splice(kill, 1));
  // A spell that changes minions and draws cards does so in that order.
  if (beats[0]?.kind === 'card' && beats.length > 1 && beats.slice(1).every((b) => b.kind === 'draw')) beats.splice(1, 0, { kind: 'changes' });
  const played = strikeLast(beats);
  return lit.length ? [...played, { kind: 'triggers', lit }] : played;
}

// Whether a minion played from the hand has a Battlecry that does something. One that needed a target found none, and one with
// a condition may not have met it. Where only the minion itself would gain, the beats cannot tell.
function cryOf(cardId: string, rest: Beat[], key: string, action: Extract<Action, { type: 'PLAY' }>): 'yes' | 'if raised' | undefined {
  const { mechanics, text } = cardDef(cardId);
  if (!mechanics?.includes('BATTLECRY')) return undefined;
  if (action.target) return 'yes';
  if (specForChoice(cardId, action.choice)) return undefined;
  if (!/Battlecry:?<\/b>:? If\b/.test(text ?? '')) return 'yes';
  return rest.some((b) => (b.kind === 'hits' ? b.cause?.from === key : ['summon', 'steal', 'transform'].includes(b.kind))) ? 'yes' : 'if raised';
}

// What became of a minion without the engine saying so: buffs, silence, freezing and shields.
export interface Change { key: string; silenced: boolean; raised: boolean; shielded: boolean; bared: boolean; frozen: boolean; thawed: boolean; atk: boolean; hp: boolean; }
export function changes(shown: GameState, after: GameState): Change[] {
  return shown.players.flatMap((pl) => pl.board).flatMap((a) => {
    const b = findMinion(after, a.iid);
    if (!b || b.cardId !== a.cardId) return [];
    const c = {
      key: `m:${a.iid}`, silenced: b.silenced && !a.silenced, raised: b.attack > a.attack || b.maxHealth > a.maxHealth || (b.taunt && !a.taunt),
      shielded: b.divineShield && !a.divineShield, bared: a.divineShield && !b.divineShield, frozen: b.frozen && !a.frozen, thawed: a.frozen && !b.frozen,
      atk: a.attack !== b.attack, hp: a.maxHealth - a.damage !== b.maxHealth - b.damage,
    };
    return Object.values(c).includes(true) ? [c] : [];
  });
}

// Cards drawn or health gained by attacking come before the blow, so the attacker moves only once it can land.
function strikeLast(beats: Beat[]): Beat[] {
  const i = beats.findIndex((b) => b.kind === 'attack');
  const attack = beats[i];
  if (attack?.kind !== 'attack') return beats;
  const struck = (b: Beat) => (b.kind === 'hits' ? b.hits.find((h) => h.key === attack.to && (h.type === 'damage' || h.type === 'shield')) : undefined);
  const j = beats.findIndex((b, n) => n > i && struck(b));
  if (j < 0) return beats;
  return [...beats.slice(0, i), ...beats.slice(i + 1, j), { ...attack, damage: struck(beats[j])!.amount }, ...beats.slice(j)];
}

// What a Discover gave. `card` is missing if the hand had no room, or for a Hero Power.
export function chosenCard(before: GameState, after: GameState, action: Extract<Action, { type: 'DISCOVER' }>): { id: string; card?: CardInstance } {
  const id = before.discovery!.options[action.index];
  const held = before.players[action.player].hand;
  return { id, card: after.players[action.player].hand.find((h) => h.cardId === id && !held.some((x) => x.iid === h.iid)) };
}

// Cards of The League of Explorers that put another, known to both players, into a deck or hand. The engine does not report it.
const PUTS: Record<string, { pile: 'deck' | 'hand'; cardId: string }> = {
  LOE_002: { pile: 'deck', cardId: 'LOE_002t' }, LOE_007: { pile: 'hand', cardId: 'LOE_007t' }, LOE_019t: { pile: 'deck', cardId: 'LOE_019t2' },
  LOE_079: { pile: 'deck', cardId: 'LOE_019t' }, LOE_110: { pile: 'deck', cardId: 'LOE_110t' }, LOE_111: { pile: 'deck', cardId: 'LOE_111' },
};
export const REPLACES_ALL = 'LOE_019t2'; // Golden Monkey
export function putInPiles(played: string | null | undefined, was: GameState, now: GameState): { who: PlayerId; pile: 'deck' | 'hand'; cards: CardInstance[] }[] {
  const put = played ? PUTS[played] : undefined;
  if (!put) return [];
  return ([0, 1] as PlayerId[]).flatMap((who) => {
    const known = new Set([...was.players[who].deck, ...was.players[who].hand].map((c) => c.iid));
    const cards = now.players[who][put.pile].filter((c) => c.cardId === put.cardId && !known.has(c.iid));
    return cards.length ? [{ who, pile: put.pile, cards }] : [];
  });
}

function removeMinion(shown: GameState, iid: number): void {
  for (const pl of shown.players) pl.board = pl.board.filter((m) => m.iid !== iid);
}

// Puts a minion where it stands in the final board, next to the neighbours already shown.
function placeMinion(shown: GameState, after: GameState, iid: number): boolean {
  const final = findMinion(after, iid);
  if (!final) return false;
  removeMinion(shown, iid);
  const row = after.players[final.owner].board;
  const board = shown.players[final.owner].board;
  const left = row.slice(0, row.indexOf(final)).reverse().find((m) => board.some((x) => x.iid === m.iid));
  board.splice(left ? board.findIndex((m) => m.iid === left.iid) + 1 : 0, 0, structuredClone(final));
  return true;
}

// Not always the top card: some effects pull out a certain one, and the deck tracker would show the loss of another.
const takeFrom = (deck: CardInstance[], is: (card: CardInstance) => boolean): CardInstance | undefined => deck.splice(Math.max(0, deck.findIndex(is)), 1)[0];

// Moves the displayed match one beat closer to `after`. Only for show: the caller ends by displaying `after`.
export function applyBeat(shown: GameState, beat: Beat, after: GameState): void {
  switch (beat.kind) {
    case 'card': {
      const pl = shown.players[beat.who];
      const card = pl.hand.find((h) => h.iid === beat.iid);
      if (!card) return;
      pl.mana = Math.max(0, pl.mana - effectiveCost(shown, beat.who, card));
      pl.hand = pl.hand.filter((h) => h !== card);
      return;
    }
    case 'power': {
      const pl = shown.players[beat.who];
      pl.mana = Math.max(0, pl.mana - powerCost(pl));
      pl.powerUses = (pl.powerUses ?? 0) + 1;
      pl.heroPowerUsed = pl.powerUses >= powerUsesAllowed(pl);
      return;
    }
    case 'secretSet': shown.players[beat.who].secrets.push(beat.cardId ?? 'hidden'); return;
    case 'secret': {
      const pl = shown.players[beat.who];
      if (beat.drawn) {
        const left = pl.hand.findIndex((h) => h.cardId === beat.cardId && !after.players[beat.who].hand.some((x) => x.iid === h.iid));
        if (left >= 0) pl.hand.splice(left, 1);
        return;
      }
      const i = pl.secrets.indexOf(beat.cardId);
      if (i >= 0) pl.secrets.splice(i, 1);
      return;
    }
    case 'lost': {
      const pl = shown.players[beat.who];
      if (beat.how === 'burned') { takeFrom(pl.deck, (c) => c.cardId === beat.cardId); return; }
      const i = pl.hand.findIndex((h) => h.cardId === beat.cardId && !after.players[beat.who].hand.some((x) => x.iid === h.iid));
      if (i >= 0) pl.hand.splice(i, 1);
      return;
    }
    case 'hits':
      for (const h of beat.hits) {
        if (h.key.startsWith('h:')) {
          const pl = shown.players[Number(h.key.slice(2))];
          if (h.type === 'armor') pl.armor += h.amount;
          else if (h.type === 'heal') pl.hp += h.amount;
          else {
            const absorbed = Math.min(pl.armor, h.amount);
            pl.armor -= absorbed;
            pl.hp -= h.amount - absorbed;
            pl.heroFrozen ||= after.players[Number(h.key.slice(2))].heroFrozen;
          }
          continue;
        }
        const m = findMinion(shown, Number(h.key.slice(2)));
        if (!m) continue;
        if (h.type === 'shield') m.divineShield = false;
        else m.damage += h.type === 'heal' ? -h.amount : h.amount;
        if (h.type === 'damage') m.frozen ||= findMinion(after, m.iid)?.frozen ?? false;
      }
      return;
    case 'health': {
      const pl = shown.players[beat.who];
      pl.hp = beat.hp;
      pl.maxHp = Math.max(pl.maxHp, beat.hp);
      return;
    }
    case 'deaths': beat.iids.forEach((iid) => removeMinion(shown, iid)); return;
    case 'leave': {
      const m = findMinion(shown, beat.iid);
      removeMinion(shown, beat.iid);
      const hand = m && shown.players[m.owner].hand;
      const card = m && after.players[m.owner].hand.find((h) => h.cardId === m.cardId && !hand!.some((x) => x.iid === h.iid));
      if (card) hand!.push(structuredClone(card));
      return;
    }
    case 'changes':
      for (const pl of shown.players) pl.board = pl.board.map((m) => structuredClone(findMinion(after, m.iid) ?? m));
      return;
    case 'hero': {
      const { heroPowerId } = after.players[beat.who];
      const hp = beat.cardId === JARAXXUS ? 15 : 8;
      Object.assign(shown.players[beat.who], { hp, maxHp: hp, armor: 0, heroPowerId, heroPowerUsed: false, heroFrozen: false });
      return;
    }
    case 'steal': case 'transform': placeMinion(shown, after, beat.iid); return;
    case 'summon': {
      if (placeMinion(shown, after, beat.iid)) {
        const m = findMinion(shown, beat.iid)!;
        m.damage = 0;
        if (beat.cry) { // what it gains shows after its Battlecry
          const has = (word: string) => (cardDef(m.cardId).mechanics ?? []).includes(word);
          Object.assign(m, { attack: m.baseAttack + m.auraAttack, maxHealth: m.baseHealth + m.auraHealth, taunt: has('TAUNT'), divineShield: has('DIVINE_SHIELD'), charge: has('CHARGE') });
        }
        return;
      }
      if (shown.players[beat.who].board.length < 7) createMinion(shown, beat.cardId, beat.who).iid = beat.iid;
      return;
    }
    case 'weapon': {
      const def = cardDef(beat.cardId);
      shown.players[beat.who].weapon = { cardId: beat.cardId, attack: def.attack ?? 0, durability: def.durability ?? 0 };
      return;
    }
    case 'draw': {
      const pl = shown.players[beat.who];
      const drawn = after.players[beat.who].hand.find((h) => h.iid === beat.iid);
      const next = takeFrom(pl.deck, (c) => c.iid === beat.iid);
      // Under its own name, even if it changes a beat later.
      if (drawn ?? next) pl.hand.push({ ...(drawn ?? next)!, ...(beat.cardId && { cardId: beat.cardId }) });
      return;
    }
    case 'recast': {
      const card = shown.players.flatMap((pl) => pl.hand).find((h) => h.iid === beat.iid);
      if (card) Object.assign(card, { cardId: beat.into, costMod: 0 });
      return;
    }
    case 'turn': {
      const { mana, maxMana, overloadLocked, overloadPending } = after.players[beat.who];
      shown.active = beat.who;
      Object.assign(shown.players[beat.who], { mana, maxMana, overloadLocked, overloadPending, heroPowerUsed: false });
      return;
    }
  }
}
