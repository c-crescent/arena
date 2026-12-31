// Whispers of the Old Gods: Druid, Hunter and Mage. Cards that needed a rule of their own are in `og-rules.ts`.
import { cardDef } from '../data';
import { hasMechanic } from '../keywords';
import { pick } from '../rng';
import { allMinions, refreshAll } from '../state';
import type { CardDef, Target } from '../types';
import { atOnce, dmg, enemyMinions, friendlyMinions, reg, tm, type Ctx } from './cards';
import * as P from './primitives';

const isBeast = (d: CardDef) => d.type === 'MINION' && d.race === 'BEAST';
const summonBeside = (c: Ctx, id: string) => P.summon(c.state, c.player, id, friendlyMinions(c).indexOf(c.source!) + 1 || undefined);
const addRandom = (c: Ctx, filter: (d: CardDef) => boolean) => { const id = P.randomPoolCard(c.state, filter); if (id) P.addCardToHand(c.state, c.player, id); };

// ---------------- Druid ----------------
// Feral Rage
reg('OG_047', { chooseOne: true, spell: (c) => { if (c.choice === 1) P.gainArmor(c.state, c.player, 8); else c.state.players[c.player].heroAttack += 4; } });
// Mark of Y'Shaarj
reg('OG_048', { spell: (c) => { const m = tm(c); if (!m) return; P.buff(m, 2, 2); refreshAll(c.state); if (isBeast(cardDef(m.cardId))) P.drawCards(c.state, c.player, 1); } });
// Wisps of the Old Gods. Playable on a full board, as at launch.
reg('OG_195', { chooseOne: true, spell: (c) => {
  if (c.choice === 1) { for (const m of friendlyMinions(c)) P.buff(m, 2, 2); refreshAll(c.state); }
  else for (let i = 0; i < 7; i++) P.summon(c.state, c.player, 'OG_195c');
} });
// Mire Keeper. No Excess Mana at ten crystals.
reg('OG_202', { chooseOne: true, battlecry: (c) => { const pl = c.state.players[c.player]; if (c.choice === 1) pl.maxMana = Math.min(10, pl.maxMana + 1); else summonBeside(c, 'OG_202c'); } });
// Addled Grizzly
reg('OG_313', { triggers: { afterSummon: (c, ev) => {
  const m = ev.player === c.player && ev.iid !== c.source!.iid && friendlyMinions(c).find((x) => x.iid === ev.iid);
  if (m) { P.buff(m, 1, 1); refreshAll(c.state); }
} } });

// ---------------- Hunter ----------------
// Infest
reg('OG_045', { spell: (c) => { for (const m of friendlyMinions(c)) P.giveDeathrattle(m, 'OG_045'); }, deathrattle: (c) => addRandom(c, isBeast) });
// On the Hunt
reg('OG_061', { spell: (c) => { if (c.target) dmg(c, c.target, 1 + c.sd); P.summon(c.state, c.player, 'OG_061t'); } });
// Fiery Bat
reg('OG_179', { deathrattle: (c) => { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) dmg(c, pick(c.state, ts), 1); } });
// Call of the Wild: Huffer, Leokk, Misha, in that order when there is not room for all. Playable on a full board, as at launch.
reg('OG_211', { spell: (c) => { for (const id of ['VAN_NEW1_034', 'VAN_NEW1_033', 'VAN_NEW1_032']) P.summon(c.state, c.player, id); } });
// Infested Wolf
reg('OG_216', { deathrattle: (c) => { for (let i = 0; i < 2; i++) P.summon(c.state, c.player, 'OG_216a'); } });
// Forlorn Stalker
reg('OG_292', { battlecry: (c) => {
  for (const h of c.state.players[c.player].hand) {
    const d = cardDef(h.cardId);
    if (d.type === 'MINION' && hasMechanic(d, 'DEATHRATTLE')) { h.handAttack = (h.handAttack ?? 0) + 1; h.handHealth = (h.handHealth ?? 0) + 1; }
  }
} });
// Princess Huhuran
reg('OG_309', { battlecry: (c) => { const m = tm(c); if (m) P.triggerDeathrattles(c.state, m); } });
// Carrion Grub
reg('OG_325', {});

// ---------------- Mage ----------------
// Shatter
reg('OG_081', { spell: (c) => { const m = tm(c); if (m) P.destroy(m); } });
// Twilight Flamecaller
reg('OG_083', { battlecry: atOnce((c) => { for (const m of [...enemyMinions(c)]) P.damageMinion(c.state, m, 1, { player: c.player, iid: c.source!.iid }); }) });
// Demented Frostcaller never picks a character that is already Frozen.
reg('OG_085', { triggers: { afterSpellCast: (c, ev) => {
  if (ev.player !== c.player) return;
  const frozen = (t: Target) => (t.kind === 'hero' ? c.state.players[t.player].heroFrozen : P.targetMinion(c.state, t)?.frozen);
  const ts = P.enemyCharacters(c.state, c.player).filter((t) => !frozen(t));
  if (ts.length) P.freeze(c.state, pick(c.state, ts));
} } });
// Cabalist's Tome can find itself, and the same spell twice.
reg('OG_090', { spell: (c) => { for (let i = 0; i < 3; i++) addRandom(c, (d) => d.type === 'SPELL' && d.cardClass === 'MAGE'); } });
// Anomalus
reg('OG_120', { deathrattle: atOnce((c) => { for (const m of allMinions(c.state)) P.damageMinion(c.state, m, 8, { player: c.player, iid: c.source!.iid }); }) });
// Faceless Summoner
reg('OG_207', { battlecry: (c) => { const id = P.randomPoolCard(c.state, (d) => d.type === 'MINION' && d.cost === 3); if (id) summonBeside(c, id); } });
