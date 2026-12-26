const TAIL = 3;
const NECK = 20;
const HEAD = 46;
const HEAD_LENGTH = 38;
const RING = 30;
const TICK = 9;

const at = (n: number) => n.toFixed(1);

// A straight ribbon that starts thin and widens all the way into its arrowhead. Short arrows shrink to fit.
export function arrowPath(x1: number, y1: number, x2: number, y2: number): string {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 8) return '';
  const size = Math.min(1, length / 130);
  const [dx, dy] = [(x2 - x1) / length, (y2 - y1) / length];
  const base = length - HEAD_LENGTH * size;
  const point = (along: number, across: number) => `${at(x1 + dx * along - dy * across * size / 2)} ${at(y1 + dy * along + dx * across * size / 2)}`;
  return `M${[point(0, TAIL), point(base, NECK), point(base, HEAD), point(length, 0), point(base, -HEAD), point(base, -NECK), point(0, -TAIL)].join('L')}Z`;
}

// The point of the arrow is the exact spot aimed at. A reticle, a ring with four ticks, surrounds it.
export function arrowSvg(x1: number, y1: number, x2: number, y2: number): string {
  const ticks = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([x, y]) => `M${at(x2 + x * (RING - TICK))} ${at(y2 + y * (RING - TICK))}L${at(x2 + x * (RING + TICK))} ${at(y2 + y * (RING + TICK))}`).join('');
  const reticle = (cls: string) => `<g class="${cls}"><circle cx="${at(x2)}" cy="${at(y2)}" r="${RING}"/><path d="${ticks}"/></g>`;
  return `<svg width="100%" height="100%"><defs><linearGradient id="aim-fade" gradientUnits="userSpaceOnUse" x1="${at(x1)}" y1="${at(y1)}" x2="${at(x2)}" y2="${at(y2)}">
    <stop offset="0" stop-color="#ff6a4d" stop-opacity=".45"/><stop offset=".6" stop-color="#ff5a3c"/><stop offset="1" stop-color="#ff3d22"/></linearGradient></defs>
    ${reticle('rim')}${reticle('reticle')}<path class="ribbon" d="${arrowPath(x1, y1, x2, y2)}"/></svg>`;
}
