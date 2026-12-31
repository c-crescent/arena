import { legalActions } from '../engine/game';
import { cardDef } from '../engine/data';
import type { Action, GameState, PlayerId, PlayerState } from '../engine/types';
import { act } from './choices';
import { BURN, POWER_DAMAGE } from './knowledge';

const NODES = 5000;
const GAMBLES = 4;
const UNSURE = 100;
// Damage a card can bring that `BURN` does not count, as it is not aimed at the hero.
const INDIRECT: Record<string, number> = { LOEA16_3: 10, LOEA16_4: 10, OG_104: 10, OG_280: 20 };

// A generous ceiling on this turn's damage, so the search only runs when a kill is conceivable.
function damageCeiling(state: GameState, p: PlayerId): number {
  const me = state.players[p];
  const minions = me.board.reduce((sum, m) => sum + m.attack * 2, 0);
  const hero = 2 * ((me.weapon?.attack ?? 0) + me.heroAttack);
  const hand = me.hand.reduce((sum, h) => {
    const def = cardDef(h.cardId);
    return sum + Math.max(BURN[h.cardId] ?? 0, INDIRECT[h.cardId] ?? 0, def.attack ?? 0, 2 + me.board.length * 2) + me.spellDamageTotal;
  }, 0);
  return minions + hero + hand + (POWER_DAMAGE[me.heroPowerId] ?? 0);
}

export function run(state: GameState, actions: Action[]): GameState {
  let s = state;
  for (const a of actions) {
    if (s.phase !== 'PLAY') break;
    try { s = act(s, a).state; } catch { continue; }
    s.log = [];
  }
  return s;
}

// What earlier plays changed that the board does not show: Cho'gall, Embrace the Shadow and C'Thun's bonuses.
export const thisTurn = (pl: PlayerState) => [pl.nextSpellCostsHealth, pl.healingHurts, pl.cthun?.attack, pl.cthun?.health];

const key = (s: GameState) => s.players.map((pl) => [
  pl.hp, pl.armor, pl.mana, pl.heroPowerUsed, pl.heroAttacksThisTurn, pl.weapon?.attack, pl.weapon?.durability, pl.heroAttack,
  pl.hand.map((h) => h.cardId).sort(), pl.secrets.length, thisTurn(pl),
  pl.board.map((m) => [m.cardId, m.attack, m.damage, m.attacksThisTurn, m.taunt, m.divineShield, m.frozen, m.charge, m.windfury]),
].join(':')).join('|');

const atFace = (a: Action, p: PlayerId) => ('target' in a && a.target?.kind === 'hero' && a.target.player !== p ? 0 : 1);

export interface Lethal {
  // A line that wins however the unseen cards and dice fall.
  sure: Action[] | null;
  // Lines that win only some of the time.
  gambles: Action[][];
}

export function findLethal(worlds: GameState[], p: PlayerId): Lethal {
  const out: Lethal = { sure: null, gambles: [] };
  const start = worlds[0];
  const foe = start.players[1 - p];
  if (damageCeiling(start, p) < foe.hp + foe.armor) return out;
  const seen = new Set<string>();
  let nodes = 0;
  let unsure = 0;
  const search = (s: GameState, path: Action[]): boolean => {
    for (const a of legalActions(s, p).sort((x, y) => atFace(x, p) - atFace(y, p))) {
      if (a.type === 'END_TURN') continue;
      if (++nodes > NODES || unsure > UNSURE) return false;
      const next = act(s, a).state;
      next.log = [];
      const line = [...path, a];
      if (next.phase === 'ENDED') {
        if (next.winner !== p) continue;
        if (worlds.every((w) => run(w, line).winner === p)) { out.sure = line; return true; }
        unsure++;
        if (out.gambles.length < GAMBLES && !out.gambles.some((g) => JSON.stringify(g[0]) === JSON.stringify(line[0]))) out.gambles.push(line);
        continue;
      }
      const k = key(next);
      if (seen.has(k)) continue;
      seen.add(k);
      if (search(next, line)) return true;
    }
    return false;
  };
  search(start, []);
  return out;
}
