// Whispers of the Old Gods: Shaman, Warlock and Warrior. Cards that needed a rule of their own are in `og-rules.ts`.
import { cardDef } from '../data';
import { isTotemCard } from '../power';
import { allMinions, health, refreshAll } from '../state';
import { atOnce, dmg, friendlyMinions, reg, tm, type Ctx } from './cards';
import { split } from './gvg';
import * as P from './primitives';

const MOST_MANA = 10;
const others = (c: Ctx) => friendlyMinions(c).filter((m) => m !== c.source);

// ---------------- Shaman ----------------
// Primal Fusion
reg('OG_023', { spell: (c) => {
  const m = tm(c);
  const n = friendlyMinions(c).filter((x) => isTotemCard(x.cardId)).length;
  if (m && n) { P.buff(m, n, n); refreshAll(c.state); }
} });
// Flamewreathed Faceless
reg('OG_024', {});
// Eternal Sentinel: this turn's locked crystals come back full, and what is owed for the next turn is forgiven.
reg('OG_026', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  pl.mana = Math.min(MOST_MANA, pl.mana + Math.min(pl.overloadLocked, pl.maxMana)); // more can be owed than there are crystals
  pl.overloadLocked = 0;
  pl.overloadPending = 0;
} });
// Hammer of Twilight
reg('OG_031', { deathrattle: (c) => { P.summon(c.state, c.player, 'OG_031a'); } });
// Stormcrack
reg('OG_206', { spell: (c) => { if (c.target) dmg(c, c.target, 4 + c.sd); } });

// ---------------- Warlock ----------------
// Darkshire Librarian
reg('OG_109', {
  battlecry: (c) => P.discardRandom(c.state, c.player, 1),
  deathrattle: (c) => P.drawCards(c.state, c.player, 1),
});
// Darkshire Councilman
reg('OG_113', { triggers: { afterSummon: (c, ev) => {
  if (ev.player === c.player && ev.iid !== c.source!.iid) { P.buff(c.source!, 1, 0); refreshAll(c.state); }
} } });
// Spreading Madness: Spell Damage adds hits, as with Arcane Missiles.
reg('OG_116', { spell: (c) => split(c, 9 + c.sd, () => P.allCharacters(c.state)) });
// DOOM!: the cards are drawn before any Deathrattle goes off.
reg('OG_239', { spell: (c) => {
  const doomed = allMinions(c.state);
  for (const m of doomed) P.destroy(m);
  P.drawCards(c.state, c.player, doomed.length);
} });
// Possessed Villager
reg('OG_241', { deathrattle: (c) => { P.summon(c.state, c.player, 'OG_241a'); } });

// ---------------- Warrior ----------------
// Tentacles for Arms: a fresh card, whatever the weapon had gained.
reg('OG_033', { deathrattle: (c) => P.addCardToHand(c.state, c.player, 'OG_033') });
// Ravaging Ghoul
reg('OG_149', { battlecry: atOnce((c) => { for (const m of allMinions(c.state)) if (m !== c.source) dmg(c, { kind: 'minion', iid: m.iid }, 1); }) });
// Bloodhoof Brave: its Enrage is in `keywords.ts`.
reg('OG_218', {});
// Malkorok
reg('OG_220', { battlecry: (c) => { const id = P.randomPoolCard(c.state, (d) => d.type === 'WEAPON'); if (id) P.equipWeapon(c.state, c.player, id); } });
// Blood Warriors
reg('OG_276', { spell: (c) => { for (const m of friendlyMinions(c)) if (m.damage > 0) P.addCardToHand(c.state, c.player, m.cardId); } });
// N'Zoth's First Mate
reg('OG_312', { battlecry: (c) => P.equipWeapon(c.state, c.player, 'OG_058') });
// Blood To Ichor: a minion that is about to die, such as from Acidmaw, has not survived.
reg('OG_314', { spell: (c) => {
  const m = tm(c);
  if (!m) return;
  dmg(c, c.target!, 1 + c.sd);
  if (!m.pendingDestroy && health(m) > 0) P.summon(c.state, c.player, 'OG_314b');
} });
// Bloodsail Cultist: a Pirate itself, but it needs another.
reg('OG_315', { battlecry: (c) => {
  const w = c.state.players[c.player].weapon;
  if (w && others(c).some((m) => cardDef(m.cardId).race === 'PIRATE')) { w.attack += 1; w.durability += 1; }
} });
