import { ctx } from './canvas';
import { sfx } from './audio';
import { gear, applyScroll, scrollSlots } from './gear';
import { inventory, itemLabel, scrollLabel, takeScroll, type ScrollStack } from './inventory';
import { tinyText } from './tinyfont';
import type { GearItem } from './gear';
import type { PauseMenu } from './types';

/* ============================================================
   UPGRADE SCREEN (#1500)
   The Esc menu's page for spending scrolls on gear: the two worn
   pieces up top (Left/Right, or a click, picks the one scrolls go
   on), the picked piece's slots and applied scrolls below them,
   and the scrolls the bag holds under those. Z spends the picked
   scroll on the picked piece: the tier rolls its own success, and
   win or lose the scroll and one slot are spent (see
   gear.applyScroll). The piece is never destroyed.
   ============================================================ */

/** The upgrade screen's state: which worn piece it works on (0 weapon,
 *  1 armour), and what the last apply did, shown at the page's foot
 *  until the cursor moves. */
export const upgradesUi = { piece: 0, note: undefined as { text: string; col: string } | undefined };

/** Opening the page fresh (see pausemenu.enterPage). */
export const resetUpgrades = (): void => { upgradesUi.piece = 0; upgradesUi.note = undefined; };

/** The piece the screen works on: the one its tabs pick. */
export const wornPiece = (): GearItem | null => gear[upgradesUi.piece === 0 ? 'weapon' : 'armor'];

/** The scroll stacks the bag holds, in bag order: the screen's list. */
export const scrollStacks = (): ScrollStack[] =>
  inventory.filter((i): i is ScrollStack => i.what === 'scroll' && i.count > 0);

/** Z on a scroll row: spend that scroll on the piece the tabs pick. The tier
 *  rolls its own success; win or lose, the scroll and one slot are spent and
 *  the piece is never destroyed. Nothing is spent with no scroll picked, no
 *  piece worn, or no slot free. */
export function applyPicked(m: PauseMenu): void {
  const stack = scrollStacks()[m.row];
  if (!stack) return;
  sfx.confirm();
  const item = wornPiece();
  if (!item) { upgradesUi.note = { text: 'NOTHING WORN', col: WORSE }; return; }
  if ((item.scrolls?.length ?? 0) >= scrollSlots(item)) { upgradesUi.note = { text: 'NO FREE SLOT', col: WORSE }; return; }
  takeScroll(stack.line, stack.tier);
  const ok = applyScroll(item, stack.line, stack.tier);
  upgradesUi.note = ok ? { text: 'APPLIED', col: GOOD } : { text: 'IT BURNED AWAY', col: WORSE };
}

/* ---------------- drawing ---------------- */

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', FAINT = '#5d708f';
const GOOD = '#9be89b', WORSE = '#e88a7a';

/** The page's content width, like the other paged screens'. */
export const UPG_W = 228;

const ROW = 10, TAB_Y = 2, TAB_H = 11, PIECE_Y = 20, APPLIED_Y = 30;
const PIECES = ['weapon', 'armor'] as const;

/** A tab's box: the two worn pieces share the page's width. */
const tabBox = (i: number, w: number): { x: number; w: number } => {
  const bw = Math.floor((w - 9) / 2);
  return { x: 3 + i * (bw + 6), w: bw };
};

/** The y the scroll list's header sits at: under the piece's applied scrolls,
 *  whether or not it holds any. */
const listHeadY = (): number =>
  APPLIED_Y + Math.max(1, wornPiece()?.scrolls?.length ?? 0) * ROW + 4;

/** The page's content height: it follows the bag's scroll stacks like the
 *  settings and awards pages do (see pausemenu.pageSize). */
export const upgH = (): number =>
  listHeadY() + 10 + Math.max(1, scrollStacks().length) * ROW + 14;

/** Draw the upgrade page, in its floating panel's local space (`w`, `h` are
 *  the panel's inside). The worn pieces are their own layer of the menu's
 *  stack, so the cursor's box shows on the picked piece when the cursor has
 *  climbed to it. */
export function drawUpgrades(m: PauseMenu, w: number, h: number): void {
  // the two worn pieces, top: Left/Right picks the one the scrolls go on
  const boxed = m.layer === 1;
  PIECES.forEach((kind, i) => {
    const { x, w: bw } = tabBox(i, w), on = i === upgradesUi.piece;
    ctx.fillStyle = on ? '#16223a' : '#0d1526'; ctx.fillRect(x, TAB_Y, bw, TAB_H);
    if (boxed && on) { ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, TAB_Y + 0.5, bw - 1, TAB_H - 1); }
    tinyText(ctx, kind, x + bw / 2, TAB_Y + 3, on ? GOLD : DIM, 'center');
  });
  // the picked piece: its name, its slots, and the scrolls applied to it
  const item = wornPiece();
  tinyText(ctx, item ? item.name : 'NOTHING WORN', 3, PIECE_Y, item ? HI : FAINT, 'left');
  if (item) tinyText(ctx, `SLOTS ${item.scrolls?.length ?? 0}/${scrollSlots(item)}`, w - 3, PIECE_Y, DIM, 'right');
  const applied = item?.scrolls ?? [];
  if (!applied.length) tinyText(ctx, 'NO SCROLLS APPLIED', 3, APPLIED_Y, FAINT, 'left');
  applied.forEach((s, i) =>
    tinyText(ctx, `${scrollLabel(s.line, s.tier)}${s.ok ? '' : ' (LOST)'}`, 3, APPLIED_Y + i * ROW, s.ok ? GOOD : WORSE, 'left'));
  // the scrolls the bag holds
  const headY = listHeadY();
  tinyText(ctx, 'SCROLLS', 3, headY, GOLD, 'left');
  const stacks = scrollStacks();
  if (!stacks.length) tinyText(ctx, 'NO SCROLLS', 3, headY + 10, FAINT, 'left');
  stacks.forEach((s, i) => {
    const y = headY + 10 + i * ROW, on = i === m.row;
    if (on) { ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(2.5, y - 1.5, w - 5, ROW - 1); }
    tinyText(ctx, `${itemLabel(s)} x${s.count}`, 5, y, on ? GOLD : DIM, 'left');
  });
  // the foot: what the last apply did, or the keys
  const note = upgradesUi.note;
  if (note) tinyText(ctx, note.text, w / 2, h - 8, note.col, 'center');
  else tinyText(ctx, 'Z APPLIES  ESC BACK', w / 2, h - 8, FAINT, 'center');
}

/* ---------------- taps ---------------- */

/** The worn piece tab a click at (x, y) lands on, or -1. */
export function pieceAt(x: number, y: number): number {
  if (y < TAB_Y || y > TAB_Y + TAB_H) return -1;
  const bw = Math.floor((UPG_W - 9) / 2);
  if (x >= 3 && x < 3 + bw) return 0;
  if (x >= 3 + bw + 6 && x < 3 + 2 * bw + 6) return 1;
  return -1;
}

/** The scroll stack row a click at (x, y) lands on, or -1 outside the list. */
export function stackRowAt(x: number, y: number): number {
  if (x < 0 || x > UPG_W || y < listHeadY() + 10) return -1;
  const i = Math.floor((y - listHeadY() - 10) / ROW);
  return i < scrollStacks().length ? i : -1;
}

/** A click on the page: a piece tab picks it, a scroll row picks it and a
 *  second click on it applies it (as Z would). The cursor moves to the layer
 *  clicked, so the keys carry on from there. */
export function upgradesTap(x: number, y: number, m: PauseMenu): void {
  const piece = pieceAt(x, y);
  if (piece >= 0) {
    if (piece !== upgradesUi.piece) { upgradesUi.piece = piece; upgradesUi.note = undefined; sfx.nav(); }
    m.layer = 1;
    return;
  }
  const row = stackRowAt(x, y);
  if (row < 0) return;
  m.layer = 0;
  if (m.row === row) applyPicked(m);
  else { m.row = row; sfx.nav(); }
}
