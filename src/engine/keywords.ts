import { cardDef } from './data';
import type { CardDef, Minion } from './types';

export interface EnrageSpec { attack: number; windfury?: boolean; }

const ENRAGE: Record<string, EnrageSpec> = {
  VAN_EX1_393: { attack: 3 },
  VAN_EX1_412: { attack: 1, windfury: true },
  VAN_EX1_390: { attack: 3 },
  VAN_EX1_009: { attack: 5 },
  VAN_EX1_414: { attack: 6 },
  GVG_051: { attack: 1 },
  OG_150: { attack: 2 },
  OG_218: { attack: 3 },
};

const CANNOT_ATTACK = new Set(['VAN_EX1_045', 'VAN_EX1_298', 'AT_109']);

export function hasMechanic(def: CardDef, m: string): boolean {
  return (def.mechanics ?? []).includes(m);
}

// Printed, or given by another card.
export function hasDeathrattle(m: Minion): boolean {
  return !m.silenced && (hasMechanic(cardDef(m.cardId), 'DEATHRATTLE') || !!m.deathrattles?.length || m.soulOfForest > 0 || m.ancestralSpirit > 0);
}

export function applyPrintedKeywords(m: Minion, def: CardDef): void {
  m.taunt = hasMechanic(def, 'TAUNT');
  m.charge = hasMechanic(def, 'CHARGE');
  m.divineShield = hasMechanic(def, 'DIVINE_SHIELD');
  m.stealth = hasMechanic(def, 'STEALTH');
  m.windfury = hasMechanic(def, 'WINDFURY');
  m.cannotAttack = CANNOT_ATTACK.has(def.id);
  m.spellDamage = def.spellDamage ?? 0;
}

export function enrageActive(m: Minion): EnrageSpec | null {
  if (m.silenced || m.damage <= 0) return null;
  return ENRAGE[m.cardId] ?? null;
}

export function hasWindfury(m: Minion): boolean {
  return m.windfury || enrageActive(m)?.windfury === true;
}

export function attacksAllowed(m: Minion, def: CardDef): number {
  if (!m.silenced && hasMechanic(def, 'MEGA_WINDFURY')) return 4;
  return hasWindfury(m) ? 2 : 1;
}
