import { describe, expect, it } from 'vitest';
import { allCards } from '../src/engine/data';
import { apply, cardDef, legalActions } from '../src/engine/game';
import type { Action, GameState, PlayerId, Target } from '../src/engine/types';
import { cardUrl, fullArtUrl, PATCHES } from '../src/web/art';
import { SPELLS } from '../src/web/effectFiles';
import { dealsDamage, destroys, hitsAll, lookOf, splits } from '../src/web/looks';
import { cardFace, inHand } from '../src/web/pieces';
import { applyBeat, toBeats, type Beat } from '../src/web/playback';
import { narrate } from '../src/web/text';
import { voiceUrl } from '../src/web/voice';
import { giveCard, putMinion, ready } from './cardkit';
import { setMana } from './helpers';

const [CTHUN, YOGG, SERVANT, CHOGALL, BLADE, YETI, FIREBALL, FLARE] = ['OG_280', 'OG_134', 'OG_087', 'OG_121', 'OG_282', 'VAN_CS2_182', 'VAN_CS2_029', 'VAN_EX1_544'];
const fresh = (player: PlayerId = 0) => {
  const s = ready('MAGE');
  s.pool = 'OG';
  s.active = player;
  setMana(s, player, 10);
  return s;
};
function run(s: GameState, action: Action, human: PlayerId = 0) {
  const { state, events } = apply(s, action, { showTriggers: true });
  const beats = toBeats(events, action, human);
  const shown = structuredClone(s);
  for (const beat of beats) applyBeat(shown, beat, state);
  return { state, events, beats, shown, log: narrate(events, s, state, human, action).map((l) => l.text) };
}
const play = (s: GameState, cardId: string, target?: Target, human: PlayerId = 0) => run(s, { type: 'PLAY', player: s.active, iid: giveCard(s, s.active, cardId), ...(target && { target }) }, human);
const kinds = <K extends Beat['kind']>(beats: Beat[], kind: K) => beats.filter((b): b is Extract<Beat, { kind: K }> => b.kind === kind);
const minion = (iid: number): Target => ({ kind: 'minion', iid });

describe('every card of Whispers of the Old Gods', () => {
  it('plays out on screen to the real result, for either side', () => {
    const cards = allCards().filter((d) => d.set === 'OG' && d.type !== 'HERO_POWER');
    expect(cards.length).toBeGreaterThan(134);
    for (const { id } of cards) for (const player of [0, 1] as const) {
      const s = fresh(player);
      for (const p of [0, 1] as const) { putMinion(s, p, YETI); putMinion(s, p, 'VAN_CS2_172'); putMinion(s, p, CTHUN); }
      s.players[player].spellsCastThisGame = 6;
      const iid = giveCard(s, player, id);
      const first = legalActions(s, player).find((a) => a.type === 'PLAY' && a.iid === iid);
      if (!first) continue;
      let now = s;
      for (let action: Action | undefined = first; action; action = now.discovery && { type: 'DISCOVER', player: now.discovery.player, index: 0 }) {
        const { state, shown, log } = run(now, action);
        expect([id, shown.players.map((p) => p.board.map((m) => m.cardId))]).toEqual([id, state.players.map((p) => p.board.map((m) => m.cardId))]);
        expect(log.filter((l) => /undefined|null|NaN/.test(l))).toEqual([]);
        now = state;
      }
    }
  });
  it('has a sound for each spell, and a voice for each minion', () => {
    const own = allCards().filter((d) => d.set === 'OG');
    expect(own.filter((c) => c.type === 'SPELL' && !/^OG_\d+[ab]$/.test(c.id) && !SPELLS[c.name]).map((c) => c.name)).toEqual([]);
    expect(own.filter((c) => c.type === 'MINION' && !(['play', 'attack', 'death'] as const).every((kind) => voiceUrl(c.id, kind))).map((c) => c.name)).toEqual([]);
    expect(voiceUrl(CTHUN, 'play')).toContain('OldGod_Play_01');
  });
  it('gives damage its look, and none to what only speaks of damage', () => {
    expect(['OG_086', 'OG_116', 'OG_206', 'OG_120'].map(lookOf)).toEqual(['fire', 'shadow', 'lightning', 'arcane']);
    expect([splits(CTHUN), splits('OG_116'), hitsAll('OG_120'), destroys('OG_239')]).toEqual([true, true, true, true]);
    expect(['OG_104', 'OG_209', 'OG_276', 'OG_303', 'OG_162'].map(dealsDamage)).toEqual([false, false, false, false, true]);
  });
  it('shows launch pictures', () => {
    expect(cardUrl(CTHUN)).toContain('archive/20230913152108');
    expect(PATCHES.OG_044a).toEqual({ attack: true, text: ['Charge, Taunt'] });
    expect(fullArtUrl('OG_094')).toContain('Power_Word-_Tentacles_full.jpg');
    expect(fullArtUrl('VAN_EX1_134')).toContain('SI7_Agent_full.jpg');
  });
});

describe("C'Thun growing", () => {
  it('is shown and logged where he is, once this player has had him', () => {
    const s = fresh();
    const iid = giveCard(s, 0, CTHUN);
    const { beats, log, shown, state } = play(s, 'OG_281');
    expect(kinds(beats, 'cthun')).toMatchObject([{ who: 0, attack: 8, health: 8, taunt: false }]);
    expect(log).toContain("Your C'Thun grows to 8/8");
    expect(play(structuredClone(state), 'OG_284').log).toContain("Your C'Thun gains Taunt");
    const card = shown.players[0].hand.find((h) => h.iid === iid)!;
    expect(inHand(shown.players[0], card)).toMatchObject({ attack: 8, health: 8 });
    expect(cardFace(CTHUN, 10, inHand(shown.players[0], card))).toMatch(/now atk up[^>]*>8<.*now hp up[^>]*>8</);
  });
  it('says nothing of one that the opponent never had', () => {
    const s = fresh(1);
    const { beats, log } = play(s, 'OG_281');
    expect([kinds(beats, 'cthun').length, log.filter((l) => l.includes("opponent's C'Thun"))]).toEqual([0, []]);
  });
  it('counts what a sacrifice gave him', () => {
    const s = fresh();
    giveCard(s, 0, CTHUN);
    const m = putMinion(s, 0, YETI);
    expect(play(s, BLADE, minion(m.iid)).log).toContain("Your C'Thun grows to 10/11");
  });
  it('arrives as large as he is, and throws at most ten volleys that add up', () => {
    const s = fresh();
    s.players[0].cthun = { attack: 19, health: 19, taunt: true };
    putMinion(s, 1, YETI);
    const { beats, state } = play(s, CTHUN);
    const hits = kinds(beats, 'hits');
    expect(hits.length).toBeLessThanOrEqual(10);
    expect(hits.flatMap((b) => b.hits).reduce((n, h) => n + h.amount, 0)).toBe(25);
    const shown = structuredClone(s);
    for (const b of beats) { applyBeat(shown, b, state); if (b.kind === 'summon') break; }
    expect(shown.players[0].board[0]).toMatchObject({ attack: 25, maxHealth: 25, taunt: true });
  });
});

describe('the spells of Yogg-Saron', () => {
  const cast = (seed: number, human: PlayerId = 0) => {
    const s = fresh();
    s.rngState = seed;
    s.players[0].spellsCastThisGame = 8;
    putMinion(s, 0, YETI);
    putMinion(s, 1, YETI);
    return play(s, YOGG, undefined, human);
  };
  it('are shown one by one and logged, for many games', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { events, beats, log, shown, state } = cast(seed);
      const spells = events.filter((e) => e.type === 'randomCast');
      const casts = kinds(beats, 'cast');
      expect(casts.map((b) => b.nth)).toEqual(spells.map((_, i) => i + 1));
      expect(casts.every((b) => b.of === spells.length && b.by === YOGG && b.cardId)).toBe(true);
      expect(log.filter((l) => l.startsWith('Yogg-Saron casts '))).toHaveLength(spells.length);
      expect(shown.players.map((p) => p.board.map((m) => m.cardId))).toEqual(state.players.map((p) => p.board.map((m) => m.cardId)));
    }
  });
  it('never tell the other player which secret it was', () => {
    let secrets = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { events, beats, log } = cast(seed, 1);
      const set = events.filter((e) => e.type === 'secretPlayed').map((e) => e.cardId as string);
      secrets += set.length;
      const revealed = events.filter((e) => e.type === 'secretRevealed' || e.type === 'randomCast').map((e) => e.cardId);
      for (const id of set.filter((x) => !revealed.includes(x))) expect(JSON.stringify([kinds(beats, 'cast'), log])).not.toContain(cardDef(id).name);
      for (const b of kinds(beats, 'cast')) if (events.filter((e) => e.type === 'randomCast')[b.nth - 1].secret) expect(b.cardId).toBeNull();
    }
    expect(secrets).toBeGreaterThan(0);
  });
  it('are named after Servant of Yogg-Saron when he casts', () => {
    const { log, beats } = play(fresh(), SERVANT);
    expect(log.some((l) => l.startsWith('Servant of Yogg-Saron casts '))).toBe(true);
    expect(kinds(beats, 'cast')).toMatchObject([{ by: SERVANT, nth: 1, of: 1 }]);
  });
});

describe('the other rules of the Old Gods on screen', () => {
  it("shows that Cho'gall's spell costs Health, not Mana", () => {
    const s = play(fresh(), CHOGALL).state;
    const card = { iid: 1, cardId: FIREBALL, costMod: 0 };
    expect(cardFace(FIREBALL, 4, inHand(s.players[0], card))).toContain('cost-now blood');
    setMana(s, 0, 5);
    const { beats, log, shown } = play(s, FIREBALL, { kind: 'hero', player: 1 });
    expect(log.slice(0, 2)).toEqual(['You play Fireball on the enemy hero', 'You pay 4 Health for it']);
    expect(kinds(beats, 'hits')).toMatchObject([{ hits: [{ key: 'h:0', amount: 4 }] }, { hits: [{ key: 'h:1', amount: 6 }], cause: { cardId: FIREBALL } }]);
    expect(kinds(beats, 'hits')[0].cause).toBeUndefined();
    expect(shown.players[0]).toMatchObject({ mana: 5, hp: 26 });
  });
  it('says how much Mana a Forbidden card took', () => {
    const s = fresh();
    setMana(s, 0, 7);
    const m = putMinion(s, 1, YETI);
    expect(play(s, 'OG_086', minion(m.iid)).log[0]).toBe('You play Forbidden Flame on the enemy Chillwind Yeti, spending 7 Mana');
  });
  it('changes all minions at once with Evolve', () => {
    const s = fresh();
    for (let i = 0; i < 3; i++) putMinion(s, 0, YETI);
    expect(kinds(play(s, 'OG_027').beats, 'transform').map((b) => b.into.length)).toEqual([3]);
  });
  it('changes the whole hand at once with Renounce Darkness, and names the Hero Power', () => {
    const s = ready('WARLOCK');
    s.pool = 'OG';
    setMana(s, 0, 10);
    s.players[0].hand = [];
    for (let i = 0; i < 3; i++) giveCard(s, 0, 'VAN_CS2_062');
    const { beats, log, shown, state } = play(s, 'OG_118');
    expect(kinds(beats, 'recast').map((b) => b.into.length)).toEqual([3]);
    expect(shown.players[0].hand).toEqual(state.players[0].hand);
    expect(log.at(-1)).toBe(`Your Hero Power becomes ${cardDef(state.players[0].heroPowerId).name}`);
  });
  it('names the cards you get, but only counts those of the opponent', () => {
    expect(play(fresh(), 'OG_122').log).toContain('You get 2 copies of Bananas');
    expect(play(fresh(1), 'OG_122').log).toContain('Opponent gets 2 cards');
  });
  it('tells of secrets that are taken away, and names only your own', () => {
    for (const card of ['OG_254', FLARE]) {
      const lost = (player: PlayerId) => { const s = fresh(player); s.players[1 - player].secrets = ['VAN_EX1_289', 'VAN_EX1_295']; return play(s, card).log; };
      expect(lost(0)).toContain('Opponent loses 2 secrets');
      expect(lost(1)).toContain('You lose Ice Barrier and Ice Block');
    }
  });
});
