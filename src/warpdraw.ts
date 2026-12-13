import { ctx } from './canvas';
import { text, textWidth } from './font';
import { game } from './state';
import { wallet } from './economy';
import { WARP_ROWS, warpRows, warpScroll, warpUi } from './warp';
import { drawIcon, REST_ICON, TOWN_ICONS } from './mapicons';
import { isTown } from './world';

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', POOR = '#e07a8a';
const WARP_ROW = 11; // the rows fit the map icons' 11x11 footprint

/** The summit portal's warp list (screen space, over a dimmed view): the way
 *  up, then the towns you've reached and what each costs to warp to. */
export function drawWarp(): void {
  const { w, h } = game.view;
  const rows = warpRows(), shown = Math.min(WARP_ROWS, rows.length);
  // the window keeps its width unless a name or price needs the room: the
  // icon column, then the widest name, then the widest price, with margins
  const widest = Math.max(0, ...rows.map((r) => textWidth(r.label)));
  const priceW = Math.max(0, ...rows.map((r) => textWidth(r.price ? `${r.price}G` : 'FREE')));
  const bw = Math.max(160, 19 + widest + 3 + priceW + 9), bh = 14 + shown * WARP_ROW + 14;
  const bx = Math.round((w - bw) / 2), by = Math.max(0, Math.round((h - bh) / 2));
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  text(ctx, 'WARP', bx + bw / 2, by + 5, 1, GOLD, 'center');
  const top = warpScroll();
  for (let vi = 0; vi < shown; vi++) {
    const r = rows[top + vi], y = by + 14 + vi * WARP_ROW, sel = warpUi.sel === top + vi;
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(bx + 4.5, y - 2.5, bw - 9, WARP_ROW); }
    // the destination's map icon: the town's own, or the shared tent for a rest
    const icon = isTown(r.to) ? TOWN_ICONS[r.to.town] ?? REST_ICON : REST_ICON;
    drawIcon(icon, bx + 11, y + 3);
    text(ctx, r.label, bx + 19, y, 1, sel ? HI : DIM, 'left');
    text(ctx, r.price ? `${r.price}G` : 'FREE', bx + bw - 9, y, 1, wallet.coins >= r.price ? GOLD : POOR, 'right');
  }
  // little arrows show there are more rows above / below the list
  ctx.fillStyle = DIM;
  if (top > 0) for (let k = 0; k < 3; k++) ctx.fillRect(bx + bw - 7 - k, by + 10 - k, 2 * k + 1, 1);
  if (top + shown < rows.length) for (let k = 0; k < 3; k++) ctx.fillRect(bx + bw - 7 - k, by + 14 + shown * WARP_ROW - 3 + k, 2 * k + 1, 1);
  text(ctx, warpUi.note, bx + bw / 2, by + bh - 11, 1, GOLD, 'center');
}
