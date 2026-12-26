const STEPS = 24;
const TAIL = 3;
const NECK = 20;
const HEAD = 46;
const HEAD_LENGTH = 38;
const BOW = 0.14;

const at = (n: number) => n.toFixed(1);

// A curved ribbon that starts thin and widens all the way into its arrowhead. Short arrows shrink to fit.
export function arrowPath(x1: number, y1: number, x2: number, y2: number): string {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 8) return '';
  const size = Math.min(1, length / 130);
  const side = x2 < x1 ? -1 : 1;
  const [cx, cy] = [(x1 + x2) / 2 + (y2 - y1) * BOW * side, (y1 + y2) / 2 - (x2 - x1) * BOW * side];
  // The head points along the end of the curve, and the ribbon stops at its base.
  const lead = Math.hypot(x2 - cx, y2 - cy);
  const [dx, dy] = [(x2 - cx) / lead, (y2 - cy) / lead];
  const [bx, by] = [x2 - dx * HEAD_LENGTH * size, y2 - dy * HEAD_LENGTH * size];
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const x = (1 - t) ** 2 * x1 + 2 * t * (1 - t) * cx + t * t * bx;
    const y = (1 - t) ** 2 * y1 + 2 * t * (1 - t) * cy + t * t * by;
    const [tx, ty] = [(1 - t) * (cx - x1) + t * (bx - cx), (1 - t) * (cy - y1) + t * (by - cy)];
    const half = (TAIL + (NECK - TAIL) * t) * size / 2 / (Math.hypot(tx, ty) || 1);
    left.push(`${at(x - ty * half)} ${at(y + tx * half)}`);
    right.unshift(`${at(x + ty * half)} ${at(y - tx * half)}`);
  }
  const wing = HEAD * size / 2;
  return `M${left.join('L')}L${at(bx - dy * wing)} ${at(by + dx * wing)}L${at(x2)} ${at(y2)}L${at(bx + dy * wing)} ${at(by - dx * wing)}L${right.join('L')}Z`;
}

// The arrow stops at the edge of a ring of radius `ring` around its target, so the target stays visible.
export function arrowSvg(x1: number, y1: number, x2: number, y2: number, ring = 0): string {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const reach = length > ring ? (length - ring) / length : 0;
  const [tx, ty] = [x1 + (x2 - x1) * reach, y1 + (y2 - y1) * reach];
  return `<svg width="100%" height="100%"><defs><linearGradient id="aim-fade" gradientUnits="userSpaceOnUse" x1="${at(x1)}" y1="${at(y1)}" x2="${at(tx)}" y2="${at(ty)}">
    <stop offset="0" stop-color="#ff6a4d" stop-opacity=".45"/><stop offset=".6" stop-color="#ff5a3c"/><stop offset="1" stop-color="#ff3d22"/></linearGradient></defs>
    ${ring ? `<circle cx="${at(x2)}" cy="${at(y2)}" r="${at(ring)}"/>` : ''}<path d="${arrowPath(x1, y1, tx, ty)}"/></svg>`;
}
