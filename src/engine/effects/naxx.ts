import { cardDef, poolCards } from '../data';
import { processDeaths } from '../events';
import { hasMechanic } from '../keywords';
import { pick } from '../rng';
import { allMinions, refreshAll } from '../state';
import { dmg, foe, friendlyMinions, reg, tm } from './cards';
import * as P from './primitives';

// Curse of Naxxramas, July 2014.

const hasDeathrattle = (id: string) => hasMechanic(cardDef(id), 'DEATHRATTLE');
const damageAllMinions = (c: Parameters<typeof dmg>[0], n: number) => { P.together(c.state, () => { for (const m of allMinions(c.state)) P.damageMinion(c.state, m, n, { player: c.player }); }); };

// ---------------- Neutral ----------------
// A hero killed by the same attack is not saved by the healing.
reg('FP1_001', { deathrattle: (c) => { if (c.state.players[foe(c)].hp > 0) P.healHero(c.state, foe(c), 5); } });
reg('FP1_028', { triggers: { minionSummoned: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid && hasDeathrattle(ev.cardId as string)) { P.buff(c.source!, 1, 1); refreshAll(c.state); } } } });
reg('FP1_002', { deathrattle: (c) => { P.summon(c.state, c.player, 'FP1_002t'); P.summon(c.state, c.player, 'FP1_002t'); } });
reg('FP1_003', { battlecry: (c) => { c.source!.echo = true; } });
reg('FP1_004', { deathrattle: (c) => {
  const pl = c.state.players[c.player];
  if (pl.secrets.length >= 5) return;
  const ids = pl.deck.filter((h) => hasMechanic(cardDef(h.cardId), 'SECRET') && !pl.secrets.includes(h.cardId));
  if (!ids.length) return;
  const card = pick(c.state, ids);
  pl.deck.splice(pl.deck.indexOf(card), 1);
  pl.secrets.push(card.cardId);
  if (pl.ruledOut) pl.ruledOut[pl.secrets.length - 1] = [];
} });
reg('FP1_007', { deathrattle: (c) => P.summon(c.state, c.player, 'FP1_007t') });
reg('FP1_017', {});
reg('FP1_024', { deathrattle: (c) => damageAllMinions(c, 1) });
reg('FP1_005', { triggers: { turnStart: (c, ev) => { if (ev.player === c.player) { P.buff(c.source!, 1, 1); refreshAll(c.state); } } } });
reg('FP1_009', { deathrattle: (c) => {
  const pl = c.state.players[foe(c)];
  const ms = pl.deck.filter((h) => cardDef(h.cardId).type === 'MINION');
  if (!ms.length || pl.board.length >= 7) return;
  const card = pick(c.state, ms);
  pl.deck.splice(pl.deck.indexOf(card), 1);
  P.summon(c.state, foe(c), card.cardId);
} });
reg('FP1_027', { triggers: { turnStart: (c, ev) => { if (ev.player === c.player && c.source!.damage > 0) P.healMinion(c.state, c.source!, c.source!.damage); } } });
reg('FP1_029', { deathrattle: (c) => P.drawCards(c.state, foe(c), 1) });
reg('FP1_016', { battlecry: (c) => { for (const m of friendlyMinions(c)) if (m !== c.source) P.silence(c.state, m); } });
reg('FP1_031', {});
reg('FP1_008', {});
reg('FP1_012', { deathrattle: (c) => P.summon(c.state, c.player, 'FP1_012t') });
reg('FP1_014', { deathrattle: (c) => { if (c.state.fallen?.includes('FP1_015')) P.summon(c.state, c.player, 'FP1_014t'); } });
reg('FP1_015', { deathrattle: (c) => { if (c.state.fallen?.includes('FP1_014')) P.summon(c.state, c.player, 'FP1_014t'); } });
reg('FP1_030', { battlecry: (c) => { const pl = c.state.players[foe(c)]; pl.spellsCostMore = (pl.spellsCostMore ?? 0) + 5; } });
reg('FP1_010', { triggers: { damage: (c, ev) => { if (ev.sourceIid === c.source!.iid && ev.kind === 'minion') { const m = P.targetMinion(c.state, { kind: 'minion', iid: ev.iid as number }); if (m) P.destroy(m); } } } });
// Deaths so far this turn are settled first, so a minion killed by another end-of-turn effect still returns.
reg('FP1_013', { triggers: { turnEnd: (c) => {
  processDeaths(c.state);
  if (!c.state.players[c.player].board.includes(c.source!)) return;
  for (const id of c.state.players[c.player].diedThisTurn ?? []) P.summon(c.state, c.player, id);
} } });

// ---------------- Class ----------------
// A Webspinner in a Classic match (only tests make one) still spins Naxxramas-era Beasts.
reg('FP1_011', { deathrattle: (c) => {
  const beasts = poolCards(c.state.pool && c.state.pool !== 'CLASSIC' ? c.state.pool : 'GVG').filter((d) => d.type === 'MINION' && d.race === 'BEAST');
  P.addCardToHand(c.state, c.player, pick(c.state, beasts).id);
} });
reg('FP1_019', { spell: (c) => {
  const counts = [c.state.players[0].board.length, c.state.players[1].board.length];
  for (const m of allMinions(c.state)) P.destroy(m);
  processDeaths(c.state);
  for (const p of [0, 1] as const) for (let i = 0; i < counts[p]; i++) P.summon(c.state, p, 'FP1_019t');
} });
reg('FP1_020', {});
reg('FP1_018', {});
reg('FP1_021', { deathrattle: (c) => damageAllMinions(c, 1) });
reg('FP1_022', { deathrattle: (c) => {
  const pl = c.state.players[c.player];
  const demons = pl.hand.filter((h) => cardDef(h.cardId).type === 'MINION' && cardDef(h.cardId).race === 'DEMON');
  if (!demons.length || pl.board.length >= 7) return;
  const card = pick(c.state, demons);
  pl.hand.splice(pl.hand.indexOf(card), 1);
  P.summon(c.state, c.player, card.cardId);
} });
reg('FP1_023', { deathrattle: (c) => { const m = P.randomFriendlyMinion(c.state, c.player, (x) => !x.pendingDestroy); if (m) { P.buff(m, 0, 3); refreshAll(c.state); } } });
reg('FP1_025', { spell: (c) => {
  const m = tm(c);
  if (!m) return;
  const { owner, cardId } = m;
  P.destroy(m);
  processDeaths(c.state);
  P.summon(c.state, owner, cardId);
} });
reg('FP1_026', { deathrattle: (c) => { const m = P.randomFriendlyMinion(c.state, c.player, (x) => !x.pendingDestroy); if (m) P.returnToHand(c.state, m); } });

// ---------------- Tokens ----------------
reg('FP1_002t', {});
reg('FP1_007t', {});
reg('FP1_012t', {});
reg('FP1_014t', {});
reg('FP1_019t', {});
