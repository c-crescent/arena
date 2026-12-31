import { cardDef, poolCards } from '../data';
import { bySpell, destroyWeapon, emit, log, runDeathrattles, runHeroDamageHooks, arrived, together, discarded, react } from '../events';
import { applyPrintedKeywords, hasMechanic } from '../keywords';
import { pick, randInt } from '../rng';
import {
  allMinions, createMinion, findMinion, health, heroImmune, other, refreshAll,
} from '../state';
import { drawnDiscount } from '../transforming';
import type { CardDef, GameState, Minion, PlayerId, Target } from '../types';

export interface Source { player: PlayerId; iid?: number; }

// Betrayal's damage has a minion as its source, so it is not the spell's.
const fromSpell = (src?: Source) => (bySpell() && src && src.iid === undefined ? { spell: true } : {});

export function targetMinion(state: GameState, t?: Target): Minion | undefined {
  return t?.kind === 'minion' ? findMinion(state, t.iid) : undefined;
}

export function damageMinion(state: GameState, m: Minion, amount: number, src?: Source, raw = false): number {
  if (!raw) amount *= state.spellMult;
  if (amount <= 0 || m.immune) return 0;
  if (m.divineShield) { m.divineShield = false; log(state, 'shield', { iid: m.iid }); return 0; }
  let effective = amount;
  if (state.players[m.owner].shoutActive) effective = Math.min(amount, Math.max(0, health(m) - 1));
  m.damage += effective;
  emit(state, { type: 'damage', kind: 'minion', iid: m.iid, player: m.owner, amount, sourcePlayer: src?.player, sourceIid: src?.iid, ...fromSpell(src) });
  if (health(m) <= 0) m.pendingDestroy = true;
  return amount;
}

export function damageHero(state: GameState, p: PlayerId, amount: number, src?: Source, raw = false): number {
  if (!raw) amount *= state.spellMult;
  const pl = state.players[p];
  if (amount <= 0 || heroImmune(pl)) return 0;
  amount = runHeroDamageHooks(state, p, amount);
  if (amount <= 0 || heroImmune(pl)) return 0;
  const absorbed = Math.min(pl.armor, amount);
  pl.armor -= absorbed;
  const rest = amount - absorbed;
  pl.hp -= rest;
  emit(state, { type: 'damage', kind: 'hero', player: p, amount, sourcePlayer: src?.player, sourceIid: src?.iid, ...fromSpell(src) });
  return amount;
}

export function dealDamage(state: GameState, t: Target, amount: number, src?: Source): number {
  if (t.kind === 'hero') return damageHero(state, t.player, amount, src);
  const m = targetMinion(state, t);
  return m ? damageMinion(state, m, amount, src) : 0;
}

// Auchenai Soulpriest, and Embrace the Shadow for a turn.
const healingHurts = ({ players, active }: GameState) => players[active].healingHurts || players[active].board.some((x) => x.cardId === 'VAN_EX1_591' && !x.silenced);

export function healMinion(state: GameState, m: Minion, amount: number, src?: Source): void {
  amount *= state.spellMult;
  if (healingHurts(state)) {
    damageMinion(state, m, amount, src, true);
    return;
  }
  const healed = Math.min(m.damage, amount);
  if (healed > 0) {
    m.damage -= healed;
    emit(state, { type: 'heal', kind: 'minion', iid: m.iid, player: m.owner, amount: healed, sourcePlayer: src?.player });
  }
}

export function healHero(state: GameState, p: PlayerId, amount: number, src?: Source): void {
  amount *= state.spellMult;
  const pl = state.players[p];
  if (healingHurts(state)) {
    damageHero(state, p, amount, src, true);
    return;
  }
  const healed = Math.min(pl.maxHp - pl.hp, amount);
  if (healed > 0) {
    pl.hp += healed;
    emit(state, { type: 'heal', kind: 'hero', player: p, amount: healed, sourcePlayer: src?.player });
  }
}

export function heal(state: GameState, t: Target, amount: number, src?: Source): void {
  if (t.kind === 'hero') healHero(state, t.player, amount, src);
  else { const m = targetMinion(state, t); if (m) healMinion(state, m, amount, src); }
}

export function drawCards(state: GameState, p: PlayerId, n: number, costMod = 0): void {
  const pl = state.players[p];
  for (let i = 0; i < n; i++) {
    if (pl.deck.length === 0) {
      pl.fatigue += 1;
      damageHero(state, p, pl.fatigue, { player: p }, true);
      log(state, 'fatigue', { player: p, amount: pl.fatigue });
      continue;
    }
    const card = pl.deck.shift()!;
    if (pl.hand.length >= 10) { log(state, 'burn', { player: p, cardId: card.cardId }); continue; }
    card.costMod += costMod - drawnDiscount(pl, card.cardId);
    pl.hand.push(card);
    emit(state, { type: 'draw', player: p, cardId: card.cardId, iid: card.iid });
  }
}

function clearEnchantments(m: Minion): void {
  m.buffAttack = 0; m.buffHealth = 0; m.tempAttack = 0;
  m.soulOfForest = 0; m.ancestralSpirit = 0; m.wisdom = [];
  m.corruption = false; m.dieAtTurnEnd = false; m.tempStealth = false;
  delete m.glory; delete m.tempWindfury; delete m.deathrattles;
}

export function copyMinion(m: Minion, from: Minion): void {
  const { iid, owner, auraAttack, auraHealth, frozen, attacksThisTurn, summonedTurn, borrowedFrom } = m;
  Object.assign(m, structuredClone(from), { iid, owner, auraAttack, auraHealth, frozen, attacksThisTurn, summonedTurn, borrowedFrom, echo: false });
  if (!from.deathrattles) delete m.deathrattles;
}

// A minion played from hand is logged at once, but `held` leaves what answers its arrival to the caller.
export function summon(state: GameState, p: PlayerId, cardId: string, position?: number, copyOf?: Minion, held = false): Minion | null {
  const pl = state.players[p];
  if (pl.board.length >= 7) return null;
  const m = createMinion(state, cardId, p, position);
  if (copyOf) copyMinion(m, copyOf);
  refreshAll(state);
  const arrival = { type: 'minionSummoned', player: p, iid: m.iid, cardId };
  if (held) state.log.push(arrival);
  else { emit(state, arrival); arrived(state, p, m); }
  return m;
}

export function buff(m: Minion, atk: number, hp: number): void {
  m.buffAttack += atk;
  m.buffHealth += hp;
}

export function tempBuff(m: Minion, atk: number): void {
  m.tempAttack += atk;
}

// The Deathrattle of the card with this id, which needs a script, on top of any the minion has.
export function giveDeathrattle(m: Minion, cardId: string): void {
  (m.deathrattles ??= []).push(cardId);
}

// The most Unearthed Raptor has been able to copy since the week it came out.
const MOST_COPIED = 16;

// Adds all of another minion's Deathrattles, its own and those it was given.
export function copyDeathrattles(m: Minion, from: Minion): void {
  if (from.silenced) return;
  const printed = hasMechanic(cardDef(from.cardId), 'DEATHRATTLE') ? [from.cardId] : [];
  for (const id of [...printed, ...(from.deathrattles ?? [])].slice(0, MOST_COPIED)) giveDeathrattle(m, id);
  m.soulOfForest += from.soulOfForest;
  m.ancestralSpirit += from.ancestralSpirit;
}

// Sets off a living minion's Deathrattles. What they summon appears to its right.
export function triggerDeathrattles(state: GameState, m: Minion): void {
  if (!m.silenced) runDeathrattles(state, m, state.players[m.owner].board.indexOf(m) + 1);
}

export function destroy(m: Minion): void {
  m.pendingDestroy = true;
}

export function silence(state: GameState, m: Minion): void {
  m.silenced = true;
  clearEnchantments(m);
  // Attack and Health set by a card (Hunter's Mark, Equality, Aldor Peacekeeper, Inner Fire, Crazed Alchemist)
  // are enchantments too, so Silence restores the printed stats. A transformed minion keeps its form's.
  const def = cardDef(m.cardId);
  m.baseAttack = def.attack ?? 0;
  m.baseHealth = def.health ?? 1;
  m.taunt = false; m.charge = false; m.divineShield = false; m.stealth = false;
  m.windfury = false; m.frozen = false; m.cannotAttack = false; m.spellDamage = 0;
  refreshAll(state);
}

export function returnToHand(state: GameState, m: Minion, costMod = 0): void {
  const pl = state.players[m.owner];
  if (pl.hand.length >= 10) { destroy(m); return; }
  const i = pl.board.indexOf(m);
  if (i >= 0) pl.board.splice(i, 1);
  pl.hand.push({ iid: state.nextIid++, cardId: m.cardId, costMod });
  refreshAll(state);
  log(state, 'return', { iid: m.iid, player: m.owner });
}

export function discardRandom(state: GameState, p: PlayerId, n: number): void {
  const pl = state.players[p];
  for (let i = 0; i < n && pl.hand.length > 0; i++) {
    const idx = randInt(state, pl.hand.length);
    const [c] = pl.hand.splice(idx, 1);
    emit(state, { type: 'discard', player: p, cardId: c.cardId });
    discarded(state, p, c);
  }
}

export function gainArmor(state: GameState, p: PlayerId, n: number): void {
  state.players[p].armor += n;
  emit(state, { type: 'armor', player: p, amount: n });
}

export function equipWeapon(state: GameState, p: PlayerId, cardId: string): void {
  const def = cardDef(cardId);
  destroyWeapon(state, p);
  state.players[p].weapon = { cardId, attack: def.attack ?? 0, durability: def.durability ?? 0 };
  log(state, 'weapon', { player: p, cardId });
  react(state, { type: 'equip', player: p, cardId });
}

export function freeze(state: GameState, t: Target): void {
  if (t.kind === 'hero') state.players[t.player].heroFrozen = true;
  else { const m = targetMinion(state, t); if (m) m.frozen = true; }
}

export function tempMana(state: GameState, p: PlayerId, n: number): void {
  const pl = state.players[p];
  const gained = Math.min(n, Math.max(0, 10 - pl.mana));
  pl.tempMana += gained;
  pl.mana += gained;
}

export function gainManaCrystal(state: GameState, p: PlayerId, n: number): void {
  const pl = state.players[p];
  for (let i = 0; i < n; i++) {
    if (pl.maxMana < 10) { pl.maxMana += 1; pl.mana = Math.min(10, pl.mana + 1); }
  }
}

export function transform(state: GameState, m: Minion, newCardId: string): void {
  const def = cardDef(newCardId);
  m.cardId = newCardId;
  m.baseAttack = def.attack ?? 0;
  m.baseHealth = def.health ?? 1;
  clearEnchantments(m);
  m.damage = 0; m.silenced = false; m.pendingDestroy = false; m.frozen = false;
  applyPrintedKeywords(m, def);
  refreshAll(state);
  log(state, 'transform', { iid: m.iid, into: newCardId });
}

export function setAttack(state: GameState, m: Minion, value: number): void {
  m.baseAttack = value; m.buffAttack = 0; m.tempAttack = 0;
  refreshAll(state);
}

export function setHealth(state: GameState, m: Minion, value: number): void {
  m.baseHealth = value; m.buffHealth = 0; m.damage = 0;
  refreshAll(state);
}

export function steal(state: GameState, m: Minion, newOwner: PlayerId): void {
  if (state.players[newOwner].board.length >= 7) { destroy(m); return; }
  const old = state.players[m.owner];
  old.board.splice(old.board.indexOf(m), 1);
  m.owner = newOwner;
  m.attacksThisTurn = 0;
  m.summonedTurn = state.turn;
  state.players[newOwner].board.push(m);
  refreshAll(state);
  log(state, 'steal', { iid: m.iid, to: newOwner });
}

export function addCardToHand(state: GameState, p: PlayerId, cardId: string): void {
  const pl = state.players[p];
  if (pl.hand.length < 10) pl.hand.push({ iid: state.nextIid++, cardId, costMod: 0 });
}

export function randomEnemyMinion(state: GameState, p: PlayerId, filter?: (m: Minion) => boolean): Minion | undefined {
  const foes = state.players[other(p)].board.filter((m) => !m.immune && !m.pendingDestroy && (!filter || filter(m)));
  return foes.length ? pick(state, foes) : undefined;
}

export function randomFriendlyMinion(state: GameState, p: PlayerId, filter?: (m: Minion) => boolean): Minion | undefined {
  const mine = state.players[p].board.filter((m) => !filter || filter(m));
  return mine.length ? pick(state, mine) : undefined;
}

export function enemyCharacters(state: GameState, p: PlayerId): Target[] {
  const foe = other(p);
  const ts: Target[] = state.players[foe].board.filter((m) => !m.immune && !m.pendingDestroy).map((m) => ({ kind: 'minion', iid: m.iid }));
  if (!heroImmune(state.players[foe]) && state.players[foe].hp > 0) ts.push({ kind: 'hero', player: foe });
  return ts;
}

export function allCharacters(state: GameState): Target[] {
  const ts: Target[] = allMinions(state).map((m) => ({ kind: 'minion', iid: m.iid }));
  ts.push({ kind: 'hero', player: 0 }, { kind: 'hero', player: 1 });
  return ts;
}

export function shuffleIntoDeck(state: GameState, p: PlayerId, cardId: string): void {
  const pl = state.players[p];
  pl.deck.splice(randInt(state, pl.deck.length + 1), 0, { iid: state.nextIid++, cardId, costMod: 0 });
}

// A random collectible card from the match's pool, so a Classic match never makes a card from a later set.
export function poolIds(state: GameState, filter: (d: CardDef) => boolean): string[] {
  return poolCards(state.pool).filter(filter).map((d) => d.id);
}

export function randomPoolCard(state: GameState, filter: (d: CardDef) => boolean): string | undefined {
  const ids = poolCards(state.pool).filter(filter);
  return ids.length ? pick(state, ids).id : undefined;
}

export { together };
