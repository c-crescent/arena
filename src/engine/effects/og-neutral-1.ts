// Whispers of the Old Gods: neutral cards, OG_042 to OG_200. Cards that needed a rule of their own are in `og-rules.ts`.
import { cardDef } from '../data';
import { putIntoPlay } from '../hand';
import { pick } from '../rng';
import { allMinions, health, refreshAll } from '../state';
import type { GameEvent, Minion } from '../types';
import { atOnce, dmg, foe, friendlyMinions, reg, tm, type Ctx } from './cards';
import * as P from './primitives';

const mine = (c: Ctx, ev: GameEvent) => ev.player === c.player;
// What a minion shows becomes the other's own stats, auras and passing bonuses included. Auras then apply on top, so they count twice.
const setStats = (c: Ctx, m: Minion, attack: number, hp: number) => { P.setHealth(c.state, m, hp); P.setAttack(c.state, m, attack); };
const hitMinions = (c: Ctx, n: number, filter: (m: Minion) => boolean = () => true) => {
  for (const m of allMinions(c.state).filter(filter)) dmg(c, { kind: 'minion', iid: m.iid }, n);
};

// Keywords and stats alone.
reg('OG_082', {});
reg('OG_141', {});
reg('OG_142', {});
reg('OG_145', {});
reg('OG_150', {});
reg('OG_152', {});
reg('OG_153', {});

reg('OG_042', { triggers: { turnEnd: (c, ev) => {
  const minions = c.state.players[c.player].deck.filter((h) => cardDef(h.cardId).type === 'MINION');
  if (mine(c, ev) && minions.length) putIntoPlay(c.state, c.player, pick(c.state, minions));
} } });
reg('OG_102', { battlecry: (c) => {
  const m = tm(c);
  if (!m) return;
  const own = [c.source!.attack, health(c.source!)] as const;
  setStats(c, c.source!, m.attack, health(m));
  setStats(c, m, ...own);
} });
reg('OG_122', { battlecry: (c) => { for (let i = 0; i < 2; i++) P.addCardToHand(c.state, c.player, 'EX1_014t'); } });
reg('OG_138', { handTriggers: { turnStart: (c, ev, card) => { if (mine(c, ev)) card.costMod -= 1; } } });
// A hero killed by the same attack is not saved by the healing.
reg('OG_147', { deathrattle: (c) => { if (c.state.players[foe(c)].hp > 0) P.healHero(c.state, foe(c), 8, { player: c.player }); } });
reg('OG_151', { deathrattle: atOnce((c) => hitMinions(c, 1)) });
reg('OG_156', { battlecry: (c) => { P.summon(c.state, c.player, 'OG_156a', friendlyMinions(c).indexOf(c.source!) + 1 || undefined); } });
reg('OG_158', { deathrattle: (c) => {
  const m = P.randomFriendlyMinion(c.state, c.player, (x) => !x.pendingDestroy);
  if (m) { P.buff(m, 1, 1); refreshAll(c.state); }
} });
reg('OG_161', { battlecry: atOnce((c) => hitMinions(c, 2, (m) => cardDef(m.cardId).race !== 'MURLOC')) });
reg('OG_174', { battlecry: (c) => { const m = tm(c); if (m) setStats(c, c.source!, m.attack, health(m)); } });
reg('OG_200', { triggers: { turnStart: (c, ev) => { if (mine(c, ev)) P.setAttack(c.state, c.source!, 7); } } });
