// Whispers of the Old Gods: Paladin, Priest and Rogue. Cards that needed a rule of their own are in `og-rules.ts`.
import { cardDef } from '../data';
import { discover, discoverable } from '../discover';
import { hasMechanic } from '../keywords';
import { pick } from '../rng';
import { allMinions, findMinion, refreshAll } from '../state';
import type { Minion } from '../types';
import { discoverCard, dmg, foe, friendlyMinions, healRandom, reg, tm, type Ctx } from './cards';
import * as P from './primitives';

const RECRUIT = 'VAN_CS2_101t';
const grow = (c: Ctx, m: Minion | undefined, atk: number, hp: number) => { if (m) { P.buff(m, atk, hp); refreshAll(c.state); } };

// ---------------- Paladin ----------------
// Selfless Hero may waste it on a minion that already has one.
reg('OG_221', { deathrattle: (c) => { const m = P.randomFriendlyMinion(c.state, c.player, (x) => !x.pendingDestroy); if (m) m.divineShield = true; } });
reg('OG_222', { battlecry: (c) => { for (const m of friendlyMinions(c)) if (m.divineShield) P.buff(m, 1, 1); refreshAll(c.state); } });
reg('OG_223', { spell: (c) => grow(c, tm(c), 1, 2) });
reg('OG_229', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) healRandom(c, [c.player], 8); } } });
reg('OG_273', { spell: (c) => { for (let i = 0; i < 5; i++) P.summon(c.state, c.player, RECRUIT); } });
// Steward of Darkshire looks at the most Health a minion can have, before its Battlecry. Sword of Justice goes first,
// except for a minion played from the hand.
reg('OG_310', { triggers: { minionSummoned: (c, ev) => {
  if (ev.player !== c.player || ev.iid === c.source!.iid) return;
  const m = findMinion(c.state, ev.iid as number);
  if (m?.maxHealth !== 1) return;
  const sword = c.state.players[c.player].weapon?.cardId === 'VAN_EX1_366';
  if (!sword || c.state.log.some((e) => e.type === 'minionPlayed' && e.iid === ev.iid)) m.divineShield = true;
} } });
reg('OG_311', { spell: (c) => {
  const id = discover(c.state, c.player, discoverable(c.state, c.player, cardDef('OG_311'), (d) => d.type === 'MINION'));
  const { hand } = c.state.players[c.player];
  if (id && hand.length < 10) hand.push({ iid: c.state.nextIid++, cardId: id, costMod: 0, handAttack: 1, handHealth: 1 });
} });

// ---------------- Priest ----------------
reg('OG_094', { spell: (c) => grow(c, tm(c), 2, 6) });
reg('OG_100', { spell: (c) => { for (const m of allMinions(c.state)) if (m.attack <= 2) P.destroy(m); } });
reg('OG_234', { battlecry: (c) => { if (c.target) P.heal(c.state, c.target, 5, { player: c.player }); } });
reg('OG_335', { deathrattle: (c) => { const { deck } = c.state.players[foe(c)]; if (deck.length) P.addCardToHand(c.state, c.player, pick(c.state, deck).cardId); } });

// ---------------- Rogue ----------------
reg('OG_070', { battlecry: (c) => { if (c.combo) grow(c, c.source, 1, 1); } });
reg('OG_072', { spell: (c) => discoverCard(c, 'OG_072', (d) => hasMechanic(d, 'DEATHRATTLE')) });
// Thistle Tea: a card that is burned, or goes off as it is drawn, leaves nothing to copy.
reg('OG_073', { spell: (c) => {
  const pl = c.state.players[c.player];
  const top = pl.deck[0];
  P.drawCards(c.state, c.player, 1);
  if (top && pl.hand.includes(top)) for (let i = 0; i < 2; i++) P.addCardToHand(c.state, c.player, top.cardId);
} });
const TOXINS = ['OG_080b', 'OG_080c', 'OG_080d', 'OG_080e', 'OG_080f'];
const toxin = (c: Ctx) => P.addCardToHand(c.state, c.player, pick(c.state, TOXINS));
reg('OG_080', { battlecry: toxin, deathrattle: toxin });
reg('OG_080b', { spell: (c) => P.drawCards(c.state, c.player, 1) });
reg('OG_080c', { spell: (c) => { const m = tm(c); if (m) P.returnToHand(c.state, m, -2); } });
reg('OG_080d', { spell: (c) => grow(c, tm(c), 3, 0) });
reg('OG_080e', { spell: (c) => { const m = tm(c); if (m && !m.stealth) { m.stealth = true; m.tempStealth = true; } } });
reg('OG_080f', { spell: (c) => { if (c.target) dmg(c, c.target, 2 + c.sd); } });
reg('OG_176', { spell: (c) => { if (c.target) dmg(c, c.target, 5 + c.sd); } });
reg('OG_267', { deathrattle: (c) => { const w = c.state.players[c.player].weapon; if (w) w.attack += 2; } });
reg('OG_330', { deathrattle: (c) => {
  const theirs = c.state.players[foe(c)].heroClass;
  const id = P.randomPoolCard(c.state, (d) => d.cardClass === theirs);
  if (id) P.addCardToHand(c.state, c.player, id);
} });
