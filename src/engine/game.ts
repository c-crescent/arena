import { TOTEM_CHOICES } from './power';
import { attackTargets, canHeroAttack, canMinionAttack, resolveAttack } from './combat';
import { choosesBoth } from './both';
import { cardDef } from './data';
import { withAnswers } from './discover';
import { getScript } from './effects/index';
import { report } from './events';
import { applyMulligan, createGame, endTurn, type NewGameOptions } from './rules';
import { canPlayCard, canUsePower, playCard, powerTargets, usePower } from './resolve';
import { cloneState } from './state';
import { specForChoice, validTargets } from './targets';
import type { Action, ApplyResult, GameState, PlayerId } from './types';

export { type NewGameOptions } from './rules';
export { effectiveCost, canUsePower } from './resolve';
export { canMinionAttack, heroAttackValue } from './combat';
export { hasTrigger, partOfHit } from './effects/index';
export { cardDef, allCards, PLAYABLE_CLASSES } from './data';
export { health } from './state';
export type * from './types';

export const HERO_ATTACKER = -1;

export function newGame(opts: NewGameOptions): GameState {
  return createGame(opts);
}

export function legalActions(state: GameState, player: PlayerId): Action[] {
  if (state.phase === 'ENDED') return [];
  if (state.phase === 'MULLIGAN') {
    if (state.players[player].mulliganDone) return [];
    const n = state.players[player].hand.length;
    const out: Action[] = [];
    for (let mask = 0; mask < 1 << n; mask++) {
      const replace: number[] = [];
      for (let i = 0; i < n; i++) if (mask & (1 << i)) replace.push(i);
      out.push({ type: 'MULLIGAN', player, replace });
    }
    return out;
  }
  if (state.discovery) return state.discovery.player === player ? state.discovery.options.map((_, index) => ({ type: 'DISCOVER', player, index })) : [];
  if (state.active !== player) return [];
  const pl = state.players[player];
  const out: Action[] = [];
  const combo = pl.cardsPlayedThisTurn > 0;

  for (const hand of pl.hand) {
    if (!canPlayCard(state, player, hand)) continue;
    const def = cardDef(hand.cardId);
    const script = getScript(hand.cardId);
    const isSpell = def.type === 'SPELL';
    const choices: (number | undefined)[] = script?.chooseOne && !choosesBoth(state, player, hand.cardId)
      ? [0, 1]
      : hand.cardId === 'VAN_DS1_184'
        ? Array.from({ length: Math.min(3, pl.deck.length) }, (_, i) => i)
        : [undefined];
    for (const choice of choices) {
      const spec = specForChoice(hand.cardId, choice);
      const targets = spec ? validTargets(state, player, hand.cardId, { choice, combo, spell: isSpell }) : [];
      if (spec && targets.length > 0) {
        for (const t of targets) out.push({ type: 'PLAY', player, iid: hand.iid, target: t, choice });
      } else if (spec && isSpell) {
        continue;
      } else {
        out.push({ type: 'PLAY', player, iid: hand.iid, choice });
      }
    }
  }

  const targets = attackTargets(state, player);
  for (const m of pl.board) {
    if (!canMinionAttack(state, m)) continue;
    for (const t of attackTargets(state, player, m)) out.push({ type: 'ATTACK', player, attacker: m.iid, target: t });
  }
  if (canHeroAttack(state, player)) {
    for (const t of targets) out.push({ type: 'ATTACK', player, attacker: HERO_ATTACKER, target: t });
  }

  if (canUsePower(state, player)) {
    const pts = powerTargets(state, player);
    if (pl.heroPowerId === 'AT_132_SHAMAN') {
      TOTEM_CHOICES.forEach((_, choice) => out.push({ type: 'POWER', player, choice }));
    } else if (pts) {
      for (const t of pts) out.push({ type: 'POWER', player, target: t });
    } else {
      out.push({ type: 'POWER', player });
    }
  }
  out.push({ type: 'END_TURN', player });
  return out;
}

// With `showTriggers` the events also say whose triggers did something.
export function apply(state: GameState, action: Action, { showTriggers = false } = {}): ApplyResult {
  const asked = state.discovery;
  if (!asked) {
    if (action.type === 'DISCOVER') throw new Error('nothing to choose');
    return advance(state, action, [], 0, showTriggers);
  }
  if (action.type !== 'DISCOVER' || action.player !== asked.player || !(action.index in asked.options)) throw new Error('a choice comes first');
  const from = { ...asked.from, log: state.log.slice(0, Math.max(0, state.log.length - asked.shown)) };
  return advance(from, asked.action, [...asked.picks, asked.options[action.index]], asked.shown, asked.showTriggers);
}

// Plays `action` with the choices made so far, up to its end or the next choice. The first `shown` events were returned
// before.
function advance(from: GameState, action: Action, picks: string[], shown: number, showTriggers: boolean): ApplyResult {
  const next = cloneState(from);
  const before = next.log.length;
  const options = withAnswers(picks, () => report(showTriggers, () => carryOut(next, action)));
  if (options) {
    const player = next.active;
    next.discovery = { player, options, picks, action, from: cloneState({ ...from, log: [] }), shown: next.log.length - before, showTriggers };
  }
  return { state: next, events: next.log.slice(before + shown) };
}

function carryOut(next: GameState, action: Action): void {
  switch (action.type) {
    case 'MULLIGAN':
      applyMulligan(next, action.player, action.replace);
      break;
    case 'PLAY':
      playCard(next, action.player, action.iid, action.target, action.choice, action.position);
      break;
    case 'ATTACK':
      resolveAttack(next, action.player, action.attacker === HERO_ATTACKER ? 'hero' : action.attacker, action.target);
      break;
    case 'POWER':
      usePower(next, action.player, action.target, action.choice);
      break;
    case 'END_TURN':
      if (next.phase !== 'PLAY' || next.active !== action.player) throw new Error('not your turn');
      endTurn(next, action.player);
      break;
  }
}
