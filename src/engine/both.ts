// Fandral Staghelm: a Choose One card does both. Such a play carries no `choice`, and `Ctx.both` is set.
import { SCRIPTS, type Ctx } from './effects/cards';
import * as P from './effects/primitives';
import type { GameState, PlayerId } from './types';

export const choosesBoth = (state: GameState, p: PlayerId, cardId: string): boolean =>
  !!SCRIPTS[cardId]?.chooseOne && state.players[p].board.some((m) => m.cardId === 'OG_044' && !m.silenced);

// The second effect comes first where that is better for the player: Power of the Wild buffs its own Panther, Keeper of the
// Grove silences before it hits, Cenarius and Dark Wispers do not waste their buff.
const SECOND_FIRST = new Set(['VAN_EX1_160', 'VAN_EX1_166', 'VAN_EX1_573', 'GVG_041']);

const become = (id: string) => (c: Ctx) => P.transform(c.state, c.source!, id);
// Cards whose two effects become one.
const MERGED: Record<string, (c: Ctx) => void> = {
  // Wrath: one hit, so Spell Damage counts once.
  VAN_EX1_154: (c) => { if (c.target) P.dealDamage(c.state, c.target, 4 + c.sd, { player: c.player }); P.drawCards(c.state, c.player, 1); },
  // Starfall: one hit on the target too. A friendly target takes 5; that it took 7 at launch was a bug.
  VAN_NEW1_007: (c) => P.together(c.state, () => {
    const aim = P.targetMinion(c.state, c.target);
    if (aim) P.damageMinion(c.state, aim, 5 + (aim.owner === c.player ? 0 : 2) + c.sd, { player: c.player });
    for (const m of c.state.players[1 - c.player].board) if (m !== aim) P.damageMinion(c.state, m, 2 + c.sd, { player: c.player });
  }),
  VAN_EX1_165: become('OG_044a'), // Druid of the Claw
  BRM_010: become('OG_044b'), // Druid of the Flame
  AT_042: become('OG_044c'), // Druid of the Saber
};

// Runs a card's script, once for each effect chosen.
export function runChosen(cardId: string, script: (c: Ctx) => void, c: Ctx): void {
  if (!c.both) script(c);
  else if (MERGED[cardId]) MERGED[cardId](c);
  else for (const choice of SECOND_FIRST.has(cardId) ? [1, 0] : [0, 1]) script({ ...c, choice });
}
