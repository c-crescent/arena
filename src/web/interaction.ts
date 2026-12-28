import type { Action, GameState, PlayerId, Target } from '../engine/types';
import { cardDef } from '../engine/data';

export type Selection =
  | { src: 'card'; iid: number; choice?: number; position?: number }
  | { src: 'attack'; attacker: number }
  | { src: 'power'; choice?: number };

export type Step =
  | { need: 'choice'; choices: number[] }
  | { need: 'slot' } // a minion that has not been dropped on the board yet
  | { need: 'target'; targets: Target[] }
  | { need: 'go'; action: Action }
  | { need: 'none' };

export function targetKey(t: Target): string {
  return t.kind === 'hero' ? `h:${t.player}` : `m:${t.iid}`;
}

export function matching(legal: Action[], sel: Selection): Action[] {
  return legal.filter((a) => {
    if (sel.src === 'power') return a.type === 'POWER' && (sel.choice === undefined || a.choice === sel.choice);
    if (sel.src === 'attack') return a.type === 'ATTACK' && a.attacker === sel.attacker;
    return a.type === 'PLAY' && a.iid === sel.iid && (sel.choice === undefined || a.choice === sel.choice);
  });
}

export function nextStep(state: GameState, player: PlayerId, legal: Action[], sel: Selection): Step {
  const acts = matching(legal, sel);
  if (acts.length === 0) return { need: 'none' };
  let position: number | undefined;
  if (sel.src !== 'attack') {
    const choices = [...new Set(acts.flatMap((a) => ('choice' in a && a.choice !== undefined ? [a.choice] : [])))];
    if (choices.length > 0 && sel.choice === undefined) return { need: 'choice', choices };
  }
  if (sel.src === 'card') {
    const card = state.players[player].hand.find((h) => h.iid === sel.iid)!;
    if (cardDef(card.cardId).type === 'MINION') {
      if (sel.position === undefined && state.players[player].board.length > 0) return { need: 'slot' };
      position = sel.position ?? 0;
    }
  }
  const targets = acts.flatMap((a) => ('target' in a && a.target ? [a.target] : []));
  if (targets.length > 0) return { need: 'target', targets };
  const action = acts[0];
  return { need: 'go', action: action.type === 'PLAY' && position !== undefined ? { ...action, position } : action };
}

export function withTarget(legal: Action[], sel: Selection, key: string): Action | undefined {
  const action = matching(legal, sel).find((a) => 'target' in a && a.target && targetKey(a.target) === key);
  if (action?.type === 'PLAY' && sel.src === 'card' && sel.position !== undefined) return { ...action, position: sel.position };
  return action;
}

// Spells, attacks and hero powers are dragged onto their target. Minions get a place on the board first, then aim from there.
export function dragAims(state: GameState, player: PlayerId, sel: Selection, step: Step): boolean {
  if (step.need !== 'target') return false;
  if (sel.src !== 'card') return true;
  const card = state.players[player].hand.find((h) => h.iid === sel.iid);
  return card !== undefined && (cardDef(card.cardId).type !== 'MINION' || sel.position !== undefined);
}

export function dropPosition(centers: number[], x: number): number {
  return centers.filter((c) => c < x).length;
}
