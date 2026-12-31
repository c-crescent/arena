import { cardDef } from '../data';
import { destroyWeapon, processDeaths } from '../events';
import { pick, randInt } from '../rng';
import { allMinions, findMinion, health, neighbours, refreshAll, weaponAttack } from '../state';
import type { Target } from '../types';
import { buffOther, dmg, enemyMinions, foe, friendlyMinions, healRandom, reg, tm, atOnce, type Ctx } from './cards';
import { setPower } from '../power';
import * as P from './primitives';

const BANE_OF_DOOM_DEMONS = ['VAN_CS2_059', 'VAN_CS2_064', 'VAN_CS2_065', 'VAN_EX1_301', 'VAN_EX1_306', 'VAN_EX1_319'];

// ---------------- Priest (remaining) ----------------
reg('VAN_EX1_345', { spell: (c) => { const fd = c.state.players[foe(c)].deck.filter((h) => cardDef(h.cardId).type === 'MINION'); P.summon(c.state, c.player, fd.length ? pick(c.state, fd).cardId : 'VAN_EX1_345t'); } });
reg('VAN_EX1_350', {});
// Poisoned Blade takes the power as +1 Attack instead of being replaced.
export function daggers(c: Ctx, dagger: string): void {
  const weapon = c.state.players[c.player].weapon;
  if (weapon?.cardId === 'AT_034') weapon.attack += 1;
  else P.equipWeapon(c.state, c.player, dagger);
}
reg('VAN_EX1_625', { spell: (c) => { const pl = c.state.players[c.player]; setPower(pl, pl.heroPowerId.startsWith('SHADOWFORM') ? 'SHADOWFORM_2' : 'SHADOWFORM_1'); } });

// ---------------- Rogue ----------------
reg('VAN_CS2_072', { spell: (c) => { const m = tm(c); if (m && (c.repeated || m.damage === 0)) dmg(c, c.target!, 2 + c.sd); } });
reg('VAN_CS2_073', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, c.combo ? 4 : 2, 0); refreshAll(c.state); } } });
reg('VAN_CS2_074', { spell: (c) => { const w = c.state.players[c.player].weapon; if (w) w.attack += 2; } });
reg('VAN_CS2_075', { spell: (c) => dmg(c, { kind: 'hero', player: foe(c) }, 3 + c.sd) });
reg('VAN_CS2_076', { spell: (c) => { const m = tm(c); if (m) P.destroy(m); } });
reg('VAN_CS2_077', { spell: (c) => P.drawCards(c.state, c.player, 4) });
reg('VAN_CS2_233', { spell: atOnce((c) => { const pl = c.state.players[c.player]; const w = pl.weapon; if (!w) return; const atk = weaponAttack(c.state, c.player) + c.sd; destroyWeapon(c.state, c.player); for (const m of enemyMinions(c)) P.damageMinion(c.state, m, atk, { player: c.player }); P.damageHero(c.state, foe(c), atk, { player: c.player }); }) });
reg('VAN_EX1_124', { spell: (c) => c.target && dmg(c, c.target, (c.combo ? 4 : 2) + c.sd) });
reg('VAN_EX1_126', { spell: atOnce((c) => { const m = tm(c); if (m) for (const a of neighbours(c.state, m)) P.damageMinion(c.state, a, m.attack, { player: m.owner, iid: m.iid }); }) });
reg('VAN_EX1_128', { spell: (c) => { for (const m of friendlyMinions(c)) if (!m.stealth) { m.stealth = true; m.tempStealth = true; } } });
reg('VAN_EX1_129', { spell: (c) => { P.together(c.state, () => { for (const m of enemyMinions(c)) P.damageMinion(c.state, m, 1 + c.sd, { player: c.player }); }); P.drawCards(c.state, c.player, 1); } });
reg('VAN_EX1_131', { battlecry: (c) => { if (c.combo) P.summon(c.state, c.player, 'EX1_131t'); } });
reg('VAN_EX1_133', { battlecry: (c) => c.target && dmg(c, c.target, c.combo ? 2 : 1) });
reg('VAN_EX1_134', { battlecry: (c) => { if (c.combo && c.target) dmg(c, c.target, 2); } });
reg('VAN_EX1_137', { spell: (c) => { dmg(c, { kind: 'hero', player: foe(c) }, 2 + c.sd); if (c.combo) c.state.players[c.player].headcrackReturn += 1; } });
reg('VAN_EX1_144', { spell: (c) => { const m = tm(c); if (m) P.returnToHand(c.state, m, -2); } });
reg('VAN_EX1_145', { spell: (c) => { c.state.players[c.player].preparationActive = true; } });
reg('VAN_EX1_278', { spell: (c) => { if (c.target) dmg(c, c.target, 1 + c.sd); P.drawCards(c.state, c.player, 1); } });
reg('VAN_EX1_581', { spell: (c) => { const m = tm(c); if (m) P.returnToHand(c.state, m); } });
reg('VAN_EX1_613', { battlecry: (c) => { if (c.combo) { const n = c.state.players[c.player].cardsPlayedThisTurn; P.buff(c.source!, 2 * n, 2 * n); refreshAll(c.state); } } });
reg('VAN_NEW1_004', { spell: (c) => { const ms = [...c.state.players[0].board, ...c.state.players[1].board].sort((a, b) => a.iid - b.iid); for (const m of ms) P.returnToHand(c.state, m); } });
reg('VAN_NEW1_005', { battlecry: (c) => { if (c.combo) { const m = tm(c); if (m) P.returnToHand(c.state, m); } } });
reg('VAN_NEW1_014', { battlecry: (c) => { const m = tm(c); if (m) m.stealth = true; } });

// ---------------- Shaman ----------------
reg('VAN_CS2_037', { spell: (c) => { if (c.target) { dmg(c, c.target, 1 + c.sd); P.freeze(c.state, c.target); } } });
reg('VAN_CS2_038', { spell: (c) => { const m = tm(c); if (m) m.ancestralSpirit += 1; } });
reg('VAN_CS2_039', { spell: (c) => { const m = tm(c); if (m) m.windfury = true; } });
reg('VAN_CS2_041', { spell: (c) => { const m = tm(c); if (m) { P.healMinion(c.state, m, m.damage); m.taunt = true; } } });
reg('VAN_CS2_042', { battlecry: (c) => c.target && dmg(c, c.target, 3) });
reg('VAN_CS2_045', { spell: (c) => { if (!c.target) return; if (c.target.kind === 'hero') c.state.players[c.target.player].heroAttack += 3; else { const m = tm(c); if (m) { P.tempBuff(m, 3); refreshAll(c.state); } } } });
reg('VAN_CS2_046', { spell: (c) => { for (const m of friendlyMinions(c)) P.tempBuff(m, 3); refreshAll(c.state); } });
reg('VAN_CS2_053', { spell: (c) => P.drawCards(c.state, c.player, 1, -3) });
reg('VAN_EX1_238', { spell: (c) => c.target && dmg(c, c.target, 3 + c.sd) });
reg('VAN_EX1_241', { spell: (c) => c.target && dmg(c, c.target, 5 + c.sd) });
reg('VAN_EX1_244', { spell: (c) => { for (const m of friendlyMinions(c)) if (cardDef(m.cardId).race === 'TOTEM') P.buff(m, 0, 2); refreshAll(c.state); } });
reg('VAN_EX1_245', { spell: (c) => { const m = tm(c); if (m) { P.silence(c.state, m); dmg(c, c.target!, 1 + c.sd); } } });
reg('VAN_EX1_246', { spell: (c) => { const m = tm(c); if (m) P.transform(c.state, m, 'hexfrog'); } });
reg('VAN_EX1_248', { spell: (c) => { P.summon(c.state, c.player, 'VAN_EX1_tk11'); P.summon(c.state, c.player, 'VAN_EX1_tk11'); } });
reg('VAN_EX1_251', { spell: atOnce((c) => { const foes = [...enemyMinions(c)]; for (let i = 0; i < 2 && foes.length; i++) { const m = foes.splice(randInt(c.state, foes.length), 1)[0]; P.damageMinion(c.state, m, 2 + c.sd, { player: c.player }); } }) });
reg('VAN_EX1_259', { spell: atOnce((c) => { for (const m of enemyMinions(c)) P.damageMinion(c.state, m, 2 + randInt(c.state, 2) + c.sd, { player: c.player }); }) });
reg('VAN_EX1_587', { battlecry: (c) => { const m = tm(c); if (m) m.windfury = true; } });

// ---------------- Warlock ----------------
reg('VAN_CS2_057', { spell: (c) => c.target && dmg(c, c.target, 4 + c.sd) });
reg('VAN_CS2_061', { spell: (c) => { if (c.target) dmg(c, c.target, 2 + c.sd); P.healHero(c.state, c.player, 2); } });
reg('VAN_CS2_062', { spell: atOnce((c) => { for (const m of [...c.state.players[0].board, ...c.state.players[1].board]) P.damageMinion(c.state, m, 3 + c.sd, { player: c.player }); P.damageHero(c.state, 0, 3 + c.sd, { player: c.player }); P.damageHero(c.state, 1, 3 + c.sd, { player: c.player }); }) });
reg('VAN_CS2_063', { spell: (c) => { const m = tm(c); if (m) { m.corruption = true; m.corruptionBy = c.player; } } });
reg('VAN_CS2_064', { battlecry: atOnce((c) => { for (const m of [...c.state.players[0].board, ...c.state.players[1].board]) if (m !== c.source) P.damageMinion(c.state, m, 1, { player: c.player, iid: c.source!.iid }); P.damageHero(c.state, 0, 1, { player: c.player }); P.damageHero(c.state, 1, 1, { player: c.player }); }) });
reg('VAN_CS2_059', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) buffOther(c, 0, 1); } } });
reg('VAN_EX1_301', { battlecry: (c) => { const pl = c.state.players[c.player]; pl.maxMana = Math.max(0, pl.maxMana - 1); pl.mana = Math.min(pl.mana, pl.maxMana); } });
reg('VAN_EX1_302', { spell: (c) => { const m = tm(c); if (!m) return; const iid = m.iid; dmg(c, c.target!, 1 + c.sd); processDeaths(c.state); if (!findMinion(c.state, iid)) P.drawCards(c.state, c.player, 1); } });
reg('VAN_EX1_303', { spell: atOnce((c) => { const m = tm(c); if (!m) return; const atk = m.attack + c.sd; P.destroy(m); for (const e of enemyMinions(c)) P.damageMinion(c.state, e, atk, { player: c.player }); }) });
reg('VAN_EX1_304', { battlecry: (c) => { let atk = 0, hp = 0; for (const a of neighbours(c.state, c.source!)) { atk += a.attack; hp += health(a); P.destroy(a); } P.buff(c.source!, atk, hp); refreshAll(c.state); } });
reg('VAN_EX1_306', { battlecry: (c) => P.discardRandom(c.state, c.player, 1) });
reg('VAN_EX1_308', { spell: (c) => { if (c.target) dmg(c, c.target, 4 + c.sd); P.discardRandom(c.state, c.player, 1); } });
reg('VAN_EX1_309', { spell: (c) => { const m = tm(c); if (m) P.destroy(m); P.healHero(c.state, c.player, 3); } });
reg('VAN_EX1_310', { battlecry: (c) => P.discardRandom(c.state, c.player, 2) });
reg('VAN_EX1_312', { spell: (c) => { for (const m of [...c.state.players[0].board, ...c.state.players[1].board]) P.destroy(m); } });
reg('VAN_EX1_313', { battlecry: (c) => P.damageHero(c.state, c.player, 5, { player: c.player }) });
reg('VAN_EX1_316', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 4, 4); m.dieAtTurnEnd = true; refreshAll(c.state); } } });
reg('VAN_EX1_317', { spell: (c) => { const pl = c.state.players[c.player]; for (let i = 0; i < 2; i++) { const idx = pl.deck.findIndex((h) => cardDef(h.cardId).race === 'DEMON'); if (idx >= 0) { const [card] = pl.deck.splice(idx, 1); if (pl.hand.length < 10) pl.hand.push(card); } else P.addCardToHand(c.state, c.player, 'EX1_317t'); } } });
reg('VAN_EX1_319', { battlecry: (c) => P.damageHero(c.state, c.player, 3, { player: c.player }) });
reg('VAN_EX1_320', { spell: (c) => { if (!c.target) return; const t = c.target; dmg(c, t, 3 + c.sd); processDeaths(c.state); const dead = t.kind === 'minion' ? !findMinion(c.state, t.iid) : c.state.players[t.player].hp <= 0; if (dead) P.summon(c.state, c.player, pick(c.state, BANE_OF_DOOM_DEMONS)); } });
reg('VAN_EX1_323', { battlecry: (c) => { const pl = c.state.players[c.player]; pl.hp = 15; pl.maxHp = 15; pl.armor = 0; setPower(pl, 'VAN_EX1_tk33'); pl.heroFrozen = false; pl.board.splice(pl.board.indexOf(c.source!), 1); P.equipWeapon(c.state, c.player, 'EX1_323w'); refreshAll(c.state); } });
reg('VAN_EX1_596', { spell: (c) => { const m = tm(c); if (!m) return; if (m.owner === c.player && cardDef(m.cardId).race === 'DEMON') { P.buff(m, 2, 2); refreshAll(c.state); } else dmg(c, c.target!, 2 + c.sd); } });
// Destroying your own Jaraxxus loses the game, so nothing is left to heal.
reg('VAN_NEW1_003', { spell: (c) => {
  const m = tm(c);
  if (m && cardDef(m.cardId).race === 'DEMON') P.destroy(m);
  if (c.target?.kind === 'hero') { c.state.players[c.target.player].hp = 0; if (c.target.player === c.player) return; }
  P.healHero(c.state, c.player, 5);
} });

// ---------------- Warrior ----------------
reg('VAN_CS2_103', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 2, 0); m.charge = true; refreshAll(c.state); } } });
reg('VAN_CS2_104', { spell: (c) => { const m = tm(c); if (m && (c.repeated || m.damage > 0)) { P.buff(m, 3, 3); refreshAll(c.state); } } });
reg('VAN_CS2_105', { spell: (c) => { c.state.players[c.player].heroAttack += 4; } });
reg('VAN_CS2_108', { spell: (c) => { const m = tm(c); if (m && (c.repeated || m.damage > 0)) P.destroy(m); } });
reg('VAN_CS2_114', { spell: atOnce((c) => { const foes = [...enemyMinions(c)]; for (let i = 0; i < 2 && foes.length; i++) { const m = foes.splice(randInt(c.state, foes.length), 1)[0]; P.damageMinion(c.state, m, 2 + c.sd, { player: c.player }); } }) });
reg('VAN_EX1_391', { spell: (c) => { const m = tm(c); if (!m) return; const iid = m.iid; dmg(c, c.target!, 2 + c.sd); processDeaths(c.state); if (findMinion(c.state, iid)) P.drawCards(c.state, c.player, 1); } });
reg('VAN_EX1_392', { spell: (c) => { const pl = c.state.players[c.player]; let n = pl.board.filter((m) => m.damage > 0).length; if (pl.hp < pl.maxHp) n++; P.drawCards(c.state, c.player, n); } });
reg('VAN_EX1_398', { battlecry: (c) => P.equipWeapon(c.state, c.player, 'EX1_398t') });
reg('VAN_EX1_400', { spell: atOnce((c) => { for (const m of [...c.state.players[0].board, ...c.state.players[1].board]) P.damageMinion(c.state, m, 1 + c.sd, { player: c.player }); }) });
reg('VAN_EX1_407', { spell: (c) => { const ms = [...c.state.players[0].board, ...c.state.players[1].board]; if (ms.length < 2) return; const keep = pick(c.state, ms); for (const m of ms) if (m !== keep) P.destroy(m); } });
reg('VAN_EX1_408', { spell: (c) => c.target && dmg(c, c.target, (c.state.players[c.player].hp <= 12 ? 6 : 4) + c.sd) });
reg('VAN_EX1_409', { spell: (c) => { const w = c.state.players[c.player].weapon; if (w) { w.attack += 1; w.durability += 1; } else P.equipWeapon(c.state, c.player, 'EX1_409t'); } });
reg('VAN_EX1_410', { spell: (c) => c.target && dmg(c, c.target, c.state.players[c.player].armor + c.sd) });
reg('VAN_EX1_603', { battlecry: (c) => { const m = tm(c); if (m) { P.damageMinion(c.state, m, 1, { player: c.player, iid: c.source!.iid }); P.buff(m, 2, 0); refreshAll(c.state); } } });
reg('VAN_EX1_606', { spell: (c) => { P.gainArmor(c.state, c.player, 5); P.drawCards(c.state, c.player, 1); } });
reg('VAN_EX1_607', { spell: (c) => { const m = tm(c); if (m) { dmg(c, c.target!, 1 + c.sd); P.buff(m, 2, 0); refreshAll(c.state); } } });
reg('VAN_NEW1_036', { spell: (c) => { c.state.players[c.player].shoutActive = true; P.drawCards(c.state, c.player, 1); } });

// ---------------- Neutral (remaining) ----------------
reg('VAN_CS2_147', { battlecry: (c) => P.drawCards(c.state, c.player, 1) });
reg('VAN_CS2_151', { battlecry: (c) => P.summon(c.state, c.player, 'VAN_CS2_152') });
reg('VAN_CS2_181', { battlecry: (c) => P.damageMinion(c.state, c.source!, 4, { player: c.player, iid: c.source!.iid }) });
reg('VAN_CS2_196', { battlecry: (c) => P.summon(c.state, c.player, 'VAN_CS2_boar') });
reg('VAN_CS2_203', { battlecry: (c) => { const m = tm(c); if (m) P.silence(c.state, m); } });
reg('VAN_CS2_226', { battlecry: (c) => { const n = friendlyMinions(c).filter((m) => m !== c.source).length; P.buff(c.source!, n, n); refreshAll(c.state); } });
reg('VAN_EX1_011', { battlecry: (c) => c.target && P.heal(c.state, c.target, 2) });
reg('VAN_EX1_025', { battlecry: (c) => P.summon(c.state, c.player, 'EX1_025t') });
reg('VAN_EX1_029', { deathrattle: (c) => P.damageHero(c.state, foe(c), 2, { player: c.player }) });
reg('VAN_EX1_082', { battlecry: (c) => { for (let i = 0; i < 3; i++) { const ts: Target[] = [...c.state.players[0].board, ...c.state.players[1].board].filter((m) => m !== c.source && !m.pendingDestroy && !m.immune).map((m) => ({ kind: 'minion', iid: m.iid })); ts.push({ kind: 'hero', player: 0 }, { kind: 'hero', player: 1 }); P.dealDamage(c.state, pick(c.state, ts), 1, { player: c.player, iid: c.source!.iid }); } } });
reg('VAN_EX1_097', { deathrattle: atOnce((c) => { for (const m of [...c.state.players[0].board, ...c.state.players[1].board]) P.damageMinion(c.state, m, 2, { player: c.player }); P.damageHero(c.state, 0, 2, { player: c.player }); P.damageHero(c.state, 1, 2, { player: c.player }); }) });
reg('VAN_EX1_103', { battlecry: (c) => { for (const m of [...c.state.players[0].board, ...c.state.players[1].board]) if (m !== c.source && cardDef(m.cardId).race === 'MURLOC') P.buff(m, 0, 2); refreshAll(c.state); } });
reg('VAN_EX1_112', { battlecry: (c) => P.summon(c.state, c.player, pick(c.state, ['Mekka1', 'Mekka2', 'Mekka3', 'Mekka4'])) });
reg('VAN_EX1_170', { triggers: { damage: (c, ev) => { if (ev.sourceIid === c.source!.iid && ev.kind === 'minion') { const m = findMinion(c.state, ev.iid as number); if (m) P.destroy(m); } } } });
reg('VAN_EX1_283', { battlecry: (c) => c.target && P.freeze(c.state, c.target) });
reg('VAN_EX1_284', { battlecry: (c) => P.drawCards(c.state, c.player, 1) });
reg('VAN_NEW1_016', { battlecry: (c) => { const pl = c.state.players[c.player]; const idxs = pl.deck.map((h, i) => (cardDef(h.cardId).race === 'PIRATE' ? i : -1)).filter((i) => i >= 0); if (idxs.length) { const [card] = pl.deck.splice(pick(c.state, idxs), 1); if (pl.hand.length < 10) pl.hand.push(card); } } });
reg('VAN_NEW1_018', { battlecry: (c) => { P.buff(c.source!, weaponAttack(c.state, c.player), 0); refreshAll(c.state); } });
reg('VAN_PRO_001', { battlecry: (c) => { const chords = ['PRO_001a', 'PRO_001b', 'VAN_PRO_001c']; P.addCardToHand(c.state, 0, pick(c.state, chords)); P.addCardToHand(c.state, 1, pick(c.state, chords)); } });

// ---------------- Tokens & generated cards ----------------
reg('Mekka1', { triggers: { turnStart: (c, ev) => { if (ev.player === c.player) { P.destroy(c.source!); P.drawCards(c.state, c.player, 3); } } } });
reg('Mekka2', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) healRandom(c, [0, 1], 6); } } });
reg('Mekka3', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) { P.buff(pick(c.state, allMinions(c.state)), 1, 1); refreshAll(c.state); } } } });
reg('Mekka4', { triggers: { turnStart: (c, ev) => { if (ev.player !== c.player) return; const ms = [...c.state.players[0].board, ...c.state.players[1].board].filter((m) => m !== c.source); if (ms.length) P.transform(c.state, pick(c.state, ms), 'Mekka4t'); } } });
reg('VAN_NEW1_009', { triggers: { turnEnd: (c, ev) => { if (ev.player === c.player) for (const m of friendlyMinions(c)) P.healMinion(c.state, m, 1); } } });
reg('VAN_GAME_002', { spell: (c) => P.tempMana(c.state, c.player, 1) });
reg('CS2_013t', { spell: (c) => P.drawCards(c.state, c.player, 1) });
reg('EX1_014t', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 1, 1); refreshAll(c.state); } } });
reg('VAN_DREAM_02', { spell: atOnce((c) => { for (const m of [...c.state.players[0].board, ...c.state.players[1].board]) if (m.cardId !== 'VAN_EX1_572') P.damageMinion(c.state, m, 5 + c.sd, { player: c.player }); P.damageHero(c.state, 0, 5 + c.sd, { player: c.player }); P.damageHero(c.state, 1, 5 + c.sd, { player: c.player }); }) });
reg('VAN_DREAM_04', { spell: (c) => { const m = tm(c); if (m) P.returnToHand(c.state, m); } });
reg('VAN_DREAM_05', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 5, 5); m.corruption = true; m.corruptionBy = c.player; refreshAll(c.state); } } });
reg('PRO_001a', { spell: (c) => { const n = 3 + randInt(c.state, 3); for (let i = 0; i < n; i++) P.summon(c.state, c.player, 'PRO_001at'); } });
reg('PRO_001b', { spell: (c) => { if (c.target) dmg(c, c.target, 4 + c.sd); P.drawCards(c.state, c.player, 1); } });
const HORDE = ['VAN_CS2_121', 'VAN_CS2_179', 'VAN_EX1_021', 'VAN_EX1_023', 'VAN_EX1_110', 'VAN_EX1_390'];
reg('VAN_PRO_001c', { spell: (c) => P.summon(c.state, c.player, pick(c.state, HORDE)) });

// ---------------- Hero powers ----------------
reg('VAN_HERO_01bp', { heroPower: (c) => P.gainArmor(c.state, c.player, 2) });
reg('VAN_HERO_02bp', { heroPower: (c) => { const pl = c.state.players[c.player]; const totems = ['VAN_CS2_050', 'VAN_CS2_051', 'VAN_CS2_052', 'VAN_NEW1_009'].filter((t) => !pl.board.some((m) => m.cardId === t)); if (totems.length) P.summon(c.state, c.player, pick(c.state, totems)); } });
reg('VAN_HERO_03bp', { heroPower: (c) => daggers(c, 'VAN_CS2_082') });
reg('VAN_HERO_04bp', { heroPower: (c) => P.summon(c.state, c.player, 'VAN_CS2_101t') });
reg('VAN_HERO_05bp', { heroPower: (c) => (c.target ? P.dealDamage(c.state, c.target, 2 + c.sd, { player: c.player }) : P.damageHero(c.state, foe(c), 2 + c.sd, { player: c.player })) });
reg('VAN_HERO_06bp', { heroPower: (c) => { c.state.players[c.player].heroAttack += 1; P.gainArmor(c.state, c.player, 1); } });
reg('VAN_HERO_07bp', { heroPower: (c) => { P.damageHero(c.state, c.player, 2, { player: c.player }, true); P.drawCards(c.state, c.player, 1); } });
reg('VAN_HERO_08bp', { heroPower: (c) => c.target && dmg(c, c.target, 1 + c.sd) });
reg('VAN_HERO_09bp', { heroPower: (c) => c.target && P.heal(c.state, c.target, 2) });
reg('VAN_EX1_tk33', { heroPower: (c) => P.summon(c.state, c.player, 'VAN_EX1_tk34') });
reg('SHADOWFORM_1', { heroPower: (c) => c.target && dmg(c, c.target, 2 + c.sd) });
reg('SHADOWFORM_2', { heroPower: (c) => c.target && dmg(c, c.target, 3 + c.sd) });

export const HERO_POWER_TARGETS: Record<string, 'anyCharacter' | undefined> = {
  AT_050t: 'anyCharacter', AT_132_MAGE: 'anyCharacter', AT_132_PRIEST: 'anyCharacter',
  VAN_HERO_08bp: 'anyCharacter',
  VAN_HERO_09bp: 'anyCharacter',
  SHADOWFORM_1: 'anyCharacter',
  SHADOWFORM_2: 'anyCharacter',
};
