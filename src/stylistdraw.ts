import { ctx } from './canvas';
import { tinyText } from './tinyfont';
import { ARCHER_H } from './archer';
import { drawLayered } from './layered';
import { gear } from './gear';
import { wallet } from './economy';
import { game } from './state';
import { blinking } from './emotes';
import { SELF } from './chat';
import { myLook, BODY_NAMES, hatName, HAIR_COLS, OUTFITS, SKINS, STYLE_NAMES, EYES, type Look } from './look';
import { listTop, optionOwned, optionPrice, rowKey, stCatKey, ST_ARROW_L, ST_ARROW_R, ST_CAT_W, ST_OPT_W, ST_PREV_W, ST_ROW, ST_ROWS_W, ST_SHOWN, ST_TOP, ST_VALUE_X, ST_W, stylist, stylistBox, stylistRows, townOptions } from './stylist';

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', POOR = '#e07a8a';

/** What option `i` of a look field reads as: its whole name, or (for a
 *  colour) a swatch of it and its number. */
export function optionValue(k: keyof Look, i: number, body: number): { label: string; col?: string } {
  if (k === 'body') return { label: BODY_NAMES[body] };
  if (k === 'style') return { label: STYLE_NAMES[body][i] };
  if (k === 'hat') return { label: hatName(i, body) };
  const cols = { hair: HAIR_COLS[i], skin: SKINS[i], eyes: EYES[i], outfit: OUTFITS[i] };
  return { label: `${i + 1}`, col: cols[k][0] };
}

/** What a look row shows: the option the look wears, by that field. */
export function rowValue(l: Look, k: keyof Look): { label: string; col?: string } {
  return optionValue(k, l[k], l.body);
}

/** The stylist's window (screen space, over a dimmed view): in town, the
 *  tabbed menu (#1796) - the category column, its options, your archer;
 *  creating a character, the plain rows with '<' / '>' around each value.
 *  Tiny font (#1461). */
export function drawStylist(w: number, h: number): void {
  const b = stylistBox(w, h);
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
  if (stylist.town) drawTown(b); else drawCreate(b);
}

type Box = { x: number; y: number; w: number; h: number };

/** The town window: the title, the category column, the picked category's
 *  options, and the preview beside them. */
function drawTown(b: Box): void {
  const l = myLook();
  tinyText(ctx, 'STYLIST', b.x + b.w / 2, b.y + 5, GOLD, 'center');
  // why a buy didn't go through
  if (stylist.note) tinyText(ctx, stylist.note, b.x + b.w / 2, b.y + 13, '#ff6b6b', 'center');
  drawCatColumn(b);
  drawOptions(b, l);
  drawPreview(l, b.x + ST_CAT_W + ST_OPT_W + ST_PREV_W / 2, feetOf(b));
}

/** Where a preview stands in the window's right column: centred, clear of
 *  the title (the old rows' column, same treatment). */
const feetOf = (b: Box): number => Math.round(b.y + (b.h - ARCHER_H * PREVIEW_SCALE) / 2) + 6 + ARCHER_H * PREVIEW_SCALE;

/** The category column down the left: a row per category, then DONE. The
 *  one showing wears an underline; when the cursor has climbed up here it
 *  wears a box (see nav.ts), as the help page's topic column does. */
function drawCatColumn(b: Box): void {
  const boxed = stylist.layer === 1, h = ST_ROW - 2;
  stylistRows().forEach((row, i) => {
    const x = b.x + 2, w = ST_CAT_W - 4, y = b.y + ST_TOP + i * ST_ROW, on = i === stylist.cat;
    ctx.fillStyle = on ? '#16223a' : '#0d1526'; ctx.fillRect(x, y, w, h);
    if (on) {
      ctx.fillStyle = GOLD; ctx.fillRect(x, y + h - 1, w, 1);
      if (boxed) { ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
    }
    tinyText(ctx, row, x + w / 2, y + 2, on ? GOLD : DIM, 'center');
  });
}

/** The picked category's options: the name (or a colour swatch) on the left;
 *  an option you don't own shows its price, gold when you can afford it
 *  (#1796). Little arrows show there are more rows above / below. */
function drawOptions(b: Box, l: Look): void {
  const k = stCatKey(stylist.cat);
  const opts = townOptions(k);
  const top = listTop(opts.length);
  const x = b.x + ST_CAT_W, R = x + ST_OPT_W - 3;
  opts.slice(top, top + ST_SHOWN).forEach((i, v) => {
    const y = b.y + ST_TOP + v * ST_ROW + 1;
    if (stylist.layer === 0 && stylist.sel === top + v) { ctx.strokeStyle = GOLD; ctx.strokeRect(x + 2.5, y - 4.5, ST_OPT_W - 5, 13); }
    const value = optionValue(k, i, l.body);
    if (value.col) { ctx.fillStyle = '#000'; ctx.fillRect(x + 4, y - 1, 16, 7); ctx.fillStyle = value.col; ctx.fillRect(x + 5, y, 14, 5); }
    tinyText(ctx, value.label, value.col ? x + 24 : x + 5, y, HI, 'left');
    if (!optionOwned(k, i, l.body)) {
      const price = optionPrice(stylist.town, k, i, l.body);
      tinyText(ctx, `${price}G`, R, y, wallet.coins >= price ? GOLD : POOR, 'right');
    }
  });
  ctx.fillStyle = DIM;
  const listY = b.y + ST_TOP - 1, listEnd = b.y + ST_TOP + ST_SHOWN * ST_ROW;
  if (top > 0) for (let a = 0; a < 3; a++) ctx.fillRect(x + ST_OPT_W - 6 - a, listY - 2 + a, 2 * a +  1, 1);
  if (top + ST_SHOWN < opts.length) for (let a = 0; a < 3; a++) ctx.fillRect(x + ST_OPT_W - 6 - a, listEnd + 2 - a, 2 * a + 1, 1);
}

/** The creation rows (the main menu's LOOK): each field's value between
 *  '<' and '>', changing live (#1608). */
function drawCreate(b: Box): void {
  const l = myLook();
  tinyText(ctx, 'NEW ARCHER', b.x + ST_ROWS_W / 2, b.y + 5, GOLD, 'center');
  stylistRows().forEach((row, i) => {
    const y = b.y + ST_TOP + i * ST_ROW + 1, sel = stylist.sel === i, k = rowKey(i);
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(b.x + 4.5, y - 4.5, ST_ROWS_W - 8, 13); }
    if (!k) { tinyText(ctx, row, b.x + ST_ROWS_W / 2, y, sel ? GOLD : HI, 'center'); return; }
    tinyText(ctx, row, b.x + 9, y, DIM, 'left');
    const v = rowValue(l, k), R = b.x + ST_ROWS_W - 9;
    tinyText(ctx, '<', R - ST_ARROW_L, y, sel ? GOLD : DIM, 'left');
    tinyText(ctx, '>', R - ST_ARROW_R, y, sel ? GOLD : DIM, 'right');
    const c = R + ST_VALUE_X;
    if (v.col) { ctx.fillStyle = '#000'; ctx.fillRect(c - 8, y - 1, 16, 7); ctx.fillStyle = v.col; ctx.fillRect(c - 7, y, 14, 5); }
    else tinyText(ctx, v.label, c, y, HI, 'center');
  });
  drawPreview(l, b.x + ST_ROWS_W + (ST_W - ST_ROWS_W) / 2, feetOf(b));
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
