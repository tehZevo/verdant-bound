import { ctx } from './canvas';
import { tinyText } from './tinyfont';
import { ARCHER_H } from './archer';
import { drawLayered } from './layered';
import { gear } from './gear';
import { game } from './state';
import { blinking } from './emotes';
import { SELF } from './chat';
import { BODY_NAMES, EYES, HAIR_COLS, hatName, OUTFITS, SKINS, STYLE_NAMES, type Look } from './look';
import { isBasic } from './townlooks';
import { rowKey, shownLook, ST_ARROW_L, ST_ARROW_R, ST_H, ST_ROW, ST_ROWS_W, ST_STAR_X, ST_TOP, ST_VALUE_X, ST_W, styleCost, stylist, stylistBox, stylistRows } from './stylist';

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2';

/** What a look row shows: the option's name, or a swatch of the colour. */
export function rowValue(l: Look, k: keyof Look): { label: string; col?: string } {
  if (k === 'body') return { label: BODY_NAMES[l.body] };
  if (k === 'style') return { label: STYLE_NAMES[l.body][l.style] };
  if (k === 'hat') return { label: hatName(l.hat, l.body).split(' ')[0] }; // STRAW HAT -> STRAW: the row is narrow
  const cols = { hair: HAIR_COLS[l.hair], skin: SKINS[l.skin], eyes: EYES[l.eyes], outfit: OUTFITS[l.outfit] };
  const col = cols[k][0];
  return { label: `${l[k] + 1}`, col };
}

/** The stylist's window (screen space, over a dimmed view): the rows on the
 *  left, your archer, big, on the right. Tiny font (#1461). */
export function drawStylist(w: number, h: number): void {
  const l = shownLook(), b = stylistBox(w, h);
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(b.x, b.y, ST_W, ST_H);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(b.x + 0.5, b.y + 0.5, ST_W - 1, ST_H - 1);
  tinyText(ctx, stylist.town ? 'STYLIST' : 'NEW ARCHER', b.x + ST_ROWS_W / 2, b.y + 5, GOLD, 'center');
  // why DONE didn't go through
  if (stylist.note) tinyText(ctx, stylist.note, b.x + ST_ROWS_W / 2, b.y + 13, '#ff6b6b', 'center');
  stylistRows().forEach((row, i) => {
    const y = b.y + ST_TOP + i * ST_ROW + 1, sel = stylist.sel === i, k = rowKey(i);
    // in town, keeping a changed look costs the fee (and a new hat's price)
    const name = !k && styleCost() ? `DONE  ${styleCost()} G` : row;
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(b.x + 4.5, y - 4.5, ST_ROWS_W - 8, 13); }
    if (!k) { tinyText(ctx, name, b.x + ST_ROWS_W / 2, y, sel ? GOLD : HI, 'center'); return; }
    tinyText(ctx, name, b.x + 9, y, DIM, 'left');
    const v = rowValue(l, k), R = b.x + ST_ROWS_W - 9;
    tinyText(ctx, '<', R - ST_ARROW_L, y, sel ? GOLD : DIM, 'left');
    tinyText(ctx, '>', R - ST_ARROW_R, y, sel ? GOLD : DIM, 'right');
    const c = R + ST_VALUE_X;
    if (v.col) { ctx.fillStyle = '#000'; ctx.fillRect(c - 8, y - 1, 16, 7); ctx.fillStyle = v.col; ctx.fillRect(c - 7, y, 14, 5); }
    else tinyText(ctx, v.label, c, y, HI, 'center');
    if (k !== 'body' && !isBasic(k, l[k])) tinyText(ctx, '*', R + ST_STAR_X, y, GOLD, 'left'); // a town stylist's extra
  });
  drawPreview(l, b.x + ST_ROWS_W + (ST_W - ST_ROWS_W) / 2, Math.round(b.y + (ST_H - ARCHER_H * PREVIEW_SCALE) / 2) + 6 + ARCHER_H * PREVIEW_SCALE);
}

/** How many times its size the preview draws the archer: twice, so the widest
 *  hair (twin drills) stays inside its column, clear of the '>' (#1608). */
const PREVIEW_SCALE = 2;

/** The preview: the idle, PREVIEW_SCALE times the size, in the hat, standing
 *  on `feet` centred on `cx`. */
function drawPreview(l: Look, cx: number, feet: number): void {
  const k = PREVIEW_SCALE, now = performance.now();
  ctx.imageSmoothingEnabled = false;
  const { img, left, top } = drawLayered(l, now / 1000, 'idle', undefined, undefined, blinking(SELF, game.time * 1000), gear.weapon?.name); // the blink shares the world sprite's clock (#1615)
  ctx.drawImage(img, Math.round(cx + left * k), feet + top * k, img.width * k, img.height * k);
}
