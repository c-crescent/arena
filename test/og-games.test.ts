import { describe, expect, it } from 'vitest';
import { createPolicy } from '../src/ai/planner';
import { randomPolicy, type Policy } from '../src/ai/policy';
import { PLAYABLE_CLASSES, poolCards } from '../src/engine/data';
import { SCRIPTS } from '../src/engine/effects/cards';
import { apply, cardDef, newGame } from '../src/engine/game';
import type { CardClass, GameState } from '../src/engine/types';
import { breathe } from './helpers';

// Decks of nothing but Old Gods cards that have a script, C'Thun's included, and spells for Yogg-Saron to count.
const deck = (cls: CardClass, seed: number) => {
  const mine = poolCards('OG').filter((d) => d.cardClass === cls || d.cardClass === 'NEUTRAL');
  const old = mine.filter((d) => d.set === 'OG' && SCRIPTS[d.id]);
  const spells = mine.filter((d) => d.type === 'SPELL' && SCRIPTS[d.id]);
  return Array.from({ length: 30 }, (_, i) => (i % 4 ? old[(seed * 7 + i * 5) % old.length] : spells[(seed * 11 + i * 3) % spells.length]).id);
};

function game(seed: number, policy: Policy): GameState {
  const classes: [CardClass, CardClass] = [PLAYABLE_CLASSES[seed % 9], PLAYABLE_CLASSES[(seed + 4) % 9]];
  let s = newGame({ seed: `og${seed}`, classes, decks: [deck(classes[0], seed), deck(classes[1], seed + 1)], pool: 'OG' });
  for (const player of [0, 1] as const) s = apply(s, { type: 'MULLIGAN', player, replace: [] }).state;
  const rng = { rngState: seed };
  for (let i = 0; i < 1500 && s.phase === 'PLAY'; i++) {
    const action = policy(s, rng);
    const before = i % 10 ? '' : JSON.stringify(s);
    const next = apply(s, action).state;
    if (before) expect(JSON.stringify(s) === before, 'an action changed the state it was given').toBe(true);
    s = next;
    for (const pl of s.players) {
      expect(pl.board.length <= 7 && pl.hand.length <= 10 && pl.secrets.length <= 5 && pl.mana >= 0 && pl.mana <= 10).toBe(true);
      expect(pl.hand.every((h) => !!cardDef(h.cardId))).toBe(true);
      if (!s.discovery) for (const m of pl.board) expect(Number.isFinite(m.attack) && m.maxHealth > m.damage).toBe(true);
    }
  }
  expect(s.phase).toBe('ENDED');
  return s;
}

describe('whole games with the Old Gods rules', () => {
  it('finish with random play', async () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 300; seed++) {
      for (const e of game(seed, randomPolicy).log) if (e.type === 'cthun' || e.type === 'randomCast') seen.add(e.type);
      if (seed % 50 === 49) await breathe();
    }
    expect(seen.size).toBe(2);
  }, 120_000);

  it('finish with the opponent, and repeat from the same seed', async () => {
    const logs: GameState['log'][] = [];
    for (let seed = 0; seed < 4; seed++) { logs.push(game(seed, createPolicy()).log); await breathe(); }
    expect(game(1, createPolicy()).log).toEqual(logs[1]);
  }, 300_000);
});
