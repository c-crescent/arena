// Whispers of the Old Gods: neutral cards, OG_247 to OG_340. Cards that needed a rule of their own are in `og-rules.ts`.
// Blackwater Pirate's discount is `oldGodsCost` in `paying.ts`.
import { cardDef } from '../data';
import { log } from '../events';
import { putIntoPlay } from '../hand';
import { pick, randInt } from '../rng';
import { health, other, refreshAll } from '../state';
import type { GameEvent } from '../types';
import { enemyMinions, foe, friendlyMinions, reg, type Ctx } from './cards';
import * as P from './primitives';

const mine = (c: Ctx, ev: GameEvent) => ev.player === c.player;
const grow = (c: Ctx, atk: number, hp: number) => { P.buff(c.source!, atk, hp); refreshAll(c.state); };

for (const id of ['OG_247', 'OG_248', 'OG_249a', 'OG_272t', 'OG_318t', 'OG_322', 'OG_326', 'OG_327', 'OG_340']) reg(id, {});

// ---------------- Battlecries ----------------
reg('OG_254', { battlecry: (c) => {
  const theirs = c.state.players[foe(c)];
  const n = theirs.secrets.length;
  theirs.secrets = [];
  delete theirs.ruledOut;
  grow(c, n, n);
} });
reg('OG_295', { battlecry: (c) => P.healHero(c.state, c.player, 2 * enemyMinions(c).length, { player: c.player }) });
reg('OG_320', { battlecry: (c) => grow(c, c.state.players[c.player].hand.length, 0) });
reg('OG_337', { battlecry: (c) => grow(c, 0, enemyMinions(c).length) });

// ---------------- Deathrattles ----------------
reg('OG_249', { deathrattle: (c) => { P.summon(c.state, c.player, 'OG_249a'); } });
reg('OG_272', { deathrattle: (c) => { P.summon(c.state, c.player, 'OG_272t'); } });
reg('OG_323', { deathrattle: (c) => P.drawCards(c.state, c.player, 1) });
// Spawn of N'Zoth saves a minion that another Deathrattle has just brought to 0 Health.
reg('OG_256', { deathrattle: (c) => {
  const dying = friendlyMinions(c).filter((m) => health(m) <= 0);
  for (const m of friendlyMinions(c)) P.buff(m, 1, 1);
  refreshAll(c.state);
  for (const m of dying) if (health(m) > 0) m.pendingDestroy = false;
} });
// Deathwing: from left to right, until the board is full.
reg('OG_317', { deathrattle: (c) => {
  const { hand } = c.state.players[c.player];
  for (const card of [...hand]) if (hand.includes(card) && cardDef(card.cardId).race === 'DRAGON') putIntoPlay(c.state, c.player, card);
} });

// ---------------- Start of turn, and taking damage ----------------
reg('OG_271', { triggers: { turnStart: (c, ev) => { if (mine(c, ev)) grow(c, c.source!.attack, 0); } } });
// Ancient Harbinger goes by the printed cost. Into a full hand, the card is lost.
reg('OG_290', { triggers: { turnStart: (c, ev) => {
  if (!mine(c, ev)) return;
  const { deck, hand } = c.state.players[c.player];
  const tens = deck.filter((h) => { const d = cardDef(h.cardId); return d.type === 'MINION' && d.cost === 10; });
  if (!tens.length) return;
  const card = pick(c.state, tens);
  deck.splice(deck.indexOf(card), 1);
  if (hand.length < 10) hand.push(card);
  else log(c.state, 'burn', { player: c.player, cardId: card.cardId });
} } });
reg('OG_338', { triggers: { turnStart: (c, ev) => { if (!mine(c, ev) && randInt(c.state, 2) === 0) P.drawCards(c.state, other(c.player), 1); } } });
reg('OG_318', { triggers: { damage: (c, ev) => {
  if (ev.kind === 'minion' && ev.iid === c.source!.iid) P.summon(c.state, c.player, 'OG_318t', friendlyMinions(c).indexOf(c.source!) + 1 || undefined);
} } });
