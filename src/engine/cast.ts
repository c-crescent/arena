// What a spell does, and spells that nobody plays: Yogg-Saron and Servant of Yogg-Saron.
import { choosesBoth, runChosen } from './both';
import { cardDef, poolCards } from './data';
import { choosingAtRandom } from './discover';
import { SCRIPTS, type Ctx } from './effects/cards';
import { asSpell, log, processDeaths } from './events';
import { hasMechanic } from './keywords';
import { pick, randInt } from './rng';
import { refreshAll, velenMult } from './state';
import { PLAY_REQUIREMENTS, specForChoice, validTargets } from './targets';
import type { CardDef, GameState, Minion, PlayerId } from './types';

// The effect alone. Its damage is marked as a spell's, for Hallazeal.
export function resolveSpell(cardId: string, c: Ctx): void {
  const spell = SCRIPTS[cardId]?.spell;
  if (spell) asSpell(() => runChosen(cardId, spell, c));
}

const MOST_CAST = 30;

// Casts random spells for the owner of `by`, who may change on the way, and goes on if `by` leaves play. That was so until
// Patch 6.1. Deaths are settled after each spell.
export function castRandomSpells(state: GameState, by: Minion, count: number, filter: (d: CardDef) => boolean = () => true): void {
  const spells = poolCards(state.pool).filter((d) => d.type === 'SPELL' && filter(d));
  if (!spells.length) return;
  for (let i = Math.min(count, MOST_CAST); i > 0 && state.phase === 'PLAY'; i--) castAtRandom(state, by.owner, pick(state, spells).id, by.iid);
}

// Nobody "casts" this spell: no trigger, Counterspell or Spellbender answers it, it does not Overload, and it counts for
// nothing. Its target and every choice are random. One that could not be played does nothing.
export function castAtRandom(state: GameState, p: PlayerId, cardId: string, by?: number): void {
  const pl = state.players[p];
  const note = (more: Record<string, unknown>) => log(state, 'randomCast', { player: p, iid: by, ...more });
  if (hasMechanic(cardDef(cardId), 'SECRET')) {
    const fits = !pl.secrets.includes(cardId) && pl.secrets.length < 5;
    note({ secret: true, ...(!fits && { fizzled: true }) }); // not which one
    if (!fits) return;
    pl.secrets.push(cardId);
    if (pl.ruledOut) pl.ruledOut[pl.secrets.length - 1] = [];
    log(state, 'secretPlayed', { player: p, cardId });
    return;
  }
  const both = choosesBoth(state, p, cardId);
  const options = cardId === 'VAN_DS1_184' ? Math.min(3, pl.deck.length) : SCRIPTS[cardId]?.chooseOne && !both ? 2 : 0;
  const choice = options ? randInt(state, options) : undefined;
  const combo = pl.cardsPlayedThisTurn > 0;
  const targets = specForChoice(cardId, choice) ? validTargets(state, p, cardId, { choice, combo, spell: true }) : null;
  const allowed = PLAY_REQUIREMENTS[cardId]?.(state, p) ?? true;
  if (!allowed || targets?.length === 0) { note({ cardId, fizzled: true }); return; }
  const target = targets ? pick(state, targets) : undefined;
  note({ cardId, target });
  const mult = state.spellMult;
  state.spellMult = velenMult(state, p);
  try {
    choosingAtRandom(() => resolveSpell(cardId, { state, player: p, target, choice, both, combo, sd: pl.spellDamageTotal }));
  } finally { state.spellMult = mult; }
  refreshAll(state);
  processDeaths(state);
}
