import { cardDef } from '../data';
import { destroyWeapon, emit, log, processDeaths, runDeathrattles } from '../events';
import { hasMechanic } from '../keywords';
import { pick, randInt } from '../rng';
import { allMinions, countRace, findMinion, health, refreshAll } from '../state';
import type { CardDef, CardInstance, GameEvent, Minion, PlayerId } from '../types';
import { dmg, enemyMinions, foe, friendlyMinions, reg, tm, type Ctx, atOnce } from './cards';
import * as P from './primitives';

// Goblins vs Gnomes, December 2014.

export const SPARE_PARTS = ['PART_001', 'PART_002', 'PART_003', 'PART_004', 'PART_005', 'PART_006', 'PART_007'];
const givePart = (c: Ctx, p: PlayerId = c.player) => P.addCardToHand(c.state, p, pick(c.state, SPARE_PARTS));

// Soul of the Forest and Ancestral Spirit are not counted yet.
const hasDeathrattle = (m: Minion) => !m.silenced && (hasMechanic(cardDef(m.cardId), 'DEATHRATTLE') || !!m.deathrattles?.length);
const race = (id: string) => cardDef(id).race;
const isMech = (m: Minion) => race(m.cardId) === 'MECHANICAL';
const mechs = (c: Ctx) => countRace(c.state, c.player, 'MECHANICAL', c.source);
const living = (m: Minion) => !m.pendingDestroy && health(m) > 0;

const giveRandom = (c: Ctx, filter: (d: CardDef) => boolean, costMod = 0) => {
  const id = P.randomPoolCard(c.state, filter);
  const hand = c.state.players[c.player].hand;
  if (!id || hand.length >= 10) return;
  P.addCardToHand(c.state, c.player, id);
  hand[hand.length - 1].costMod = costMod;
};
const summonRandom = (c: Ctx, filter: (d: CardDef) => boolean) => {
  const id = P.randomPoolCard(c.state, (d) => d.type === 'MINION' && filter(d));
  if (id) P.summon(c.state, c.player, id);
};

const pump = (c: Ctx, m: Minion, atk: number, hp: number) => { P.buff(m, atk, hp); refreshAll(c.state); };
const grow = (c: Ctx, atk: number, hp = 0) => pump(c, c.source!, atk, hp);
const onOwnTurn = (fn: (c: Ctx) => void) => (c: Ctx, ev: GameEvent) => { if (ev.player === c.player) fn(c); };

// Deals 1 damage at a time to random characters that can still be hit.
export function split(c: Ctx, shots: number, targets: () => Parameters<typeof dmg>[1][]): void {
  for (let i = 0; i < shots; i++) {
    const ts = targets().filter((t) => (t.kind === 'hero' ? c.state.players[t.player].hp > 0 : living(findMinion(c.state, t.iid)!)));
    if (!ts.length) return;
    dmg(c, pick(c.state, ts), 1);
  }
}

function hitRandomEnemy(c: Ctx, n: number): void {
  const ts = P.enemyCharacters(c.state, c.player);
  if (ts.length) dmg(c, pick(c.state, ts), n);
}

// The cards a draw added to the hand.
// The card drawn, and not what drawing it added: Chromaggus copies it before this effect changes it.
function drawn(c: Ctx): CardInstance[] {
  const pl = c.state.players[c.player];
  const held = new Set(pl.hand.map((h) => h.iid));
  P.drawCards(c.state, c.player, 1);
  return pl.hand.filter((h) => !held.has(h.iid)).slice(0, 1);
}

// ---------------- Spare Parts ----------------
reg('PART_001', { spell: (c) => { const m = tm(c); if (m) pump(c, m, 0, 1); } });
reg('PART_002', { spell: (c) => { const m = tm(c); if (m) P.returnToHand(c.state, m); } });
reg('PART_003', { spell: (c) => { const m = tm(c); if (m) m.taunt = true; } });
reg('PART_004', { spell: (c) => { const m = tm(c); if (m && !m.stealth) { m.stealth = true; m.tempStealth = true; } } });
reg('PART_005', { spell: (c) => c.target && P.freeze(c.state, c.target) });
reg('PART_006', { spell: (c) => { const m = tm(c); if (m) { const a = m.attack, h = health(m); P.setAttack(c.state, m, h - m.auraAttack); P.setHealth(c.state, m, a - m.auraHealth); } } });
reg('PART_007', { spell: (c) => { const m = tm(c); if (m) pump(c, m, 1, 0); } });

// ---------------- Neutral ----------------
reg('GVG_006', {});
reg('GVG_013', {});
reg('GVG_016', { triggers: { cardPlayed: (c, ev) => {
  if (ev.player === c.player) return;
  for (const card of c.state.players[c.player].deck.splice(0, 3)) log(c.state, 'burn', { player: c.player, cardId: card.cardId });
} } });
reg('GVG_044', {});
reg('GVG_064', {});
reg('GVG_065', {});
reg('GVG_067', { triggers: { spellCast: (c, ev) => { if (ev.player !== c.player) grow(c, 1); } } });
reg('GVG_068', { triggers: { spellCast: (c, ev) => { if (ev.player !== c.player) grow(c, 2); } } });
reg('GVG_069', { battlecry: (c) => P.healHero(c.state, c.player, 8) });
reg('GVG_070', {});
reg('GVG_071', {});
reg('GVG_074', { battlecry: (c) => {
  const theirs = c.state.players[foe(c)];
  const mine = c.state.players[c.player];
  if (!theirs.secrets.length) return;
  const i = randInt(c.state, theirs.secrets.length);
  const [id] = theirs.secrets.splice(i, 1);
  const known = theirs.ruledOut?.splice(i, 1)[0];
  // A secret its new owner already has, or has no room for, is destroyed.
  if (mine.secrets.includes(id) || mine.secrets.length >= 5) return;
  mine.secrets.push(id);
  if (mine.ruledOut || known?.length) (mine.ruledOut ??= [])[mine.secrets.length - 1] = known ?? [];
  log(c.state, 'secretStolen', { player: c.player, cardId: id });
} });
reg('GVG_075', { triggers: { minionSummoned: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid && race(ev.cardId as string) === 'PIRATE') hitRandomEnemy(c, 2); } } });
reg('GVG_076', { deathrattle: atOnce((c) => { for (const m of allMinions(c.state)) P.damageMinion(c.state, m, 2, { player: c.player }); }) });
reg('GVG_078', { deathrattle: (c) => { givePart(c, c.player); givePart(c, foe(c)); } });
reg('GVG_079', {});
reg('GVG_081', {});
reg('GVG_082', { deathrattle: (c) => givePart(c) });
reg('GVG_084', {});
reg('GVG_085', {});
reg('GVG_089', { triggers: { turnEnd: onOwnTurn((c) => { if (c.state.players[c.player].secrets.length) P.healHero(c.state, c.player, 4); }) } });
reg('GVG_090', { battlecry: (c) => split(c, 6, () => P.allCharacters(c.state).filter((t) => t.kind === 'hero' || t.iid !== c.source!.iid)) });
reg('GVG_091', {});
reg('GVG_092', { battlecry: (c) => {
  for (const card of drawn(c)) {
    if (cardDef(card.cardId).type !== 'MINION') continue;
    log(c.state, 'handTransform', { player: c.player, iid: card.iid, cardId: card.cardId, into: 'GVG_092t' });
    Object.assign(card, { cardId: 'GVG_092t', costMod: 0 });
  }
} });
reg('GVG_093', {});
reg('GVG_094', { triggers: { turnEnd: (c, ev) => {
  const p = ev.player as PlayerId;
  P.drawCards(c.state, p, Math.max(0, 3 - c.state.players[p].hand.length));
} } });
reg('GVG_095', {});
reg('GVG_096', { deathrattle: (c) => summonRandom(c, (d) => d.cost === 2) });
reg('GVG_097', { battlecry: (c) => { const n = enemyMinions(c).filter(hasDeathrattle).length; grow(c, n, n); } });
reg('GVG_098', {});
reg('GVG_099', { battlecry: (c) => { const m = P.randomEnemyMinion(c.state, c.player); if (m) dmg(c, { kind: 'minion', iid: m.iid }, 4); } });
reg('GVG_102', { battlecry: (c) => { if (mechs(c)) { grow(c, 1, 1); givePart(c); } } });
reg('GVG_103', { triggers: { turnStart: (c) => grow(c, 1) } });
reg('GVG_104', { triggers: { minionPlayed: (c, ev) => {
  if (ev.player !== c.player || ev.iid === c.source!.iid) return;
  const m = findMinion(c.state, ev.iid as number);
  if (m && m.attack === 1) pump(c, m, 2, 2);
} } });
reg('GVG_105', { deathrattle: (c) => summonRandom(c, (d) => d.cost === 4) });
reg('GVG_106', { triggers: { minionDies: (c, ev) => { if (ev.player === c.player && race(ev.cardId as string) === 'MECHANICAL') grow(c, 2, 2); } } });
reg('GVG_107', { battlecry: (c) => {
  for (const m of friendlyMinions(c)) {
    if (m === c.source) continue;
    const gift = pick(c.state, ['windfury', 'taunt', 'divineShield'] as const);
    m[gift] = true;
  }
} });
reg('GVG_108', { battlecry: (c) => {
  const m = tm(c);
  if (!m) return;
  const id = P.randomPoolCard(c.state, (d) => d.type === 'MINION' && d.cost === cardDef(m.cardId).cost);
  if (id) P.transform(c.state, m, id);
} });
reg('GVG_109', {});
reg('GVG_110', { battlecry: (c) => {
  const at = () => friendlyMinions(c).indexOf(c.source!);
  P.summon(c.state, c.player, 'GVG_110t', at());
  P.summon(c.state, c.player, 'GVG_110t', at() + 1);
} });
reg('GVG_110t', { deathrattle: (c) => hitRandomEnemy(c, 1 + randInt(c.state, 4)) });
reg('GVG_111', { triggers: { turnStart: onOwnTurn((c) => {
  const army = friendlyMinions(c).filter((m) => isMech(m) && living(m));
  if (army.length < 3 || !army.includes(c.source!)) return;
  for (const m of army) P.destroy(m);
  processDeaths(c.state);
  P.summon(c.state, c.player, 'GVG_111t');
}) } });
reg('GVG_111t', {});
reg('GVG_112', {});
reg('GVG_113', {});
// A random Legendary from the match's pool.
reg('GVG_114', { deathrattle: (c) => summonRandom(c, (d) => d.rarity === 'LEGENDARY') });
reg('GVG_115', { battlecry: (c) => givePart(c), deathrattle: (c) => givePart(c) });
reg('GVG_116', { triggers: { minionDies: (c, ev) => { if (ev.player !== c.player) P.summon(c.state, c.player, 'VAN_EX1_029'); } } });
reg('GVG_117', { triggers: { spellCast: (c, ev) => {
  if (ev.player === c.player && cardDef(ev.cardId as string).cost === 1) giveRandom(c, (d) => d.race === 'MECHANICAL');
} } });
reg('GVG_118', { triggers: { spellCast: (c, ev) => { if (ev.player !== c.player) P.summon(c.state, c.player, 'GVG_068'); } } });
reg('GVG_119', { battlecry: (c) => {
  for (const p of [c.player, foe(c)]) {
    const id = P.randomPoolCard(c.state, (d) => d.type === 'WEAPON');
    if (id) P.equipWeapon(c.state, p, id);
  }
} });
reg('GVG_120', { battlecry: (c) => { const m = tm(c); if (m && race(m.cardId) === 'BEAST') P.destroy(m); } });
reg('GVG_121', {});

// ---------------- Druid ----------------
reg('GVG_030', { chooseOne: true, battlecry: (c) => (c.choice === 1 ? grow(c, 0, 1) : grow(c, 1)) });
reg('GVG_031', { spell: (c) => {
  const m = tm(c);
  if (!m) return;
  const pl = c.state.players[m.owner];
  pl.board.splice(pl.board.indexOf(m), 1);
  P.shuffleIntoDeck(c.state, m.owner, m.cardId);
  refreshAll(c.state);
  log(c.state, 'shuffled', { iid: m.iid, player: m.owner, cardId: m.cardId });
} });
reg('GVG_032', { chooseOne: true, battlecry: (c) => {
  for (const p of [c.player, foe(c)]) if (c.choice === 1) P.drawCards(c.state, p, 1); else P.gainManaCrystal(c.state, p, 1);
} });
reg('GVG_033', { spell: (c) => {
  for (const t of P.allCharacters(c.state)) {
    const m = P.targetMinion(c.state, t);
    const missing = m ? m.damage : t.kind === 'hero' ? c.state.players[t.player].maxHp - c.state.players[t.player].hp : 0;
    if (missing > 0) P.heal(c.state, t, missing, { player: c.player });
  }
} });
reg('GVG_034', { triggers: { damage: (c, ev) => { if (ev.kind === 'minion' && ev.iid === c.source!.iid) givePart(c); } } });
reg('GVG_035', { deathrattle: (c) => P.shuffleIntoDeck(c.state, c.player, 'GVG_035') });
reg('GVG_041', { chooseOne: true, spell: (c) => {
  if (c.choice === 1) { const m = tm(c); if (m) { m.taunt = true; pump(c, m, 5, 5); } }
  else for (let i = 0; i < 5; i++) P.summon(c.state, c.player, 'VAN_CS2_231');
} });
reg('GVG_080', { battlecry: (c) => { if (countRace(c.state, c.player, 'BEAST', c.source)) P.transform(c.state, c.source!, 'GVG_080t'); } });
reg('GVG_080t', {});

// ---------------- Hunter ----------------
reg('GVG_017', { spell: (c) => { for (const card of drawn(c)) if (race(card.cardId) === 'BEAST') card.costMod -= 4; } });
reg('GVG_026', { spell: (c) => {
  for (const m of [...friendlyMinions(c)]) {
    const at = friendlyMinions(c).indexOf(m);
    if (at >= 0 && !m.silenced) runDeathrattles(c.state, m, at + 1);
  }
} });
reg('GVG_043', { battlecry: (c) => { const m = P.randomFriendlyMinion(c.state, c.player); if (m) pump(c, m, 1, 0); } });
reg('GVG_046', { battlecry: (c) => grow(c, countRace(c.state, c.player, 'BEAST', c.source)) });
reg('GVG_048', { battlecry: (c) => { for (const m of friendlyMinions(c)) if (m !== c.source && isMech(m)) pump(c, m, 2, 0); } });
reg('GVG_049', { triggers: { damage: (c, ev) => { if (ev.kind === 'minion' && ev.iid === c.source!.iid) grow(c, c.source!.attack); } } });
reg('GVG_073', { spell: atOnce((c) => { const n = 3 + c.sd; if (c.target) dmg(c, c.target, n); dmg(c, { kind: 'hero', player: foe(c) }, n); }) });
reg('GVG_087', {});

// ---------------- Mage ----------------
reg('GVG_001', { spell: (c) => { const m = P.randomEnemyMinion(c.state, c.player); if (m) dmg(c, { kind: 'minion', iid: m.iid }, 4 + c.sd); } });
reg('GVG_002', { triggers: { damage: (c, ev) => { if (ev.sourceIid === c.source!.iid) P.freeze(c.state, ev.kind === 'minion' ? { kind: 'minion', iid: ev.iid as number } : { kind: 'hero', player: ev.player as PlayerId }); } } });
reg('GVG_003', { spell: (c) => giveRandom(c, (d) => d.type === 'MINION', -3) });
reg('GVG_004', { battlecry: (c) => { if (mechs(c)) split(c, 4, () => P.enemyCharacters(c.state, c.player)); } });
reg('GVG_005', { spell: (c) => { for (const m of friendlyMinions(c)) P.addCardToHand(c.state, c.player, m.cardId); } });
// Hand draws during the mulligan do not set it off.
reg('GVG_007', { handTriggers: { draw: atOnce((c, ev, card) => {
  if (ev.iid !== card.iid || c.state.phase !== 'PLAY') return;
  for (const t of P.allCharacters(c.state)) P.dealDamage(c.state, t, 2, { player: c.player });
}) } });
reg('GVG_122', {});
reg('GVG_123', {});

// ---------------- Paladin ----------------
reg('GVG_057', { spell: (c) => { P.healHero(c.state, c.player, 4); c.state.players[c.player].heroAttack += 2; } });
reg('GVG_058', {});
reg('GVG_059', { battlecry: (c) => { const m = P.randomFriendlyMinion(c.state, c.player); if (m) { m.divineShield = true; m.taunt = true; } } });
reg('GVG_060', { battlecry: (c) => { for (const m of friendlyMinions(c)) if (m.cardId === 'VAN_CS2_101t') pump(c, m, 2, 2); } });
reg('GVG_061', { spell: (c) => { for (let i = 0; i < 3; i++) P.summon(c.state, c.player, 'VAN_CS2_101t'); P.equipWeapon(c.state, c.player, 'VAN_CS2_091'); } });
reg('GVG_062', { triggers: { minionSummoned: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid && race(ev.cardId as string) === 'MECHANICAL') c.source!.divineShield = true; } } });
reg('GVG_063', { handTriggers: { minionDies: (c, ev, card) => { if (ev.player === c.player) card.handAttack = (card.handAttack ?? 0) + 1; } } });
reg('GVG_101', { battlecry: atOnce((c) => { for (const m of allMinions(c.state)) if (hasDeathrattle(m)) dmg(c, { kind: 'minion', iid: m.iid }, 2); }) });

// ---------------- Priest ----------------
reg('GVG_008', { spell: atOnce((c) => {
  const hits = allMinions(c.state).map((m) => [m, m.attack] as const);
  for (const [m, attack] of hits) if (attack > 0) P.damageMinion(c.state, m, attack + c.sd, { player: c.player });
}) });
reg('GVG_009', { battlecry: atOnce((c) => { for (const p of [foe(c), c.player]) dmg(c, { kind: 'hero', player: p }, 3); }) });
reg('GVG_010', { spell: (c) => { const m = tm(c); if (m) { m.spellDamage += 1; pump(c, m, 2, 4); } } });
reg('GVG_011', { battlecry: (c) => { const m = tm(c); if (m) { P.tempBuff(m, -2); refreshAll(c.state); } } });
reg('GVG_012', { spell: (c) => {
  if (!c.target) return;
  P.heal(c.state, c.target, 3, { player: c.player });
  const m = P.targetMinion(c.state, c.target);
  const hurt = m ? living(m) && m.damage > 0 : c.target.kind === 'hero' && c.state.players[c.target.player].hp < c.state.players[c.target.player].maxHp;
  if (hurt) P.summon(c.state, c.player, 'VAN_EX1_001');
} });
reg('GVG_014', { battlecry: (c) => {
  const m = tm(c);
  if (!m) return;
  const mine = health(c.source!), theirs = health(m);
  P.setHealth(c.state, c.source!, theirs - c.source!.auraHealth);
  P.setHealth(c.state, m, mine - m.auraHealth);
} });
reg('GVG_072', { triggers: { heal: (c) => hitRandomEnemy(c, 1) } });
reg('GVG_083', { battlecry: (c) => { const m = tm(c); if (m && isMech(m)) pump(c, m, 0, 4); } });

// ---------------- Rogue ----------------
reg('GVG_022', { spell: (c) => {
  const w = c.state.players[c.player].weapon;
  if (w) w.attack += 3;
  if (c.combo) { const m = P.randomFriendlyMinion(c.state, c.player); if (m) pump(c, m, 3, 0); }
} });
reg('GVG_023', { battlecry: (c) => { const w = c.state.players[c.player].weapon; if (w) w.attack += 1; } });
reg('GVG_024', {});
reg('GVG_025', { triggers: { minionSummoned: (c, ev) => { if (ev.player === c.player && ev.iid !== c.source!.iid && race(ev.cardId as string) === 'PIRATE') c.source!.stealth = true; } } });
reg('GVG_027', { triggers: { turnEnd: onOwnTurn((c) => { const m = P.randomFriendlyMinion(c.state, c.player, (x) => x !== c.source && isMech(x)); if (m) pump(c, m, 2, 2); }) } });
reg('GVG_028', { triggers: { spellCast: (c, ev) => {
  if (ev.player === c.player || ev.cardId === 'GVG_028t') return;
  P.addCardToHand(c.state, c.player, ev.cardId as string);
  P.addCardToHand(c.state, ev.player as PlayerId, 'GVG_028t');
} } });
reg('GVG_028t', { spell: (c) => P.tempMana(c.state, c.player, 1) });
reg('GVG_047', { spell: (c) => {
  const m = P.randomEnemyMinion(c.state, c.player);
  if (m) P.destroy(m);
  if (c.combo) destroyWeapon(c.state, foe(c));
} });
reg('GVG_088', {});

// ---------------- Shaman ----------------
reg('GVG_029', { spell: (c) => {
  for (const p of [c.player, foe(c)]) {
    const pl = c.state.players[p];
    const minions = pl.hand.filter((h) => cardDef(h.cardId).type === 'MINION');
    if (!minions.length || pl.board.length >= 7) continue;
    const card = pick(c.state, minions);
    pl.hand.splice(pl.hand.indexOf(card), 1);
    P.summon(c.state, p, card.cardId);
  }
} });
reg('GVG_036', { deathrattle: (c) => { const m = P.randomFriendlyMinion(c.state, c.player, (x) => isMech(x) && living(x)); if (m) pump(c, m, 2, 2); } });
reg('GVG_037', {});
reg('GVG_038', { spell: (c) => c.target && dmg(c, c.target, 3 + randInt(c.state, 4) + c.sd) });
reg('GVG_039', { triggers: { turnEnd: onOwnTurn((c) => P.healHero(c.state, c.player, 4)) } });
reg('GVG_040', { triggers: { minionDies: (c, ev) => { if (ev.player === c.player && race(ev.cardId as string) === 'MURLOC') P.drawCards(c.state, c.player, 1); } } });
reg('GVG_042', { battlecry: (c) => { for (let i = 0; i < 4; i++) giveRandom(c, (d) => d.race === 'MURLOC'); } });
reg('GVG_066', {});

// ---------------- Warlock ----------------
reg('GVG_015', { spell: (c) => c.target && dmg(c, c.target, 3 + c.sd) });
reg('GVG_018', { triggers: { damage: (c, ev) => { if (ev.sourceIid === c.source!.iid) P.healHero(c.state, c.player, ev.amount as number); } } });
reg('GVG_019', { spell: (c) => {
  const m = tm(c);
  if (!m) return;
  if (m.owner === c.player && race(m.cardId) === 'DEMON') pump(c, m, 5, 5);
  else dmg(c, c.target!, 5 + c.sd);
} });
reg('GVG_020', { triggers: { turnEnd: onOwnTurn((c) => {
  const ts = allMinions(c.state).filter((m) => !isMech(m) && living(m));
  if (ts.length) dmg(c, { kind: 'minion', iid: pick(c.state, ts).iid }, 2);
}) } });
reg('GVG_021', {});
reg('GVG_045', { spell: (c) => {
  const m = tm(c);
  if (!m) return;
  const dealt = P.damageMinion(c.state, m, 2 + randInt(c.state, 3) + c.sd, { player: c.player });
  for (let i = 0; i < dealt; i++) P.summon(c.state, c.player, 'GVG_045t');
} });
reg('GVG_045t', {});
reg('GVG_077', { triggers: { turnEnd: (c) => { if (friendlyMinions(c).length === 1) P.destroy(c.source!); } } });
reg('GVG_100', { triggers: { damage: (c, ev) => { if (ev.kind === 'hero' && ev.player === c.player && c.state.active === c.player) grow(c, 2, 2); } } });

// ---------------- Warrior ----------------
reg('GVG_050', { spell: (c) => {
  for (let i = 0; i < 100; i++) {
    const ts = allMinions(c.state).filter((m) => living(m) && !m.immune);
    if (!ts.length) return;
    const m = pick(c.state, ts);
    dmg(c, { kind: 'minion', iid: m.iid }, 1 + c.sd);
    if (!living(m)) return;
  }
} });
reg('GVG_051', {});
reg('GVG_052', { spell: (c) => { const m = tm(c); if (m) P.destroy(m); } });
reg('GVG_053', { battlecry: (c) => P.gainArmor(c.state, c.player, 5) });
reg('GVG_054', {});
reg('GVG_055', { battlecry: (c) => { const m = tm(c); if (m && isMech(m)) pump(c, m, 2, 2); } });
reg('GVG_056', { battlecry: (c) => P.shuffleIntoDeck(c.state, foe(c), 'GVG_056t') });
// The Mine goes off as soon as it is drawn, and another card is drawn in its place.
reg('GVG_056t', { handTriggers: { draw: (c, ev, card) => {
  if (ev.iid !== card.iid) return;
  const hand = c.state.players[c.player].hand;
  hand.splice(hand.indexOf(card), 1);
  emit(c.state, { type: 'explode', player: c.player, cardId: card.cardId, iid: card.iid });
  P.damageHero(c.state, c.player, 10, { player: c.player }, true);
  P.drawCards(c.state, c.player, 1);
} } });
reg('GVG_086', { triggers: { armor: (c, ev) => { if (ev.player === c.player) grow(c, 1); } } });
