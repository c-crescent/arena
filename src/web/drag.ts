export interface DragHooks {
  press(): void;
  // 'wait' asks again on the next movement, 'no' gives up on this press.
  begin(el: HTMLElement): 'yes' | 'no' | 'wait';
  move(x: number, y: number, touch: boolean): void;
  end(at: { x: number; y: number } | null): void;
}

const SOURCES = '.hand-card, .minion.placed, .board.mine button.minion, .hero-row.mine .hero, .hero-row.mine .power';

// Turns pointer events into drags. The board is redrawn while dragging, so `root` holds the pointer, not the source.
export function watchDrag(root: HTMLElement, hooks: DragHooks): () => void {
  let press: { id: number; x: number; y: number; el: HTMLElement; touch: boolean; started: boolean } | null = null;

  const stop = (at: { x: number; y: number } | null) => {
    const started = press?.started;
    press = null;
    if (started) hooks.end(at);
  };
  root.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element).closest<HTMLElement>(SOURCES);
    if (press || !el || !e.isPrimary || e.button !== 0) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, el, touch: e.pointerType === 'touch', started: false };
    hooks.press();
  });
  addEventListener('pointermove', (e) => {
    const p = press;
    if (!p || e.pointerId !== p.id) return;
    if (!p.started) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < (p.touch ? 10 : 6)) return;
      const answer = hooks.begin(p.el);
      if (answer === 'no') press = null;
      if (answer !== 'yes') return;
      p.started = true;
      root.setPointerCapture(e.pointerId);
    }
    hooks.move(e.clientX, e.clientY, p.touch);
  });
  addEventListener('pointerup', (e) => { if (e.pointerId === press?.id) stop({ x: e.clientX, y: e.clientY }); });
  addEventListener('pointercancel', (e) => { if (e.pointerId === press?.id) stop(null); });
  return () => stop(null);
}
