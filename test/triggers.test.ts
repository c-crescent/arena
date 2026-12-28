import { describe, expect, it } from 'vitest';
import { apply, HERO_ATTACKER } from '../src/engine/game';
import type { Action, GameState, PlayerId } from '../src/engine/types';
import { toBeats } from '../src/web/playback';
import { minionTile } from '../src/web/render';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const YETI = 'VAN_CS2_182';
const JUGGLER = 'VAN_NEW1_019';
const EMPEROR = 'BRM_028';
const YSERA = 'VAN_EX1_572';
const GEOMANCER = 'VAN_CS2_142';

function ready(): GameState {
  const s = startGame('triggers', ['MAGE', 'PALADIN']);
  for (const p of [0, 1] as PlayerId[]) clearHand(s, p);
  setMana(s, 0, 10);
  return s;
}
const show = (s: GameState, action: Action) => {
  const { state, events } = apply(s, action, { showTriggers: true });
  return { state, beats: toBeats(events, action, 0), fired: events.filter((e) => e.type === 'triggered').map((e) => e.cardId) };
};
const end: Action = { type: 'END_TURN', player: 0 };

describe('triggers light up', () => {
  it('with what they bring about', () => {
    const s = ready();
    const m = putMinion(s, 0, JUGGLER);
    const { beats, fired } = show(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, YETI) });
    expect(fired).toEqual([JUGGLER]);
    expect(beats.map((b) => [b.kind, b.lit])).toEqual([['card', undefined], ['summon', undefined], ['hits', [`m:${m.iid}`]]]);
  });

  it('before the turn passes, when nothing else shows', () => {
    const s = ready();
    giveCard(s, 0, YETI);
    const keys = [EMPEROR, YSERA].map((id) => `m:${putMinion(s, 0, id).iid}`);
    const { beats } = show(s, end);
    expect(beats[0]).toEqual({ kind: 'triggers', lit: keys });
    expect(beats[1].kind).toBe('turn');
  });

  it('only when they do something', () => {
    const s = ready();
    putMinion(s, 0, EMPEROR); // no cards to make cheaper
    putMinion(s, 1, YSERA); // not its turn
    expect(show(s, end).fired).toEqual([]);
    const silenced = ready();
    putMinion(silenced, 0, YSERA).silenced = true;
    expect(show(silenced, end).fired).toEqual([]);
  });

  it('for a buff that shows only at the end', () => {
    const s = ready();
    const m = putMinion(s, 0, 'VAN_NEW1_012'); // Mana Wyrm
    const { beats } = show(s, { type: 'PLAY', player: 0, iid: giveCard(s, 0, 'VAN_CS2_023') }); // Arcane Intellect
    expect(beats.flatMap((b) => b.lit ?? [])).toEqual([`m:${m.iid}`]);
  });

  it('for weapons', () => {
    const s = ready();
    Object.assign(s.players[0], { hp: 20, weapon: { cardId: 'VAN_CS2_097', attack: 4, durability: 2 } });
    const { beats } = show(s, { type: 'ATTACK', player: 0, attacker: HERO_ATTACKER, target: { kind: 'hero', player: 1 } });
    expect(beats.flatMap((b) => b.lit ?? [])).toEqual(['w:0']);
  });

  it('without changing the game, or its log when nobody asks', () => {
    const s = ready();
    putMinion(s, 0, JUGGLER);
    putMinion(s, 0, YSERA);
    const action: Action = { type: 'PLAY', player: 0, iid: giveCard(s, 0, YETI) };
    const [plain, told] = [apply(s, action), apply(s, action, { showTriggers: true })];
    expect(plain.events.some((e) => e.type === 'triggered')).toBe(false);
    expect({ ...told.state, log: told.state.log.filter((e) => e.type !== 'triggered') }).toEqual(plain.state);
  });
});

describe('marks on a minion', () => {
  const tile = (id: string, change?: (m: ReturnType<typeof putMinion>) => void) => {
    const m = putMinion(ready(), 0, id);
    change?.(m);
    return minionTile(m, '', 'x');
  };
  it('has a bolt for a trigger until silenced', () => {
    for (const id of [JUGGLER, EMPEROR, YSERA, 'AT_100', 'AT_124']) expect(tile(id), id).toContain('class="bolt"');
    for (const id of [YETI, GEOMANCER, 'VAN_CS2_033', 'VAN_EX1_170']) expect(tile(id), id).not.toContain('class="bolt"');
    expect(tile(JUGGLER, (m) => { m.silenced = true; })).not.toContain('class="bolt"');
    expect(tile(YETI, (m) => { m.dieAtTurnEnd = true; })).toContain('class="bolt"');
  });
  it('glows with Spell Damage, printed or given', () => {
    expect(tile(GEOMANCER)).toContain('spell damage +1');
    expect(tile(GEOMANCER)).toContain('class="spell-light"');
    expect(tile(YETI)).not.toContain('class="spell-light"');
    expect(tile(YETI, (m) => { m.spellDamage = 1; })).toContain('class="spell-light"');
    expect(tile(GEOMANCER, (m) => { m.spellDamage = 0; })).not.toContain('class="spell-light"');
  });
});
