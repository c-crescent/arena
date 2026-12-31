import { hasChargeAura } from './aura';
import { cardDef } from './data';
import { getScript } from './effects/index';
import { destroyWeapon, emit, processDeaths, react, trigger } from './events';
import { attacksAllowed, hasMechanic } from './keywords';
import { afterHeroAttacked, beforeAttack } from './secrets';
import { allMinions, findMinion, neighbours, other, sameTarget, weaponAttack } from './state';
import { nextRandom, pick } from './rng';
import type { GameState, Minion, PlayerId, Target } from './types';
import * as P from './effects/primitives';

// Silithid Swarmer waits for its hero to attack.
const heldBack = (state: GameState, m: Minion) => m.cardId === 'OG_034' && !m.silenced && state.players[m.owner].heroAttacksThisTurn === 0;

export function canMinionAttack(state: GameState, m: Minion): boolean {
  if (m.owner !== state.active || state.phase !== 'PLAY') return false;
  if (m.attack <= 0 || m.frozen || m.cannotAttack || m.pendingDestroy) return false;
  if (heldBack(state, m)) return false;
  if (m.attacksThisTurn >= attacksAllowed(m, cardDef(m.cardId))) return false;
  if (m.summonedTurn === state.turn && !m.charge && m.borrowedFrom < 0 && !hasChargeAura(state, m)) return false;
  return true;
}

export function heroAttackValue(state: GameState, p: PlayerId): number {
  return state.players[p].heroAttack + weaponAttack(state, p);
}

export function canHeroAttack(state: GameState, p: PlayerId): boolean {
  const pl = state.players[p];
  if (p !== state.active || state.phase !== 'PLAY' || pl.heroFrozen) return false;
  if (heroAttackValue(state, p) <= 0) return false;
  const wf = pl.weapon !== null && (cardDef(pl.weapon.cardId).mechanics ?? []).includes('WINDFURY');
  return pl.heroAttacksThisTurn < (wf ? 2 : 1);
}

export function attackTargets(state: GameState, p: PlayerId, attacker?: Minion | null): Target[] {
  const foe = other(p);
  const board = state.players[foe].board.filter((m) => !m.pendingDestroy);
  const taunts = board.filter((m) => m.taunt && !m.stealth);
  const pool = taunts.length ? taunts : board.filter((m) => !m.stealth);
  const ts: Target[] = pool.map((m) => ({ kind: 'minion', iid: m.iid }));
  // Icehowl cannot attack heroes.
  if (taunts.length === 0 && !(attacker?.cardId === 'AT_125' && !attacker.silenced)) ts.push({ kind: 'hero', player: foe });
  return ts;
}

export function resolveAttack(state: GameState, p: PlayerId, attackerIid: number | 'hero', target: Target): void {
  if (state.phase !== 'PLAY' || state.active !== p) throw new Error('not your turn');
  const attacker = attackerIid === 'hero' ? null : findMinion(state, attackerIid) ?? null;
  if (attackerIid !== 'hero' && (!attacker || !canMinionAttack(state, attacker))) throw new Error('minion cannot attack');
  if (attackerIid === 'hero' && !canHeroAttack(state, p)) throw new Error('hero cannot attack');
  if (!attackTargets(state, p, attacker).some((t) => sameTarget(t, target))) throw new Error('illegal attack target');

  if (attacker) {
    attacker.attacksThisTurn += 1;
    attacker.stealth = false;
    attacker.tempStealth = false;
  } else {
    state.players[p].heroAttacksThisTurn += 1;
  }

  target = misfire(state, p, attacker, target);
  target = beforeAttack(state, p, attacker, target);
  const attackerGone = () => attacker !== null && !findMinion(state, attacker.iid);
  if (attackerGone()) { processDeaths(state); return; }
  emit(state, { type: 'attack', player: p, attacker: attackerIid, target });
  const weaponId = state.players[p].weapon?.cardId;
  for (const caster of attacker?.glory ?? []) P.healHero(state, caster, 4);
  if (attacker) for (const drawer of attacker.wisdom) P.drawCards(state, drawer, 1);
  else if (weaponId) {
    const { onAttack } = getScript(weaponId) ?? {};
    if (onAttack) trigger(state, p, weaponId, undefined, () => onAttack({ state, player: p, sd: 0 }));
  }

  processDeaths(state);
  const defMinion = target.kind === 'minion' ? findMinion(state, target.iid) : undefined;
  if (state.phase !== 'PLAY' || attackerGone() || (target.kind === 'minion' && !defMinion)) return;
  const defPlayer = target.kind === 'hero' ? target.player : other(p);
  const atkValue = attacker ? attacker.attack : heroAttackValue(state, p);

  const pl = state.players[p];
  const longbow = attacker === null && pl.weapon?.cardId === 'VAN_DS1_188';
  const wasImmune = pl.heroImmune;
  if (longbow) pl.heroImmune = true;

  const defValue = defMinion?.attack ?? 0;
  // Foe Reaper 4000 hits the defender's neighbours too.
  const beside = attacker && defMinion && !attacker.silenced && ['GVG_113', 'AT_067'].includes(attacker.cardId) ? neighbours(state, defMinion) : [];
  P.together(state, () => {
    if (attacker && defMinion) {
      for (const m of beside) P.damageMinion(state, m, atkValue, { player: p, iid: attacker.iid });
      P.damageMinion(state, defMinion, atkValue, { player: p, iid: attacker.iid });
      P.damageMinion(state, attacker, defValue, { player: defMinion.owner, iid: defMinion.iid });
    } else if (attacker) {
      P.damageHero(state, defPlayer, atkValue, { player: p, iid: attacker.iid });
    } else if (defMinion) {
      P.damageMinion(state, defMinion, atkValue, { player: p });
      P.damageHero(state, p, defValue, { player: defMinion.owner, iid: defMinion.iid });
    } else {
      P.damageHero(state, defPlayer, atkValue, { player: p });
    }
  });
  if (longbow) pl.heroImmune = wasImmune;
  if (attacker && defMinion?.pendingDestroy) react(state, { type: 'attackKill', player: p, attacker: attacker.iid, iid: defMinion.iid });

  if (attacker === null && pl.weapon) {
    const w = pl.weapon;
    if (w.cardId === 'VAN_EX1_411' && defMinion) {
      w.attack -= 1;
      if (w.attack <= 0) destroyWeapon(state, p);
    } else {
      w.durability -= 1;
      if (w.durability <= 0) destroyWeapon(state, p);
    }
  }
  if (target.kind === 'hero') afterHeroAttacked(state, target.player);
  processDeaths(state);
}

// A card with the MISFIRE mechanic (a minion, or the attacking hero's weapon) has a 50% chance to attack another
// enemy character instead, chosen at random among the rest, ignoring Taunt and Stealth. Dying minions are left out.
// Mogor the Ogre gives every minion that chance. It does not stack.
function misfire(state: GameState, p: PlayerId, attacker: Minion | null, target: Target): Target {
  const id = attacker ? (attacker.silenced ? null : attacker.cardId) : state.players[p].weapon?.cardId;
  const mogor = attacker !== null && allMinions(state).some((m) => m.cardId === 'GVG_112' && !m.silenced);
  if (!mogor && (!id || !hasMechanic(cardDef(id), 'MISFIRE'))) return target;
  const foe = other(p);
  const others: Target[] = state.players[foe].board
    .filter((m) => !m.pendingDestroy)
    .map((m): Target => ({ kind: 'minion', iid: m.iid }));
  others.push({ kind: 'hero', player: foe });
  const rest = others.filter((t) => !sameTarget(t, target));
  if (!rest.length || nextRandom(state) >= 0.5) return target;
  const to = pick(state, rest);
  emit(state, { type: 'misfire', player: p, attacker: attacker ? attacker.iid : 'hero', from: target, to });
  return to;
}
