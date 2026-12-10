import { ctx } from './canvas';
import { tinyText } from './tinyfont';
import { ACH_ROWS, achScroll, achUi, ACHIEVEMENTS, isDone, isWorn, progress, rewardText } from './achievements';
import { fmtNum } from './util';

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', DONE = '#9be89b';
export const ACH_W = 216, ACH_ROW = 11, ACH_TOP = 18;
export const achH = (): number => ACH_TOP + ACH_ROWS * ACH_ROW + 26;
/** The list's box, centred in the view below `top`. */
export const achBox = (w: number, h: number, top = 0): { x: number; y: number } =>
  ({ x: Math.round((w - ACH_W) / 2), y: top + Math.max(0, Math.round((h - top - achH()) / 2)) });

/** The achievements list's box, drawn at (0, 0): name and progress per row;
 *  the selected one's goal and reward underneath. A completed award's row
 *  says DONE, or WEARING in gold while its title is the one worn (#1588). */
export function drawAchBox(): void {
  const H = achH();
  ctx.fillStyle = '#101a2e'; ctx.fillRect(0, 0, ACH_W, H);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, ACH_W - 1, H - 1);
  const got = ACHIEVEMENTS.filter((a) => isDone(a.id)).length;
  tinyText(ctx, `ACHIEVEMENTS ${got}/${ACHIEVEMENTS.length}`, ACH_W / 2, 5, GOLD, 'center');
  const first = achScroll();
  ACHIEVEMENTS.slice(first, first + ACH_ROWS).forEach((a, vi) => {
    const i = first + vi, y = ACH_TOP + vi * ACH_ROW, sel = achUi.sel === i, done = isDone(a.id), worn = isWorn(a.id);
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(4.5, y - 2.5, ACH_W - 9, ACH_ROW); }
    tinyText(ctx, a.name, 9, y, done ? DONE : HI, 'left');
    tinyText(ctx, worn ? 'WEARING' : done ? 'DONE' : `${fmtNum(progress(a))}/${fmtNum(a.goal)}`,
      ACH_W - 9, y, worn ? GOLD : done ? DONE : DIM, 'right');
  });
  const a = ACHIEVEMENTS[achUi.sel];
  if (!a) return; // no row picked
  const fy = ACH_TOP + ACH_ROWS * ACH_ROW + 2;
  tinyText(ctx, a.desc.toUpperCase(), ACH_W / 2, fy, DIM, 'center');
  tinyText(ctx, rewardText(a.reward) || 'NO REWARD', ACH_W / 2, fy + 10, a.reward ? GOLD : '#5d708f', 'center');
}

/** The achievements list over the title menu's dimmed view. */
export function drawAchievements(w: number, h: number): void {
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  const b = achBox(w, h);
  ctx.save();
  ctx.translate(b.x, b.y);
  drawAchBox();
  ctx.restore();
}
