import { cardDef, hasDef } from '../engine/data';
import type { CardClass, GameEvent, GameState, PlayerId } from '../engine/types';

const PSEUDO: Record<string, { name: string; text: string }> = {
  SHADOWFORM_1: { name: 'Mind Spike', text: 'Deal 2 damage.' },
  SHADOWFORM_2: { name: 'Mind Shatter', text: 'Deal 3 damage.' },
};

export const HERO_NAMES: Record<string, string> = {
  WARRIOR: 'Garrosh', SHAMAN: 'Thrall', ROGUE: 'Valeera', PALADIN: 'Uther', HUNTER: 'Rexxar',
  DRUID: 'Malfurion', WARLOCK: "Gul'dan", MAGE: 'Jaina', PRIEST: 'Anduin',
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

export function choiceTexts(id: string): string[] {
  return (cardDef(id).text ?? '').replace(/^<b>Choose One -<\/b>\s*/, '').split(/; or /).map(format);
}

export interface LogLine { who: PlayerId | null; text: string; cardId?: string; }

const isSecretCard = (id: string) => (cardDef(id).mechanics ?? []).includes('SECRET');

// Turns engine events into lines the human may see. An opponent's secret must never be named here.
export function narrate(events: GameEvent[], before: GameState, after: GameState, human: PlayerId): LogLine[] {
  const names = new Map<number, string>();
  for (const s of [before, after]) for (const pl of s.players) for (const m of pl.board) names.set(m.iid, m.cardId);
  for (const e of events) if (e.type === 'minionSummoned') names.set(e.iid as number, e.cardId as string);
  const minion = (iid: unknown) => cardName(names.get(iid as number) ?? 'A minion');
  const hero = (p: unknown) => (p === human ? 'your hero' : 'the enemy hero');
  const lines: LogLine[] = [];
  for (const e of events) {
    const who = (e.player ?? null) as PlayerId | null;
    const you = who === human;
    const subject = you ? 'You' : 'Opponent';
    const verb = (v: string) => `${subject} ${v}${you ? '' : 's'}`;
    const cardId = e.cardId as string | undefined;
    if (e.type === 'turnStart' && e.turn !== undefined) lines.push({ who, text: you ? 'Your turn' : "Opponent's turn" });
    else if (e.type === 'cardPlayed') {
      const hidden = !you && isSecretCard(cardId!);
      lines.push(hidden ? { who, text: `${verb('play')} a secret` } : { who, text: `${verb('play')} ${cardName(cardId!)}`, cardId });
    } else if (e.type === 'heroPower') lines.push({ who, text: `${verb('use')} ${cardName(cardId!)}` });
    else if (e.type === 'attack') {
      const t = e.target as { kind: string; iid?: number; player?: PlayerId };
      const attacker = e.attacker === 'hero' ? hero(who) : minion(e.attacker);
      lines.push({ who, text: `${attacker[0].toUpperCase()}${attacker.slice(1)} attacks ${t.kind === 'hero' ? hero(t.player) : minion(t.iid)}` });
    } else if (e.type === 'minionDies') lines.push({ who, text: `${cardName(cardId!)} dies`, cardId });
    else if (e.type === 'secretRevealed') lines.push({ who, text: `Secret revealed: ${cardName(cardId!)}`, cardId });
    else if (e.type === 'countered') {
      const hidden = !you && isSecretCard(cardId!);
      lines.push(hidden ? { who, text: 'The secret is countered' } : { who, text: `${cardName(cardId!)} is countered`, cardId });
    }
    else if (e.type === 'burn') lines.push({ who, text: `${cardName(cardId!)} burned, hand full`, cardId });
    else if (e.type === 'fatigue') lines.push({ who, text: `${verb('take')} ${String(e.amount)} fatigue damage` });
  }
  return lines.filter((l, i) => i === 0 || l.text !== lines[i - 1].text || !l.text.startsWith('Secret revealed'));
}
