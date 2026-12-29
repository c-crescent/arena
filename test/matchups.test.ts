import { describe, expect, it } from 'vitest';
import { OPPONENTS } from '../src/decks/opponents';
import { fixtures, formatStandings, standings, type Result } from '../src/sim/matchups';

const decks = OPPONENTS.slice(0, 3);

describe('matchups', () => {
  it('pair every two decks once a round, whatever their order', () => {
    const two = fixtures(decks, 0, 2);
    expect(two).toHaveLength(6);
    expect(new Set(two.map((f) => f.key)).size).toBe(6);
    expect(fixtures([...decks].reverse(), 0, 2).map((f) => f.key).sort()).toEqual(two.map((f) => f.key).sort());
  });

  it('give a changed deck new games', () => {
    const [first, ...rest] = decks;
    const changed = [{ ...first, cards: first.cards.slice(1) }, ...rest];
    const old = new Set(fixtures(decks, 0, 1).map((f) => f.key));
    expect(fixtures(changed, 0, 1).filter((f) => old.has(f.key))).toHaveLength(1);
  });

  it('count a win for one deck as a loss for the other, and a tie as half', () => {
    const [x, y] = [decks[0].id, decks[1].id].sort();
    const game = (round: number, winner: Result['winner']): Result => ({ key: `${round}`, a: x, b: y, round, winner });
    const rows = standings([game(0, 0), game(1, 0), game(2, 1), game(3, null)], decks.filter((d) => d.id === x || d.id === y));
    expect(rows.map((r) => [r.id, r.rate, r.games])).toEqual([[x, 0.625, 4], [y, 0.375, 4]]);
    expect(formatStandings(rows)).toContain('62.5%');
  });
});
