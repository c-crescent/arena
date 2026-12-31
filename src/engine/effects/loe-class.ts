// The League of Explorers, class cards. Dart Trap and Sacred Trial are in `secrets.ts`, Jungle Moonkin's Spell Damage in
// `refreshAll`, and the cost of Everyfin is Awesome in `costAuraDelta`.
import { cardDef } from '../data';
import { log, registerHeroDamageHook } from '../events';
import { hasMechanic } from '../keywords';
import { pick, shuffle } from '../rng';
import { allMinions, findMinion, health, refreshAll } from '../state';
import type { GameEvent, PlayerId } from '../types';
import { discoverCard, dmg, foe, friendlyMinions, reg, tm, type Ctx } from './cards';
import * as P from './primitives';

const mine = (ev: GameEvent, c: Ctx) => ev.player === c.player;
const grow = (c: Ctx, atk: number, hp: number) => { P.buff(c.source!, atk, hp); refreshAll(c.state); };
const hurtRandomEnemy = (c: Ctx, n: number) => { const ts = P.enemyCharacters(c.state, c.player); if (ts.length) dmg(c, pick(c.state, ts), n); };
const beside = (c: Ctx) => friendlyMinions(c).indexOf(c.source!) + 1 || undefined;

// ---------------- Druid ----------------
// Mounted Raptor
reg('LOE_050', { deathrattle: (c) => {
  const id = P.randomPoolCard(c.state, (d) => d.type === 'MINION' && d.cost === 1);
  if (id) P.summon(c.state, c.player, id);
} });

// Jungle Moonkin
reg('LOE_051', {});

// Raven Idol: its two halves do the asking, so it can offer another Raven Idol.
reg('LOE_115', { chooseOne: true, spell: (c) => {
  if (c.choice === 1) discoverCard(c, 'LOE_115b', (d) => d.type === 'SPELL');
  else discoverCard(c, 'LOE_115a', (d) => d.type === 'MINION');
} });

// ---------------- Hunter ----------------
// Desert Camel: yours arrives first. A side without room keeps its minion in the deck.
function callFromDeck(c: Ctx, p: PlayerId, position?: number): void {
  const pl = c.state.players[p];
  const cheap = pl.deck.filter((h) => { const d = cardDef(h.cardId); return d.type === 'MINION' && d.cost === 1; });
  if (!cheap.length || pl.board.length >= 7) return;
  const card = pick(c.state, cheap);
  pl.deck.splice(pl.deck.indexOf(card), 1);
  const m = P.summon(c.state, p, card.cardId, position);
  if (m && (card.handAttack || card.handHealth)) { P.buff(m, card.handAttack ?? 0, card.handHealth ?? 0); refreshAll(c.state); }
}
reg('LOE_020', { battlecry: (c) => { callFromDeck(c, c.player, beside(c)); callFromDeck(c, foe(c)); } });

// Dart Trap
reg('LOE_021', {});

// Explorer's Hat
reg('LOE_105', {
  spell: (c) => { const m = tm(c); if (m) { P.buff(m, 1, 1); P.giveDeathrattle(m, 'LOE_105'); refreshAll(c.state); } },
  deathrattle: (c) => P.addCardToHand(c.state, c.player, 'LOE_105'),
});

// ---------------- Mage ----------------
// Forgotten Torch and Roaring Torch
reg('LOE_002', { spell: (c) => { if (c.target) dmg(c, c.target, 3 + c.sd); P.shuffleIntoDeck(c.state, c.player, 'LOE_002t'); } });
reg('LOE_002t', { spell: (c) => { if (c.target) dmg(c, c.target, 6 + c.sd); } });

// Ethereal Conjurer
reg('LOE_003', { battlecry: (c) => discoverCard(c, 'LOE_003', (d) => d.type === 'SPELL') });

// Animated Armor, and the Warrior's Cursed Blade. Bolf Ramshield takes the damage first if he is older than the Armor. The
// Blade doubles whatever is left, so with both a hit is 2, and Bolf and Ice Block see the doubled damage. The Armor always comes before
// Ice Block, an approximation: in Hearthstone the older of the two did.
reg('LOE_119', {});
reg('LOE_118', {});
registerHeroDamageHook((state, p, amount) => {
  const { board, weapon } = state.players[p];
  const armor = board.find((m) => m.cardId === 'LOE_119' && !m.silenced);
  const bolf = armor && board.some((m) => m.cardId === 'AT_124' && !m.silenced && !m.pendingDestroy && health(m) > 0 && m.iid < armor.iid);
  const taken = armor && !bolf ? Math.min(1, amount) : amount;
  return weapon?.cardId === 'LOE_118' ? taken * 2 : taken;
}, true);

// ---------------- Paladin ----------------
// Keeper of Uldaman
reg('LOE_017', { battlecry: (c) => { const m = tm(c); if (m) { P.setAttack(c.state, m, 3); P.setHealth(c.state, m, 3); } } });

// Anyfin Can Happen: Murlocs of both sides, each death once.
reg('LOE_026', { spell: (c) => {
  const dead = c.state.players.flatMap((pl) => pl.graveyard ?? []).filter((id) => cardDef(id).race === 'MURLOC');
  for (const id of shuffle(c.state, dead).slice(0, 7)) P.summon(c.state, c.player, id);
} });

// Sacred Trial
reg('LOE_027', {});

// ---------------- Priest ----------------
// Museum Curator
reg('LOE_006', { battlecry: (c) => discoverCard(c, 'LOE_006', (d) => hasMechanic(d, 'DEATHRATTLE')) });

// Entomb
reg('LOE_104', { spell: (c) => {
  const m = tm(c);
  if (!m) return;
  const { board } = c.state.players[m.owner];
  board.splice(board.indexOf(m), 1);
  m.owner = c.player; // Djinni of Zephyrs then answers it, and goes into the deck too
  P.shuffleIntoDeck(c.state, c.player, m.cardId);
  refreshAll(c.state);
  log(c.state, 'shuffled', { iid: m.iid, player: c.player, cardId: m.cardId });
} });

// Excavated Evil
reg('LOE_111', { spell: (c) => {
  P.together(c.state, () => { for (const m of allMinions(c.state)) P.damageMinion(c.state, m, 3 + c.sd, { player: c.player }); });
  P.shuffleIntoDeck(c.state, foe(c), 'LOE_111');
} });

// ---------------- Rogue ----------------
// Pit Snake
reg('LOE_010', { triggers: { damage: (c, ev) => {
  const m = ev.kind === 'minion' && ev.sourceIid === c.source!.iid ? findMinion(c.state, ev.iid as number) : undefined;
  if (m) P.destroy(m);
} } });

// Tomb Pillager
reg('LOE_012', { deathrattle: (c) => P.addCardToHand(c.state, c.player, 'VAN_GAME_002') });

// Unearthed Raptor
reg('LOE_019', { battlecry: (c) => { const m = tm(c); if (m && c.source) P.copyDeathrattles(c.source, m); } });

// ---------------- Shaman ----------------
// Rumbling Elemental: goes by what the minion is after its Battlecry, so a Faceless Manipulator counts as what it became.
reg('LOE_016', { triggers: { afterMinionPlayed: (c, ev) => {
  const m = findMinion(c.state, ev.iid as number);
  if (mine(ev, c) && m && !m.silenced && hasMechanic(cardDef(m.cardId), 'BATTLECRY')) hurtRandomEnemy(c, 2);
} } });

// Tunnel Trogg
reg('LOE_018', { triggers: { overload: (c, ev) => { if (mine(ev, c)) grow(c, ev.amount as number, 0); } } });

// Everyfin is Awesome
reg('LOE_113', { spell: (c) => { for (const m of friendlyMinions(c)) P.buff(m, 2, 2); refreshAll(c.state); } });

// ---------------- Warlock ----------------
// Curse of Rafaam. Neither Spell Damage nor Prophet Velen changes what Cursed! deals.
reg('LOE_007', { spell: (c) => P.addCardToHand(c.state, foe(c), 'LOE_007t') });
reg('LOE_007t', { spell: () => {}, handTriggers: { turnStart: (c, ev) => {
  if (mine(ev, c)) P.damageHero(c.state, c.player, 2, { player: c.player }, true);
} } });

// Dark Peddler
reg('LOE_023', { battlecry: (c) => discoverCard(c, 'LOE_023', (d) => d.cost === 1) });

// Reliquary Seeker
reg('LOE_116', { battlecry: (c) => { if (friendlyMinions(c).filter((m) => m !== c.source).length >= 6) grow(c, 4, 4); } });

// ---------------- Warrior ----------------
// Obsidian Destroyer
reg('LOE_009', { triggers: { turnEnd: (c, ev) => { if (mine(ev, c)) P.summon(c.state, c.player, 'LOE_009t', beside(c)); } } });

// Fierce Monkey
reg('LOE_022', {});
