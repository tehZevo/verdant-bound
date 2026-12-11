import { sfx } from './audio';
import { bump } from './achievements';
import { lookKey, myLook, setMyLook, startHat, stepLook, type Look } from './look';
import { offeredAt, UNCOVER_PRICE, uncoverLocked, unboughtExtras, unlockExtras, unlockUncovered } from './townlooks';
import { wallet } from './economy';
import { HATS } from './hatart';
import { TINY_H, tinyWidth } from './tinyfont';

/* ============================================================
   STYLIST
   The window for changing your look. Before your character exists
   (no save yet), the main menu's LOOK row opens it to create them:
   body (female or male) plus the rest, changing live. After that the
   look is locked there, and only a town's stylist can change it: there
   you try changes on a preview, and DONE keeps them for STYLE_FEE gold
   (Esc or X walks away unchanged). The body is fixed once created.
   The HAT row is town-only: putting on a new hat costs its price on
   top of the fee (taking one off costs just the fee). She starts in the
   scarf, and the first time she goes UNCOVERED it costs UNCOVER_PRICE on
   top of the fee; after that it's just the fee (#1510).
   A town's stylist also offers its own extras (a hair style or colour,
   and two eye colours): keeping one you haven't bought costs its price
   on top of the fee, and makes it yours for good (townlooks.ts).
   Up/Down picks a row, Left/Right (or Z) changes it. State and input only; see stylistdraw.ts.
   ============================================================ */

/** What a town stylist charges to keep a changed look. */
export const STYLE_FEE = 1000;

/** The rows in town (the body is fixed); creating a character adds BODY on top. */
export const STYLIST_ROWS = ['HAIR', 'HAIR COLOUR', 'SKIN', 'EYES', 'OUTFIT', 'HAT', 'DONE'] as const;
export const CREATE_ROWS = ['BODY', 'HAIR', 'HAIR COLOUR', 'SKIN', 'EYES', 'OUTFIT', 'DONE'] as const;
/** The look field each row changes, in town and when creating (no hats there:
 *  those come from a stylist). */
const TOWN_KEYS = ['style', 'hair', 'skin', 'eyes', 'outfit', 'hat'] as const;
const CREATE_KEYS = ['body', 'style', 'hair', 'skin', 'eyes', 'outfit'] as const;

/** `town`: whose stylist this is (null: creating a character from the menu);
 *  `draft`: the look being tried on in town; `note`: a line under the title
 *  (e.g. not enough gold). */
export const stylist = { open: false, sel: 0, town: null as string | null, draft: null as Look | null, note: '' };

export function openStylist(town: string | null = null): void {
  Object.assign(stylist, { open: true, sel: 0, town, draft: town ? { ...myLook() } : null, note: '' });
}

/** The rows on show, and the look field each changes (undefined: DONE). */
export const stylistRows = (): readonly string[] => (stylist.town ? STYLIST_ROWS : CREATE_ROWS);
export const rowKey = (i: number): keyof Look | undefined => (stylist.town ? TOWN_KEYS[i] : CREATE_KEYS[i]);

/** The look the window shows: the draft in town, your own look when creating. */
export const shownLook = (): Look => stylist.draft ?? myLook();

/** Has the town draft changed from your look (so DONE costs the fee)? */
export const styleChanged = (): boolean => !!stylist.draft && lookKey(stylist.draft) !== lookKey(myLook());

/** Does keeping the draft go uncovered for the first time (so it costs UNCOVER_PRICE)? */
const firstUncover = (): boolean =>
  !!stylist.draft && stylist.draft.hat === 0 && myLook().hat !== 0 && uncoverLocked(stylist.draft.body);

/** What DONE costs: nothing if the look is unchanged, else the fee, plus the
 *  price of a new hat put on (or of going uncovered the first time) and of
 *  each town extra not yet bought. */
export function styleCost(): number {
  if (!styleChanged()) return 0;
  const hat = stylist.draft!.hat;
  const extras = unboughtExtras(stylist.town, stylist.draft!).reduce((sum, e) => sum + e.price, 0);
  const hatPrice = hat && hat !== myLook().hat ? HATS[hat - 1].price : firstUncover() ? UNCOVER_PRICE : 0;
  return STYLE_FEE + hatPrice + extras;
}

/** DONE: keep the look (in town, paying for it if it changed) and close. */
function done(): void {
  const cost = styleCost();
  if (cost) {
    if (wallet.coins < cost) { stylist.note = `NEED ${cost} GOLD`; return; }
    wallet.coins -= cost;
    if (firstUncover()) { unlockUncovered(); bump('uncovered'); } // pays for WAS IT WORTH IT? (#1591)
    unlockExtras(unboughtExtras(stylist.town, stylist.draft!), stylist.draft!.body);
    setMyLook(stylist.draft!);
  }
  stylist.open = false; stylist.draft = null;
}

/** A navigation key: up, down, left, right, enter, escape. */
export function stylistKey(k: string): void {
  const n = stylistRows().length, key = rowKey(stylist.sel);
  if (k === 'up') { stylist.sel = (stylist.sel + n - 1) % n; sfx.nav(); }
  else if (k === 'down') { stylist.sel = (stylist.sel + 1) % n; sfx.nav(); }
  else if ((k === 'left' || k === 'right' || k === 'enter') && key) {
    let l = stepLook(shownLook(), key, k === 'left' ? -1 : 1, offeredAt(stylist.town));
    if (key === 'body') l = { ...l, hat: startHat(l.body) }; // a new archer of hers starts in the scarf
    if (stylist.draft) stylist.draft = l; else setMyLook(l);
    stylist.note = '';
    sfx.nav();
  } else if (k === 'enter') { done(); sfx.confirm(); }
  else if (k === 'escape') { stylist.open = false; stylist.draft = null; sfx.cancel(); }
}

/* layout (screen space), shared with the drawing and the tap hit-test */
export const ST_W = 230, ST_H = 136, ST_ROW = 14, ST_TOP = 24, ST_ROWS_W = 166;
export const stylistBox = (w: number, h: number): { x: number; y: number } =>
  ({ x: Math.round((w - ST_W) / 2), y: Math.round((h - ST_H) / 2) });

/** Where the '<' / '>' buttons around a look value sit, as offsets from R
 *  (9 px inside the rows column's right edge): '<' is drawn left-aligned at
 *  R − 76, '>' right-aligned at R, far enough apart for the widest value
 *  (TWIN DRILLS) between them (#1608). drawStylist and the tap hit-test share these. */
export const ST_ARROW_L = 76, ST_ARROW_R = 0;

/** Where a look value is centred: halfway between the arrows (offset from R). */
export const ST_VALUE_X = -ST_ARROW_L / 2;
/** Where a town extra's '*' is drawn, left-aligned (offset from R): just left of '<'. */
export const ST_STAR_X = -ST_ARROW_L - 7;

/** Which of a row's drawn '<' / '>' buttons a tap lands on (null when it
 *  lands elsewhere on the row): the glyph plus 1 px of slack each side. */
export function stylistArrowAt(x: number, y: number, b: { x: number; y: number }, row: number): 'left' | 'right' | null {
  const R = b.x + ST_ROWS_W - 9, y0 = b.y + ST_TOP + row * ST_ROW + 1;
  if (y < y0 - 1 || y > y0 + TINY_H) return null;
  if (x >= R - ST_ARROW_L - 1 && x <= R - ST_ARROW_L + tinyWidth('<')) return 'left';
  if (x >= R - ST_ARROW_R - tinyWidth('>') - 1 && x <= R - ST_ARROW_R) return 'right';
  return null;
}

/** A tap (view coords): on a look row, its drawn '<' / '>' buttons step the
 *  value as the keys do, else the row's left half steps back and its right
 *  half forward; DONE keeps the look; anywhere outside the window walks away. */
export function stylistTap(x: number, y: number, w: number, h: number): void {
  const b = stylistBox(w, h);
  if (x < b.x || x >= b.x + ST_W || y < b.y || y >= b.y + ST_H) { stylistKey('escape'); return; }
  const row = Math.floor((y - b.y - ST_TOP + 3) / ST_ROW);
  if (row < 0 || row >= stylistRows().length) return;
  const rx = x - b.x;
  if (rx >= ST_ROWS_W) return; // the preview
  stylist.sel = row;
  const k = rowKey(row);
  const arrow = k ? stylistArrowAt(x, y, b, row) : null;
  stylistKey(arrow ?? (!k ? 'enter' : rx < ST_ROWS_W / 2 ? 'left' : 'right'));
}
