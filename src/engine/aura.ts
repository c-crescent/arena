import { cardDef } from './data';
import { oldGodsCost } from './paying';
import type { GameState, Minion, PlayerId } from './types';

type AddFn = (m: Minion, atk: number, hp: number) => void;
type AuraFn = (state: GameState, src: Minion, add: AddFn) => void;

function friendly(state: GameState, src: Minion): Minion[] {
  return state.players[src.owner].board;
}
function adjacent(state: GameState, src: Minion): Minion[] {
  const b = friendly(state, src);
  const i = b.indexOf(src);
  return [b[i - 1], b[i + 1]].filter(Boolean) as Minion[];
}
function isRace(m: Minion, race: string): boolean {
  return cardDef(m.cardId).race === race;
}

const AURAS: Record<string, AuraFn> = {
  VAN_CS2_122: (s, src, add) => friendly(s, src).forEach((m) => m !== src && add(m, 1, 0)),
  VAN_CS2_222: (s, src, add) => friendly(s, src).forEach((m) => m !== src && add(m, 1, 1)),
  VAN_EX1_162: (s, src, add) => adjacent(s, src).forEach((m) => add(m, 1, 0)),
  VAN_EX1_565: (s, src, add) => adjacent(s, src).forEach((m) => add(m, 2, 0)),
  VAN_NEW1_033: (s, src, add) => friendly(s, src).forEach((m) => m !== src && add(m, 1, 0)),
  VAN_EX1_507: (s, src, add) => {
    for (const p of s.players) for (const m of p.board) if (m !== src && isRace(m, 'MURLOC')) add(m, 2, 1);
  },
  VAN_NEW1_027: (s, src, add) => friendly(s, src).forEach((m) => m !== src && isRace(m, 'PIRATE') && add(m, 1, 1)),
  VAN_DS1_175: (s, src, add) => friendly(s, src).forEach((m) => m !== src && isRace(m, 'BEAST') && add(m, 1, 0)),
  VAN_EX1_508: (s, src, add) => {
    for (const p of s.players) for (const m of p.board) if (m !== src && isRace(m, 'MURLOC')) add(m, 1, 0);
  },
  GVG_021: (s, src, add) => friendly(s, src).forEach((m) => m !== src && isRace(m, 'DEMON') && add(m, 2, 2)),
  // Warhorse Trainer's recruits.
  AT_075: (s, src, add) => friendly(s, src).forEach((m) => /CS2_101t$/.test(m.cardId) && add(m, 1, 0)),
  GVG_122: (s, src) => adjacent(s, src).forEach((m) => { m.auraElusive = true; }),
  // Naga Sea Witch: the cost itself is in `effectiveCost`.
  LOE_038: (s, src) => {
    const pl = s.players[src.owner];
    if ((pl.seaWitch ?? 0) >= src.iid) return;
    pl.seaWitch = src.iid;
    for (const h of pl.hand) h.costBefore = h.costMod;
  },
};

export function refreshAuras(state: GameState): void {
  for (const p of state.players) for (const m of p.board) { m.auraAttack = 0; m.auraHealth = 0; if (m.auraElusive) m.auraElusive = false; }
  const add: AddFn = (m, atk, hp) => { m.auraAttack += atk; m.auraHealth += hp; };
  for (const p of state.players) {
    for (const m of p.board) {
      if (m.silenced) continue;
      const fn = AURAS[m.cardId];
      if (fn) fn(state, m, add);
    }
  }
}

export function hasChargeAura(state: GameState, m: Minion): boolean {
  const owner = state.players[m.owner];
  if (m.cardId === 'VAN_CS2_146' && !m.silenced && owner.weapon) return true;
  if (isRace(m, 'BEAST') && owner.board.some((x) => x.cardId === 'VAN_DS1_178' && !x.silenced)) return true;
  return false;
}

const FALLING_COST = new Set(['BRM_001', 'BRM_003', 'BRM_009', 'BRM_025']);

// `since` leaves out minions that entered play before the one with that iid, and `own` the card's own discount.
export function costAuraDelta(state: GameState, player: PlayerId, cardId: string, since = -Infinity, own = true): number {
  const def = cardDef(cardId);
  if (!own) cardId = '';
  const me = state.players[player];
  const foe = state.players[(1 - player) as PlayerId];
  let delta = oldGodsCost(me, def, since, own);
  // Volcanic Lumberer, Volcanic Drake, Dragon's Breath and Solemn Vigil: every death this turn, on either side.
  if (FALLING_COST.has(cardId)) delta -= (me.diedThisTurn?.length ?? 0) + (foe.diedThisTurn?.length ?? 0);
  if (def.race === 'DRAGON') delta -= me.dragonDiscount ?? 0;
  const count = (p: typeof me, id: string) => p.board.filter((m) => m.cardId === id && !m.silenced && m.iid > since).length;
  if (def.type === 'MINION') {
    delta += count(me, 'VAN_EX1_616') + count(foe, 'VAN_EX1_616');
    delta += 3 * count(me, 'VAN_CS2_227');
    delta -= 2 * count(me, 'VAN_EX1_315');
    if (me.minionsPlayedThisTurn === 0) delta -= count(me, 'VAN_EX1_076');
    if ((def.mechanics ?? []).includes('BATTLECRY')) delta += 2 * (count(me, 'FP1_017') + count(foe, 'FP1_017'));
    if (cardId === 'VAN_NEW1_022' && me.weapon) delta -= me.weapon.attack;
    if (cardId === 'VAN_EX1_620') delta -= me.maxHp - me.hp;
    if (cardId === 'VAN_EX1_105') delta -= me.hand.length - 1;
    if (cardId === 'VAN_EX1_586') delta -= me.board.length + foe.board.length;
    if (cardId === 'GVG_121') delta -= foe.hand.length;
    if (def.race === 'MECHANICAL') delta -= count(me, 'GVG_006');
    if (cardId === 'AT_120') delta -= me.powerUsesGame ?? 0; // Frost Giant
    if (cardId === 'AT_070') delta -= me.board.filter((m) => isRace(m, 'PIRATE')).length; // Skycap'n Kragg
  } else if (def.type === 'SPELL') {
    delta -= count(me, 'VAN_EX1_608');
    if (cardId === 'LOE_113') delta -= me.board.filter((m) => isRace(m, 'MURLOC')).length; // Everyfin is Awesome
    if (cardId === 'GVG_052' && me.board.some((m) => m.damage > 0)) delta -= 4;
  }
  return delta;
}
