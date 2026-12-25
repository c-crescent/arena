import { apply, legalActions } from '../engine/game';
import { nextRandom, shuffle } from '../engine/rng';
import { cloneState } from '../engine/state';
import type { Action, GameState, PlayerId } from '../engine/types';
import { evaluate, WIN } from './evaluate';
import type { Policy } from './policy';
import type { Switches } from './switches';

// Hides what a player could not know: enemy secrets, upcoming draws and future random rolls.
function imagine(state: GameState, rng: { rngState: number }): GameState {
  const s = cloneState({ ...state, log: [] });
  const me = s.players[s.active];
  const foe = s.players[1 - s.active];
  foe.secrets = [];
  shuffle(rng, me.deck);
  const unseen = shuffle(rng, [...foe.hand, ...foe.deck]);
  foe.hand = unseen.slice(0, foe.hand.length);
  foe.deck = unseen.slice(foe.hand.length);
  s.rngState = Math.floor(nextRandom(rng) * 2 ** 32);
  return s;
}

interface Plan { first: Action; state: GameState; value: number; }

const BEAM = 8;
const MAX_DEPTH = 12;
const REPLIES = 4;

function expand(from: GameState, p: PlayerId, first?: Action): Plan[] {
  return legalActions(from, p).filter((a) => a.type !== 'END_TURN').map((action) => {
    const state = apply(from, action).state;
    state.log = [];
    return { first: first ?? action, state, value: evaluate(state, p) };
  });
}

// Plans that reach the same position by a different order of actions are one plan.
function positionKey(s: GameState): string {
  return s.players.map((pl) => [
    pl.hp, pl.armor, pl.mana, pl.heroPowerUsed, pl.heroAttacksThisTurn, pl.weapon?.durability, pl.hand.map((h) => h.cardId).sort(),
    pl.board.map((m) => [m.cardId, m.attack, m.damage, m.attacksThisTurn, m.taunt, m.divineShield, m.frozen]).sort(),
  ].join(':')).join('|');
}

function searchTurn(known: GameState, p: PlayerId): Plan[] {
  const found: Plan[] = [];
  const seen = new Set<string>();
  let beam = expand(known, p);
  for (let depth = 0; beam.length && depth < MAX_DEPTH; depth++) {
    beam = beam.sort((a, b) => b.value - a.value).filter(({ state }) => {
      const key = positionKey(state);
      return seen.size < seen.add(key).size;
    }).slice(0, BEAM);
    found.push(...beam);
    if (beam[0]?.value === WIN) break;
    beam = beam.flatMap((plan) => expand(plan.state, p, plan.first));
  }
  return found;
}

// Ends the turn and lets the enemy board attack greedily, so plans that walk into a bad trade score badly.
function afterReply(state: GameState, p: PlayerId): number {
  let s = state.phase === 'PLAY' ? apply(state, { type: 'END_TURN', player: p }).state : state;
  while (s.phase === 'PLAY') {
    const foe = s.active;
    let best: GameState | null = null;
    let bestValue = evaluate(s, foe);
    for (const a of legalActions(s, foe)) {
      if (a.type !== 'ATTACK') continue;
      const next = apply(s, a).state;
      const value = evaluate(next, foe);
      if (value > bestValue) { best = next; bestValue = value; }
    }
    if (!best) break;
    s = best;
  }
  return evaluate(s, p);
}

export function createPolicy(sw: Switches = {}): Policy {
  return (state, rng) => {
    const p = state.active;
    const known = imagine(state, rng);
    const stay: Plan = { first: { type: 'END_TURN', player: p }, state: known, value: evaluate(known, p) };
    return [stay, ...searchTurn(known, p)].sort((a, b) => b.value - a.value).slice(0, sw.moreReplies ? 2 * REPLIES : REPLIES)
      .map((plan) => ({ first: plan.first, value: afterReply(plan.state, p) }))
      .reduce((best, plan) => (plan.value > best.value ? plan : best)).first;
  };
}

export const defaultPolicy = createPolicy();
