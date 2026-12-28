import { afterEach, describe, expect, it } from 'vitest';
import { cardDef, poolCards } from '../src/engine/data';
import { randomPoolCard } from '../src/engine/effects/primitives';
import { apply } from '../src/engine/game';
import { countRace } from '../src/engine/state';
import type { GameState } from '../src/engine/types';
import { putMinion, startGame } from './helpers';

// Rules that several card pools share, tried out on plain cards.

const YETI = 'VAN_CS2_182';
const lent: { id: string; mechanics?: string[] }[] = [];
function lendMechanic(id: string, m: string): void {
  const def = cardDef(id);
  lent.push({ id, mechanics: def.mechanics });
  def.mechanics = [...(def.mechanics ?? []), m];
}
afterEach(() => { for (const { id, mechanics } of lent.splice(0)) cardDef(id).mechanics = mechanics; });

function attackOnce(seed: string, misfires: boolean) {
  let s = startGame(seed);
  if (misfires) lendMechanic(YETI, 'MISFIRE');
  const a = putMinion(s, 0, YETI);
  const taunt = putMinion(s, 1, 'VAN_CS2_121');
  const other = putMinion(s, 1, 'VAN_CS2_120');
  const r = apply(s, { type: 'ATTACK', player: 0, attacker: a.iid, target: { kind: 'minion', iid: taunt.iid } });
  s = r.state;
  const hit = (iid: number) => (s.players[1].board.find((m) => m.iid === iid)?.damage ?? 99) > 0 || !s.players[1].board.some((m) => m.iid === iid);
  return { s, events: r.events, tauntHit: hit(taunt.iid), otherHit: hit(other.iid), heroHit: s.players[1].hp < 30 };
}

describe('misfire: 50% chance to attack another enemy', () => {
  it('without the mechanic, the chosen target is always hit', () => {
    for (let i = 0; i < 20; i++) expect(attackOnce(`plain${i}`, false).tauntHit).toBe(true);
  });

  it('about half of attacks go elsewhere, ignoring Taunt, to another enemy minion or the hero', () => {
    let wrong = 0, toHero = 0, toOther = 0;
    const n = 400;
    for (let i = 0; i < n; i++) {
      const r = attackOnce(`mis${i}`, true);
      if (!r.tauntHit) {
        wrong++;
        expect(r.events.some((e) => e.type === 'misfire')).toBe(true);
        if (r.heroHit) toHero++; else if (r.otherHit) toOther++;
      }
    }
    expect(wrong / n).toBeGreaterThan(0.42);
    expect(wrong / n).toBeLessThan(0.58);
    expect(toHero).toBeGreaterThan(0);
    expect(toOther).toBeGreaterThan(0);
    expect(toHero + toOther).toBe(wrong);
  });

  it('a silenced minion never misfires, and with no other enemy there is nothing to miss to', () => {
    for (let i = 0; i < 30; i++) {
      const s = startGame(`sil${i}`);
      lendMechanic(YETI, 'MISFIRE');
      const a = putMinion(s, 0, YETI);
      a.silenced = true;
      const r = apply(s, { type: 'ATTACK', player: 0, attacker: a.iid, target: { kind: 'hero', player: 1 } });
      expect(r.state.players[1].hp).toBe(26);
      lent.splice(0).forEach(({ id, mechanics }) => { cardDef(id).mechanics = mechanics; });
    }
  });
});

describe('random cards come from the match pool', () => {
  it('a Classic match never makes a Naxxramas card; a Naxxramas match can', () => {
    const s = startGame('pool');
    const sets = (st: GameState) => new Set(Array.from({ length: 300 }, () => cardDef(randomPoolCard(st, (d) => d.type === 'MINION')!).set));
    expect([...sets(s)]).toEqual(['VANILLA']);
    s.pool = 'GVG';
    expect(sets(s).has('NAXX')).toBe(true);
  });

  it('pools hold only collectible cards and leave out the Promo set', () => {
    expect(poolCards('CLASSIC').length).toBe(poolCards('CLASSIC').filter((c) => c.collectible && c.set === 'VANILLA').length);
    expect(poolCards('CLASSIC').some((c) => c.id === 'VAN_EX1_112')).toBe(false);
    expect(randomPoolCard(startGame(), () => false)).toBeUndefined();
  });
});

describe('tribes', () => {
  it('countRace counts friendly minions of a tribe, leaving one out on request', () => {
    const s = startGame();
    const a = putMinion(s, 0, 'VAN_EX1_506'); // Murloc Tidehunter
    putMinion(s, 0, 'VAN_EX1_506a'); // Murloc Scout
    putMinion(s, 1, 'VAN_EX1_506a');
    putMinion(s, 0, YETI);
    expect(countRace(s, 0, 'MURLOC')).toBe(2);
    expect(countRace(s, 0, 'MURLOC', a)).toBe(1);
  });
});
