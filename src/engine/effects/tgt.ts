import { cardDef } from '../data';
import { log, registerHeroDamageHook, trigger } from '../events';
import { setPower, TOTEM_CHOICES } from '../power';
import { pick, randInt } from '../rng';
import { allMinions, findMinion, health, neighbours, refreshAll } from '../state';
import { holdsDragon } from '../targets';
import type { CardDef, CardInstance, GameEvent, Minion, PlayerId } from '../types';
import { atOnce, dmg, enemyMinions, foe, friendlyMinions, reg, tm, type Ctx } from './cards';
import { daggers } from './cards3';
import * as P from './primitives';

// The Grand Tournament, August 2015.

const RECRUIT = 'VAN_CS2_101t';
const BASIC_POWER: Record<string, string> = {
  VAN_HERO_01bp: 'AT_132_WARRIOR', VAN_HERO_02bp: 'AT_132_SHAMAN', VAN_HERO_03bp: 'AT_132_ROGUE',
  VAN_HERO_04bp: 'AT_132_PALADIN', VAN_HERO_05bp: 'AT_132_HUNTER', VAN_HERO_06bp: 'AT_132_DRUID',
  VAN_HERO_07bp: 'AT_132_WARLOCK', VAN_HERO_08bp: 'AT_132_MAGE', VAN_HERO_09bp: 'AT_132_PRIEST',
};
const TOTEMS = new Set(['VAN_CS2_050', 'VAN_CS2_051', 'VAN_CS2_052', 'VAN_NEW1_009', ...TOTEM_CHOICES]);
const isTotem = (m: Minion) => TOTEMS.has(m.cardId) || cardDef(m.cardId).race === 'TOTEM';
const isRace = (id: string, race: string) => cardDef(id).race === race;

const grow = (c: Ctx, atk: number, hp = 0, m = c.source!) => { P.buff(m, atk, hp); refreshAll(c.state); };
const spell = (c: Ctx, n: number) => { if (c.target) dmg(c, c.target, n + c.sd); };
const besides = (c: Ctx, id: string) => P.summon(c.state, c.player, id, friendlyMinions(c).indexOf(c.source!) + 1 || undefined);
const random = (c: Ctx, filter: (d: CardDef) => boolean) => P.randomPoolCard(c.state, filter);
const give = (c: Ctx, filter: (d: CardDef) => boolean, to = c.player) => { const id = random(c, filter); if (id) P.addCardToHand(c.state, to, id); };
const call = (c: Ctx, filter: (d: CardDef) => boolean) => { const id = random(c, filter); if (id) P.summon(c.state, c.player, id); };
const hurtRandomEnemy = (c: Ctx, n: number) => { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) dmg(c, pick(c.state, ts), n); };
const mine = (ev: GameEvent, c: Ctx) => ev.player === c.player;
const inspire = (fn: (c: Ctx) => void) => ({ inspire: (c: Ctx, ev: GameEvent) => { if (mine(ev, c)) fn(c); } });

// Each side reveals a random minion from its deck, which stays there. Yours wins only by costing more.
function joust(c: Ctx): { won: boolean; card?: CardInstance } {
  const reveal = (p: PlayerId) => {
    const minions = c.state.players[p].deck.filter((h) => cardDef(h.cardId).type === 'MINION');
    return minions.length ? pick(c.state, minions) : undefined;
  };
  const card = reveal(c.player);
  const theirs = reveal(foe(c));
  const won = !!card && (!theirs || cardDef(card.cardId).cost > cardDef(theirs.cardId).cost);
  log(c.state, 'joust', { player: c.player, mine: card?.cardId, theirs: theirs?.cardId, won });
  return { won, card };
}
const whenWon = (fn: (c: Ctx) => void) => (c: Ctx) => { if (joust(c).won) fn(c); };

// ---------------- Neutral ----------------
reg('AT_133', { battlecry: whenWon((c) => grow(c, 1, 1)) });
reg('AT_105', { battlecry: (c) => { dmg(c, { kind: 'minion', iid: c.source!.iid }, 3); } });
reg('AT_082', { triggers: inspire((c) => grow(c, 1)) });
reg('AT_109', { triggers: inspire((c) => { c.source!.cannotAttack = false; }) });
reg('AT_089', { triggers: inspire((c) => grow(c, 0, 1)) });
reg('AT_094', { battlecry: (c) => hurtRandomEnemy(c, 1) });
reg('AT_084', { battlecry: (c) => { const m = tm(c); if (m) grow(c, 2, 0, m); } });
reg('AT_110', { triggers: inspire((c) => P.returnToHand(c.state, c.source!)) });
reg('AT_083', { triggers: inspire((c) => { const m = c.source!; if (!m.windfury) Object.assign(m, { windfury: true, tempWindfury: true }); }) });
reg('AT_131', { triggers: { spellCast: (c, ev) => { if (mine(ev, c) && targets(ev, c)) hurtRandomEnemy(c, 3); } } });
reg('AT_129', { triggers: { spellCast: (c, ev) => { if (mine(ev, c) && targets(ev, c)) c.source!.divineShield = true; } } });
function targets(ev: GameEvent, c: Ctx): boolean {
  const t = ev.target as Ctx['target'];
  return t?.kind === 'minion' && t.iid === c.source!.iid;
}
reg('AT_115', { battlecry: (c) => { const pl = c.state.players[c.player]; pl.powerDiscount = (pl.powerDiscount ?? 0) + 2; } });
reg('AT_106', { battlecry: (c) => { const m = tm(c); if (m) P.silence(c.state, m); } });
reg('AT_117', { battlecry: (c) => { if (friendlyMinions(c).some((m) => m !== c.source && m.spellDamage > 0 && !m.silenced)) grow(c, 2, 2); } });
reg('AT_086', { battlecry: (c) => { const them = c.state.players[foe(c)]; them.powerTax = (them.powerTax ?? 0) + 5; } });
reg('AT_108', { battlecry: whenWon((c) => { c.source!.charge = true; }) });
reg('AT_121', { triggers: { cardPlayed: (c, ev) => {
  if (mine(ev, c) && ev.iid !== c.source!.iid && (cardDef(ev.cardId as string).mechanics ?? []).includes('BATTLECRY')) grow(c, 1, 1);
} } });
reg('AT_122', { battlecry: (c) => { if (c.target && friendlyMinions(c).length > 4) dmg(c, c.target, 4); } });
reg('AT_111', { battlecry: atOnce((c) => { for (const p of [c.player, foe(c)]) P.healHero(c.state, p, 4); }) });
reg('AT_091', { triggers: inspire((c) => P.healHero(c.state, c.player, 2)) });
reg('AT_017', { battlecry: (c) => { if (holdsDragon(c.state, c.player)) { grow(c, 1); c.source!.taunt = true; } } });
reg('AT_096', { battlecry: (c) => { const m = tm(c); if (m) grow(c, 1, 1, m); } });
reg('AT_119', { triggers: inspire((c) => grow(c, 2, 2)) });
reg('AT_090', { triggers: inspire((c) => { for (const m of friendlyMinions(c)) if (m !== c.source) P.buff(m, 1, 1); refreshAll(c.state); }) });
reg('AT_127', { triggers: inspire((c) => give(c, (d) => d.type === 'SPELL')) });
reg('AT_113', { triggers: inspire((c) => P.addCardToHand(c.state, c.player, 'VAN_CS2_152')) });
// Bolf Ramshield takes his hero's damage.
registerHeroDamageHook((state, p, amount) => {
  const bolf = state.players[p].board.find((m) => m.cardId === 'AT_124' && !m.silenced && !m.pendingDestroy && health(m) > 0);
  if (!bolf) return amount;
  trigger(state, p, bolf.cardId, bolf.iid, () => { P.damageMinion(state, bolf, amount, undefined, true); });
  return 0;
}, true);
reg('AT_124', {});
reg('AT_118', { battlecry: (c) => give(c, (d) => d.cardClass === 'PALADIN') });
reg('AT_132', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  const better = BASIC_POWER[pl.heroPowerId];
  if (better) setPower(pl, better);
} });
reg('AT_100', { triggers: inspire((c) => { besides(c, RECRUIT); }) });
reg('AT_099', { triggers: inspire((c) => { besides(c, 'AT_099t'); }) });
reg('AT_112', { battlecry: whenWon((c) => { c.source!.taunt = true; c.source!.divineShield = true; }) });
reg('AT_098', { battlecry: (c) => { setPower(c.state.players[c.player], c.state.players[foe(c)].heroPowerId); } });
reg('AT_128', { deathrattle: (c) => { if (joust(c).won) P.addCardToHand(c.state, c.player, 'AT_128'); } });
reg('AT_123', { deathrattle: atOnce((c) => {
  if (holdsDragon(c.state, c.player)) for (const m of allMinions(c.state)) dmg(c, { kind: 'minion', iid: m.iid }, 3);
}) });
reg('AT_103', { battlecry: (c) => { if (c.target) dmg(c, c.target, 4); } });

// ---------------- Druid ----------------
reg('AT_037', { chooseOne: true, spell: (c) => {
  if (c.choice !== 1) return spell(c, 2);
  for (let i = 0; i < 2; i++) P.summon(c.state, c.player, 'AT_037t');
} });
reg('AT_038', {
  battlecry: (c) => { const pl = c.state.players[c.player]; pl.maxMana = Math.min(10, pl.maxMana + 1); },
  deathrattle: (c) => { const pl = c.state.players[c.player]; pl.maxMana = Math.max(0, pl.maxMana - 1); pl.mana = Math.min(pl.mana, pl.maxMana); },
});
reg('AT_042', { chooseOne: true, battlecry: (c) => P.transform(c.state, c.source!, c.choice === 1 ? 'AT_042t2' : 'AT_042t') });
reg('AT_044', { spell: (c) => { const m = tm(c); if (!m) return; P.destroy(m); give(c, (d) => d.type === 'MINION', foe(c)); } });
reg('AT_043', { spell: (c) => {
  const pl = c.state.players[c.player];
  const full = pl.maxMana >= 10;
  pl.maxMana = 10;
  P.discardRandom(c.state, c.player, pl.hand.length);
  if (full) P.addCardToHand(c.state, c.player, 'CS2_013t');
} });
reg('AT_039', { triggers: inspire((c) => { c.state.players[c.player].heroAttack += 2; }) });
reg('AT_040', { battlecry: (c) => { const m = tm(c); if (m) grow(c, 0, 3, m); } });
reg('AT_041', { handTriggers: { minionSummoned: (c, ev, card) => { if (mine(ev, c) && isRace(ev.cardId as string, 'BEAST')) card.costMod -= 1; } } });
reg('AT_045', {});

// ---------------- Hunter ----------------
reg('AT_059', { triggers: inspire((c) => { if (!c.state.players[c.player].hand.length) dmg(c, { kind: 'hero', player: foe(c) }, 2); }) });
reg('AT_060', {});
reg('AT_058', { battlecry: (c) => {
  const { won, card } = joust(c);
  if (!won || !card) return;
  const pl = c.state.players[c.player];
  pl.deck.splice(pl.deck.indexOf(card), 1);
  pl.deck.unshift(card);
  P.drawCards(c.state, c.player, 1);
} });
reg('AT_061', { spell: (c) => { const pl = c.state.players[c.player]; pl.lockAndLoad = (pl.lockAndLoad ?? 0) + 1; } });
reg('AT_063t', { triggers: { turnEnd: atOnce((c, ev: GameEvent) => {
  if (mine(ev, c)) for (const m of allMinions(c.state)) if (m !== c.source) dmg(c, { kind: 'minion', iid: m.iid }, 1);
}) } });
reg('AT_056', { spell: atOnce((c) => {
  const m = tm(c);
  if (!m) return;
  for (const x of [m, ...neighbours(c.state, m)]) P.damageMinion(c.state, x, 2 + c.sd, { player: c.player });
}) });
reg('AT_057', { battlecry: (c) => { const m = tm(c); if (m) Object.assign(m, { immune: true, immuneTurn: true }); } });
reg('AT_010', { battlecry: (c) => {
  if (friendlyMinions(c).some((m) => m !== c.source && isRace(m.cardId, 'BEAST'))) call(c, (d) => d.type === 'MINION' && d.race === 'BEAST');
} });
reg('AT_062', { spell: (c) => { for (let i = 0; i < 3; i++) P.summon(c.state, c.player, 'FP1_011'); } });
reg('AT_063', { triggers: { damage: (c, ev) => {
  const m = ev.kind === 'minion' && ev.iid !== c.source!.iid ? findMinion(c.state, ev.iid as number) : undefined;
  if (m) P.destroy(m);
} } });

// ---------------- Mage ----------------
// Spell Damage counts twice for Arcane Blast.
reg('AT_004', { spell: (c) => { if (c.target) dmg(c, c.target, 2 + 2 * c.sd); } });
reg('AT_003', {});
reg('AT_002', {});
reg('AT_005', { spell: (c) => { const m = tm(c); if (m) P.transform(c.state, m, 'AT_005t'); } });
reg('AT_007', { battlecry: (c) => { give(c, (d) => d.type === 'SPELL'); give(c, (d) => d.type === 'SPELL', foe(c)); } });
reg('AT_006', { triggers: inspire((c) => { c.source!.spellDamage += 1; refreshAll(c.state); }) });
reg('AT_001', { spell: (c) => spell(c, 8) });
reg('AT_008', {});
reg('AT_009', { deathrattle: (c) => { for (let i = 0; i < 3; i++) P.addCardToHand(c.state, c.player, 'VAN_EX1_277'); } });

// ---------------- Paladin ----------------
reg('AT_073', {});
reg('AT_077', { battlecry: whenWon((c) => { const w = c.state.players[c.player].weapon; if (w) w.durability += 1; }) });
reg('AT_074', { spell: (c) => { const m = tm(c); if (!m) return; grow(c, 3, 0, m); m.divineShield = true; } });
reg('AT_075', {});
reg('AT_076', { triggers: inspire((c) => call(c, (d) => d.type === 'MINION' && d.race === 'MURLOC')) });
reg('AT_104', { battlecry: whenWon((c) => P.healHero(c.state, c.player, 7)) });
reg('AT_078', { spell: (c) => {
  const spared = [c.player, foe(c)].map((p) => {
    const board = c.state.players[p].board;
    const top = Math.max(...board.map((m) => m.attack));
    return board.length ? pick(c.state, board.filter((m) => m.attack === top)) : undefined;
  });
  for (const m of allMinions(c.state)) if (!spared.includes(m)) P.destroy(m);
} });
reg('AT_079', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  for (const card of [...pl.deck]) {
    const def = cardDef(card.cardId);
    if (!(def.mechanics ?? []).includes('SECRET') || pl.secrets.includes(def.id) || pl.secrets.length >= 5) continue;
    pl.deck.splice(pl.deck.indexOf(card), 1);
    pl.secrets.push(def.id);
    if (pl.ruledOut) pl.ruledOut[pl.secrets.length - 1] = [];
    log(c.state, 'secretPlayed', { player: c.player, cardId: def.id });
  }
} });
reg('AT_081', { battlecry: (c) => { for (const m of enemyMinions(c)) P.setAttack(c.state, m, 1); } });

// ---------------- Priest ----------------
reg('AT_055', { spell: (c) => { if (c.target) P.heal(c.state, c.target, 5, { player: c.player }); } });
reg('AT_013', { spell: (c) => { const m = tm(c); if (m) (m.glory ??= []).push(c.player); } });
reg('AT_116', { battlecry: (c) => { if (holdsDragon(c.state, c.player)) { grow(c, 1); c.source!.taunt = true; } } });
reg('AT_016', { spell: (c) => {
  for (const m of allMinions(c.state)) {
    const attack = m.attack;
    const hp = health(m);
    P.setAttack(c.state, m, hp - m.auraAttack);
    P.setHealth(c.state, m, attack - m.auraHealth);
    if (attack <= 0) P.destroy(m);
  }
} });
reg('AT_015', { spell: (c) => { const m = tm(c); if (m) P.addCardToHand(c.state, c.player, m.cardId); } });
reg('AT_014', { triggers: { draw: (c, ev) => {
  if (!mine(ev, c)) return;
  const card = c.state.players[c.player].hand.find((h) => h.iid === ev.iid);
  if (card) card.costMod -= 1;
} } });
reg('AT_011', { triggers: { heal: (c) => grow(c, 2) } });
reg('AT_012', { triggers: inspire(atOnce((c) => { for (const p of [c.player, foe(c)]) dmg(c, { kind: 'hero', player: p }, 4); })) });
reg('AT_018', { triggers: inspire((c) => call(c, (d) => d.type === 'MINION' && d.rarity === 'LEGENDARY')) });

// ---------------- Rogue ----------------
reg('AT_029', { triggers: { equip: (c, ev) => { const w = c.state.players[c.player].weapon; if (mine(ev, c) && w) w.attack += 1; } } });
reg('AT_031', { triggers: { attack: (c, ev) => {
  if (ev.attacker === c.source!.iid && (ev.target as Ctx['target'])?.kind === 'hero') P.addCardToHand(c.state, c.player, 'VAN_GAME_002');
} } });
reg('AT_030', { battlecry: (c) => { if (c.combo && c.target) dmg(c, c.target, 1); } });
reg('AT_035', { spell: (c) => { for (let i = 0; i < 3; i++) P.shuffleIntoDeck(c.state, foe(c), 'AT_035t'); } });
// Cast as it is drawn: the Nerubian goes to whoever shuffled it in, and the drawer draws again.
reg('AT_035t', { handTriggers: { draw: (c, ev, card) => {
  if (ev.iid !== card.iid) return;
  const hand = c.state.players[c.player].hand;
  hand.splice(hand.indexOf(card), 1);
  log(c.state, 'drawCast', { player: c.player, cardId: card.cardId });
  P.summon(c.state, foe(c), 'AT_036t');
  P.drawCards(c.state, c.player, 1);
} } });
reg('AT_033', { spell: (c) => {
  const theirs = c.state.players[foe(c)].heroClass;
  for (let i = 0; i < 2; i++) give(c, (d) => d.cardClass === theirs);
} });
reg('AT_032', { battlecry: (c) => { if (friendlyMinions(c).some((m) => m !== c.source && isRace(m.cardId, 'PIRATE'))) grow(c, 1, 1); } });
reg('AT_034', {});
reg('AT_028', { battlecry: (c) => { if (c.combo) grow(c, 3); } });
reg('AT_036', { deathrattle: (c) => { P.addCardToHand(c.state, c.player, 'AT_036'); P.summon(c.state, c.player, 'AT_036t'); } });

// ---------------- Shaman ----------------
reg('AT_053', { spell: (c) => P.drawCards(c.state, c.player, 2) });
reg('AT_052', {});
reg('AT_051', { spell: atOnce((c) => { for (const m of allMinions(c.state)) P.damageMinion(c.state, m, 4 + randInt(c.state, 2) + c.sd, { player: c.player }); }) });
reg('AT_048', { spell: (c) => { if (c.target) P.heal(c.state, c.target, joust(c).won ? 14 : 7, { player: c.player }); } });
reg('AT_046', { battlecry: (c) => {
  const basic = ['VAN_CS2_050', 'VAN_CS2_051', 'VAN_CS2_052', 'VAN_NEW1_009'];
  const others = P.poolIds(c.state, (d) => d.type === 'MINION' && d.race === 'TOTEM');
  P.summon(c.state, c.player, pick(c.state, [...basic, ...others]));
} });
reg('AT_050', { deathrattle: (c) => setPower(c.state.players[c.player], 'AT_050t') });
reg('AT_050t', { heroPower: (c) => { if (c.target) dmg(c, c.target, 2 + c.sd); } });
reg('AT_047', { battlecry: (c) => { const n = friendlyMinions(c).filter((m) => m !== c.source && isTotem(m)).length; if (n) grow(c, n, n); } });
reg('AT_049', { triggers: inspire((c) => { for (const m of friendlyMinions(c)) if (isTotem(m)) P.buff(m, 2, 0); refreshAll(c.state); }) });
reg('AT_054', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  for (const card of [...pl.hand, ...pl.deck]) {
    if (cardDef(card.cardId).type !== 'MINION') continue;
    card.handAttack = (card.handAttack ?? 0) + 1;
    card.handHealth = (card.handHealth ?? 0) + 1;
  }
} });

// ---------------- Warlock ----------------
reg('AT_024', { spell: (c) => {
  const m = tm(c);
  if (!m) return;
  grow(c, 3, 3, m);
  const them = c.state.players[foe(c)];
  them.maxMana = Math.min(10, them.maxMana + 1);
} });
reg('AT_021', { triggers: { discard: (c, ev) => { if (mine(ev, c)) grow(c, 1, 1); } } });
reg('AT_026', { triggers: { damage: (c, ev) => {
  if (ev.kind === 'minion' && ev.iid === c.source!.iid) dmg(c, { kind: 'hero', player: c.player }, ev.amount as number);
} } });
reg('AT_019', { deathrattle: (c) => { P.summon(c.state, c.player, 'AT_019'); } });
const fist = (c: Ctx) => { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) dmg(c, pick(c.state, ts), 4 + c.sd); };
reg('AT_022', { spell: fist, handTriggers: { discard: fist } });
reg('AT_025', { spell: (c) => {
  const foes = enemyMinions(c).filter((m) => !m.pendingDestroy);
  for (let i = 0; i < 2 && foes.length; i++) P.destroy(foes.splice(randInt(c.state, foes.length), 1)[0]);
  P.discardRandom(c.state, c.player, 2);
} });
reg('AT_023', { triggers: inspire((c) => {
  for (const p of [c.player, foe(c)]) {
    const m = P.randomFriendlyMinion(c.state, p, (x) => !x.pendingDestroy);
    if (m) P.destroy(m);
  }
}) });
reg('AT_027', {});
reg('AT_020', {});
reg('AT_132_WARLOCK', { heroPower: (c) => P.drawCards(c.state, c.player, 1) });

// ---------------- Warrior ----------------
reg('AT_071', { battlecry: (c) => { if (holdsDragon(c.state, c.player)) { grow(c, 1); c.source!.charge = true; } } });
reg('AT_068', { spell: (c) => { for (const m of friendlyMinions(c)) if (m.taunt) P.buff(m, 2, 2); refreshAll(c.state); } });
reg('AT_069', { battlecry: (c) => { const m = tm(c); if (m) m.taunt = true; } });
reg('AT_064', { spell: (c) => { spell(c, 3); P.gainArmor(c.state, c.player, 3); } });
reg('AT_065', { battlecry: (c) => { const w = c.state.players[c.player].weapon; if (w && friendlyMinions(c).some((m) => m.taunt)) w.durability += 1; } });
reg('AT_066', { triggers: inspire((c) => { const w = c.state.players[c.player].weapon; if (w) w.attack += 1; }) });
reg('AT_067', {});
reg('AT_130', { handTriggers: { draw: atOnce((c, ev: GameEvent, card: CardInstance) => {
  if (ev.iid === card.iid) for (const m of friendlyMinions(c)) P.damageMinion(c.state, m, 1, { player: c.player });
}) } });
reg('AT_072', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  for (let i = 0; i < 3; i++) {
    const next = pl.deck[0];
    P.drawCards(c.state, c.player, 1);
    if (!next || cardDef(next.cardId).type !== 'MINION' || !pl.hand.includes(next)) continue;
    const m = P.summon(c.state, c.player, next.cardId);
    if (!m) continue;
    pl.hand.splice(pl.hand.indexOf(next), 1);
    P.buff(m, next.handAttack ?? 0, next.handHealth ?? 0);
    refreshAll(c.state);
  }
} });

// ---------------- Upgraded hero powers ----------------
reg('AT_132_WARRIOR', { heroPower: (c) => P.gainArmor(c.state, c.player, 4) });
reg('AT_132_SHAMAN', { heroPower: (c) => { P.summon(c.state, c.player, TOTEM_CHOICES[c.choice ?? 0]); } });
reg('AT_132_SHAMANa', { triggers: { turnEnd: (c, ev) => { if (mine(ev, c)) for (const m of friendlyMinions(c)) P.healMinion(c.state, m, 1); } } });
reg('AT_132_ROGUE', { heroPower: (c) => daggers(c, 'AT_132_ROGUEt') });
reg('AT_132_PALADIN', { heroPower: (c) => { for (let i = 0; i < 2; i++) P.summon(c.state, c.player, RECRUIT); } });
reg('AT_132_HUNTER', { heroPower: (c) => {
  if (c.target) P.dealDamage(c.state, c.target, 3 + c.sd, { player: c.player });
  else P.damageHero(c.state, foe(c), 3 + c.sd, { player: c.player });
} });
reg('AT_132_DRUID', { heroPower: (c) => { c.state.players[c.player].heroAttack += 2; P.gainArmor(c.state, c.player, 2); } });
reg('AT_132_MAGE', { heroPower: (c) => { if (c.target) dmg(c, c.target, 2 + c.sd); } });
reg('AT_132_PRIEST', { heroPower: (c) => { if (c.target) P.heal(c.state, c.target, 4, { player: c.player }); } });
