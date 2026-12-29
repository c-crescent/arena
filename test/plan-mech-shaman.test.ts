import { describe, expect, it } from 'vitest';
import { createPolicy } from '../src/ai/planner';
import { apply } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { clearHand, giveCard, putMinion, startGame } from './helpers';

const LEEROY = 'VAN_EX1_116', LAVA_BURST = 'VAN_EX1_241', CROC = 'VAN_CS2_120', YETI = 'VAN_CS2_182';
const bot = createPolicy();

function table(hand: string[], deckId = 'mech-shaman'): GameState {
  const s = startGame('mech', ['SHAMAN', 'PRIEST']);
  Object.assign(s, { openLists: true, deckIds: [deckId, null] });
  clearHand(s, 0);
  for (const id of hand) giveCard(s, 0, id);
  Object.assign(s.players[0], { mana: 5, maxMana: 5 });
  return s;
}

function played(s: GameState): { cards: string[]; winner: number | null } {
  const rng = { rngState: 1 };
  const cards: string[] = [];
  let after = s;
  for (let i = 0; i < 30 && after.phase === 'PLAY'; i++) {
    const action = bot(after, rng);
    if (action.type === 'END_TURN') break;
    if (action.type === 'PLAY') cards.push(after.players[0].hand.find((h) => h.iid === action.iid)!.cardId);
    after = apply(after, action).state;
  }
  return { cards, winner: after.winner };
}

describe('Mech Shaman', () => {
  it('keeps Leeroy Jenkins for the kill', () => {
    expect(played(table([LEEROY])).cards).toEqual([]);
    const kill = table([LEEROY]);
    kill.players[1].hp = 6;
    expect(played(kill).winner).toBe(0);
  });

  it('aims burn at the hero, where Totem Shaman clears the board', () => {
    const target = (deckId: string) => {
      const s = table([LAVA_BURST], deckId);
      s.players[0].heroPowerUsed = true;
      putMinion(s, 1, YETI);
      const action = bot(s, { rngState: 1 });
      return action.type === 'PLAY' ? action.target?.kind : undefined;
    };
    expect(target('mech-shaman')).toBe('hero');
    expect(target('totem-shaman')).toBe('minion');
  });

  it('spends burn on minions when the board is being lost', () => {
    const s = table([LAVA_BURST]);
    s.players[0].heroPowerUsed = true;
    for (const id of [YETI, YETI, CROC]) putMinion(s, 1, id);
    s.players[0].hp = 14;
    expect(bot(s, { rngState: 1 })).toMatchObject({ type: 'PLAY', target: { kind: 'minion' } });
  });
});
