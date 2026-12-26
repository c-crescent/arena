import { cardDef } from '../engine/data';
import type { GameState, PlayerId } from '../engine/types';
import { AREA_DAMAGE, COIN, FLOOD_CLASSES } from './knowledge';

// Minions that need something already on the board, or do nothing on an empty one.
const NOT_EARLY = new Set(['VAN_EX1_049', 'VAN_EX1_057', 'VAN_NEW1_017', 'VAN_EX1_005', 'VAN_EX1_045', 'VAN_NEW1_021', 'VAN_EX1_059', 'VAN_EX1_304']);
const RAMP = new Set(['VAN_CS2_013', 'VAN_EX1_169']);

export function chooseMulligan(state: GameState, p: PlayerId): number[] {
  const me = state.players[p];
  const enemy = state.players[1 - p].heroClass;
  const second = me.hand.some((h) => h.cardId === COIN);
  const keep = me.hand.map(({ cardId }) => {
    if (cardId === COIN || RAMP.has(cardId)) return true;
    const def = cardDef(cardId);
    if (def.cost > 3 || NOT_EARLY.has(cardId)) return false;
    if (def.type === 'MINION' || def.type === 'WEAPON') return true;
    return AREA_DAMAGE.has(cardId) && FLOOD_CLASSES.has(enemy);
  });
  const early = (cost: number) => me.hand.some((h, i) => keep[i] && cardDef(h.cardId).type === 'MINION' && cardDef(h.cardId).cost === cost);
  const curve = second ? early(2) || early(3) : early(2) && early(3);
  const four = curve ? me.hand.findIndex((h) => cardDef(h.cardId).cost === 4 && cardDef(h.cardId).type !== 'SPELL' && !NOT_EARLY.has(h.cardId)) : -1;
  if (four >= 0) keep[four] = true;
  return keep.flatMap((k, i) => (k ? [] : [i]));
}
