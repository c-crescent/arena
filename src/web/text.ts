import { cardDef, hasDef } from '../engine/data';
import { effectiveCost } from '../engine/game';
import type { Action, CardClass, GameEvent, GameState, PlayerId, Target } from '../engine/types';
import { arrange, chosenCard, CURSED, curseDamage, healthPaid, isSecretCard, newCards, putInPiles, REPLACES_ALL, SPENDS_ALL } from './playback';

const PSEUDO: Record<string, { name: string; text: string }> = {
  SHADOWFORM_1: { name: 'Mind Spike', text: 'Deal 2 damage.' },
  SHADOWFORM_2: { name: 'Mind Shatter', text: 'Deal 3 damage.' },
};

export const HERO_NAMES: Record<string, string> = {
  WARRIOR: 'Annhylde', SHAMAN: 'Disidra', ROGUE: 'Valeera', PALADIN: 'Beatrix', HUNTER: 'Sylvanas',
  DRUID: 'Elise', WARLOCK: 'Nagmara', MAGE: 'Jaina', PRIEST: 'Tyrande',
};

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function className(cls: CardClass): string {
  return cls[0] + cls.slice(1).toLowerCase();
}

export function cardName(id: string): string {
  return PSEUDO[id]?.name ?? (hasDef(id) ? cardDef(id).name : id);
}

function format(raw: string): string {
  const plain = raw.replace(/\[x\]|[$#]|\{\d\} ?/g, '').replace(/\s+/g, ' ').trim();
  return esc(plain).replace(/&#60;(\/?[bi])&#62;/g, '<$1>');
}

export function cardTextHtml(id: string): string {
  return PSEUDO[id]?.text ?? format(cardDef(id).text ?? '').replace(/^<b>Hero Power<\/b> /, '');
}

export function plainText(id: string): string {
  return cardTextHtml(id).replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, c: string) => String.fromCharCode(Number(c)));
}

// What a card in hand shows in place of its printed numbers.
export interface Held { attack: number; health: number; blood: boolean; }

// What a screen reader says for a card: everything its picture shows.
export function cardLabel(id: string, cost?: number, held?: Held): string {
  const text = plainText(id);
  if (!hasDef(id)) return `${cardName(id)}. ${text}`;
  const def = cardDef(id);
  const stats = def.type === 'MINION' ? `, ${held?.attack ?? def.attack ?? 0} attack, ${held?.health ?? def.health ?? 0} health`
    : def.type === 'HERO_POWER' ? ', Hero Power' : def.type === 'WEAPON' ? `, weapon, ${def.attack ?? 0} attack, ${def.durability ?? 0} durability` : ', spell';
  return esc(`${def.name}, ${cost ?? def.cost} ${held?.blood ? 'Health' : 'mana'}${stats}${text ? `. ${text}` : ''}`);
}

export function choiceTexts(id: string): string[] {
  return (cardDef(id).text ?? '').replace(/^.*?Choose One(<\/b>)? -(<\/b>)?\s*/, '').split(/; or /).map(format);
}

const ANCIENT_CURSE = 'LOE_110t';
const DJINNI = 'LOE_053';
const shortName = (id: string) => cardName(id).split(',')[0];

export interface LogLine { who: PlayerId | null; text: string; cardId?: string; }

// Secrets that Flare or Eater of Secrets took away.
function vanished(events: GameEvent[], was: string[], now: string[], p: PlayerId): string[] {
  const used = new Set(events.filter((e) => e.type === 'secretStolen' || (e.type === 'secretRevealed' && e.player === p)).map((e) => e.cardId));
  return was.filter((id) => !now.includes(id) && !used.has(id));
}

// Cards that came into a hand, leaving out draws, returns and what has a line of its own.
function gained(events: GameEvent[], before: GameState, after: GameState, human: PlayerId, action: Action, played: string | undefined): LogLine[] {
  const drawn = new Set(events.filter((e) => e.type === 'draw').map((e) => e.iid));
  const told = new Set(putInPiles(played, before, after).flatMap(({ cards }) => cards.map((c) => c.iid)));
  if (action.type === 'DISCOVER' && before.discovery) told.add(chosenCard(before, after, action).card?.iid ?? -1);
  const back = [0, 1].map((p) => events.filter((e) => e.type === 'return' && e.player === p).length);
  const fresh = newCards(before, after).filter(({ who, card, fromDeck }) => {
    if (drawn.has(card.iid) || told.has(card.iid)) return false;
    return fromDeck || back[who] <= 0 || !before.players.some((pl) => pl.board.some((m) => m.cardId === card.cardId)) || back[who]-- <= 0;
  });
  return ([0, 1] as PlayerId[]).flatMap((p): LogLine[] => {
    const cards = fresh.filter(({ who }) => who === p);
    const n = cards.length;
    if (!n) return [];
    if (p !== human) return [{ who: p, text: `Opponent gets ${n === 1 ? 'a card' : `${n} cards`}` }];
    const names = [...new Set(cards.map(({ card }) => card.cardId))].map((id) => { const k = cards.filter(({ card }) => card.cardId === id).length; return `${k > 1 ? `${k} copies of ` : ''}${cardName(id)}`; });
    return [{ who: p, text: `You get ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ` : ''}${names.at(-1)}`, cardId: cards[0].card.cardId }];
  });
}

// Turns engine events into lines the human may see. An opponent's secret must never be named here.
export function narrate(events: GameEvent[], before: GameState, after: GameState, human: PlayerId, action: Action): LogLine[] {
  const names = new Map<number, string>();
  const owners = new Map<number, PlayerId>();
  for (const s of [after, before]) for (const pl of s.players) for (const m of pl.board) { names.set(m.iid, m.cardId); owners.set(m.iid, m.owner); }
  for (const e of events) if (e.type === 'minionSummoned') { names.set(e.iid as number, e.cardId as string); owners.set(e.iid as number, e.player as PlayerId); }
  const minion = (iid: unknown) => cardName(names.get(iid as number) ?? 'A minion');
  const hero = (p: unknown) => (p === human ? 'your hero' : 'the enemy hero');
  const whose = (iid: unknown) => `${owners.get(iid as number) === human ? 'your' : 'the enemy'} ${minion(iid)}`;
  const named = (t: Target) => (t.kind === 'hero' ? hero(t.player) : whose(t.iid));
  const on = (e: GameEvent) => (e.target ? ` on ${named(e.target as Target)}` : '');
  const start = (s: string) => s[0].toUpperCase() + s.slice(1);
  const lines: LogLine[] = [];
  const grown = before.players.map((pl) => [6 + (pl.cthun?.attack ?? 0), 6 + (pl.cthun?.health ?? 0)]);
  const same = (e: GameEvent) => grown[e.player as PlayerId][0] === e.attack && grown[e.player as PlayerId][1] === e.health;
  const spent = (id: string) => {
    if (action.type !== 'PLAY' || !SPENDS_ALL.has(id) || events.some((e) => e.type === 'countered')) return '';
    const pl = before.players[action.player];
    return `, spending ${pl.mana - effectiveCost(before, action.player, pl.hand.find((h) => h.iid === action.iid)!)} Mana`;
  };
  if (action.type === 'DISCOVER' && before.discovery) {
    const [who, you, { id, card }] = [action.player, action.player === human, chosenCard(before, after, action)];
    const full = cardDef(id).type !== 'HERO_POWER' && !card ? ', but the hand is full' : '';
    // What the opponent takes stays hidden. A new Hero Power is there for both to see.
    if (cardDef(id).type === 'HERO_POWER') lines.push({ who, text: `${you ? 'Your' : "The opponent's"} Hero Power becomes ${cardName(id)}`, cardId: id });
    else lines.push(you ? { who, text: `You discover ${cardName(id)}${full}`, cardId: id } : { who, text: `Opponent discovers a card${full}` });
  }
  const played = action.type === 'PLAY' ? before.players[action.player].hand.find((h) => h.iid === action.iid)?.cardId : undefined;
  const playedIids = new Set(events.filter((e) => e.type === 'cardPlayed').map((e) => e.iid));
  const side = (p: unknown) => (p === human ? 'your' : "the opponent's");
  // Cards that leave a deck or hand without being played or drawn, which Deathlord and Voidcaller do.
  const taken = (p: PlayerId, cardId: string, pile: 'deck' | 'hand') => {
    const later = after.players[p][pile];
    return before.players[p][pile].some((c) => c.cardId === cardId && !later.some((x) => x.iid === c.iid));
  };
  const setSecrets = new Set(events.filter((e) => e.type === 'secretPlayed').map((e) => `${String(e.player)}:${String(e.cardId)}`));
  const stolen = new Set(events.filter((e) => e.type === 'secretStolen').map((e) => e.cardId));
  const curses = curseDamage(events);
  const paid = healthPaid(events, action);
  const taunting = [0, 1].map((p) => !!before.players[p as PlayerId].cthun?.taunt);
  const arranged = arrange(events, action);
  for (const [i, e] of arranged.entries()) {
    const who = (e.player ?? null) as PlayerId | null;
    const you = who === human;
    const subject = you ? 'You' : 'Opponent';
    const verb = (v: string) => `${subject} ${v}${you ? '' : 's'}`;
    const cardId = e.cardId as string | undefined;
    if (e.type === 'turnStart' && e.turn !== undefined) lines.push({ who, text: you ? 'Your turn' : "Opponent's turn" });
    else if (curses.has(e)) lines.push({ who, text: `${cardName(CURSED)} deals ${String(e.amount)} damage to ${hero(who)}`, cardId: CURSED });
    else if (e === paid) lines.push({ who, text: `${verb('pay')} ${String(e.amount)} Health for it` });
    else if (e.type === 'cthun') {
      if (!e.shown) continue;
      const whole = `${you ? 'Your' : "The opponent's"} C'Thun `;
      const text = `${whole}${same(e) ? 'gains Taunt' : `grows to ${String(e.attack)}/${String(e.health)}${e.taunt && !taunting[who!] ? ' and gains Taunt' : ''}`}`;
      if (same(e) && taunting[who!]) continue;
      grown[who!] = [e.attack as number, e.health as number];
      taunting[who!] ||= !!e.taunt;
      // Several in a row are one line.
      if (lines.at(-1)?.text.startsWith(`${whole}grows`) && text.includes('grows')) lines.pop();
      lines.push({ who, text, cardId: 'OG_280' });
    } else if (e.type === 'randomCast') {
      const by = shortName(names.get(e.iid as number) ?? 'OG_134');
      const next = arranged[i + 1];
      const spell = !e.secret ? cardId : you && next?.type === 'secretPlayed' ? next.cardId as string : undefined;
      lines.push({ who, text: `${by} casts ${spell ? cardName(spell) : 'a secret'}${on(e)}${e.fizzled ? ', which does nothing' : ''}`, ...(spell && { cardId: spell }) });
    } else if (e.type === 'triggered' && cardId === DJINNI && played) lines.push({ who, text: `${cardName(DJINNI)} copies ${cardName(played)}`, cardId: DJINNI });
    else if (e.type === 'cardPlayed') {
      const hidden = !you && isSecretCard(cardId!);
      lines.push(hidden ? { who, text: `${verb('play')} a secret` } : { who, text: `${verb('play')} ${cardName(cardId!)}${on(e)}${spent(cardId!)}`, cardId });
    } else if (e.type === 'heroPower') lines.push({ who, text: `${verb('use')} ${cardName(cardId!)}${on(e)}` });
    else if (e.type === 'attackDeclared' || (e.type === 'attack' && !e.declared)) {
      const attacker = e.attacker === 'hero' ? hero(who) : minion(e.attacker);
      lines.push({ who, text: `${start(attacker)} ${e.type === 'attack' ? 'hits' : 'attacks'} ${named(e.target as Target)}${e.type === 'attack' ? ' instead' : ''}` });
    } else if (e.type === 'minionSummoned' && !playedIids.has(e.iid) && action.type !== 'POWER') {
      const where = taken(who as PlayerId, cardId!, 'deck') ? `out of ${side(who)} deck` : taken(who as PlayerId, cardId!, 'hand') ? `out of ${side(who)} hand` : `for ${you ? 'you' : 'the opponent'}`;
      lines.push({ who, text: `${cardName(cardId!)} comes ${where}`, cardId });
    } else if (e.type === 'return') lines.push({ who, text: `${start(whose(e.iid))} returns to hand` });
    else if (e.type === 'steal') lines.push({ who: e.to as PlayerId, text: `${e.to === human ? 'You take' : 'Opponent takes'} ${whose(e.iid)}` });
    else if (e.type === 'handTransform') {
      if (you) lines.push({ who, text: `${cardName(cardId!)} becomes ${cardName(e.into as string)} in your hand`, cardId: e.into as string });
    } else if (e.type === 'transform') {
      lines.push({ who: owners.get(e.iid as number) ?? null, text: `${start(whose(e.iid))} becomes ${cardName(e.into as string)}`, cardId: e.into as string });
      names.set(e.iid as number, e.into as string);
    } else if (e.type === 'discard') lines.push({ who, text: `${verb('discard')} ${cardName(cardId!)}`, cardId });
    else if (e.type === 'minionDies') lines.push({ who, text: `${cardName(cardId!)} dies`, cardId });
    else if (e.type === 'secretRevealed') lines.push({ who, text: `Secret revealed: ${cardName(cardId!)}`, cardId });
    else if (e.type === 'countered') {
      const hidden = !you && isSecretCard(cardId!);
      lines.push(hidden ? { who, text: 'The secret is countered' } : { who, text: `${cardName(cardId!)} is countered`, cardId });
    }
    else if (e.type === 'joust') {
      const card = (id: unknown) => (id ? cardName(id as string) : 'no minion');
      const result = e.won ? verb('win').split(' ')[1] : verb('lose').split(' ')[1];
      lines.push({ who, text: `${verb('joust')} with ${card(e.mine)} against ${card(e.theirs)} and ${result}`, ...(e.mine !== undefined && { cardId: e.mine as string }) });
    } else if (e.type === 'drawCast') lines.push({ who, text: `${verb('draw')} ${cardName(cardId!)}, which ${cardId === ANCIENT_CURSE ? 'strikes' : 'casts itself'}`, cardId });
    else if (e.type === 'shuffled') lines.push({ who, text: `${start(whose(e.iid))} is shuffled into ${side(who)} deck`, cardId });
    else if (e.type === 'explode') lines.push({ who, text: `${cardName(cardId!)} explodes`, cardId });
    else if (e.type === 'heroHealth') lines.push({ who, text: `${start(hero(who))} is set to ${String(e.hp)} Health` });
    else if (e.type === 'heroReplaced') lines.push({ who, text: `${you ? 'You become' : 'Opponent becomes'} Ragnaros the Firelord`, cardId });
    else if (e.type === 'secretStolen') lines.push({ who, text: `${verb('take')} the secret ${cardName(cardId!)}`, cardId });
    else if (e.type === 'burn') lines.push({ who, text: `${cardName(cardId!)} burned, hand full`, cardId });
    else if (e.type === 'fatigue') lines.push({ who, text: `${verb('take')} ${String(e.amount)} fatigue damage` });
  }
  for (const { who, pile, cards } of putInPiles(played, before, after)) {
    const times = cards.length > 1 ? `${cards.length} copies of ` : '';
    lines.push({ who, text: `${times}${cardName(cards[0].cardId)} ${cards.length > 1 ? 'go' : 'goes'} into ${side(who)} ${pile}`, cardId: cards[0].cardId });
  }
  if (played === REPLACES_ALL && action.type === 'PLAY') lines.push({ who: action.player, text: `${cardName(played)} turns ${side(action.player)} hand and deck into Legendary minions`, cardId: played });
  if (action.type !== 'MULLIGAN' && played !== REPLACES_ALL) lines.push(...gained(events, before, after, human, action, played));
  for (const p of [0, 1] as PlayerId[]) {
    const [was, now] = [before.players[p], after.players[p]];
    const newHero = action.type === 'DISCOVER' || ['VAN_EX1_tk33', 'BRM_027p'].includes(now.heroPowerId);
    if (was.heroPowerId !== now.heroPowerId && !newHero) lines.push({ who: p, text: `${p === human ? 'Your' : "The opponent's"} Hero Power becomes ${cardName(now.heroPowerId)}`, cardId: now.heroPowerId });
    const lost = vanished(events, was.secrets, now.secrets, p);
    if (lost.length) lines.push(p === human ? { who: p, text: `You lose ${lost.map(cardName).join(' and ')}`, cardId: lost[0] } : { who: p, text: `Opponent loses ${lost.length === 1 ? 'a secret' : `${lost.length} secrets`}` });
    const more = (now.spellsCostMore ?? 0) - (was.spellsCostMore ?? 0);
    if (more > 0) lines.push({ who: p, text: `${p === human ? 'Your' : "The opponent's"} spells cost ${more} more next turn` });
    for (const id of now.secrets) {
      if (was.secrets.includes(id) || setSecrets.has(`${p}:${id}`) || stolen.has(id)) continue;
      lines.push(p === human ? { who: p, text: `${cardName(id)} goes into play from your deck`, cardId: id } : { who: p, text: "A secret goes into play from the opponent's deck" });
    }
  }
  return lines.filter((l, i) => i === 0 || l.text !== lines[i - 1].text || !l.text.startsWith('Secret revealed'));
}
