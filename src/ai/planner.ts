import { apply, legalActions } from '../engine/game';
import { act } from './choices';
import { cloneState, health } from '../engine/state';
import { cardDef } from '../engine/data';
import type { Action, GameState, Minion, PlayerId } from '../engine/types';
import { basic, danger, DOOMED, evaluate, handValue, stanceOf, tempo, WIN, type Stance } from './evaluate';
import { imagine } from './imagine';
import { ADJACENCY_AURAS, ADJACENCY_BATTLECRIES, AREA_DAMAGE, best, BURN, CARD, CLASS_BURST, COIN, DEATHRATTLE_STATS, HARD_REMOVAL, MAX_CRYSTALS, PLAY_TRIGGERS, WILD_GROWTH } from './knowledge';
import { findLethal, run, thisTurn } from './lethal';
import { offerWorth } from './offers';
import { misplay, planned } from './plans';
import type { Policy } from './policy';
import type { Switches } from './switches';

const BEAM = 12;
const MAX_DEPTH = 12;
const WORLDS = 10;
const PLANS = 16;
const OPENINGS = 6;
const REPLY_STEPS = 10;
// A kill or a death seen in only some imagined worlds counts as this much, so a gamble is weighed and not chased.
const DECIDED = 150;

// `waste` is what the cards played lose by not waiting for their moment.
interface Plan { actions: Action[]; state: GameState; value: number; waste: number; }

// Minions go to the far right unless their place matters, when every place is tried.
function placed(s: GameState, p: PlayerId, action: Action): Action[] {
  if (action.type !== 'PLAY') return [action];
  const me = s.players[p];
  const card = me.hand.find((h) => h.iid === action.iid)!;
  if (cardDef(card.cardId).type !== 'MINION' || !me.board.length) return [action];
  const matters = ADJACENCY_AURAS.has(card.cardId) || ADJACENCY_BATTLECRIES.has(card.cardId) || me.board.some((m) => ADJACENCY_AURAS.has(m.cardId) && !m.silenced);
  return matters ? Array.from({ length: me.board.length + 1 }, (_, position) => ({ ...action, position })) : [action];
}

const judge = (s: GameState, p: PlayerId, stance: Stance) => evaluate(s, p, stance) + tempo(s, p);

const FACELESS = 'VAN_EX1_564';
// An average 4-cost minion is a 4/4, so a copy has to bring at least that.
const WORTH_COPYING = 8;
const SHIELD_STATS = 2;

// What a copy would bring: current Attack and Health, since damage comes with it, and what its Deathrattle leaves.
function copiedStats(m: Minion): number {
  const own = cardDef(m.cardId);
  const left = m.silenced ? 0 : DEATHRATTLE_STATS[m.cardId] ?? 0;
  // Soul of the Forest leaves a 2/2 Treant, and Ancestral Spirit brings the minion back.
  const granted = (m.deathrattles ?? []).reduce((sum, id) => sum + (DEATHRATTLE_STATS[id] ?? 0), 0) + 4 * m.soulOfForest + m.ancestralSpirit * ((own.attack ?? 0) + (own.health ?? 0));
  return m.attack + health(m) + (m.divineShield ? SHIELD_STATS : 0) + left + granted;
}

// Faceless Manipulator played on nothing, or on a minion too small to be worth it.
function wasted(s: GameState, p: PlayerId, a: Action): boolean {
  if (a.type !== 'PLAY' || s.players[p].hand.find((h) => h.iid === a.iid)?.cardId !== FACELESS) return false;
  const iid = a.target?.kind === 'minion' ? a.target.iid : null;
  const target = s.players.flatMap((pl) => pl.board).find((m) => m.iid === iid);
  return !target || copiedStats(target) < WORTH_COPYING;
}

function expand(from: Plan, p: PlayerId, stance: Stance, anyCopy: boolean): Plan[] {
  return legalActions(from.state, p).filter((a) => a.type !== 'END_TURN' && (anyCopy || !wasted(from.state, p, a))).flatMap((a) => placed(from.state, p, a)).map((action) => {
    const state = act(from.state, action).state;
    state.log = [];
    const waste = from.waste + misplay(from.state, p, action, stance);
    return { actions: [...from.actions, action], state, value: judge(state, p, stance) - waste, waste };
  });
}

// Plans that reach the same position by a different order of actions are one plan.
function positionKey(s: GameState): string {
  return s.players.map((pl) => [
    pl.hp, pl.armor, pl.mana, pl.overloadPending, pl.heroPowerUsed, pl.heroAttacksThisTurn, pl.weapon?.durability, thisTurn(pl), pl.hand.map((h) => h.cardId).sort(),
    pl.board.map((m) => [m.cardId, m.attack, m.damage, m.attacksThisTurn, m.taunt, m.divineShield, m.frozen]),
  ].join(':')).join('|');
}

function searchTurn(start: Plan, p: PlayerId, stance: Stance, anyCopy = false): Plan[] {
  const found: Plan[] = [];
  const seen = new Set<string>();
  let beam = expand(start, p, stance, anyCopy);
  for (let depth = 0; beam.length && depth < MAX_DEPTH; depth++) {
    beam = beam.sort((a, b) => b.value - a.value).filter(({ state }) => {
      const key = positionKey(state);
      return seen.size < seen.add(key).size;
    }).slice(0, BEAM);
    found.push(...beam);
    beam = beam.flatMap((plan) => expand(plan, p, stance, anyCopy));
  }
  return found;
}

// The enemy cards worth fearing: area damage, burn, removal, weapons and minions that act at once.
function threatens(cardId: string): boolean {
  const def = cardDef(cardId);
  return AREA_DAMAGE.has(cardId) || HARD_REMOVAL.has(cardId) || cardId in BURN || def.type === 'WEAPON' || (def.mechanics ?? []).includes('CHARGE');
}

// The enemy's turn, played greedily with its board, hero power and whatever threats this world dealt it.
export function reply(state: GameState): GameState {
  let s = state;
  const foe = s.active;
  let value = basic(s, foe);
  for (let step = 0; step < REPLY_STEPS && s.phase === 'PLAY'; step++) {
    let next: GameState | null = null;
    for (const a of legalActions(s, foe)) {
      if (a.type === 'END_TURN') continue;
      if (a.type === 'PLAY' && !threatens(s.players[foe].hand.find((h) => h.iid === a.iid)!.cardId)) continue;
      const after = act(s, a).state;
      const worth = basic(after, foe);
      if (worth > value) { next = after; value = worth; }
    }
    if (!next) break;
    next.log = [];
    s = next;
  }
  return s;
}

// How a plan fares on average across the worlds, through the enemy's answer.
function score(worlds: GameState[], actions: Action[], p: PlayerId, stance: Stance): number {
  let total = 0;
  for (const world of worlds) {
    let s = world;
    let burned = 0;
    let waste = 0;
    for (const a of actions) {
      if (s.phase !== 'PLAY') break;
      try {
        const result = act(s, a);
        waste += misplay(s, p, a, stance);
        burned += result.events.filter((e) => e.type === 'burn' && e.player === p).length;
        s = result.state;
        s.log = [];
      } catch { continue; }
    }
    let turn = tempo(s, p) - 5 * burned - waste + (s.phase === 'PLAY' ? danger(s, p) : 0);
    let before = s.phase === 'PLAY' || s.winner === p ? 0 : -1000;
    if (s.phase === 'PLAY') {
      s = act(s, { type: 'END_TURN', player: p }).state;
      if (s.phase === 'PLAY') { before = evaluate(s, p, stance); s = reply(s); }
    }
    // When every line loses, the better position still decides, in case the enemy misses the kill.
    if (s.phase === 'ENDED') turn = 0.02 * before;
    total += Math.max(-DECIDED, Math.min(DECIDED, evaluate(s, p, stance))) + turn;
  }
  return total / worlds.length;
}

// Whether the enemy's board and hero power alone can kill once these moves are made.
function loses(world: GameState, p: PlayerId, actions: Action[]): boolean {
  const s = run(world, actions);
  return s.phase === 'PLAY' ? danger(s, p) <= -DOOMED : s.winner !== p;
}

// Against secrets, the same moves with the cheapest attacker and spell going first, to spring a trap on those.
function probing(state: GameState, p: PlayerId, actions: Action[]): Action[] {
  const me = state.players[p];
  const price = (a: Action): number => {
    if (a.type === 'ATTACK') return me.board.find((m) => m.iid === a.attacker)?.attack ?? 50;
    if (a.type === 'PLAY') {
      const card = me.hand.find((h) => h.iid === a.iid);
      return card ? 100 + cardDef(card.cardId).cost : 200;
    }
    return 200;
  };
  return [...actions].sort((a, b) => price(a) - price(b));
}

// The same moves with minions that react to later cards played first.
function triggersFirst(state: GameState, p: PlayerId, actions: Action[]): Action[] {
  const early = actions.filter((a) => a.type === 'PLAY' && PLAY_TRIGGERS.has(state.players[p].hand.find((h) => h.iid === a.iid)?.cardId ?? ''));
  return early.length ? [...early, ...actions.filter((a) => !early.includes(a))] : actions;
}

function draws(s: GameState, p: PlayerId, a: Action): boolean {
  const me = s.players[p];
  // Its Excess Mana is free, so the card is as good as drawn.
  if (a.type === 'PLAY' && me.maxMana >= MAX_CRYSTALS && me.hand.find((h) => h.iid === a.iid)?.cardId === WILD_GROWTH) return me.deck.length > 0;
  try { return act(s, a).state.players[p].deck.length < s.players[p].deck.length; } catch { return false; }
}

// Whether an action shows the bot something it could not plan for: a card drawn, or a random totem.
const reveals = (s: GameState, p: PlayerId, a: Action) =>
  (a.type === 'POWER' && s.players[p].heroPowerId === 'VAN_HERO_02bp') || draws(s, p, a);

// Whether the bot has already spent mana or attacked this turn. Free cards such as the Coin do not count.
function actedThisTurn(s: GameState, p: PlayerId): boolean {
  const me = s.players[p];
  return me.mana < me.maxMana - me.overloadLocked || me.heroAttacksThisTurn > 0 || me.board.some((m) => m.attacksThisTurn > 0);
}

const MANA_CARDS = new Set([COIN, 'VAN_EX1_169']);

// A plan that draws or rolls does so first, so the rest of the turn is planned again with what it showed. Any
// plan tries a hero power that draws, Life Tap, first too, even ahead of its other card draw. A small loss in the score
// is accepted, since the score cannot count what the new card makes possible.
const REVEAL_SLACK = 2;
// With this many cards left in hand, one more is no use.
const FULL_HAND = 9;
function drawFirst(worlds: GameState[], p: PlayerId, stance: Stance, chosen: Action[], top: number): Action[] {
  const start = worlds[0];
  const legalNow = (a: Action) => { try { apply(start, a); return true; } catch { return false; } };
  const isMana = (a: Action) => a.type === 'PLAY' && MANA_CARDS.has(start.players[p].hand.find((h) => h.iid === a.iid)?.cardId ?? '');
  const variants: Action[][] = [];
  let s = start;
  for (let i = 0; i < chosen.length && s.phase === 'PLAY'; i++) {
    const a = chosen[i];
    if (reveals(s, p, a)) {
      if (i === 0 && a.type === 'POWER') return chosen;
      if (i === 0) break;
      const rest = [...chosen.slice(0, i), ...chosen.slice(i + 1)];
      const mana = rest.filter(isMana);
      variants.push([a, ...rest]);
      if (mana.length) variants.push([...mana, a, ...rest.filter((x) => !isMana(x))]);
      break;
    }
    try { s = act(s, a).state; s.log = []; } catch { return chosen; }
  }
  const power: Action = { type: 'POWER', player: p };
  if (!actedThisTurn(start, p) && legalNow(power) && draws(start, p, power)) {
    const planned = chosen.findIndex((a) => a.type === 'POWER');
    variants.push([power, ...chosen.filter((_, i) => i !== planned)]);
  }
  let best = chosen;
  let bestValue = top - REVEAL_SLACK;
  for (const v of variants) {
    if (!v.some(legalNow)) continue;
    const value = score(worlds, v, p, stance);
    if (value >= bestValue) { best = v; bestValue = value; }
  }
  return best;
}

// Mana still there when a plan is done goes into a hero power that draws, whatever the score says: the score takes
// off life and adds danger, but cannot see the turns a new card gives. Only a likelier death speaks against it.
function drawWithSpareMana(worlds: GameState[], p: PlayerId, stance: Stance, chosen: Action[]): Action[] {
  const power: Action = { type: 'POWER', player: p };
  const end = run(worlds[0], chosen);
  if (end.phase !== 'PLAY' || end.players[p].hand.length >= FULL_HAND || !draws(end, p, power)) return chosen;
  const last = [...chosen, power];
  // Low enough for one burst spell, life matters more than a card, so the score decides.
  const tapped = run(end, [power]);
  const { hp, armor } = tapped.players[p];
  if (hp + armor <= best(CLASS_BURST[tapped.players[1 - p].heroClass], 10)) return chosen;
  if (loses(worlds[0], p, last) && !loses(worlds[0], p, chosen)) return chosen;
  const deaths = (actions: Action[]) => worlds.filter((world) => {
    let s = run(world, actions);
    if (s.phase === 'PLAY') s = act(s, { type: 'END_TURN', player: p }).state;
    if (s.phase === 'PLAY') s = reply(s);
    return s.phase === 'ENDED' && s.winner !== p;
  }).length;
  if (deaths(last) > deaths(chosen)) return chosen;
  // First, to plan with the new card, unless something on the way gains by the tap, such as Floating Watcher.
  const first = [power, ...chosen];
  return score(worlds, first, p, stance) >= score(worlds, last, p, stance) - REVEAL_SLACK ? first : last;
}

function candidates(found: Plan[]): Action[][] {
  const ranked = [...found].sort((a, b) => b.value - a.value);
  const picked = ranked.slice(0, PLANS);
  const openings = new Set(picked.map((plan) => JSON.stringify(plan.actions[0])));
  for (const plan of ranked) {
    if (picked.length >= PLANS + OPENINGS) break;
    const first = JSON.stringify(plan.actions[0]);
    if (!openings.has(first)) { openings.add(first); picked.push(plan); }
  }
  return picked.map((plan) => plan.actions);
}

// The score values cards in hand much alike, so a card the turn leaves there counts for what it is worth as a pick instead.
// One that is played has shown its worth on the table. A Hero Power stays either way.
function kept(world: GameState, p: PlayerId, actions: Action[], id: string): number {
  const worth = offerWorth(world, p, id);
  if (cardDef(id).type === 'HERO_POWER') return worth;
  const s = run(world, actions);
  const card = s.phase === 'PLAY' ? s.players[p].hand.find((h) => h.cardId === id) : undefined;
  return card ? worth - (handValue(s, p, card) - CARD) : 0;
}

// Which card to take from a Discover: the one with the best turn after it. It is known what is offered, so every world
// offers the same.
function answer(worlds: GameState[], p: PlayerId, stance: Stance, start: Plan): Action {
  const plans = [...candidates(searchTurn(start, p, stance)), ...legalActions(worlds[0], p).map((a) => [a])];
  const { options } = worlds[0].discovery!;
  const values = plans.map((actions) => {
    const first = actions[0];
    const id = first.type === 'DISCOVER' ? options[first.index] : options[0];
    return score(worlds, actions, p, stance) + kept(worlds[0], p, actions, id);
  });
  return plans[values.indexOf(Math.max(...values))][0];
}

export function createPolicy(_sw: Switches = {}): Policy {
  return (state, rng) => {
    const p = state.active;
    const worlds = Array.from({ length: WORLDS }, () => imagine(state, rng));
    const lethal = findLethal(worlds, p);
    if (lethal.sure) return lethal.sure[0];
    const stance = state.openLists ? planned(state, p, stanceOf(state, p)) : stanceOf(state, p);
    const start: Plan = { actions: [], state: worlds[0], value: judge(worlds[0], p, stance), waste: 0 };
    if (state.discovery) return answer(worlds, p, stance, start);
    let plans = [...candidates(searchTurn(start, p, stance)), ...lethal.gambles, []];
    if (state.players[1 - p].secrets.length) {
      // Also plan as if no trap were there, so a full turn is on the table whichever secret this world guessed.
      const open = cloneState(worlds[0]);
      open.players[1 - p].secrets = [];
      plans.push(...candidates(searchTurn({ ...start, state: open }, p, stance)));
      plans = [...plans.map((actions) => probing(worlds[0], p, actions)), ...plans];
    }
    plans = [...plans.map((actions) => triggersFirst(worlds[0], p, actions)), ...plans];
    let chosen: Action[] = [];
    let top = -WIN;
    const scored = new Set<string>();
    for (const actions of plans) {
      const id = JSON.stringify(actions);
      if (scored.has(id)) continue;
      scored.add(id);
      const value = score(worlds, actions, p, stance);
      if (value > top) { top = value; chosen = actions; }
    }
    // A wasted copy is still better than losing.
    if (state.players[p].hand.some((h) => h.cardId === FACELESS) && loses(worlds[0], p, chosen)) {
      const saving = candidates(searchTurn(start, p, stance, true)).filter((actions) => !loses(worlds[0], p, actions))
        .map((actions) => ({ actions, value: score(worlds, actions, p, stance) })).sort((a, b) => b.value - a.value)[0];
      if (saving) ({ actions: chosen, value: top } = saving);
    }
    chosen = drawFirst(worlds, p, stance, chosen, top);
    chosen = drawWithSpareMana(worlds, p, stance, chosen);
    const first = chosen.find((a) => { try { apply(state, a); return true; } catch { return false; } });
    return first ?? { type: 'END_TURN', player: p };
  };
}

export const defaultPolicy = createPolicy();
