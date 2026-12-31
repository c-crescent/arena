import { describe, expect, it } from 'vitest';
import { cardDef, hasDef } from '../src/engine/data';
import { dealsDamage, destroys } from '../src/web/looks';
import { ANSWERS_SPELL, AREAS, ARRIVALS, CASTS, STRIKES } from '../src/web/signatures';

const text = (id: string) => (cardDef(id).text ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');

describe('cards with an animation of their own', () => {
  it('exist', () => {
    for (const id of [...STRIKES.keys(), ...AREAS.keys(), ...CASTS.keys(), ...ARRIVALS.keys(), ...ANSWERS_SPELL]) expect([id, hasDef(id)]).toEqual([id, true]);
  });
  it('strike only if they hurt or destroy something', () => {
    // Alexstrasza sets a hero's Health instead.
    for (const id of [...STRIKES.keys(), ...AREAS.keys()]) if (id !== 'VAN_EX1_561') expect([id, dealsDamage(id) || destroys(id)]).toEqual([id, true]);
  });
  it('do so in one way', () => {
    for (const id of AREAS.keys()) expect([id, STRIKES.has(id)]).toEqual([id, false]);
  });
  // What a spell does to its target would be shown twice. Shadowform's text names the damage of its Hero Power.
  it('leave spells that deal damage to the blow itself', () => {
    for (const id of CASTS.keys()) if (cardDef(id).type === 'SPELL' && id !== 'VAN_EX1_625' && !/Secret:/.test(text(id))) expect([id, /deals? \S+ damage/i.test(text(id))]).toEqual([id, false]);
  });
  it('arrive only as minions', () => {
    for (const id of ARRIVALS.keys()) expect([id, cardDef(id).type]).toEqual([id, 'MINION']);
  });
});
