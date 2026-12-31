import { costAuraDelta } from './aura';
import { choosesBoth, runChosen } from './both';
import { resolveSpell } from './cast';
import { cardDef } from './data';
import type { Ctx } from './effects/cards';
import { getScript, HERO_POWER_TARGETS } from './effects/index';
import { emit, log, processDeaths, arrived, react, trigger } from './events';
import { dress } from './hand';
import { canPay, pay } from './paying';
import { afterMinionPlayed, afterPowerUsed, counterSpell, redirectSpellTarget, secretPlayed } from './secrets';
import { powerCost, powerUsesAllowed } from './power';
import { findMinion, refreshAll, sameTarget, velenMult } from './state';
import { isElusive, PLAY_REQUIREMENTS, validTargets } from './targets';
import type { CardDef, CardInstance, GameState, Minion, PlayerId, Target } from './types';
import * as P from './effects/primitives';

// Brann Bronzebeard repeats Battlecries, weapons' included, but not Choose One or Combo. Nothing dies in between. A second
// transformation would find the first form gone, so those happen once.
const TRANSFORMS_ONCE = new Set(['VAN_EX1_564', 'GVG_108']);
function battlecry(def: CardDef, c: Ctx): void {
  const script = getScript(def.id);
  if (!script?.battlecry) return;
  const twice = (def.mechanics ?? []).includes('BATTLECRY') && !script.chooseOne && !TRANSFORMS_ONCE.has(def.id)
    && c.state.players[c.player].board.some((m) => m.cardId === 'LOE_077' && !m.silenced);
  for (let i = twice ? 2 : 1; i > 0; i--) runChosen(def.id, script.battlecry, c);
}

// Tunnel Trogg counts the crystals. A countered spell never gets here.
function overload(state: GameState, p: PlayerId, def: CardDef): void {
  if (!def.overload) return;
  state.players[p].overloadPending += def.overload;
  react(state, { type: 'overload', player: p, amount: def.overload });
}

const isSecret = (def: CardDef) => (def.mechanics ?? []).includes('SECRET');

// Djinni of Zephyrs repeats a spell on itself, last of all that answers it, if the spell's target is on its side by then,
// even dead or in the hand.
function djinnis(state: GameState, p: PlayerId, def: CardDef, aimed: Minion | undefined, c: Ctx, there: Minion[]): void {
  if (!aimed) return;
  for (const m of there) {
    const pl = state.players[p];
    if (aimed.owner !== p || m === aimed || m.silenced || !pl.board.includes(m)) continue;
    trigger(state, p, m.cardId, m.iid, () => {
      state.spellMult = velenMult(state, p);
      try {
        resolveSpell(def.id, { ...c, repeated: true, target: { kind: 'minion', iid: m.iid }, sd: pl.spellDamageTotal });
      } finally {
        state.spellMult = 1;
      }
    });
  }
}

export function effectiveCost(state: GameState, p: PlayerId, hand: CardInstance): number {
  const def = cardDef(hand.cardId);
  const pl = state.players[p];
  // Naga Sea Witch and Aviana set a cost, and only what came later still changes it. Iids give the order.
  const witch = pl.board.filter((m) => m.cardId === 'LOE_038' && !m.silenced).sort((a, b) => b.iid - a.iid)[0];
  const since = witch?.iid ?? -Infinity;
  const enemyTurnCounts = !witch || witch.summonedTurn !== state.turn; // Loatheb and Millhouse, played the turn before
  // A 1/1 copy made while she was there costs 1.
  const five = witch && !(hand.oneOne && hand.iid > since);
  let cost = (five ? 5 - (hand.costBefore ?? 0) : def.cost) + hand.costMod + costAuraDelta(state, p, hand.cardId, since, hand.iid > since);
  if (def.type === 'MINION') {
    if (pl.board.some((m) => m.cardId === 'AT_045' && !m.silenced && m.iid > since)) cost = 1; // Aviana
    const portals = pl.board.filter((m) => m.cardId === 'VAN_EX1_315' && !m.silenced && m.iid > since).length;
    if (portals > 0 && def.cost > 0) cost = Math.max(1, cost);
  } else if (def.type === 'SPELL') {
    if (enemyTurnCounts) cost += pl.spellsCostMore ?? 0;
    if (enemyTurnCounts && pl.enemySpellsCostZero) cost = 0;
    if (isSecret(def) && pl.nextSecretCostZero) cost = 0;
    if (pl.preparationActive) cost = Math.max(0, cost - 3);
  }
  return Math.max(0, cost);
}

export function canPlayCard(state: GameState, p: PlayerId, hand: CardInstance): boolean {
  if (state.phase !== 'PLAY' || state.active !== p) return false;
  const pl = state.players[p];
  const def = cardDef(hand.cardId);
  if (!canPay(pl, def, effectiveCost(state, p, hand))) return false;
  if (def.type === 'MINION' && pl.board.length >= 7) return false;
  if (isSecret(def) && (pl.secrets.includes(def.id) || pl.secrets.length >= 5)) return false;
  const req = PLAY_REQUIREMENTS[hand.cardId];
  if (req && !req(state, p)) return false;
  return true;
}

export function playCard(
  state: GameState, p: PlayerId, iid: number,
  target?: Target, choice?: number, position?: number,
): void {
  const pl = state.players[p];
  const hi = pl.hand.findIndex((h) => h.iid === iid);
  if (hi < 0) throw new Error('card not in hand');
  const hand = pl.hand[hi];
  if (!canPlayCard(state, p, hand)) throw new Error('card not playable');
  const def = cardDef(hand.cardId);
  const both = choosesBoth(state, p, hand.cardId);
  if (both) choice = undefined;
  const combo = pl.cardsPlayedThisTurn > 0;
  if (target) {
    const legal = validTargets(state, p, hand.cardId, { choice, combo, spell: def.type === 'SPELL' });
    if (!legal.some((t) => sameTarget(t, target))) throw new Error('illegal target');
  }
  const cost = effectiveCost(state, p, hand);
  pl.hand.splice(hi, 1);
  pay(state, p, def, cost);

  if (def.type === 'MINION') {
    const m = P.summon(state, p, hand.cardId, position, undefined, true);
    if (!m) throw new Error('board full');
    // Spent before the battlecry, so a Dragon Consort leaves its own discount for the next one.
    if (def.race === 'DRAGON') delete pl.dragonDiscount;
    dress(state, m, hand);
    // Every "whenever", on playing and then on summoning, comes before the Battlecry, and every "after" behind it.
    emit(state, { type: 'cardPlayed', player: p, cardId: hand.cardId, iid: m.iid, overload: def.overload ?? 0 });
    emit(state, { type: 'minionPlayed', player: p, cardId: hand.cardId, iid: m.iid });
    react(state, { type: 'minionSummoned', player: p, iid: m.iid, cardId: hand.cardId });
    processDeaths(state);
    battlecry(def, { state, player: p, target, choice, both, source: m, combo, sd: 0 });
    pl.cardsPlayedThisTurn += 1;
    pl.minionsPlayedThisTurn += 1;
    overload(state, p, def);
    processDeaths(state);
    afterMinionPlayed(state, p, m);
    const stayed = findMinion(state, m.iid);
    if (stayed) {
      react(state, { type: 'afterMinionPlayed', player: p, iid: stayed.iid, cardId: stayed.cardId });
      arrived(state, stayed.owner, stayed);
    }
  } else if (def.type === 'SPELL') {
    if (pl.preparationActive) pl.preparationActive = false;
    if (isSecret(def)) pl.nextSecretCostZero = false;
    pl.cardsPlayedThisTurn += 1;
    pl.spellsCastThisTurn += 1;
    for (let i = pl.lockAndLoad ?? 0; i > 0; i--) {
      const id = P.randomPoolCard(state, (d) => d.cardClass === 'HUNTER');
      if (id) P.addCardToHand(state, p, id);
    }
    emit(state, { type: 'cardPlayed', player: p, cardId: hand.cardId, overload: def.overload ?? 0 });
    emit(state, { type: 'spellCast', player: p, cardId: hand.cardId, target, cost });
    if (isSecret(def)) secretPlayed(state, p, hand.cardId);
    if (counterSpell(state, p)) {
      if (isSecret(def)) pl.secrets = pl.secrets.filter((id) => id !== hand.cardId);
      log(state, 'countered', { player: p, cardId: hand.cardId });
    } else if (isSecret(def)) {
      pl.spellsCastThisGame = (pl.spellsCastThisGame ?? 0) + 1;
      emit(state, { type: 'afterSpellCast', player: p, cardId: hand.cardId });
    } else {
      pl.spellsCastThisGame = (pl.spellsCastThisGame ?? 0) + 1;
      overload(state, p, def);
      // What the "whenever" effects killed is gone before the spell does anything.
      processDeaths(state);
      const t = redirectSpellTarget(state, p, target);
      const aimed = P.targetMinion(state, t);
      const c: Ctx = { state, player: p, target: t, choice, both, combo, sd: pl.spellDamageTotal };
      state.spellMult = velenMult(state, p);
      try {
        resolveSpell(hand.cardId, c);
      } finally {
        state.spellMult = 1;
      }
      const there = pl.board.filter((m) => m.cardId === 'LOE_053' && !m.pendingDestroy).sort((a, b) => a.iid - b.iid);
      emit(state, { type: 'afterSpellCast', player: p, cardId: hand.cardId });
      djinnis(state, p, def, aimed, c, there);
    }
  } else if (def.type === 'WEAPON') {
    P.equipWeapon(state, p, hand.cardId);
    emit(state, { type: 'cardPlayed', player: p, cardId: hand.cardId, overload: def.overload ?? 0 });
    processDeaths(state);
    battlecry(def, { state, player: p, target, choice, combo, sd: 0 });
    pl.cardsPlayedThisTurn += 1;
    overload(state, p, def);
  }
  refreshAll(state);
  processDeaths(state);
}

export function powerTargets(state: GameState, p: PlayerId): Target[] | null {
  const { heroPowerId, board } = state.players[p];
  // Steamwheedle Sniper lets Steady Shot pick a minion or the enemy hero.
  const sniper = (heroPowerId === 'VAN_HERO_05bp' || heroPowerId === 'AT_132_HUNTER') && board.some((m) => m.cardId === 'GVG_087' && !m.silenced);
  if (!HERO_POWER_TARGETS[heroPowerId] && !sniper) return null;
  const ts: Target[] = [];
  for (const pl of state.players) {
    for (const m of pl.board) {
      if (m.pendingDestroy || (m.stealth && m.owner !== p)) continue;
      if (isElusive(m)) continue;
      ts.push({ kind: 'minion', iid: m.iid });
    }
  }
  if (sniper) ts.push({ kind: 'hero', player: (1 - p) as PlayerId });
  else ts.push({ kind: 'hero', player: 0 }, { kind: 'hero', player: 1 });
  return ts;
}

export function canUsePower(state: GameState, p: PlayerId): boolean {
  if (state.phase !== 'PLAY' || state.active !== p) return false;
  const pl = state.players[p];
  if (pl.heroPowerUsed || pl.mana < powerCost(pl)) return false;
  const id = pl.heroPowerId;
  if (id === 'VAN_HERO_02bp') {
    if (pl.board.length >= 7) return false;
    const totems = ['VAN_CS2_050', 'VAN_CS2_051', 'VAN_CS2_052', 'VAN_NEW1_009'];
    if (totems.every((t) => pl.board.some((m) => m.cardId === t))) return false;
  }
  if (['VAN_HERO_04bp', 'OG_006b', 'VAN_EX1_tk33', 'AT_132_PALADIN', 'AT_132_SHAMAN'].includes(id) && pl.board.length >= 7) return false;
  return true;
}

export function usePower(state: GameState, p: PlayerId, target?: Target, choice?: number): void {
  if (!canUsePower(state, p)) throw new Error('hero power unusable');
  const pl = state.players[p];
  const pts = powerTargets(state, p);
  if (pts) {
    if (!target || !pts.some((t) => sameTarget(t, target))) throw new Error('illegal power target');
  }
  pl.mana -= powerCost(pl);
  delete pl.powerDiscount;
  pl.powerUses = (pl.powerUses ?? 0) + 1;
  pl.powerUsesGame = (pl.powerUsesGame ?? 0) + 1;
  pl.heroPowerUsed = pl.powerUses >= powerUsesAllowed(pl);
  const used = pl.heroPowerId;
  const held = new Set(pl.hand.map((h) => h.iid));
  // Fallen Hero adds to what a power deals.
  const ctx: Ctx = { state, player: p, target, choice, sd: pl.board.filter((m) => m.cardId === 'AT_003' && !m.silenced).length };
  state.spellMult = velenMult(state, p);
  try {
    getScript(used)?.heroPower?.(ctx);
  } finally {
    state.spellMult = 1;
  }
  // Wilfred Fizzlebang makes what the power draws free.
  if (pl.board.some((m) => m.cardId === 'AT_027' && !m.silenced)) {
    for (const h of pl.hand) if (!held.has(h.iid)) h.costMod = -cardDef(h.cardId).cost;
  }
  log(state, 'heroPower', { player: p, cardId: used });
  refreshAll(state);
  processDeaths(state);
  // Inspire answers once the power and its deaths are done.
  if (state.phase !== 'PLAY') return;
  emit(state, { type: 'inspire', player: p });
  afterPowerUsed(state, p);
  refreshAll(state);
  processDeaths(state);
}
