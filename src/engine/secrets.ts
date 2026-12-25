import { emit, registerHeroDamageHook, registerSecretLookup, revealSecret, processDeaths } from './events';
import { pick } from './rng';
import { allMinions, findMinion, other } from './state';
import type { GameState, Minion, PlayerId, Target } from './types';
import * as P from './effects/primitives';

export const SECRET_IDS = new Set([
  'VAN_EX1_130', 'VAN_EX1_132', 'VAN_EX1_136', 'VAN_EX1_287', 'VAN_EX1_289',
  'VAN_EX1_294', 'VAN_EX1_295', 'VAN_EX1_379', 'VAN_EX1_533', 'VAN_EX1_554',
  'VAN_EX1_594', 'VAN_EX1_609', 'VAN_EX1_610', 'VAN_EX1_611', 'VAN_tt_010',
]);

export interface AttackOutcome { cancelled: boolean; target: Target; }

export function beforeAttack(state: GameState, attackerPlayer: PlayerId, attacker: Minion | null, target: Target): AttackOutcome {
  const defender = target.kind === 'hero' ? target.player : findMinion(state, target.iid)!.owner;
  if (defender === attackerPlayer) return { cancelled: false, target };
  const targetMinion = target.kind === 'minion' ? findMinion(state, target.iid) : undefined;
  for (const id of [...state.players[defender].secrets]) {
    const heroAttacked = target.kind === 'hero';
    switch (id) {
      case 'VAN_EX1_130': {
        if (state.players[defender].board.length >= 7) continue;
        revealSecret(state, defender, id);
        const m = P.summon(state, defender, 'VAN_EX1_130a');
        if (m) return { cancelled: false, target: { kind: 'minion', iid: m.iid } };
        return { cancelled: false, target };
      }
      case 'VAN_EX1_533': {
        if (!heroAttacked) continue;
        revealSecret(state, defender, id);
        const ts = P.allCharacters(state).filter((t) => {
          if (t.kind === 'hero') return t.player !== defender && !(attacker === null && t.player === attackerPlayer);
          return t.iid !== attacker?.iid;
        });
        return { cancelled: false, target: ts.length ? pick(state, ts) : target };
      }
      case 'VAN_EX1_289': {
        if (!heroAttacked) continue;
        revealSecret(state, defender, id);
        P.gainArmor(state, defender, 8);
        return { cancelled: false, target };
      }
      case 'VAN_EX1_610': {
        if (!heroAttacked) continue;
        revealSecret(state, defender, id);
        for (const m of [...state.players[attackerPlayer].board]) P.damageMinion(state, m, 2, { player: defender });
        P.damageHero(state, attackerPlayer, 2, { player: defender });
        processDeaths(state);
        return { cancelled: attacker !== null && !findMinion(state, attacker.iid), target };
      }
      case 'VAN_EX1_611': {
        if (!attacker) continue;
        revealSecret(state, defender, id);
        P.returnToHand(state, attacker, 2);
        return { cancelled: true, target };
      }
      case 'VAN_EX1_554': {
        if (!targetMinion || targetMinion.owner !== defender) continue;
        revealSecret(state, defender, id);
        for (let i = 0; i < 3; i++) P.summon(state, defender, 'VAN_EX1_554t');
        return { cancelled: false, target };
      }
      case 'VAN_EX1_594': {
        if (!heroAttacked || !attacker) continue;
        revealSecret(state, defender, id);
        P.destroy(attacker);
        processDeaths(state);
        return { cancelled: true, target };
      }
      default:
        continue;
    }
  }
  return { cancelled: false, target };
}

export function counterSpell(state: GameState, caster: PlayerId): boolean {
  const defender = other(caster);
  const s = state.players[defender].secrets;
  if (s.includes('VAN_EX1_287')) {
    revealSecret(state, defender, 'VAN_EX1_287');
    return true;
  }
  return false;
}

export function redirectSpellTarget(state: GameState, caster: PlayerId, target: Target | undefined): Target | undefined {
  if (target?.kind !== 'minion') return target;
  const defender = other(caster);
  const s = state.players[defender].secrets;
  if (s.includes('VAN_tt_010') && state.players[defender].board.length < 7) {
    revealSecret(state, defender, 'VAN_tt_010');
    const m = P.summon(state, defender, 'VAN_tt_010a');
    if (m) return { kind: 'minion', iid: m.iid };
  }
  return target;
}

export function afterMinionPlayed(state: GameState, player: PlayerId, m: Minion): void {
  if (m.pendingDestroy || !findMinion(state, m.iid)) return;
  const defender = other(player);
  for (const id of [...state.players[defender].secrets]) {
    switch (id) {
      case 'VAN_EX1_294': {
        if (state.players[defender].board.length >= 7) continue;
        revealSecret(state, defender, id);
        P.summon(state, defender, m.cardId, undefined, m);
        return;
      }
      case 'VAN_EX1_379': {
        revealSecret(state, defender, id);
        P.setHealth(state, m, 1);
        return;
      }
      case 'VAN_EX1_609': {
        revealSecret(state, defender, id);
        P.damageMinion(state, m, 4, { player: defender });
        processDeaths(state);
        return;
      }
      default:
        continue;
    }
  }
}

registerHeroDamageHook((state, p, amount) => {
  const pl = state.players[p];
  if (amount >= pl.hp + pl.armor && pl.secrets.includes('VAN_EX1_295')) {
    revealSecret(state, p, 'VAN_EX1_295');
    pl.heroImmune = true;
    return 0;
  }
  return amount;
});

registerSecretLookup((secretId, event) => {
  if (secretId === 'VAN_EX1_132' && event === 'damage') {
    return (state, owner, ev) => {
      if (owner === state.active) return false;
      if (ev.kind !== 'hero' || ev.player !== owner || (ev.amount as number) <= 0) return false;
      P.damageHero(state, other(owner), ev.amount as number, { player: owner });
      return true;
    };
  }
  if (secretId === 'VAN_EX1_136' && event === 'minionDies') {
    return (state, owner, ev) => {
      if (owner === state.active) return false;
      if (ev.player !== owner || state.players[owner].board.length >= 7) return false;
      const m = P.summon(state, owner, ev.cardId as string, ev.position as number);
      if (m) { m.damage = Math.max(0, m.maxHealth - 1); }
      return true;
    };
  }
  return null;
});

export function secretPlayed(state: GameState, player: PlayerId, cardId: string): void {
  const pl = state.players[player];
  if (pl.secrets.includes(cardId) || pl.secrets.length >= 5) return;
  pl.secrets.push(cardId);
  emit(state, { type: 'secretPlayed', player, cardId });
}

export function enemyMinionCount(state: GameState, p: PlayerId): number {
  return state.players[other(p)].board.length;
}

export function totalMinionCount(state: GameState): number {
  return allMinions(state).length;
}
