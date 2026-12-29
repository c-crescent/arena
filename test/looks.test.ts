import { describe, expect, it } from 'vitest';
import { apply } from '../src/engine/game';
import type { Action, GameState } from '../src/engine/types';
import { dealsDamage, destroys, hitsAll, lookOf, splits } from '../src/web/looks';
import { applyBeat, changes, toBeats, type Beat } from '../src/web/playback';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const [YETI, FIREBALL, ARCHER, JUGGLER, SPIDER] = ['VAN_CS2_182', 'VAN_CS2_029', 'VAN_CS2_189', 'VAN_NEW1_019', 'VAN_EX1_097'];
const mine = () => { const s = startGame('looks', ['MAGE', 'MAGE']); clearHand(s, 0); setMana(s, 0, 10); s.log = []; return s; };
const play = (s: GameState, action: Action) => { const { state, events } = apply(s, action); return { state, beats: toBeats(events, action, 0) }; };
const cast = (s: GameState, cardId: string, target?: number) => play(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, cardId), ...(target !== undefined && { target: { kind: 'minion', iid: target } }) } as Action);
const hits = (beats: Beat[]) => beats.filter((b) => b.kind === 'hits');

describe('how damage looks', () => {
  it('follows the official spell school', () => {
    expect([FIREBALL, 'VAN_CS2_024', 'VAN_EX1_277', 'VAN_CS2_057', 'VAN_CS2_093', 'VAN_EX1_596', 'VAN_EX1_154'].map(lookOf)).toEqual(['fire', 'frost', 'arcane', 'shadow', 'holy', 'fel', 'nature']);
  });
  it('gives cards without a school a physical or fitting look', () => {
    expect(['VAN_EX1_238', 'VAN_EX1_617', 'VAN_EX1_129', 'VAN_CS2_108', 'VAN_HERO_08bp', 'VAN_HERO_05bp', 'SHADOWFORM_1'].map(lookOf)).toEqual(['lightning', 'arrow', 'knife', 'slash', 'fire', 'arrow', 'shadow']);
  });
  it('gives Blackrock Mountain its fire', () => {
    // Flamewaker, Dragon's Breath, Lava Shock, DIE, INSECT!, Blackwing Corruptor, then Demonwrath, Quick Shot, Axe Flinger and Revenge.
    expect(['BRM_002', 'BRM_003', 'BRM_011', 'BRM_027p', 'BRM_034', 'BRM_005', 'BRM_013', 'BRM_016', 'BRM_015'].map(lookOf)).toEqual(['fire', 'fire', 'fire', 'fire', 'fire', 'fel', 'arrow', 'knife', 'slash']);
  });
  it('reads from the text what a card does', () => {
    expect(['VAN_HERO_07bp', 'VAN_CS2_092', FIREBALL].map(dealsDamage)).toEqual([false, false, true]);
    expect(['VAN_CS2_032', 'VAN_CS2_093', FIREBALL].map(hitsAll)).toEqual([true, true, false]);
    expect([splits('VAN_EX1_277'), splits(FIREBALL), destroys('VAN_CS2_076')]).toEqual([true, false, true]);
  });
});

describe('what caused a hit', () => {
  it('is the spell, or the minion whose Battlecry it was', () => {
    const s = mine();
    const m = putMinion(s, 1, YETI);
    expect(hits(cast(s, FIREBALL, m.iid).beats)[0]).toMatchObject({ cause: { who: 0, cardId: FIREBALL, from: 'h:0' } });
    const t = mine();
    const target = putMinion(t, 1, YETI);
    const { beats } = cast(t, ARCHER, target.iid);
    const from = hits(beats)[0].cause!.from;
    expect(from).toMatch(/^m:/);
    expect(beats.find((b) => b.kind === 'aim')).toMatchObject({ from, strikes: true });
  });
  it('is the minion that acts on its own', () => {
    const s = mine();
    const juggler = putMinion(s, 0, JUGGLER);
    expect(hits(cast(s, YETI).beats)[0].cause).toEqual({ who: 0, cardId: null, from: `m:${juggler.iid}` });
  });
  it('is the minion whose turn or spell effect it is', () => {
    for (const id of ['VAN_EX1_298', 'VAN_EX1_249']) { // Ragnaros the Firelord, Baron Geddon
      const s = mine();
      const m = putMinion(s, 0, id);
      const [hit] = hits(play(s, { type: 'END_TURN', player: 0 }).beats);
      expect([id, hit.cause]).toEqual([id, { who: 0, cardId: null, from: `m:${m.iid}` }]);
      expect([id, hit.hits.length]).toEqual([id, id === 'VAN_EX1_298' ? 1 : 2]);
    }
    const s = mine();
    const demolisher = putMinion(s, 1, 'VAN_EX1_102');
    expect(hits(play(s, { type: 'END_TURN', player: 0 }).beats)[0].cause).toEqual({ who: 1, cardId: null, from: `m:${demolisher.iid}` });
    const t = mine();
    const pyro = putMinion(t, 0, 'VAN_NEW1_020');
    const [spell, burst] = hits(cast(t, FIREBALL, putMinion(t, 1, YETI).iid).beats);
    expect(spell.cause).toMatchObject({ cardId: FIREBALL });
    expect(burst.cause).toEqual({ who: 0, cardId: null, from: `m:${pyro.iid}` });
  });
  it('is Alexstrasza when she sets the Health of a hero', () => {
    for (const [player, was] of [[0, 4], [1, 30]] as const) {
      const s = mine();
      s.players[player].hp = was;
      const { state, beats } = play(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, 'VAN_EX1_561'), target: { kind: 'hero', player } });
      expect(beats.map((b) => b.kind)).toEqual(['card', 'summon', 'aim', 'health']);
      const from = `m:${state.players[0].board[0].iid}`;
      expect(beats[2]).toMatchObject({ from, strikes: true });
      expect(beats[3]).toEqual({ kind: 'health', who: player, hp: 15, from });
      applyBeat(s, beats[3], state);
      expect(s.players[player].hp).toBe(15);
    }
    expect(lookOf('VAN_EX1_561')).toBe('fire');
  });
  it('is Flamewaker for its missiles, not the spell that set it off', () => {
    const s = mine();
    const waker = putMinion(s, 0, 'BRM_002');
    const [spell, ...missiles] = hits(cast(s, 'VAN_CS2_024', putMinion(s, 1, YETI).iid).beats);
    expect(spell.cause).toMatchObject({ cardId: 'VAN_CS2_024' });
    expect(missiles.length).toBeGreaterThan(0);
    for (const m of missiles) expect(m.cause).toEqual({ who: 0, cardId: null, from: `m:${waker.iid}` });
  });
  it('is nothing in an attack, but the Deathrattle that follows has its own', () => {
    const s = mine();
    const [a, d] = [putMinion(s, 0, YETI), putMinion(s, 1, SPIDER)];
    a.summonedTurn = -1;
    const [fight, rattle] = hits(play(s, { type: 'ATTACK', player: 0, attacker: a.iid, target: { kind: 'minion', iid: d.iid } }).beats);
    expect(fight.cause).toBeUndefined();
    expect(rattle.cause?.from).toBe(`m:${d.iid}`);
  });
  it('destroys before it draws', () => {
    const s = mine();
    expect(cast(s, 'VAN_EX1_161', putMinion(s, 1, YETI).iid).beats.map((b) => b.kind)).toEqual(['card', 'deaths', 'draw', 'draw']);
  });
  it('shows every missile on its own', () => {
    expect(hits(cast(mine(), 'VAN_EX1_277').beats).map((b) => [b.hits.length, !!b.more])).toEqual([[1, true], [1, true], [1, false]]);
  });
});

describe('what the engine does not report', () => {
  it('is found by comparing the minions', () => {
    const s = mine();
    const [m, other] = [putMinion(s, 1, 'VAN_EX1_008'), putMinion(s, 1, YETI)];
    const silenced = cast(s, 'VAN_EX1_332', m.iid).state;
    expect(changes(s, silenced)).toEqual([expect.objectContaining({ key: `m:${m.iid}`, silenced: true, bared: true, frozen: false })]);
    expect(changes(s, cast(s, 'VAN_CS2_026').state).filter((c) => c.frozen).map((c) => c.key)).toEqual([`m:${m.iid}`, `m:${other.iid}`]);
    expect(changes(s, s)).toEqual([]);
  });
  it('Lord Jaraxxus replaces the hero', () => {
    expect(cast(mine(), 'VAN_EX1_323').beats.map((b) => b.kind)).toEqual(['card', 'hero', 'weapon']);
  });
});
