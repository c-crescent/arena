import { describe, expect, it } from 'vitest';
import { classSecrets, likelyCard } from '../src/ai/knowledge';
import { SETS, setsOf } from '../src/decks/browse';
import { eraPool } from '../src/decks/eras';
import { OPPONENTS } from '../src/decks/opponents';
import { cardPool, POOLS } from '../src/draft/cardPool';
import { isRated } from '../src/draft/judge';
import { newRun } from '../src/draft/run';
import { allCards, cardDef, PLAYABLE_CLASSES, poolCards, undraftable } from '../src/engine/data';
import { parseSettings } from '../src/web/settings';

const of = (set: string) => allCards().filter((c) => c.set === set && c.collectible);

describe('League of Explorers and Whispers of the Old Gods', () => {
  it('hold every card with its launch values', () => {
    expect([of('LOE').length, of('OG').length]).toEqual([45, 134]);
    const looks = (id: string) => { const c = cardDef(id); return [c.name, c.cost, c.attack, c.health]; };
    expect(looks('LOE_092')).toEqual(['Arch-Thief Rafaam', 9, 7, 8]);
    expect(looks('OG_293')).toEqual(['Dark Arakkoa', 6, 5, 7]);
    expect(looks('OG_286')).toEqual(['Twilight Elder', 3, 3, 4]);
    expect([cardDef('LOE_051').spellDamage, cardDef('OG_082').spellDamage, cardDef('OG_209').spellDamage]).toEqual([2, 2, undefined]);
    expect([cardDef('LOE_118').durability, cardDef('OG_024').overload]).toEqual([3, 2]);
    expect([cardDef('OG_188').mechanics, cardDef('OG_334').mechanics]).toEqual([['BATTLECRY'], undefined]);
  });

  it('are drafted together, in the format that took the place of The League of Explorers', () => {
    expect(POOLS.map((p) => [p.id, p.ready])).toEqual([['CLASSIC', true], ['GVG', true], ['TGT', true], ['OG', true]]);
    for (const set of ['LOE', 'OG']) expect(POOLS.filter((p) => poolCards(p.id).some((c) => c.set === set)).map((p) => p.id)).toEqual(['OG']);
    expect(newRun('x', 'OG').pool).toBe('OG');
    expect(parseSettings(JSON.stringify({ pool: 'LOE' })).pool).toBe('OG');
  });

  it('are an era of their own in Constructed', () => {
    expect(setsOf('TGT').map(([id]) => id)).toEqual(['VANILLA', 'NAXX', 'GVG', 'BRM', 'TGT']);
    expect(setsOf('OG').map(([id]) => id)).toEqual(['VANILLA', 'BRM', 'TGT', 'LOE', 'OG']);
    expect(SETS.map(([id]) => id)).toEqual(['VANILLA', 'NAXX', 'GVG', 'BRM', 'TGT', 'LOE', 'OG']);
  });

  it('are played in Standard: without Naxxramas, Goblins vs Gnomes and the reward cards, for random effects and the opponent\'s guesses too', () => {
    const standard = new Set(poolCards('STANDARD').map((c) => c.id));
    expect([...new Set(poolCards('STANDARD').map((c) => c.set))].sort()).toEqual(['BRM', 'LOE', 'OG', 'TGT', 'VANILLA']);
    expect(standard.size).toBe(poolCards('CLASSIC').length - 2 + ['BRM', 'TGT', 'LOE', 'OG'].reduce((n, set) => n + of(set).length, 0));
    expect(['VAN_EX1_062', 'VAN_NEW1_016'].some((id) => standard.has(id))).toBe(false);
    expect(classSecrets('HUNTER', 'STANDARD')).toContain('LOE_021');
    expect(classSecrets('PALADIN', 'STANDARD')).not.toContain('FP1_020');
    for (let i = 0; i < 300; i++) expect(standard.has(likelyCard('MAGE', i / 300, 'STANDARD', false))).toBe(true);
    for (const d of OPPONENTS) for (const id of d.cards) expect([d.id, id, poolCards(eraPool(d.era)).some((c) => c.id === id)]).toEqual([d.id, id, true]);
  });

  it('have the owner\'s ratings', () => {
    for (const p of POOLS.filter((x) => x.ready)) for (const cls of PLAYABLE_CLASSES) for (const c of cardPool(cls, p.id)) expect([c.id, isRated(c.id)]).toEqual([c.id, true]);
  });

  it('keep C\'Thun and the 17 cards that name him out of drafts, but not out of random effects', () => {
    const cult = of('OG').filter(undraftable);
    expect(cult).toHaveLength(18);
    for (const cls of PLAYABLE_CLASSES) expect(cardPool(cls, 'OG').some(undraftable)).toBe(false);
    const random = new Set(poolCards('OG').map((c) => c.id));
    expect(cult.every((c) => random.has(c.id))).toBe(true);
    expect(PLAYABLE_CLASSES.flatMap((cls) => cardPool(cls, 'OG')).filter((c) => c.set === 'OG' && c.cardClass !== 'NEUTRAL').length
      + cardPool('NEUTRAL', 'OG').filter((c) => c.set === 'OG').length).toBe(116);
  });
});
