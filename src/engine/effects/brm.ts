import { cardDef } from '../data';
import { log } from '../events';
import { pick, randInt } from '../rng';
import { allMinions, health, refreshAll } from '../state';
import { holdsDragon } from '../targets';
import type { GameEvent, Minion } from '../types';
import { dmg, enemyMinions, foe, friendlyMinions, reg, tm, type Ctx, atOnce } from './cards';
import { split } from './gvg';
import { setPower } from '../power';
import * as P from './primitives';

// Blackrock Mountain, April 2015.

const grow = (c: Ctx, atk: number, hp = 0) => { P.buff(c.source!, atk, hp); refreshAll(c.state); };
const spell = (c: Ctx, t: Parameters<typeof dmg>[1], n: number) => dmg(c, t, n + c.sd);
const whenDamaged = (fn: (c: Ctx) => void) => ({ damage: (c: Ctx, ev: GameEvent) => { if (ev.kind === 'minion' && ev.iid === c.source!.iid) fn(c); } });
const besides = (c: Ctx, id: string) => P.summon(c.state, c.player, id, friendlyMinions(c).indexOf(c.source!) + 1 || undefined);
const hitAll = (c: Ctx, n: number, spared: (m: Minion) => boolean = () => false) => {
  P.together(c.state, () => { for (const m of allMinions(c.state)) if (!spared(m)) spell(c, { kind: 'minion', iid: m.iid }, n); });
};

// ---------------- Neutral ----------------
reg('BRM_019', { triggers: whenDamaged((c) => { if (health(c.source!) > 0 && !c.source!.pendingDestroy) besides(c, 'BRM_019'); }) });
reg('BRM_020', { triggers: { spellCast: (c, ev) => {
  const t = ev.target as Ctx['target'];
  if (ev.player === c.player && t?.kind === 'minion' && t.iid === c.source!.iid) grow(c, 1, 1);
} } });
reg('BRM_022', { triggers: whenDamaged((c) => { besides(c, 'BRM_022t'); }) });
reg('BRM_024', { battlecry: (c) => { if (c.state.players[foe(c)].hp <= 15) grow(c, 3, 3); } });
reg('BRM_025', {});
reg('BRM_026', { battlecry: (c) => {
  const id = P.randomPoolCard(c.state, (d) => d.type === 'MINION' && d.cost === 1);
  if (id) P.summon(c.state, foe(c), id);
} });
reg('BRM_027', { deathrattle: (c) => {
  const pl = c.state.players[c.player];
  if (pl.hp <= 0) return; // already dead: the game is over
  Object.assign(pl, { hp: 8, maxHp: 8, armor: 0, heroFrozen: false });
  setPower(pl, 'BRM_027p');
  log(c.state, 'heroReplaced', { player: c.player, cardId: 'BRM_027' });
} });
reg('BRM_027p', { heroPower: (c) => {
  const targets = P.enemyCharacters(c.state, c.player);
  if (targets.length) dmg(c, pick(c.state, targets), 8 + c.sd);
} });
reg('BRM_028', { triggers: { turnEnd: (c, ev) => {
  if (ev.player !== c.player) return;
  for (const card of c.state.players[c.player].hand) if (cardDef(card.cardId).cost + card.costMod > 0) card.costMod -= 1;
} } });
reg('BRM_029', { battlecry: (c) => { const m = tm(c); if (m && holdsDragon(c.state, c.player)) P.destroy(m); } });
reg('BRM_030', { battlecry: (c) => {
  const them = c.state.players[foe(c)];
  // A hero that was replaced has no class spells to give.
  const replaced = them.heroPowerId === 'VAN_EX1_tk33' || them.heroPowerId === 'BRM_027p';
  for (let i = 0; i < 2; i++) {
    const id = replaced ? 'BRM_030t' : P.randomPoolCard(c.state, (d) => d.type === 'SPELL' && d.cardClass === them.heroClass);
    if (id) P.addCardToHand(c.state, c.player, id);
  }
} });
reg('BRM_030t', { spell: (c) => { if (c.target) spell(c, c.target, 4); } });
reg('BRM_031', { triggers: { draw: (c, ev) => { if (ev.player === c.player) P.addCardToHand(c.state, c.player, ev.cardId as string); } } });
reg('BRM_033', { battlecry: (c) => { if (holdsDragon(c.state, c.player)) grow(c, 1, 1); } });
reg('BRM_034', { battlecry: (c) => { if (c.target && holdsDragon(c.state, c.player)) dmg(c, c.target, 3); } });

// ---------------- Druid ----------------
reg('BRM_009', {});
reg('BRM_010', { chooseOne: true, battlecry: (c) => P.transform(c.state, c.source!, c.choice === 1 ? 'BRM_010t2' : 'BRM_010t') });

// ---------------- Hunter ----------------
reg('BRM_013', { spell: (c) => {
  if (c.target) spell(c, c.target, 3);
  if (!c.state.players[c.player].hand.length) P.drawCards(c.state, c.player, 1);
} });
reg('BRM_014', { battlecry: (c) => { if (!c.state.players[c.player].hand.length) grow(c, 3, 3); } });

// ---------------- Mage ----------------
reg('BRM_002', { triggers: { afterSpellCast: (c, ev) => { if (ev.player === c.player) split(c, 2, () => P.enemyCharacters(c.state, c.player)); } } });
reg('BRM_003', { spell: (c) => { if (c.target) spell(c, c.target, 4); } });

// ---------------- Paladin ----------------
reg('BRM_001', { spell: (c) => P.drawCards(c.state, c.player, 2) });
reg('BRM_018', { battlecry: (c) => { const pl = c.state.players[c.player]; pl.dragonDiscount = (pl.dragonDiscount ?? 0) + 2; } });

// ---------------- Priest ----------------
reg('BRM_004', { battlecry: (c) => { if (holdsDragon(c.state, c.player)) grow(c, 0, 2); } });
reg('BRM_017', { spell: (c) => {
  const dead = c.state.players[c.player].graveyard ?? [];
  if (dead.length) P.summon(c.state, c.player, pick(c.state, dead));
} });

// ---------------- Rogue ----------------
reg('BRM_007', { spell: (c) => { const m = tm(c); if (m) for (let i = 0; i < 3; i++) P.shuffleIntoDeck(c.state, c.player, m.cardId); } });
reg('BRM_008', { battlecry: atOnce((c) => { for (const m of enemyMinions(c).filter((x) => x.damage === 0)) dmg(c, { kind: 'minion', iid: m.iid }, 2); }) });

// ---------------- Shaman ----------------
reg('BRM_011', { spell: (c) => {
  if (c.target) spell(c, c.target, 2);
  const pl = c.state.players[c.player];
  pl.mana = Math.min(10, pl.mana + Math.min(pl.overloadLocked, pl.maxMana)); // more can be owed than there are crystals
  pl.overloadLocked = 0;
  pl.overloadPending = 0;
} });
reg('BRM_012', { battlecry: (c) => grow(c, 1 + randInt(c.state, 4)) });

// ---------------- Warlock ----------------
reg('BRM_005', { spell: (c) => hitAll(c, 2, (m) => cardDef(m.cardId).race === 'DEMON') });
reg('BRM_006', { triggers: whenDamaged((c) => { besides(c, 'BRM_006t'); }) });

// ---------------- Warrior ----------------
reg('BRM_015', { spell: (c) => hitAll(c, c.state.players[c.player].hp <= 12 ? 3 : 1) });
reg('BRM_016', { triggers: whenDamaged((c) => { dmg(c, { kind: 'hero', player: foe(c) }, 2); }) });
