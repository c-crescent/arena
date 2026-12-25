import { hasChargeAura } from './aura';
import { cardDef } from './data';
import { getScript } from './effects/index';
import { emit, processDeaths } from './events';
import { beforeAttack } from './secrets';
import { findMinion, other, weaponAttack } from './state';
import type { GameState, Minion, PlayerId, Target } from './types';
import * as P from './effects/primitives';

export function sameTarget(a: Target, b: Target): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind === 'minion' ? a.iid === (b as { iid: number }).iid : a.player === (b as { player: PlayerId }).player;
}

export function canMinionAttack(state: GameState, m: Minion): boolean {
  if (m.owner !== state.active || state.phase !== 'PLAY') return false;
  if (m.attack <= 0 || m.frozen || m.cannotAttack || m.pendingDestroy) return false;
  if (m.attacksThisTurn >= (m.windfury ? 2 : 1)) return false;
  if (m.summonedTurn === state.turn && !m.charge && !hasChargeAura(state, m)) return false;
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

export function attackTargets(state: GameState, p: PlayerId): Target[] {
  const foe = other(p);
  const board = state.players[foe].board.filter((m) => !m.pendingDestroy);
  const taunts = board.filter((m) => m.taunt && !m.stealth);
  const pool = taunts.length ? taunts : board.filter((m) => !m.stealth);
  const ts: Target[] = pool.map((m) => ({ kind: 'minion', iid: m.iid }));
  if (taunts.length === 0) ts.push({ kind: 'hero', player: foe });
  return ts;
}

export function resolveAttack(state: GameState, p: PlayerId, attackerIid: number | 'hero', target: Target): void {
  if (state.phase !== 'PLAY' || state.active !== p) throw new Error('not your turn');
  const attacker = attackerIid === 'hero' ? null : findMinion(state, attackerIid) ?? null;
  if (attackerIid !== 'hero' && (!attacker || !canMinionAttack(state, attacker))) throw new Error('minion cannot attack');
  if (attackerIid === 'hero' && !canHeroAttack(state, p)) throw new Error('hero cannot attack');
  if (!attackTargets(state, p).some((t) => sameTarget(t, target))) throw new Error('illegal attack target');

  if (attacker) {
    attacker.attacksThisTurn += 1;
    attacker.stealth = false;
    attacker.tempStealth = false;
  } else {
    state.players[p].heroAttacksThisTurn += 1;
  }

  const outcome = beforeAttack(state, p, attacker, target);
  if (outcome.cancelled) { processDeaths(state); return; }
  target = outcome.target;
  emit(state, { type: 'attack', player: p, attacker: attackerIid, target });
  if (attacker) getScript(attacker.cardId)?.onAttack?.({ state, player: p, source: attacker, sd: 0 });

  const defMinion = target.kind === 'minion' ? findMinion(state, target.iid) : undefined;
  if (target.kind === 'minion' && !defMinion) { processDeaths(state); return; }
  const defPlayer = target.kind === 'hero' ? target.player : other(p);
  const atkValue = attacker ? attacker.attack : heroAttackValue(state, p);
  const defValue = defMinion ? defMinion.attack : heroAttackValue(state, defPlayer);

  const pl = state.players[p];
  const longbow = attacker === null && pl.weapon?.cardId === 'VAN_DS1_188';
  const wasImmune = pl.heroImmune;
  if (longbow) pl.heroImmune = true;

  if (attacker && defMinion) {
    P.damageMinion(state, defMinion, atkValue, { player: p, iid: attacker.iid });
    P.damageMinion(state, attacker, defValue, { player: other(p), iid: defMinion.iid });
  } else if (attacker) {
    P.damageHero(state, defPlayer, atkValue, { player: p, iid: attacker.iid });
    if (defValue > 0) P.damageMinion(state, attacker, defValue, { player: defPlayer });
  } else if (defMinion) {
    P.damageMinion(state, defMinion, atkValue, { player: p });
    P.damageHero(state, p, defValue, { player: other(p), iid: defMinion.iid });
  } else {
    P.damageHero(state, defPlayer, atkValue, { player: p });
    if (defValue > 0) P.damageHero(state, p, defValue, { player: defPlayer });
  }
  if (longbow) pl.heroImmune = wasImmune;

  if (attacker === null && pl.weapon) {
    const w = pl.weapon;
    if (w.cardId === 'VAN_EX1_411' && defMinion) {
      w.attack -= 1;
      if (w.attack <= 0) pl.weapon = null;
    } else {
      w.durability -= 1;
      if (w.durability <= 0) pl.weapon = null;
    }
  }
  processDeaths(state);
}
