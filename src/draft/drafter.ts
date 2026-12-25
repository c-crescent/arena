import { cardDef } from '../engine/data';
import { nextRandom, pick } from '../engine/rng';
import type { CardClass, CardDef } from '../engine/types';
import { DECK_SIZE, offerCards } from './arena';

type Rng = { rngState: number };

const KEYWORD_VALUE: Record<string, number> = {
  TAUNT: 0.5, CHARGE: 1, DIVINE_SHIELD: 1.5, WINDFURY: 0.5, STEALTH: 0.5, SPELLPOWER: 0.5,
  BATTLECRY: 1, DEATHRATTLE: 1, AURA: 1, TRIGGER_VISUAL: 1, CANT_ATTACK: -4,
};
const SPELL_VALUE = 1;
const STATS_PER_MANA = 1.5;

// Rough stand-in for a 2014 tier list: stats against a shallow curve plus flat keyword values. The
// curve sits below vanilla's ~2 per mana because expensive bodies are worth more per card in Arena.
export function rateCard(def: CardDef): number {
  if (def.type === 'SPELL') return SPELL_VALUE;
  if (def.type === 'WEAPON') return (def.attack ?? 0) * (def.durability ?? 0) / 2 - def.cost / 2;
  const keywords = (def.mechanics ?? []).reduce((sum, m) => sum + (KEYWORD_VALUE[m] ?? 0), 0);
  return (def.attack ?? 0) + (def.health ?? 0) - (STATS_PER_MANA * def.cost + 1) - (def.overload ?? 0) + keywords;
}

export function choosePick(rng: Rng, offer: string[], skill: number): number {
  if (nextRandom(rng) >= skill) return offer.indexOf(pick(rng, offer));
  const ratings = offer.map((id) => rateCard(cardDef(id)));
  return ratings.indexOf(Math.max(...ratings));
}

export function draftDeck(rng: Rng, cls: CardClass, skill: number): string[] {
  const deck: string[] = [];
  while (deck.length < DECK_SIZE) {
    const offer = offerCards(rng, cls, deck.length + 1);
    deck.push(offer[choosePick(rng, offer, skill)]);
  }
  return deck;
}
