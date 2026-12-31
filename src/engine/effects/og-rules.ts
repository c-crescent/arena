// Whispers of the Old Gods, April 2016: the cards that needed a rule of their own. The other cards are in the `og-*` files beside this one.
// Fandral Staghelm is `both.ts`, Silithid Swarmer `heldBack` in `combat.ts` and Thing from Below `oldGodsCost` in `paying.ts`.
import { castRandomSpells } from '../cast';
import { cthunDied, cthunHasTen, CTHUN, empower } from '../cthun';
import { cardDef } from '../data';
import { processDeaths } from '../events';
import { addOneOneCopy, shift } from '../hand';
import { hasMechanic } from '../keywords';
import { spendAllMana } from '../paying';
import { setPower } from '../power';
import { randInt } from '../rng';
import { health, refreshAll } from '../state';
import { evolve, renounce } from '../transforming';
import type { GameEvent } from '../types';
import { dmg, friendlyMinions, reg, tm, type Ctx } from './cards';
import { split } from './gvg';
import * as P from './primitives';

const mine = (c: Ctx, ev: GameEvent) => ev.player === c.player;
const grow = (c: Ctx, atk: number, hp: number) => { P.buff(c.source!, atk, hp); refreshAll(c.state); };
const feed = (n: number) => (c: Ctx) => empower(c.state, c.player, n, n);
const withTen = (fn: (c: Ctx) => void) => (c: Ctx) => { if (cthunHasTen(c.state.players[c.player])) fn(c); };

// ---------------- C'Thun ----------------
const MOST_HITS = 100;
reg('OG_280', { battlecry: (c) => split(c, Math.min(MOST_HITS, c.source!.attack), () => P.enemyCharacters(c.state, c.player)) });
reg('OG_281', { battlecry: feed(2) });
reg('OG_283', { battlecry: feed(2) });
reg('OG_339', { battlecry: feed(2) });
reg('OG_293', { battlecry: feed(3) });
reg('OG_162', { battlecry: (c) => { if (c.target) dmg(c, c.target, 2); feed(2)(c); } });
reg('OG_284', { battlecry: (c) => empower(c.state, c.player, 0, 0, true) });
reg('OG_282', { battlecry: (c) => { const m = tm(c); if (m) { const hp = health(m); P.destroy(m); empower(c.state, c.player, m.attack, hp); } } });
reg('OG_255', { battlecry: (c) => { feed(2)(c); if (cthunDied(c.state.players[c.player])) P.shuffleIntoDeck(c.state, c.player, CTHUN); } });
reg('OG_286', { triggers: { turnEnd: (c, ev) => { if (mine(c, ev)) feed(1)(c); } } });
reg('OG_302', { triggers: { minionDies: (c, ev) => { if (mine(c, ev)) feed(1)(c); } } });
reg('OG_303', { triggers: { afterSpellCast: (c, ev) => { if (mine(c, ev)) feed(1)(c); } } });
reg('OG_321', { triggers: { damage: (c, ev) => { if (ev.kind === 'minion' && ev.iid === c.source!.iid) feed(1)(c); } } });
reg('OG_334', { triggers: { heal: feed(1) } });
reg('OG_096', { battlecry: withTen((c) => P.healHero(c.state, c.player, 10)) });
reg('OG_131', { battlecry: withTen((c) => { P.summon(c.state, c.player, 'OG_319', friendlyMinions(c).indexOf(c.source!) + 1 || undefined); }) });
reg('OG_188', { battlecry: withTen((c) => grow(c, 0, 5)) });
reg('OG_301', { battlecry: withTen((c) => P.gainArmor(c.state, c.player, 10)) });

// ---------------- Spend all your Mana ----------------
const spend = (c: Ctx) => spendAllMana(c.state, c.player);
reg('OG_051', { battlecry: (c) => { const n = spend(c); grow(c, n, n); } });
reg('OG_086', { spell: (c) => { const n = spend(c); if (c.target) dmg(c, c.target, n + c.sd); } });
reg('OG_101', { spell: (c) => { const n = spend(c); const id = P.randomPoolCard(c.state, (d) => d.type === 'MINION' && d.cost === n); if (id) P.summon(c.state, c.player, id); } });
reg('OG_114', { spell: (c) => { for (let n = spend(c); n > 0; n--) P.summon(c.state, c.player, 'OG_114a'); } });
reg('OG_198', { spell: (c) => { const n = spend(c); if (c.target) P.heal(c.state, c.target, 2 * n, { player: c.player }); } });

// ---------------- Random spells, and what the match remembers ----------------
reg('OG_087', { battlecry: (c) => castRandomSpells(c.state, c.source!, 1, (d) => d.cost <= 5) });
reg('OG_134', { battlecry: (c) => castRandomSpells(c.state, c.source!, c.state.players[c.player].spellsCastThisGame ?? 0) });
// N'Zoth: the printed Deathrattle counts, not one a minion was given. With too many, chance decides which return.
reg('OG_133', { battlecry: (c) => {
  const dead = (c.state.players[c.player].graveyard ?? []).filter((id) => hasMechanic(cardDef(id), 'DEATHRATTLE'));
  while (dead.length > 7 - friendlyMinions(c).length) dead.splice(randInt(c.state, dead.length), 1);
  for (const id of dead) P.summon(c.state, c.player, id);
} });
reg('OG_028', {});
reg('OG_044', {});

// ---------------- Transforming, paying with Health, changing class ----------------
reg('OG_027', { spell: (c) => { for (const m of [...friendlyMinions(c)]) evolve(c.state, m); } });
reg('OG_328', { battlecry: (c) => { const m = tm(c); if (m) evolve(c.state, m); } });
reg('OG_121', { battlecry: (c) => { c.state.players[c.player].nextSpellCostsHealth = true; } });
reg('OG_118', { spell: (c) => renounce(c.state, c.player) });
reg('OG_006', { battlecry: (c) => setPower(c.state.players[c.player], 'OG_006b') });
reg('OG_006b', { heroPower: (c) => P.summon(c.state, c.player, 'OG_006a') });

// ---------------- Copies and cards in hand ----------------
reg('OG_123', { handTriggers: { turnStart: (c, ev, card) => { if (mine(c, ev) && !card.shifting) shift(c.state, c.player, card); } } });
reg('OG_291', { battlecry: (c) => { const m = tm(c); if (m) addOneOneCopy(c.state, c.player, m.cardId); } });
// Herald Volazj: whole copies, enchantments too, set to 1/1 before anything sees them arrive.
reg('OG_316', { battlecry: (c) => {
  for (const m of friendlyMinions(c).filter((x) => x !== c.source && !x.pendingDestroy)) {
    P.summon(c.state, c.player, m.cardId, undefined, { ...m, baseAttack: 1, baseHealth: 1, buffAttack: 0, buffHealth: 0, tempAttack: 0, damage: 0 });
  }
} });

// ---------------- Attacking, merging, healing ----------------
reg('OG_034', {});
// Giant Sand Worm: the attack that kills does not count, so it stacks with Windfury.
reg('OG_308', { triggers: { attackKill: (c, ev) => { if (ev.attacker === c.source!.iid) c.source!.attacksThisTurn -= 1; } } });
reg('OG_300', { triggers: { attackKill: (c, ev) => { if (ev.attacker === c.source!.iid) grow(c, 2, 2); } } });
// Each pair makes one. A silenced Blood still counts as the second.
reg('OG_173', { triggers: { turnEnd: (c, ev) => {
  if (!mine(c, ev)) return;
  const second = friendlyMinions(c).find((m) => m !== c.source && m.cardId === 'OG_173' && !m.pendingDestroy);
  if (!second) return;
  P.destroy(c.source!);
  P.destroy(second);
  processDeaths(c.state);
  P.summon(c.state, c.player, 'OG_173a');
} } });
reg('OG_104', { spell: (c) => { c.state.players[c.player].healingHurts = true; } });
reg('OG_209', { triggers: { damage: (c, ev) => { if (ev.spell && ev.sourcePlayer === c.player) P.healHero(c.state, c.player, ev.amount as number, { player: c.player }); } } });
