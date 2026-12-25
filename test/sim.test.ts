import { describe, expect, it } from 'vitest';
import { allCards, apply, legalActions, newGame, PLAYABLE_CLASSES } from '../src/engine/game';
import { nextRandom, seedFromString } from '../src/engine/rng';
import type { Action, CardClass, GameState, PlayerId } from '../src/engine/types';

function randomDeck(rng: { rngState: number }, cls: CardClass): string[] {
  const pool = allCards().filter((c) => c.collectible && (c.cardClass === cls || c.cardClass === 'NEUTRAL'));
  return Array.from({ length: 30 }, () => pool[Math.floor(nextRandom(rng) * pool.length)].id);
}

export function randomPolicy(state: GameState, rng: { rngState: number }): Action {
  const actions = legalActions(state, state.active);
  if (actions.length === 0) throw new Error('no legal actions');
  const nonEnd = actions.filter((a) => a.type !== 'END_TURN');
  if (nonEnd.length > 0 && nextRandom(rng) < 0.85) {
    return nonEnd[Math.floor(nextRandom(rng) * nonEnd.length)];
  }
  return actions.find((a) => a.type === 'END_TURN') ?? actions[0];
}

export function playRandomGame(seed: string, classes?: [CardClass, CardClass]): GameState {
  const deckRng = { rngState: seedFromString(seed + ':decks') };
  const cls: [CardClass, CardClass] = classes ?? [
    PLAYABLE_CLASSES[Math.floor(nextRandom(deckRng) * 9)],
    PLAYABLE_CLASSES[Math.floor(nextRandom(deckRng) * 9)],
  ];
  let s = newGame({
    seed,
    classes: cls,
    decks: [randomDeck(deckRng, cls[0]), randomDeck(deckRng, cls[1])],
  });
  for (const p of [0, 1] as PlayerId[]) {
    s = apply(s, { type: 'MULLIGAN', player: p, replace: [] }).state;
  }
  const rng = { rngState: seedFromString(seed + ':policy') };
  let steps = 0;
  while (s.phase !== 'ENDED') {
    if (++steps > 2000) throw new Error(`game did not finish: turn ${s.turn}`);
    const action = randomPolicy(s, rng);
    s = apply(s, action).state;
    checkInvariants(s);
  }
  return s;
}

export function checkInvariants(s: GameState): void {
  for (const p of [0, 1] as PlayerId[]) {
    const pl = s.players[p];
    if (pl.board.length > 7) throw new Error('board over 7');
    if (pl.hand.length > 10) throw new Error('hand over 10');
    if (pl.mana < 0 || pl.mana > 10) throw new Error(`mana out of range: ${pl.mana}`);
    if (pl.maxMana > 10) throw new Error('maxMana over 10');
    if (pl.secrets.length > 5) throw new Error('secrets over 5');
    for (const m of pl.board) {
      if (m.pendingDestroy) throw new Error('pendingDestroy left on board');
      if (m.maxHealth - m.damage <= 0) throw new Error('dead minion left on board');
      if (m.attack < 0) throw new Error('negative attack');
    }
  }
}

describe('determinism', () => {
  it('same seed produces identical game logs', () => {
    const a = playRandomGame('determinism-seed-1');
    const b = playRandomGame('determinism-seed-1');
    expect(a.winner).toBe(b.winner);
    expect(a.turn).toBe(b.turn);
    expect(JSON.stringify(a.log)).toBe(JSON.stringify(b.log));
  });

  it('different seeds produce different games', () => {
    const a = playRandomGame('seed-a');
    const b = playRandomGame('seed-b');
    expect(JSON.stringify(a.log)).not.toBe(JSON.stringify(b.log));
  });
});

describe('headless game completion', () => {
  it('20 random AI-vs-AI games reach a legal conclusion with invariants held', () => {
    let finished = 0;
    for (let i = 0; i < 20; i++) {
      const s = playRandomGame(`sim-${i}`);
      expect(s.phase).toBe('ENDED');
      expect(s.players[0].hp <= 0 || s.players[1].hp <= 0).toBe(true);
      finished++;
    }
    expect(finished).toBe(20);
  });

  it('all nine classes can play a game', () => {
    for (let i = 0; i < 9; i++) {
      const cls = PLAYABLE_CLASSES[i];
      const s = playRandomGame(`class-${cls}`, [cls, PLAYABLE_CLASSES[(i + 1) % 9]]);
      expect(s.phase).toBe('ENDED');
    }
  });
});
