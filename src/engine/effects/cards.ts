import { cardDef } from '../data';
import { discover, discoverable } from '../discover';
import { destroyWeapon, log } from '../events';
import { pick, randInt } from '../rng';
import { allMinions, findMinion, health, neighbours, other, refreshAll } from '../state';
import type { CardDef, CardInstance, GameEvent, GameState, Minion, PlayerId, Target } from '../types';
import * as P from './primitives';

export interface Ctx {
  state: GameState;
  player: PlayerId;
  target?: Target;
  choice?: number;
  both?: boolean; // Fandral Staghelm: both effects of a Choose One card
  source?: Minion;
  combo?: boolean;
  // Cast again by Djinni of Zephyrs, on himself: what the spell may be aimed at does not matter.
  repeated?: boolean;
  sd: number;
}

export interface CardScript {
  battlecry?: (c: Ctx) => void;
  spell?: (c: Ctx) => void;
  deathrattle?: (c: Ctx) => void;
  triggers?: Record<string, (c: Ctx, ev: GameEvent) => void>;
  heroPower?: (c: Ctx) => void;
  // While the card is in its owner's hand. The card itself is passed, so a script can tell its own draw apart.
  handTriggers?: Record<string, (c: Ctx, ev: GameEvent, card: CardInstance) => void>;
  onAttack?: (c: Ctx) => void;
  chooseOne?: boolean;
}

const S: Record<string, CardScript> = {};
export const reg = (id: string, s: CardScript) => { S[id] = s; };
export const tm = (c: Ctx) => P.targetMinion(c.state, c.target);
export const foe = (c: Ctx) => other(c.player);
// An area effect: nothing answers until all of it has landed.
export const atOnce = <A extends unknown[]>(fn: (c: Ctx, ...args: A) => void) => (c: Ctx, ...args: A): void => P.together(c.state, () => fn(c, ...args));

// Discover a card and put it into the hand. `asking` is the card that says so.
export function discoverCard(c: Ctx, asking: string, filter: (d: CardDef) => boolean): void {
  const id = discover(c.state, c.player, discoverable(c.state, c.player, cardDef(asking), filter));
  if (id) P.addCardToHand(c.state, c.player, id);
}

export const dmg = (c: Ctx, t: Target, n: number) => P.dealDamage(c.state, t, n, { player: c.player, iid: c.source?.iid });

export function enemyMinions(c: Ctx): Minion[] { return c.state.players[foe(c)].board; }
export function friendlyMinions(c: Ctx): Minion[] { return c.state.players[c.player].board; }

export function buffOther(c: Ctx, atk: number, hp: number): void {
  const m = P.randomFriendlyMinion(c.state, c.player, (x) => x !== c.source);
  if (m) { P.buff(m, atk, hp); refreshAll(c.state); }
}

export function healRandom(c: Ctx, sides: PlayerId[], n: number): void {
  const targets = sides.flatMap((p): Target[] => {
    const pl = c.state.players[p];
    const hurt: Target[] = pl.board.filter((m) => m.damage > 0).map((m) => ({ kind: 'minion', iid: m.iid }));
    return pl.hp < pl.maxHp ? [...hurt, { kind: 'hero', player: p }] : hurt;
  });
  if (targets.length) P.heal(c.state, pick(c.state, targets), n);
}

// ---------------- Neutral ----------------
reg('VAN_CS2_189', { battlecry: (c) => c.target && dmg(c, c.target, 1) });
reg('VAN_CS2_141', { battlecry: (c) => c.target && dmg(c, c.target, 1) });
reg('VAN_EX1_593', { battlecry: (c) => dmg(c, { kind: 'hero', player: foe(c) }, 3) });
reg('VAN_CS2_150', { battlecry: (c) => c.target && dmg(c, c.target, 2) });
reg('VAN_EX1_019', { battlecry: (c) => { const m = tm(c); if (m) { P.buff(m, 1, 1); refreshAll(c.state); } } });
reg('VAN_CS2_188', { battlecry: (c) => { const m = tm(c); if (m) { P.tempBuff(m, 2); refreshAll(c.state); } } });
reg('VAN_EX1_046', { battlecry: (c) => { const m = tm(c); if (m) { P.tempBuff(m, 2); refreshAll(c.state); } } });
reg('VAN_EX1_066', { battlecry: (c) => { const w = c.state.players[foe(c)].weapon; if (w) { destroyWeapon(c.state, foe(c)); log(c.state, 'weaponDestroy', { player: foe(c) }); } } });
reg('VAN_NEW1_025', { battlecry: (c) => { const w = c.state.players[foe(c)].weapon; if (w) { w.durability -= 1; if (w.durability <= 0) destroyWeapon(c.state, foe(c)); } } });
reg('VAN_NEW1_024', { battlecry: (c) => { const w = c.state.players[c.player].weapon; if (w) { w.attack += 1; w.durability += 1; } } });
reg('VAN_EX1_558', { battlecry: (c) => { const w = c.state.players[foe(c)].weapon; if (w) { P.drawCards(c.state, c.player, w.durability); destroyWeapon(c.state, foe(c)); } } });
reg('VAN_EX1_059', { battlecry: (c) => { const m = tm(c); if (m) { const a = m.attack, h = health(m); P.setAttack(c.state, m, h - m.auraAttack); P.setHealth(c.state, m, a - m.auraHealth); } } });
reg('VAN_EX1_014', { battlecry: (c) => { P.addCardToHand(c.state, foe(c), 'EX1_014t'); P.addCardToHand(c.state, foe(c), 'EX1_014t'); } });
reg('VAN_NEW1_029', { battlecry: (c) => { c.state.players[foe(c)].enemySpellsCostZero = true; } });
reg('VAN_EX1_116', { battlecry: (c) => { P.summon(c.state, foe(c), 'EX1_116t'); P.summon(c.state, foe(c), 'EX1_116t'); } });
reg('VAN_EX1_506', { battlecry: (c) => P.summon(c.state, c.player, 'VAN_EX1_506a') });
reg('VAN_NEW1_017', { battlecry: (c) => { const m = tm(c); if (m && cardDef(m.cardId).race === 'MURLOC') { P.destroy(m); P.buff(c.source!, 2, 2); refreshAll(c.state); } } });
reg('VAN_EX1_590', { battlecry: (c) => { let n = 0; for (const m of allMinions(c.state)) if (m.divineShield) { m.divineShield = false; n++; } P.buff(c.source!, 3 * n, 3 * n); refreshAll(c.state); } });
reg('VAN_EX1_564', { battlecry: (c) => { const m = tm(c); if (m) { P.copyMinion(c.source!, m); refreshAll(c.state); } } });
reg('VAN_EX1_085', { battlecry: (c) => { if (enemyMinions(c).length >= 4) { const m = P.randomEnemyMinion(c.state, c.player); if (m) P.steal(c.state, m, c.player); } } });
reg('VAN_EX1_091', { battlecry: (c) => { const m = tm(c); if (m && m.attack <= 2) P.steal(c.state, m, c.player); } });
reg('VAN_EX1_057', { battlecry: (c) => { const m = tm(c); if (m) P.returnToHand(c.state, m); } });
reg('VAN_EX1_049', { battlecry: (c) => { const m = tm(c); if (m) P.returnToHand(c.state, m); } });
reg('VAN_EX1_005', { battlecry: (c) => { const m = tm(c); if (m && m.attack >= 7) P.destroy(m); } });
reg('VAN_NEW1_041', { battlecry: (c) => { const m = P.randomEnemyMinion(c.state, c.player, (x) => x.attack <= 2); if (m) P.destroy(m); } });
reg('VAN_EX1_043', { battlecry: (c) => { P.buff(c.source!, 0, c.state.players[c.player].hand.length); refreshAll(c.state); } });
reg('VAN_EX1_089', { battlecry: (c) => P.gainManaCrystal(c.state, foe(c), 1) });
reg('VAN_EX1_583', { battlecry: (c) => P.healHero(c.state, c.player, 4) });
reg('VAN_CS2_117', { battlecry: (c) => c.target && P.heal(c.state, c.target, 3) });
reg('VAN_DS1_055', { battlecry: (c) => { P.healHero(c.state, c.player, 2); for (const m of friendlyMinions(c)) P.healMinion(c.state, m, 2); } });
reg('VAN_EX1_623', { battlecry: (c) => { const m = tm(c); if (m) { P.buff(m, 0, 3); refreshAll(c.state); } } });
reg('VAN_EX1_002', { battlecry: (c) => { const m = tm(c); if (m && m.taunt) P.destroy(m); } });
reg('VAN_EX1_012', { deathrattle: (c) => P.drawCards(c.state, c.player, 1) });
reg('VAN_EX1_110', { deathrattle: (c) => P.summon(c.state, c.player, 'VAN_EX1_110t') });
reg('VAN_EX1_016', { deathrattle: (c) => { const m = P.randomEnemyMinion(c.state, c.player); if (m) P.steal(c.state, m, c.player); } });
reg('VAN_EX1_577', { deathrattle: (c) => P.summon(c.state, foe(c), 'VAN_EX1_finkle') });
reg('VAN_EX1_561', { battlecry: (c) => { const t = c.target; if (t?.kind === 'hero') { const pl = c.state.players[t.player]; pl.hp = 15; pl.maxHp = Math.max(pl.maxHp, 15); log(c.state, 'heroHealth', { player: t.player, hp: pl.hp, iid: c.source!.iid }); } } });
reg('VAN_NEW1_030', { battlecry: (c) => { for (const m of allMinions(c.state)) if (m !== c.source) P.destroy(m); const pl = c.state.players[c.player]; pl.hand.splice(0, pl.hand.length); } });
reg('VAN_EX1_562', { battlecry: (c) => { while (c.state.players[c.player].board.length < 7) P.summon(c.state, c.player, 'EX1_116t'); } });
reg('VAN_EX1_559', { triggers: { spellCast: (c, ev) => { if (ev.player === c.player) P.addCardToHand(c.state, c.player, 'VAN_CS2_029'); } } });
reg('VAN_EX1_572', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) P.addCardToHand(c.state, c.player, pick(c.state, ['VAN_DREAM_01', 'VAN_DREAM_02', 'VAN_DREAM_03', 'VAN_DREAM_04', 'VAN_DREAM_05'])); } } });
reg('VAN_NEW1_038', { triggers: { turnEnd: (c) => { P.buff(c.source!, 1, 1); refreshAll(c.state); } } });
reg('VAN_EX1_249', { triggers: { turnEnd: atOnce((c, ev) => { if (ev.player !== c.player) return; for (const m of allMinions(c.state)) if (m !== c.source) P.damageMinion(c.state, m, 2, { player: c.player, iid: c.source!.iid }); P.damageHero(c.state, c.player, 2, { player: c.player, iid: c.source!.iid }); P.damageHero(c.state, foe(c), 2, { player: c.player, iid: c.source!.iid }); }) } });
reg('VAN_EX1_298', { triggers: { turnEnd: (c, ev) => { if (ev.player !== c.player) return; const ts = P.enemyCharacters(c.state, c.player); if (ts.length) P.dealDamage(c.state, pick(c.state, ts), 8, { player: c.player, iid: c.source!.iid }); } } });
reg('VAN_NEW1_040', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) P.summon(c.state, c.player, 'NEW1_040t'); } } });
reg('VAN_EX1_614', { triggers: { cardPlayed: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid) P.summon(c.state, c.player, 'VAN_TU4e_002t'); } } });
reg('VAN_EX1_100', { triggers: { spellCast: (c, ev) => { if (ev.cardId) P.addCardToHand(c.state, other(ev.player as PlayerId), ev.cardId as string); } } });
reg('VAN_EX1_557', { triggers: { turnStart: (c, ev) => { if (ev.player === c.player && randInt(c.state, 2) === 0) P.drawCards(c.state, c.player, 1); } } });
reg('VAN_EX1_102', { triggers: { turnStart: (c, ev) => { if (ev.player === c.player) { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) P.dealDamage(c.state, pick(c.state, ts), 2, { player: c.player, iid: c.source!.iid }); } } } });
reg('VAN_NEW1_021', { triggers: { turnStart: (c, ev) => { if (ev.player === c.player) for (const m of allMinions(c.state)) P.destroy(m); } } });
reg('VAN_EX1_006', { triggers: { turnStart: (c, ev) => { if (ev.player !== c.player) return; const pl = c.state.players[c.player]; const mins = pl.hand.filter((h) => cardDef(h.cardId).type === 'MINION'); if (mins.length) { const h = pick(c.state, mins); pl.hand.splice(pl.hand.indexOf(h), 1); const idx = pl.board.indexOf(c.source!); pl.board.splice(idx, 1); pl.hand.push({ iid: c.source!.iid, cardId: c.source!.cardId, costMod: 0 }); P.summon(c.state, c.player, h.cardId, idx); } } } });
reg('VAN_EX1_083', { battlecry: (c) => { const ms = allMinions(c.state).filter((m) => m !== c.source && !m.pendingDestroy); if (ms.length) P.transform(c.state, pick(c.state, ms), randInt(c.state, 2) === 0 ? 'VAN_EX1_tk29' : 'VAN_EX1_tk28'); } });
reg('VAN_EX1_044', { triggers: { cardPlayed: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid) { P.buff(c.source!, 1, 1); refreshAll(c.state); } } } });
reg('VAN_NEW1_019', { triggers: { afterSummon: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid) { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) P.dealDamage(c.state, pick(c.state, ts), 1, { player: c.player, iid: c.source!.iid }); } } } });
reg('VAN_NEW1_026', { triggers: { spellCast: (c, ev) => { if (ev.player === c.player) P.summon(c.state, c.player, 'VAN_NEW1_026t'); } } });
reg('VAN_NEW1_020', { triggers: { afterSpellCast: atOnce((c, ev) => { if (ev.player === c.player) for (const m of allMinions(c.state)) P.damageMinion(c.state, m, 1, { player: c.player, iid: c.source!.iid }); }) } });
reg('VAN_EX1_095', { triggers: { spellCast: (c, ev) => { if (ev.player === c.player) P.drawCards(c.state, c.player, 1); } } });
reg('VAN_EX1_595', { triggers: { minionDies: (c, ev) => { if (ev.player === c.player) P.drawCards(c.state, c.player, 1); } } });
reg('VAN_tt_004', { triggers: { minionDies: (c) => { P.buff(c.source!, 1, 0); refreshAll(c.state); } } });
reg('VAN_EX1_001', { triggers: { heal: (c) => { P.buff(c.source!, 2, 0); refreshAll(c.state); } } });
reg('VAN_EX1_004', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) buffOther(c, 0, 1); } } });
reg('VAN_NEW1_037', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) buffOther(c, 1, 0); } } });
reg('VAN_EX1_597', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) { P.damageMinion(c.state, c.source!, 1, { player: c.player }); P.summon(c.state, c.player, 'VAN_EX1_598'); } } } });
reg('VAN_EX1_402', { triggers: { damage: (c, ev) => { if (ev.kind === 'minion' && ev.player === c.player) P.gainArmor(c.state, c.player, 1); } } });
reg('VAN_EX1_604', { triggers: { damage: (c, ev) => { if (ev.kind === 'minion') { P.buff(c.source!, 1, 0); refreshAll(c.state); } } } });
reg('VAN_EX1_007', { triggers: { damage: (c, ev) => { if (ev.kind === 'minion' && ev.iid === c.source!.iid) P.drawCards(c.state, c.player, 1); } } });
reg('VAN_EX1_399', { triggers: { damage: (c, ev) => { if (ev.kind === 'minion' && ev.iid === c.source!.iid) { P.buff(c.source!, 3, 0); refreshAll(c.state); } } } });
reg('VAN_NEW1_012', { triggers: { spellCast: (c, ev) => { if (ev.player === c.player) { P.buff(c.source!, 1, 0); refreshAll(c.state); } } } });
reg('VAN_EX1_055', { triggers: { spellCast: (c, ev) => { if (ev.player === c.player) { P.tempBuff(c.source!, 2); refreshAll(c.state); } } } });
reg('VAN_EX1_080', { triggers: { secretPlayed: (c) => { P.buff(c.source!, 1, 1); refreshAll(c.state); } } });
reg('VAN_EX1_509', { triggers: { minionSummoned: (c, ev) => { if (ev.iid !== c.source!.iid && cardDef(ev.cardId as string).race === 'MURLOC') { P.buff(c.source!, 1, 0); refreshAll(c.state); } } } });
reg('VAN_EX1_531', { triggers: { minionDies: (c, ev) => { if (ev.player === c.player && cardDef(ev.cardId as string).race === 'BEAST') { P.buff(c.source!, 2, 1); refreshAll(c.state); } } } });
reg('VAN_CS2_235', { triggers: { heal: (c, ev) => { if (ev.kind === 'minion') P.drawCards(c.state, c.player, 1); } } });
reg('VAN_EX1_341', { triggers: { turnStart: (c, ev) => { if (ev.player === c.player) healRandom(c, [c.player], 3); } } });
reg('VAN_EX1_274', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player && c.state.players[c.player].secrets.length > 0) { P.buff(c.source!, 2, 2); refreshAll(c.state); } } } });
reg('VAN_EX1_575', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) P.drawCards(c.state, c.player, 1); } } });
reg('VAN_EX1_258', { triggers: { cardPlayed: (c, ev) => { if (ev.player === c.player && (ev.overload as number) > 0) { P.buff(c.source!, 1, 1); refreshAll(c.state); } } } });
reg('VAN_CS2_237', { triggers: { minionSummoned: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid && cardDef(ev.cardId as string).race === 'BEAST') P.drawCards(c.state, c.player, 1); } } });
reg('VAN_EX1_084', { triggers: { minionSummoned: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid) { const m = findMinion(c.state, ev.iid as number); if (m && m.attack <= 3) { m.charge = true; } } } } });
reg('VAN_EX1_522', { triggers: { damage: (c, ev) => { if (ev.sourceIid === c.source!.iid && ev.kind === 'minion') { const m = findMinion(c.state, ev.iid as number); if (m) P.destroy(m); } } } });
reg('VAN_CS2_033', { triggers: { damage: (c, ev) => { if (ev.sourceIid === c.source!.iid) P.freeze(c.state, ev.kind === 'minion' ? { kind: 'minion', iid: ev.iid as number } : { kind: 'hero', player: ev.player as PlayerId }); } } });
reg('VAN_EX1_363', { spell: (c) => { tm(c)?.wisdom.push(c.player); } });
reg('VAN_EX1_584', { battlecry: (c) => { for (const m of neighbours(c.state, c.source!)) m.spellDamage += 1; } });
reg('VAN_EX1_093', { battlecry: (c) => { for (const m of neighbours(c.state, c.source!)) { P.buff(m, 1, 1); m.taunt = true; } refreshAll(c.state); } });
reg('VAN_EX1_058', { battlecry: (c) => { for (const m of neighbours(c.state, c.source!)) m.taunt = true; } });
reg('VAN_EX1_556', { deathrattle: (c) => P.summon(c.state, c.player, 'VAN_skele21') });
reg('VAN_EX1_096', { deathrattle: (c) => P.drawCards(c.state, c.player, 1) });
reg('VAN_EX1_015', { battlecry: (c) => P.drawCards(c.state, c.player, 1) });
reg('VAN_EX1_050', { battlecry: (c) => { P.drawCards(c.state, c.player, 2); P.drawCards(c.state, foe(c), 2); } });
reg('VAN_EX1_048', { battlecry: (c) => { const m = tm(c); if (m) P.silence(c.state, m); } });
reg('VAN_EX1_045', {});
reg('VAN_EX1_582', {});
reg('VAN_CS2_197', {});
reg('VAN_EX1_335', {});
reg('VAN_EX1_062', {});
reg('VAN_EX1_591', {});
reg('VAN_EX1_032', {});
reg('VAN_EX1_067', {});

// ---------------- Druid ----------------
reg('VAN_EX1_169', { spell: (c) => P.tempMana(c.state, c.player, 2) });
reg('VAN_CS2_008', { spell: (c) => c.target && dmg(c, c.target, 1 + c.sd) });
reg('VAN_CS2_005', { spell: (c) => { c.state.players[c.player].heroAttack += 2; P.gainArmor(c.state, c.player, 2); } });
reg('VAN_CS2_009', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 2, 2); m.taunt = true; refreshAll(c.state); } } });
reg('VAN_CS2_013', { spell: (c) => { const pl = c.state.players[c.player]; if (pl.maxMana >= 10) P.addCardToHand(c.state, c.player, 'CS2_013t'); else pl.maxMana += 1; } });
reg('VAN_CS2_007', { spell: (c) => c.target && P.heal(c.state, c.target, 8) });
reg('VAN_CS2_011', { spell: (c) => { c.state.players[c.player].heroAttack += 2; for (const m of friendlyMinions(c)) P.tempBuff(m, 2); refreshAll(c.state); } });
reg('VAN_CS2_012', { spell: atOnce((c) => { if (c.target) dmg(c, c.target, 4 + c.sd); for (const m of enemyMinions(c)) if (!c.target || c.target.kind !== 'minion' || c.target.iid !== m.iid) P.damageMinion(c.state, m, 1 + c.sd, { player: c.player }); if (!c.target || c.target.kind !== 'hero') P.damageHero(c.state, foe(c), 1 + c.sd, { player: c.player }); }) });
reg('VAN_EX1_173', { spell: (c) => { if (c.target) dmg(c, c.target, 5 + c.sd); P.drawCards(c.state, c.player, 1); } });
reg('VAN_EX1_161', { spell: (c) => { const m = tm(c); if (m) { P.destroy(m); P.drawCards(c.state, foe(c), 2); } } });
reg('VAN_EX1_160', { chooseOne: true, spell: (c) => { if (c.choice === 1) P.summon(c.state, c.player, 'EX1_160t'); else { for (const m of friendlyMinions(c)) P.buff(m, 1, 1); refreshAll(c.state); } } });
reg('VAN_EX1_154', { chooseOne: true, spell: (c) => { if (!c.target) return; if (c.choice === 1) { dmg(c, c.target, 1 + c.sd); P.drawCards(c.state, c.player, 1); } else dmg(c, c.target, 3 + c.sd); } });
reg('VAN_EX1_155', { chooseOne: true, spell: (c) => { const m = tm(c); if (!m) return; if (c.choice === 1) { P.buff(m, 0, 4); m.taunt = true; } else P.buff(m, 4, 0); refreshAll(c.state); } });
reg('VAN_EX1_158', { spell: (c) => { for (const m of friendlyMinions(c)) m.soulOfForest += 1; } });
reg('VAN_EX1_165', { chooseOne: true, battlecry: (c) => P.transform(c.state, c.source!, c.choice === 1 ? 'VAN_EX1_165t2' : 'VAN_EX1_165t1') });
reg('VAN_EX1_570', { spell: (c) => { c.state.players[c.player].heroAttack += 4; P.gainArmor(c.state, c.player, 4); } });
reg('VAN_EX1_166', { chooseOne: true, battlecry: (c) => { if (c.choice === 1) { const m = tm(c); if (m) P.silence(c.state, m); } else if (c.target) dmg(c, c.target, 2); } });
reg('VAN_EX1_164', { chooseOne: true, spell: (c) => { if (c.choice === 1) P.drawCards(c.state, c.player, 3); else P.gainManaCrystal(c.state, c.player, 2); } });
reg('VAN_NEW1_007', { chooseOne: true, spell: atOnce((c) => { if (c.choice === 1) { for (const m of enemyMinions(c)) P.damageMinion(c.state, m, 2 + c.sd, { player: c.player }); } else if (c.target) dmg(c, c.target, 5 + c.sd); }) });
reg('VAN_EX1_571', { spell: (c) => { for (let i = 0; i < 3; i++) { const m = P.summon(c.state, c.player, 'VAN_EX1_tk9b'); if (m) { m.charge = true; m.dieAtTurnEnd = true; } } } });
reg('VAN_NEW1_008', { chooseOne: true, battlecry: (c) => { if (c.choice === 1) P.healHero(c.state, c.player, 5); else P.drawCards(c.state, c.player, 2); } });
reg('VAN_EX1_178', { chooseOne: true, battlecry: (c) => { const m = c.source!; if (c.choice === 1) { P.buff(m, 0, 5); m.taunt = true; } else P.buff(m, 5, 0); refreshAll(c.state); } });
reg('VAN_EX1_573', { chooseOne: true, battlecry: (c) => { if (c.choice === 1) { P.summon(c.state, c.player, 'EX1_573t'); P.summon(c.state, c.player, 'EX1_573t'); } else { for (const m of friendlyMinions(c)) if (m !== c.source) P.buff(m, 2, 2); refreshAll(c.state); } } });
reg('VAN_EX1_578', { spell: (c) => { const m = tm(c); if (m) P.damageMinion(c.state, m, c.state.players[c.player].heroAttack + c.sd, { player: c.player }); } });

export { S as SCRIPTS };
