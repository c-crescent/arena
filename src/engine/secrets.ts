import { cardDef } from './data';
import { emit, noteUntriggered, registerAfterDeathHook, registerHeroDamageHook, registerSecretLookup, revealSecret } from './events';
import { pick } from './rng';
import { findMinion, health, heroImmune, other, refreshAll, sameTarget, velenMult } from './state';
import type { GameState, Minion, PlayerId, Target } from './types';
import * as P from './effects/primitives';

const SECRET_IDS = new Set([
  'VAN_EX1_130', 'VAN_EX1_132', 'VAN_EX1_136', 'VAN_EX1_287', 'VAN_EX1_289',
  'VAN_EX1_294', 'VAN_EX1_295', 'VAN_EX1_379', 'VAN_EX1_533', 'VAN_EX1_554',
  'VAN_EX1_594', 'VAN_EX1_609', 'VAN_EX1_610', 'VAN_EX1_611', 'VAN_tt_010',
  'FP1_018', 'FP1_020', 'AT_002', 'AT_060', 'AT_073',
  'LOE_021', 'LOE_027',
]);

const doomed = (m: Minion) => m.pendingDestroy || health(m) <= 0;
const hasRoom = (state: GameState, p: PlayerId) => state.players[p].board.length < 7;

function secretDamage(state: GameState, p: PlayerId, amount: number): number {
  return (amount + state.players[p].spellDamageTotal) * velenMult(state, p);
}

function misdirectTargets(state: GameState, attackerPlayer: PlayerId, attacker: Minion | null, defender: Target): Target[] {
  return P.allCharacters(state).filter((t) => {
    if (sameTarget(t, defender)) return false;
    if (t.kind === 'hero') return !(attacker === null && t.player === attackerPlayer) && !heroImmune(state.players[t.player]);
    const m = findMinion(state, t.iid)!;
    return m !== attacker && !m.immune && !doomed(m);
  });
}

function attackSecretQueues(id: string, attacker: Minion | null, target: Target, owner: PlayerId): boolean {
  switch (id) {
    case 'VAN_EX1_130': return true;
    case 'VAN_EX1_611': return attacker !== null;
    case 'VAN_EX1_594': return attacker !== null && target.kind === 'hero' && target.player === owner;
    case 'VAN_EX1_289': case 'VAN_EX1_533': case 'VAN_EX1_610': return target.kind === 'hero' && target.player === owner;
    default: return false;
  }
}

// Every secret whose condition the defender meets is queued, then resolves in play order. A changed
// defender is a new proposed attack, which can queue further secrets. Deaths wait for the caller.
export function beforeAttack(state: GameState, attackerPlayer: PlayerId, attacker: Minion | null, target: Target): Target {
  const owner = other(attackerPlayer);
  const inPlay = () => attacker === null || findMinion(state, attacker.iid) !== undefined;
  const canStop = () => attacker !== null && inPlay() && !doomed(attacker);
  let proposed: Target | null = null;
  while (proposed === null || !sameTarget(proposed, target)) {
    proposed = target;
    const at: Target = target;
    const snakes = at.kind === 'minion' && findMinion(state, at.iid)?.owner === owner;
    const meets = (id: string) => (id === 'VAN_EX1_554' ? snakes : attackSecretQueues(id, attacker, at, owner));
    const queue = state.players[owner].secrets.filter(meets);
    noteUntriggered(state, owner, [...SECRET_IDS].filter((id) => meets(id) && (hasRoom(state, owner) || (id !== 'VAN_EX1_130' && id !== 'VAN_EX1_554'))));
    for (const id of queue) {
      switch (id) {
        case 'VAN_EX1_130': {
          if (!hasRoom(state, owner)) break;
          revealSecret(state, owner, id);
          const m = P.summon(state, owner, 'VAN_EX1_130a');
          if (m) target = { kind: 'minion', iid: m.iid };
          break;
        }
        case 'VAN_EX1_533': {
          const ts = misdirectTargets(state, attackerPlayer, attacker, target);
          if (!ts.length || (attacker !== null && !canStop())) break;
          revealSecret(state, owner, id);
          target = pick(state, ts);
          break;
        }
        case 'VAN_EX1_289':
          revealSecret(state, owner, id);
          P.gainArmor(state, owner, 8);
          break;
        case 'VAN_EX1_610': {
          revealSecret(state, owner, id);
          const n = secretDamage(state, owner, 2);
          P.together(state, () => {
            for (const m of [...state.players[attackerPlayer].board]) P.damageMinion(state, m, n, { player: owner });
            P.damageHero(state, attackerPlayer, n, { player: owner });
          });
          break;
        }
        case 'VAN_EX1_611':
          if (!canStop()) break;
          revealSecret(state, owner, id);
          P.returnToHand(state, attacker!, 2);
          break;
        case 'VAN_EX1_554':
          if (!hasRoom(state, owner)) break;
          revealSecret(state, owner, id);
          for (let i = 0; i < 3; i++) P.summon(state, owner, 'VAN_EX1_554t');
          break;
        case 'VAN_EX1_594':
          if (!canStop()) break;
          revealSecret(state, owner, id);
          P.destroy(attacker!);
          break;
      }
    }
  }
  return target;
}

// Bear Trap answers once the attack on the hero is over.
export function afterHeroAttacked(state: GameState, p: PlayerId): void {
  if (state.phase !== 'PLAY' || p === state.active || !hasRoom(state, p)) return;
  noteUntriggered(state, p, ['AT_060']);
  if (!state.players[p].secrets.includes('AT_060')) return;
  revealSecret(state, p, 'AT_060');
  P.summon(state, p, 'VAN_CS2_125');
}

// Dart Trap answers with the Inspire minions, once the power itself is over.
export function afterPowerUsed(state: GameState, player: PlayerId): void {
  const owner = other(player);
  const targets = P.enemyCharacters(state, owner);
  if (state.phase !== 'PLAY' || !targets.length) return;
  noteUntriggered(state, owner, ['LOE_021']);
  if (!state.players[owner].secrets.includes('LOE_021')) return;
  revealSecret(state, owner, 'LOE_021');
  P.dealDamage(state, pick(state, targets), secretDamage(state, owner, 5), { player: owner });
}

export function counterSpell(state: GameState, caster: PlayerId): boolean {
  const defender = other(caster);
  const s = state.players[defender].secrets;
  if (!s.includes('VAN_EX1_287')) noteUntriggered(state, defender, ['VAN_EX1_287']);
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
  if (!s.includes('VAN_tt_010') && hasRoom(state, defender)) noteUntriggered(state, defender, ['VAN_tt_010']);
  if (s.includes('VAN_tt_010') && hasRoom(state, defender)) {
    revealSecret(state, defender, 'VAN_tt_010');
    const m = P.summon(state, defender, 'VAN_tt_010a');
    if (m) return { kind: 'minion', iid: m.iid };
  }
  return target;
}

export function afterMinionPlayed(state: GameState, player: PlayerId, m: Minion): void {
  if (state.phase !== 'PLAY') return;
  const defender = other(player);
  // Repentance and Snipe reach Lord Jaraxxus after he has become the hero.
  const hero = m.cardId === 'VAN_EX1_323' && state.players[player].heroPowerId === 'VAN_EX1_tk33' && !findMinion(state, m.iid);
  const played = findMinion(state, m.iid);
  if (played && !doomed(played)) noteUntriggered(state, defender, ['VAN_EX1_379', 'VAN_EX1_609', ...(hasRoom(state, defender) ? ['VAN_EX1_294'] : [])]);
  const crowded = state.players[player].board.filter((x) => x.iid !== m.iid).length >= 3;
  if (crowded && (played || hero)) noteUntriggered(state, defender, ['LOE_027']);
  for (const id of [...state.players[defender].secrets]) {
    const live = findMinion(state, m.iid);
    if (live && live.owner !== player) return;
    // Sacred Trial leaves its Health, so Snipe and Repentance still answer behind it.
    const hit = hero || (live !== undefined && health(live) > 0);
    switch (id) {
      case 'VAN_EX1_294': {
        // Until Patch 7.1 a minion that had already left play was still copied, in its printed state.
        if (!hasRoom(state, defender)) break;
        revealSecret(state, defender, id);
        const copy = P.summon(state, defender, m.cardId, undefined, live);
        if (copy) copy.pendingDestroy = false; // a copy of what Sacred Trial destroyed lives on
        break;
      }
      case 'LOE_027':
        // It also went off for Lord Jaraxxus once he had become the hero, and did nothing.
        if (!crowded || !(live || hero)) break;
        revealSecret(state, defender, id);
        if (live) P.destroy(live);
        break;
      case 'VAN_EX1_379':
        if (!hit) break;
        revealSecret(state, defender, id);
        if (hero) Object.assign(state.players[player], { hp: 1, maxHp: 1 });
        else P.setHealth(state, m, 1);
        break;
      case 'VAN_EX1_609':
        if (!hit) break;
        revealSecret(state, defender, id);
        P.dealDamage(state, hero ? { kind: 'hero', player } : { kind: 'minion', iid: m.iid }, secretDamage(state, defender, 4), { player: defender });
        break;
    }
  }
}

registerHeroDamageHook((state, p, amount) => {
  const pl = state.players[p];
  if (p !== state.active) noteUntriggered(state, p, ['VAN_EX1_132']);
  if (p !== state.active && amount >= pl.hp + pl.armor && pl.secrets.includes('VAN_EX1_295')) {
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
      P.damageHero(state, other(owner), ev.amount as number, { player: owner }, true);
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
  if (secretId === 'FP1_018' && event === 'minionDies') {
    return (state, owner, ev) => {
      if (owner === state.active || ev.player !== owner) return false;
      P.addCardToHand(state, owner, ev.cardId as string);
      P.addCardToHand(state, owner, ev.cardId as string);
      return true;
    };
  }
  if (secretId === 'FP1_020' && event === 'minionDies') {
    return (state, owner, ev) => {
      if (owner === state.active || ev.player !== owner) return false;
      const m = P.randomFriendlyMinion(state, owner, (x) => !doomed(x));
      if (!m) return false;
      P.buff(m, 3, 2);
      refreshAll(state);
      return true;
    };
  }
  if (secretId === 'AT_002' && event === 'minionDies') {
    return (state, owner, ev) => {
      if (owner === state.active || ev.player !== owner || !hasRoom(state, owner)) return false;
      const cost = cardDef(ev.cardId as string).cost;
      const id = P.randomPoolCard(state, (d) => d.type === 'MINION' && d.cost === cost);
      if (!id) return false;
      P.summon(state, owner, id);
      return true;
    };
  }
  if (secretId === 'AT_073' && event === 'turnStart') {
    return (state, owner) => {
      const mine = state.players[owner].board;
      if (owner !== state.active || !mine.length) return false;
      for (const m of mine) P.buff(m, 1, 1);
      refreshAll(state);
      return true;
    };
  }
  return null;
});

// A friendly minion died on the opponent's turn: Duplicate always answers, and Avenge does when another survives.
registerAfterDeathHook((state, owner) => {
  if (owner === state.active) return;
  const survivor = state.players[owner].board.some((m) => !doomed(m));
  noteUntriggered(state, owner, survivor ? ['FP1_018', 'FP1_020'] : ['FP1_018']);
});

export function secretPlayed(state: GameState, player: PlayerId, cardId: string): void {
  const pl = state.players[player];
  if (pl.secrets.includes(cardId) || pl.secrets.length >= 5) return;
  pl.secrets.push(cardId);
  if (pl.ruledOut) pl.ruledOut[pl.secrets.length - 1] = [];
  emit(state, { type: 'secretPlayed', player, cardId });
}
