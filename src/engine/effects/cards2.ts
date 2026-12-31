import { cardDef } from '../data';
import { destroyWeapon } from '../events';
import { pick, randInt } from '../rng';
import { allMinions, health, neighbours, refreshAll } from '../state';
import { dmg, enemyMinions, foe, friendlyMinions, reg, tm, atOnce } from './cards';
import * as P from './primitives';

// ---------------- Hunter ----------------
reg('VAN_CS2_084', { spell: (c) => { const m = tm(c); if (m) P.setHealth(c.state, m, 1); } });
reg('VAN_DS1_185', { spell: (c) => c.target && dmg(c, c.target, 2 + c.sd) });
reg('VAN_DS1_184', { spell: (c) => { const pl = c.state.players[c.player]; const top = pl.deck.splice(0, Math.min(3, pl.deck.length)); if (top.length) { const idx = Math.min(c.choice ?? 0, top.length - 1); pl.hand.push(top[idx]); } } });
reg('VAN_NEW1_031', { spell: (c) => P.summon(c.state, c.player, pick(c.state, ['VAN_NEW1_032', 'VAN_NEW1_033', 'VAN_NEW1_034'])) });
reg('VAN_EX1_539', { spell: (c) => { const beast = friendlyMinions(c).some((m) => cardDef(m.cardId).race === 'BEAST'); if (c.target) dmg(c, c.target, (beast ? 5 : 3) + c.sd); } });
reg('VAN_DS1_070', { battlecry: (c) => { const m = tm(c); if (m && cardDef(m.cardId).race === 'BEAST') { P.buff(m, 2, 2); m.taunt = true; refreshAll(c.state); } } });
reg('VAN_DS1_183', { spell: atOnce((c) => { const foes = [...enemyMinions(c)]; for (let i = 0; i < 2 && foes.length; i++) { const m = foes.splice(randInt(c.state, foes.length), 1)[0]; P.damageMinion(c.state, m, 3 + c.sd, { player: c.player }); } }) });
reg('VAN_EX1_617', { spell: (c) => { const m = P.randomEnemyMinion(c.state, c.player); if (m) P.destroy(m); } });
reg('VAN_EX1_538', { spell: (c) => { const n = enemyMinions(c).length; for (let i = 0; i < n; i++) { const m = P.summon(c.state, c.player, 'EX1_538t'); if (m) m.charge = true; } } });
reg('VAN_EX1_544', { spell: (c) => { c.state.players[foe(c)].secrets = []; for (const m of allMinions(c.state)) { m.stealth = false; m.tempStealth = false; } P.drawCards(c.state, c.player, 1); } });
reg('VAN_EX1_537', { spell: atOnce((c) => { const m = tm(c); if (!m) return; P.damageMinion(c.state, m, 5 + c.sd, { player: c.player }); for (const a of neighbours(c.state, m)) P.damageMinion(c.state, a, 2 + c.sd, { player: c.player }); }) });
reg('VAN_EX1_549', { spell: (c) => { const m = tm(c); if (m && (c.repeated || cardDef(m.cardId).race === 'BEAST')) { P.tempBuff(m, 2); m.immune = true; m.immuneTurn = true; refreshAll(c.state); } } });
reg('VAN_EX1_534', { deathrattle: (c) => { P.summon(c.state, c.player, 'EX1_534t'); P.summon(c.state, c.player, 'EX1_534t'); } });
reg('VAN_EX1_536', { triggers: { secretRevealed: (c) => { const w = c.state.players[c.player].weapon; if (w && w.cardId === 'VAN_EX1_536') w.durability += 1; } } });

// ---------------- Mage ----------------
reg('VAN_CS2_024', { spell: (c) => { if (c.target) { dmg(c, c.target, 3 + c.sd); P.freeze(c.state, c.target); } } });
reg('VAN_CS2_029', { spell: (c) => c.target && dmg(c, c.target, 6 + c.sd) });
reg('VAN_EX1_277', { spell: (c) => { for (let i = 0; i < 3 + c.sd; i++) { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) P.dealDamage(c.state, pick(c.state, ts), 1, { player: c.player }); } } });
reg('VAN_CS2_023', { spell: (c) => P.drawCards(c.state, c.player, 2) });
reg('VAN_CS2_025', { spell: atOnce((c) => { for (const m of enemyMinions(c)) P.damageMinion(c.state, m, 1 + c.sd, { player: c.player }); }) });
reg('VAN_CS2_026', { spell: (c) => { for (const m of enemyMinions(c)) m.frozen = true; } });
reg('VAN_CS2_027', { spell: (c) => { P.summon(c.state, c.player, 'VAN_CS2_mirror'); P.summon(c.state, c.player, 'VAN_CS2_mirror'); } });
reg('VAN_CS2_022', { spell: (c) => { const m = tm(c); if (m) P.transform(c.state, m, 'VAN_CS2_tk1'); } });
reg('VAN_CS2_032', { spell: atOnce((c) => { for (const m of enemyMinions(c)) P.damageMinion(c.state, m, 4 + c.sd, { player: c.player }); }) });
reg('VAN_CS2_031', { spell: (c) => { if (!c.target) return; const frozen = c.target.kind === 'hero' ? c.state.players[c.target.player].heroFrozen : tm(c)?.frozen; if (frozen) dmg(c, c.target, 4 + c.sd); else P.freeze(c.state, c.target); } });
reg('VAN_EX1_275', { spell: atOnce((c) => { const m = tm(c); if (!m) return; const targets = [m, ...neighbours(c.state, m)]; for (const t of targets) { P.damageMinion(c.state, t, 1 + c.sd, { player: c.player }); t.frozen = true; } }) });
// The freeze follows the answers to the damage, so a minion they bring out is frozen too.
reg('VAN_CS2_028', { spell: (c) => { P.together(c.state, () => { for (const m of enemyMinions(c)) P.damageMinion(c.state, m, 2 + c.sd, { player: c.player }); }); for (const m of enemyMinions(c)) m.frozen = true; } });
reg('VAN_EX1_279', { spell: (c) => c.target && dmg(c, c.target, 10 + c.sd) });
reg('VAN_EX1_612', { battlecry: (c) => { c.state.players[c.player].nextSecretCostZero = true; } });
reg('VAN_EX1_608', {});

// ---------------- Paladin ----------------
reg('VAN_EX1_365', { spell: (c) => { const top = c.state.players[c.player].deck[0]; const cost = top ? cardDef(top.cardId).cost : 0; if (c.target && cost > 0) dmg(c, c.target, cost + c.sd); P.drawCards(c.state, c.player, 1); } });
reg('VAN_CS2_087', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 3, 0); refreshAll(c.state); } } });
reg('VAN_EX1_371', { spell: (c) => { const m = tm(c); if (m) m.divineShield = true; } });
reg('VAN_EX1_360', { spell: (c) => { const m = tm(c); if (m) P.setAttack(c.state, m, 1); } });
reg('VAN_CS2_089', { spell: (c) => c.target && P.heal(c.state, c.target, 6) });
reg('VAN_CS2_092', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 4, 4); refreshAll(c.state); } } });
reg('VAN_CS2_093', { spell: atOnce((c) => { for (const m of enemyMinions(c)) P.damageMinion(c.state, m, 2 + c.sd, { player: c.player }); P.damageHero(c.state, foe(c), 2 + c.sd, { player: c.player }); }) });
reg('VAN_CS2_094', { spell: (c) => { if (c.target) dmg(c, c.target, 3 + c.sd); P.drawCards(c.state, c.player, 1); } });
reg('VAN_CS2_088', { battlecry: (c) => P.healHero(c.state, c.player, 6) });
reg('VAN_EX1_362', { battlecry: (c) => { const m = tm(c); if (m) m.divineShield = true; } });
reg('VAN_EX1_619', { spell: (c) => { for (const m of allMinions(c.state)) P.setHealth(c.state, m, 1); } });
reg('VAN_EX1_382', { battlecry: (c) => { const m = tm(c); if (m) P.setAttack(c.state, m, 1); } });
reg('VAN_EX1_349', { spell: (c) => { const want = c.state.players[foe(c)].hand.length - c.state.players[c.player].hand.length; if (want > 0) P.drawCards(c.state, c.player, want); } });
reg('VAN_EX1_355', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, m.attack, 0); refreshAll(c.state); } } });
reg('VAN_EX1_384', { spell: (c) => { for (let i = 0; i < 8 + c.sd; i++) { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) P.dealDamage(c.state, pick(c.state, ts), 1, { player: c.player }); } } });
reg('VAN_EX1_354', { spell: (c) => { c.target && P.heal(c.state, c.target, 8); P.drawCards(c.state, c.player, 3); } });
reg('VAN_EX1_383', { deathrattle: (c) => P.equipWeapon(c.state, c.player, 'EX1_383t') });
reg('VAN_EX1_366', { triggers: { afterSummon: (c, ev) => { if (ev.player === c.player) { const m = P.targetMinion(c.state, { kind: 'minion', iid: ev.iid as number }); const w = c.state.players[c.player].weapon; if (m && w && w.cardId === 'VAN_EX1_366') { P.buff(m, 1, 1); refreshAll(c.state); w.durability -= 1; if (w.durability <= 0) destroyWeapon(c.state, c.player); } } } } });
reg('VAN_CS2_097', { onAttack: (c) => P.healHero(c.state, c.player, 2) });

// ---------------- Priest ----------------
reg('VAN_CS1_130', { spell: (c) => c.target && dmg(c, c.target, 2 + c.sd) });
reg('VAN_CS2_003', { spell: (c) => { const fh = c.state.players[foe(c)].hand; if (fh.length) P.addCardToHand(c.state, c.player, pick(c.state, fh).cardId); } });
reg('VAN_CS2_004', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 0, 2); refreshAll(c.state); P.drawCards(c.state, c.player, 1); } } });
reg('VAN_CS2_234', { spell: (c) => { const m = tm(c); if (m && (c.repeated || m.attack <= 3)) P.destroy(m); } });
reg('VAN_EX1_622', { spell: (c) => { const m = tm(c); if (m && (c.repeated || m.attack >= 5)) P.destroy(m); } });
reg('VAN_CS1_112', { spell: (c) => { P.together(c.state, () => { for (const m of enemyMinions(c)) P.damageMinion(c.state, m, 2 + c.sd, { player: c.player }); P.damageHero(c.state, foe(c), 2 + c.sd, { player: c.player }); }); P.together(c.state, () => { P.healHero(c.state, c.player, 2); for (const m of friendlyMinions(c)) P.healMinion(c.state, m, 2); }); } });
reg('VAN_CS1_113', { spell: (c) => { const m = tm(c); if (m) P.steal(c.state, m, c.player); } });
reg('VAN_EX1_621', { spell: (c) => { for (const m of allMinions(c.state)) P.healMinion(c.state, m, 4); } });
reg('VAN_EX1_332', { spell: (c) => { const m = tm(c); if (m) P.silence(c.state, m); } });
reg('VAN_CS1_129', { spell: (c) => { const m = tm(c); if (m) { m.baseAttack = health(m); m.buffAttack = 0; m.tempAttack = 0; refreshAll(c.state); } } });
reg('VAN_CS2_236', { spell: (c) => { const m = tm(c); if (m) { P.buff(m, 0, health(m)); refreshAll(c.state); } } });
reg('VAN_DS1_233', { spell: (c) => dmg(c, { kind: 'hero', player: foe(c) }, 5 + c.sd) });
reg('VAN_EX1_339', { spell: (c) => { const fd = [...c.state.players[foe(c)].deck]; for (let i = 0; i < 2 && fd.length; i++) P.addCardToHand(c.state, c.player, fd.splice(randInt(c.state, fd.length), 1)[0].cardId); } });
reg('VAN_EX1_626', { spell: (c) => { for (const m of enemyMinions(c)) P.silence(c.state, m); P.drawCards(c.state, c.player, 1); } });
reg('VAN_EX1_334', { spell: (c) => { const m = tm(c); if (m && (c.repeated || m.attack <= 3)) { const from = m.owner; P.steal(c.state, m, c.player); m.borrowedFrom = from; } } });
reg('VAN_EX1_624', { spell: (c) => { if (c.target) dmg(c, c.target, 5 + c.sd); P.healHero(c.state, c.player, 5); } });
