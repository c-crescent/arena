// The League of Explorers, neutral cards. Brann Bronzebeard and Djinni of Zephyrs are in `resolve.ts`, Naga Sea Witch in
// `effectiveCost` and `aura.ts`, and Eerie Statue in `refreshStats`.
import { cardDef, hasDef, HERO_POWER_BY_CLASS } from '../data';
import { discover } from '../discover';
import { log } from '../events';
import { setPower } from '../power';
import { pick, shuffle } from '../rng';
import { countRace, refreshAll } from '../state';
import { dmg, discoverCard, friendlyMinions, reg } from './cards';
import * as P from './primitives';

// Jeweled Scarab
reg('LOE_029', { battlecry: (c) => discoverCard(c, 'LOE_029', (d) => d.cost === 3) });

// Sir Finley Mrrgglton: three basic Hero Powers, never of the class whose power is there now.
reg('LOE_076', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  const now = hasDef(pl.heroPowerId) ? cardDef(pl.heroPowerId).cardClass : 'PRIEST'; // Shadowform's powers have no card
  const others = Object.keys(HERO_POWER_BY_CLASS).filter((cls) => cls !== now).map((cls) => HERO_POWER_BY_CLASS[cls]);
  const power = discover(c.state, c.player, shuffle(c.state, others).slice(0, 3));
  if (power) setPower(pl, power);
} });

// Arch-Thief Rafaam: always the same three.
reg('LOE_092', { battlecry: (c) => {
  const artifact = discover(c.state, c.player, ['LOEA16_3', 'LOEA16_4', 'LOEA16_5']);
  if (artifact) P.addCardToHand(c.state, c.player, artifact);
} });

// ---------------- Rafaam's artifacts ----------------
reg('LOEA16_3', { spell: (c) => { const m = P.targetMinion(c.state, c.target); if (m) { P.buff(m, 10, 10); refreshAll(c.state); } } });
reg('LOEA16_4', { spell: (c) => { for (let i = 0; i < 10 + c.sd; i++) { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) dmg(c, pick(c.state, ts), 1); } } });
reg('LOEA16_5', { spell: (c) => { while (friendlyMinions(c).length < 7) P.summon(c.state, c.player, 'LOEA16_5t'); } });

// ---------------- Minions ----------------
// Reno Jackson looks at the cards still in the deck, so an empty one will do.
reg('LOE_011', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  if (new Set(pl.deck.map((h) => h.cardId)).size === pl.deck.length) P.healHero(c.state, c.player, pl.maxHp);
} });
reg('LOE_038', {});
reg('LOE_039', { battlecry: (c) => { if (countRace(c.state, c.player, 'MECHANICAL', c.source)) discoverCard(c, 'LOE_039', (d) => d.type === 'MINION' && d.race === 'MECHANICAL'); } });
reg('LOE_046', { deathrattle: (c) => { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) dmg(c, pick(c.state, ts), 1); } });
reg('LOE_047', { battlecry: (c) => discoverCard(c, 'LOE_047', (d) => d.type === 'MINION' && d.race === 'BEAST') });
reg('LOE_053', {});
reg('LOE_061', { deathrattle: (c) => { const m = P.randomFriendlyMinion(c.state, c.player, (x) => !x.pendingDestroy); if (m) { P.buff(m, 3, 3); refreshAll(c.state); } } });
reg('LOE_073', { battlecry: (c) => { if (countRace(c.state, c.player, 'BEAST', c.source)) c.source!.taunt = true; } });

// Elise Starseeker, the map and the Golden Monkey, who takes Legendary minions of any class.
reg('LOE_079', { battlecry: (c) => P.shuffleIntoDeck(c.state, c.player, 'LOE_019t') });
reg('LOE_019t', { spell: (c) => { P.shuffleIntoDeck(c.state, c.player, 'LOE_019t2'); P.drawCards(c.state, c.player, 1); } });
reg('LOE_019t2', { battlecry: (c) => {
  const pl = c.state.players[c.player];
  const legend = () => ({ iid: c.state.nextIid++, cardId: P.randomPoolCard(c.state, (d) => d.type === 'MINION' && d.rarity === 'LEGENDARY')!, costMod: 0 });
  pl.hand = pl.hand.map(legend);
  pl.deck = pl.deck.map(legend);
} });

// Summoning Stone goes by the mana paid. There is no minion for every cost.
reg('LOE_086', { triggers: { spellCast: (c, ev) => {
  if (ev.player !== c.player || friendlyMinions(c).length >= 7) return;
  const id = P.randomPoolCard(c.state, (d) => d.type === 'MINION' && d.cost === ev.cost);
  if (id) P.summon(c.state, c.player, id, friendlyMinions(c).indexOf(c.source!) + 1);
} } });
reg('LOE_089', { deathrattle: (c) => { for (const id of ['LOE_089t', 'LOE_089t2', 'LOE_089t3']) P.summon(c.state, c.player, id); } });
reg('LOE_107', {});

// Ancient Shade. The curse acts when drawn; a copy that reached the hand another way does nothing when cast.
reg('LOE_110', { battlecry: (c) => P.shuffleIntoDeck(c.state, c.player, 'LOE_110t') });
reg('LOE_110t', { handTriggers: { draw: (c, ev, card) => {
  if (ev.iid !== card.iid) return;
  const { hand } = c.state.players[c.player];
  hand.splice(hand.indexOf(card), 1);
  log(c.state, 'drawCast', { player: c.player, cardId: card.cardId });
  P.damageHero(c.state, c.player, 7, { player: c.player }, true);
  P.drawCards(c.state, c.player, 1);
} } });
reg('LOEA10_3', {});
