import { cardDef } from '../engine/data';
import { effectiveCost, HERO_ATTACKER } from '../engine/game';
import { createMinion, findMinion, sameTarget } from '../engine/state';
import type { Action, GameEvent, GameState, PlayerId, Target } from '../engine/types';
import { targetKey } from './interaction';

export interface Hit { key: string; amount: number; type: 'damage' | 'heal' | 'armor' | 'shield'; }

// One visible moment of an action. A null cardId is a card the human may not see.
export type Beat =
  | { kind: 'card'; who: PlayerId; iid: number; cardId: string | null; target?: string }
  | { kind: 'power'; who: PlayerId; target?: string }
  | { kind: 'aim'; who: PlayerId; from: string; to: string; battlecry?: true }
  | { kind: 'attack'; who: PlayerId; from: string; to: string; damage: number }
  | { kind: 'secretSet'; who: PlayerId; cardId: string | null }
  | { kind: 'secret'; who: PlayerId; cardId: string }
  | { kind: 'lost'; who: PlayerId; cardId: string; how: 'burned' | 'discarded' }
  | { kind: 'hits'; hits: Hit[] }
  | { kind: 'deaths'; iids: number[] }
  | { kind: 'leave' | 'steal' | 'transform'; iid: number }
  | { kind: 'summon'; who: PlayerId; iid: number; cardId: string }
  | { kind: 'weapon'; who: PlayerId; cardId: string }
  | { kind: 'draw'; who: PlayerId; cardId: string | null }
  | { kind: 'turn'; who: PlayerId };

// How heavily a minion lands, from 0 for a cost of 1 or less to 1 for a cost of 9 or more.
export function heft(cardId: string): number {
  return Math.min(1, Math.max(0, ((cardDef(cardId).cost ?? 0) - 1) / 8));
}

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

export function toBeats(events: GameEvent[], action: Action, human: PlayerId): Beat[] {
  const beats: Beat[] = [];
  let battlecry: { iid: number; to: string } | null = null;
  const hit = (h: Hit) => {
    const last = beats.at(-1);
    if (last?.kind === 'hits' && !last.hits.some((x) => x.key === h.key)) last.hits.push(h);
    else beats.push({ kind: 'hits', hits: [h] });
  };
  for (const e of arrange(events, action)) {
    const who = e.player as PlayerId;
    const cardId = e.cardId as string;
    const iid = e.iid as number;
    const target = e.target ? targetKey(e.target as Target) : undefined;
    const hidden = (id: string) => (who === human ? id : null);
    switch (e.type) {
      case 'cardPlayed':
        if (action.type !== 'PLAY') break;
        // A battlecry is aimed by the minion, so its arrow waits until the minion is on the board.
        if (target && cardDef(cardId).type === 'MINION') battlecry = { iid, to: target };
        beats.push({ kind: 'card', who, iid: action.iid, cardId: isSecretCard(cardId) ? hidden(cardId) : cardId, target: battlecry ? undefined : target });
        break;
      case 'heroPower': beats.push({ kind: 'power', who, target }); break;
      case 'attackDeclared': case 'attack': {
        const line = { who, from: e.attacker === 'hero' ? `h:${who}` : `m:${String(e.attacker)}`, to: target! };
        beats.push(e.type === 'attack' ? { kind: 'attack', ...line, damage: 0 } : { kind: 'aim', ...line });
        break;
      }
      case 'secretPlayed': beats.push({ kind: 'secretSet', who, cardId: hidden(cardId) }); break;
      case 'secretRevealed': beats.push({ kind: 'secret', who, cardId }); break;
      case 'burn': beats.push({ kind: 'lost', who, cardId, how: 'burned' }); break;
      case 'discard': beats.push({ kind: 'lost', who, cardId, how: 'discarded' }); break;
      case 'damage': case 'heal': hit({ key: e.kind === 'hero' ? `h:${who}` : `m:${iid}`, amount: e.amount as number, type: e.type }); break;
      case 'armor': hit({ key: `h:${who}`, amount: e.amount as number, type: 'armor' }); break;
      case 'shield': hit({ key: `m:${iid}`, amount: 0, type: 'shield' }); break;
      case 'minionDies': {
        const last = beats.at(-1);
        if (last?.kind === 'deaths') last.iids.push(iid);
        else beats.push({ kind: 'deaths', iids: [iid] });
        break;
      }
      case 'return': beats.push({ kind: 'leave', iid }); break;
      case 'steal': case 'transform': beats.push({ kind: e.type, iid }); break;
      case 'minionSummoned':
        beats.push({ kind: 'summon', who, iid, cardId });
        if (battlecry?.iid === iid) beats.push({ kind: 'aim', who, from: `m:${iid}`, to: battlecry.to, battlecry: true });
        break;
      case 'weapon': beats.push({ kind: 'weapon', who, cardId }); break;
      case 'draw': beats.push({ kind: 'draw', who, cardId: hidden(cardId) }); break;
      case 'turnStart': if (e.turn !== undefined) beats.push({ kind: 'turn', who }); break;
    }
  }
  return strikeLast(beats);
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
      pl.mana = Math.max(0, pl.mana - 2);
      pl.heroPowerUsed = true;
      return;
    }
    case 'secretSet': shown.players[beat.who].secrets.push(beat.cardId ?? 'hidden'); return;
    case 'secret': {
      const pl = shown.players[beat.who];
      const i = pl.secrets.indexOf(beat.cardId);
      if (i >= 0) pl.secrets.splice(i, 1);
      return;
    }
    case 'lost': {
      const pl = shown.players[beat.who];
      if (beat.how === 'burned') { pl.deck.shift(); return; }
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
          }
          continue;
        }
        const m = findMinion(shown, Number(h.key.slice(2)));
        if (!m) continue;
        if (h.type === 'shield') m.divineShield = false;
        else m.damage += h.type === 'heal' ? -h.amount : h.amount;
      }
      return;
    case 'deaths': beat.iids.forEach((iid) => removeMinion(shown, iid)); return;
    case 'leave': {
      const m = findMinion(shown, beat.iid);
      removeMinion(shown, beat.iid);
      const hand = m && shown.players[m.owner].hand;
      const card = m && after.players[m.owner].hand.find((h) => h.cardId === m.cardId && !hand!.some((x) => x.iid === h.iid));
      if (card) hand!.push(structuredClone(card));
      return;
    }
    case 'steal': case 'transform': placeMinion(shown, after, beat.iid); return;
    case 'summon': {
      if (placeMinion(shown, after, beat.iid)) { findMinion(shown, beat.iid)!.damage = 0; return; }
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
      const drawn = after.players[beat.who].hand.find((h) => (beat.cardId === null || h.cardId === beat.cardId) && !pl.hand.some((x) => x.iid === h.iid));
      const next = pl.deck.shift();
      if (drawn ?? next) pl.hand.push({ ...(drawn ?? next)! });
      return;
    }
    case 'turn': {
      const { mana, maxMana, overloadPending } = after.players[beat.who];
      shown.active = beat.who;
      Object.assign(shown.players[beat.who], { mana, maxMana, overloadPending, heroPowerUsed: false });
      return;
    }
  }
}
