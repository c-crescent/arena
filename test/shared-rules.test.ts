import { afterEach, describe, expect, it } from 'vitest';
import { cardDef, poolCards } from '../src/engine/data';
import { reg } from '../src/engine/effects/cards';
import { randomPoolCard } from '../src/engine/effects/primitives';
import { apply } from '../src/engine/game';
import { countRace } from '../src/engine/state';
import type { GameState } from '../src/engine/types';
import { giveCard, putMinion, setMana, startGame } from './helpers';

// Shared rules for the next card pool. No card uses them yet, so the tests lend them to existing cards.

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

  it('is deterministic for a seed', () => {
    const a = attackOnce('same', true), b = attackOnce('same', true);
    expect(a.s.log).toEqual(b.s.log);
  });
});

describe('random cards come from the match pool', () => {
  it('a Classic match never makes a Naxxramas card; a Naxxramas match can', () => {
    const s = startGame('pool');
    const sets = (st: GameState) => new Set(Array.from({ length: 300 }, () => cardDef(randomPoolCard(st, (d) => d.type === 'MINION')!).set));
    expect([...sets(s)]).toEqual(['VANILLA']);
    s.pool = 'NAXX';
    expect(sets(s).has('NAXX')).toBe(true);
  });

  it('pools hold only collectible cards and leave out the Promo set', () => {
    expect(poolCards('CLASSIC').length).toBe(poolCards('CLASSIC').filter((c) => c.collectible && c.set === 'VANILLA').length);
    expect(poolCards('CLASSIC').some((c) => c.id === 'VAN_EX1_112')).toBe(false);
    expect(randomPoolCard(startGame(), () => false)).toBeUndefined();
  });
});

describe('tribes, and cards that react in hand', () => {
  it('countRace counts friendly minions of a tribe, leaving one out on request', () => {
    const s = startGame();
    const a = putMinion(s, 0, 'VAN_EX1_506'); // Murloc Tidehunter
    putMinion(s, 0, 'VAN_EX1_506a'); // Murloc Scout
    putMinion(s, 1, 'VAN_EX1_506a');
    putMinion(s, 0, YETI);
    expect(countRace(s, 0, 'MURLOC')).toBe(2);
    expect(countRace(s, 0, 'MURLOC', a)).toBe(1);
  });

  it('a hand trigger fires while the card is held, knows its own draw, and its growth lands when played', () => {
    reg('TEST_GROWER', {
      handTriggers: {
        draw: (c, ev, card) => { if (ev.iid === card.iid) c.state.log.push({ type: 'testDrawnSelf' }); },
        minionSummoned: (c, ev, card) => { if (ev.player === c.player) card.handAttack = (card.handAttack ?? 0) + 1; },
      },
    });
    let s = startGame();
    const held = giveCard(s, 0, YETI);
    const card = s.players[0].hand.find((h) => h.iid === held)!;
    card.cardId = 'TEST_GROWER';
    putMinion(s, 0, 'VAN_CS2_120');
    // putMinion does not emit, so summon through play.
    const raptor = giveCard(s, 0, 'VAN_CS2_172');
    setMana(s, 0, 10);
    s = apply(s, { type: 'PLAY', player: 0, iid: raptor }).state;
    const grown = s.players[0].hand.find((h) => h.iid === held)!;
    expect(grown.handAttack).toBe(1);
    grown.cardId = YETI;
    s = apply(s, { type: 'PLAY', player: 0, iid: held }).state;
    const yeti = s.players[0].board.find((m) => m.cardId === YETI)!;
    expect(yeti.attack).toBe(5);

    // Its own draw.
    const s2 = startGame('draw');
    s2.players[0].deck[0].cardId = 'TEST_GROWER';
    const after = apply(s2, { type: 'END_TURN', player: 0 }).state;
    const back = apply(after, { type: 'END_TURN', player: 1 }).state;
    expect(back.log.filter((e) => e.type === 'testDrawnSelf').length).toBe(1);
  });
});
