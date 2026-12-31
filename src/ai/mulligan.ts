import { cardDef } from '../engine/data';
import type { GameState, PlayerId } from '../engine/types';
import { deckPlan } from './decks';
import { AREA_DAMAGE, COIN, FLOOD_CLASSES, SPELL_BODIES } from './knowledge';

// Minions that need something already on the board, or do nothing on an empty one.
const NOT_EARLY = new Set(['VAN_EX1_049', 'VAN_EX1_057', 'VAN_NEW1_017', 'VAN_EX1_005', 'VAN_EX1_045', 'VAN_NEW1_021', 'VAN_EX1_059', 'VAN_EX1_304', 'OG_123']);
const RAMP = new Set(['VAN_CS2_013', 'VAN_EX1_169']);
// Cheap answers a constructed deck is built to open with.
const CHEAP_ANSWERS = new Set(['VAN_CS2_024', 'VAN_CS2_072', 'VAN_EX1_154']);
const CHALLENGER = 'AT_079';
// As many small minions as an aggressive deck runs.
const SWARM = 10;

// Whether cheap area damage will find enough to hit. An open list says so; otherwise the class has to.
function floods(state: GameState, enemy: PlayerId): boolean {
  const foe = state.players[enemy];
  if (!state.openLists) return FLOOD_CLASSES.has(foe.heroClass);
  // Hand and deck together are the whole list, so this tells nothing about which is which.
  return [...foe.hand, ...foe.deck].map((c) => cardDef(c.cardId)).filter((d) => d.collectible && d.type === 'MINION' && d.cost <= 3 && d.health! <= 3).length >= SWARM;
}

export function chooseMulligan(state: GameState, p: PlayerId): number[] {
  const me = state.players[p];
  const second = me.hand.some((h) => h.cardId === COIN);
  const defs = me.hand.map((h) => cardDef(h.cardId));
  const body = defs.map((def) => def.type === 'MINION' || (SPELL_BODIES.has(def.id) && !def.overload));
  const keep = defs.map((def, i) => {
    if (def.id === COIN || RAMP.has(def.id)) return true;
    if (state.openLists && CHEAP_ANSWERS.has(def.id)) return true;
    if (def.cost > 3 || NOT_EARLY.has(def.id)) return false;
    if (body[i] || def.type === 'WEAPON') return true;
    return AREA_DAMAGE.has(def.id) && floods(state, p === 0 ? 1 : 0);
  });
  const early = (cost: number) => defs.some((def, i) => keep[i] && body[i] && def.cost === cost);
  const curve = second ? early(2) || early(3) : early(2) && early(3);
  const four = curve ? defs.findIndex((def) => def.cost === 4 && def.type !== 'SPELL' && !NOT_EARLY.has(def.id)) : -1;
  if (four >= 0) keep[four] = true;
  const challenger = curve && four < 0 && state.openLists ? defs.findIndex((def) => def.id === CHALLENGER) : -1;
  if (challenger >= 0) keep[challenger] = true;
  // Minions that Overload the next turn fill turn 3 only when turn 2 is covered and nothing smoother does.
  const spirits = early(2) && !early(3) ? defs.findIndex((def) => def.cost === 3 && SPELL_BODIES.has(def.id) && def.overload) : -1;
  if (spirits >= 0) keep[spirits] = true;
  const plan = deckPlan(state, p);
  if (plan?.keep) defs.forEach((def, i) => { if (def.id !== COIN) keep[i] = plan.keep!(state, p, def.id) ?? keep[i]; });
  return keep.flatMap((k, i) => (k ? [] : [i]));
}
