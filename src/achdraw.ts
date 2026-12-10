import { ctx } from './canvas';
import { tinyText } from './tinyfont';
import { ACH_ROWS, achScroll, achUi, ACHIEVEMENTS, isDone, isWorn, progress, rewardText } from './achievements';
import { fmtNum } from './util';

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', DONE = '#9be89b';
export const ACH_W = 216, ACH_ROW = 11, ACH_TOP = 18;
const achH = (): number => ACH_TOP + ACH_ROWS * ACH_ROW + 26;
/** The list's box, centred in the view below `top` (the Esc menu's strip). */
export const achBox = (w: number, h: number, top = 0): { x: number; y: number } =>
  ({ x: Math.round((w - ACH_W) / 2), y: top + Math.max(0, Math.round((h - top - achH()) / 2)) });

/** The achievements list (screen space): name and progress per row; the
 *  selected one's goal and reward underneath. A completed award's row says
 *  DONE, or WEARING in gold while its title is the one worn (#1588). Over a
 *  dimmed view, or as a page of the Esc menu below its strip (`top` > 0),
 *  whose screen is its own. */
export function drawAchievements(w: number, h: number, top = 0): void {
  const b = achBox(w, h, top), H = achH();
  if (!top) { ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h); }
  ctx.fillStyle = '#101a2e'; ctx.fillRect(b.x, b.y, ACH_W, H);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(b.x + 0.5, b.y + 0.5, ACH_W - 1, H - 1);
  const got = ACHIEVEMENTS.filter((a) => isDone(a.id)).length;
  tinyText(ctx, `ACHIEVEMENTS ${got}/${ACHIEVEMENTS.length}`, b.x + ACH_W / 2, b.y + 5, GOLD, 'center');
  const first = achScroll();
  ACHIEVEMENTS.slice(first, first + ACH_ROWS).forEach((a, vi) => {
    const i = first + vi, y = b.y + ACH_TOP + vi * ACH_ROW, sel = achUi.sel === i, done = isDone(a.id), worn = isWorn(a.id);
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(b.x + 4.5, y - 2.5, ACH_W - 9, ACH_ROW); }
    tinyText(ctx, a.name, b.x + 9, y, done ? DONE : HI, 'left');
    tinyText(ctx, worn ? 'WEARING' : done ? 'DONE' : `${fmtNum(progress(a))}/${fmtNum(a.goal)}`,
      b.x + ACH_W - 9, y, worn ? GOLD : done ? DONE : DIM, 'right');
  });
  const a = ACHIEVEMENTS[achUi.sel];
  if (!a) return; // no row picked (the cursor is up in the page strip)
  const fy = b.y + ACH_TOP + ACH_ROWS * ACH_ROW + 2;
  tinyText(ctx, a.desc.toUpperCase(), b.x + ACH_W / 2, fy, DIM, 'center');
  tinyText(ctx, rewardText(a.reward) || 'NO REWARD', b.x + ACH_W / 2, fy + 10, a.reward ? GOLD : '#5d708f', 'center');
}
