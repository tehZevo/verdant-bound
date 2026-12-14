import { sfx } from './audio';
import { bump } from './achievements';
import { openConfirm } from './confirm';
import { HAT_NAMES, lookCount, lookLocks, myLook, setMyLook, startHat, stepLook, STYLE_NAMES, type Look } from './look';
import { buyExtra, extraPrice, hatOwned, keepWornHat, isUnlocked, offeredAt, UNCOVER_PRICE, unlockHat, unlockUncovered } from './townlooks';
import { wallet } from './economy';
import { HATS } from './hatart';
import { navDown, navTab, navUp, type Layer, type Nav } from './nav';
import { TINY_H, tinyWidth } from './tinyfont';

/* ============================================================
   STYLIST
   The window for changing your look. Before your character exists
   (no save yet), the main menu's LOOK row opens it to create them:
   body (female or male) plus the rest, changing live. After that the
   look is locked there, and only a town's stylist can change it.
   In town the window is a tabbed menu (#1796): a category column on
   the left (HAIR, HAIR COLOUR, SKIN, EYES, OUTFIT, HAT, DONE), the
   picked category's options as a list in the middle, and your archer
   on the right, updating live. An option you own is worn at once,
   free; one you don't (the town's extras, a new hat, her first
   UNCOVERED) asks its price first, and buying it wears it. Esc or X
   (or DONE) walks away. The body is fixed once created.
   A town's stylist also offers its own extras (a hair style or colour,
   and two eye colours): keeping one you haven't bought costs its price
   and makes it yours for good (townlooks.ts).
   Up/Down move the cursor (and climb to the category column),
   Left/Right switch category, Z wears or buys. State and input only;
   see stylistdraw.ts.
   ============================================================ */

/** The town column's categories, each on one look field; DONE follows them. */
const ST_CATS = [
  { k: 'style', label: 'HAIR' },
  { k: 'hair', label: 'HAIR COLOUR' },
  { k: 'skin', label: 'SKIN' },
  { k: 'eyes', label: 'EYES' },
  { k: 'outfit', label: 'OUTFIT' },
  { k: 'hat', label: 'HAT' },
] as const;

/** The rows in town (the body is fixed): the categories down the column,
 *  then DONE. Creating a character adds BODY on top. */
export const STYLIST_ROWS = [...ST_CATS.map((c) => c.label), 'DONE'] as const;
export const CREATE_ROWS = ['BODY', 'HAIR', 'HAIR COLOUR', 'SKIN', 'EYES', 'OUTFIT', 'DONE'] as const;
const CREATE_KEYS = ['body', 'style', 'hair', 'skin', 'eyes', 'outfit'] as const;

/** `town`: whose stylist this is (null: creating a character from the menu);
 *  `cat`: the town column's picked entry (ST_CATS.length: DONE); `sel`: the
 *  option list's picked row; `layer`: which layer the cursor is on (0 the
 *  option list, 1 the category column); `note`: a line under the title
 *  (e.g. not enough gold). */
export const stylist = { open: false, town: null as string | null, cat: 0, sel: 0, layer: 0, note: '' };

export function openStylist(town: string | null = null): void {
  Object.assign(stylist, { open: true, town, cat: 0, sel: 0, layer: 0, note: '' });
  if (town) keepWornHat(myLook().body, myLook().hat); // a hat kept from the old fee flow is paid for
}

/** The rows on show (the town column's entries, or the creation rows). */
export const stylistRows = (): readonly string[] => (stylist.town ? STYLIST_ROWS : CREATE_ROWS);

/** The look field row `i` changes: the town column's category or the
 *  creation list's row (undefined: DONE). */
export const rowKey = (i: number): keyof Look | undefined =>
  (stylist.town ? ST_CATS[i]?.k : CREATE_KEYS[i]) as keyof Look | undefined;

/** The options on offer for a category here: everything unlocked (plus the
 *  town's own extras), past any an achievement locks (#1796). */
export function townOptions(k: keyof Look): number[] {
  const body = myLook().body;
  const out: number[] = [];
  for (let i = 0; i < lookCount(k, body); i++) {
    if (offeredAt(stylist.town)(k, i, body) && !lookLocks[k]?.(i)) out.push(i);
  }
  return out;
}

/** Where an option list starts for its category: on the option the look
 *  wears (the first, when the look wears one not on offer). */
const wornRow = (k: keyof Look): number => {
  const at = townOptions(k).indexOf(myLook()[k]);
  return at < 0 ? 0 : at;
};

/** The window's layers, bottom (the option list) first and the category
 *  column above it (see nav.ts): Up climbs to the column, Down at its end
 *  comes back, Left/Right wrap the categories from either layer. DONE is
 *  the column's last entry; while it is picked, the list shows the last
 *  real category. */
function townNav(): Nav {
  const cats: Layer = {
    count: () => STYLIST_ROWS.length,
    get: () => stylist.cat,
    set: (i) => {
      stylist.cat = i;
      stylist.note = '';
      if (i < ST_CATS.length) stylist.sel = wornRow(ST_CATS[i].k);
    },
    tabs: true,
    vertical: true,
  };
  const opts: Layer = {
    count: () => townOptions(ST_CATS[Math.min(stylist.cat, ST_CATS.length - 1)].k).length,
    get: () => stylist.sel,
    set: (i) => { stylist.sel = i; },
  };
  return { layers: [opts, cats], layer: stylist.layer };
}

/** The option list's top row: scrolling once the cursor passes the middle,
 *  as the blacksmith's list does. */
export const listTop = (count: number): number =>
  Math.max(0, Math.min(stylist.sel - (ST_SHOWN >> 1), Math.max(0, count - ST_SHOWN)));

/** The category the column shows for a picked entry (DONE keeps the last
 *  real category's list on screen). */
export const stCatKey = (cat: number): keyof Look => ST_CATS[Math.min(cat, ST_CATS.length - 1)].k;

/** Is this option already yours (#1796): a hat once bought (or the one a
 *  body starts in), a style or colour once unlocked. */
export const optionOwned = (k: keyof Look, i: number, body: number): boolean =>
  k === 'hat' ? hatOwned(i, body) : isUnlocked(k, i, body);

/** What an unowned option costs (#1796): a hat its own price, her first
 *  uncovered the 1M, a town extra its price. */
export const optionPrice = (town: string | null, k: keyof Look, i: number, body: number): number =>
  k === 'hat' ? (i === 0 ? UNCOVER_PRICE : HATS[i - 1].price) : extraPrice(town, k, i, body);

/** Z on a town option: an owned one is worn at once, free; an unowned one
 *  asks its price first, and buying it wears it (#1796). */
function wearOrBuy(row: number): void {
  const cat = ST_CATS[stylist.cat];
  const i = townOptions(cat.k)[row];
  if (i === undefined) return;
  const body = myLook().body;
  if (optionOwned(cat.k, i, body)) {
    setMyLook({ ...myLook(), [cat.k]: i });
    stylist.note = '';
    sfx.confirm();
    return;
  }
  const price = optionPrice(stylist.town, cat.k, i, body);
  const question = cat.k === 'hat' ? (i === 0 ? `GO UNCOVERED FOR ${price}G?` : `BUY ${HAT_NAMES[i]} FOR ${price}G?`)
    : cat.k === 'style' ? `BUY ${STYLE_NAMES[body][i]} FOR ${price}G?`
    : `BUY ${cat.label} ${i + 1} FOR ${price}G?`;
  openConfirm(question, () => {
    if (wallet.coins < price) { stylist.note = `NEED ${price} GOLD`; return; }
    wallet.coins -= price;
    if (cat.k === 'hat') {
      if (i === 0) { unlockUncovered(); bump('uncovered'); } // pays for WAS IT WORTH IT? (#1591)
      else unlockHat(i);
    } else buyExtra(stylist.town, cat.k, i, body);
    setMyLook({ ...myLook(), [cat.k]: i });
    stylist.note = '';
    sfx.coin();
  });
}

/** One key on the town window: arrows drive the layer stack (see nav.ts);
 *  Z wears or buys the picked option, or acts on the column (DONE closes,
 *  a category descends into its options). */
function townKey(k: string): void {
  const n = townNav();
  if (k === 'up' || k === 'down' || k === 'left' || k === 'right') {
    const moved = k === 'up' ? navUp(n) : k === 'down' ? navDown(n) : navTab(n, k === 'left' ? -1 : 1);
    stylist.layer = n.layer;
    if (moved) sfx.nav();
    return;
  }
  if (n.layer === 1) {
    if (stylist.cat >= ST_CATS.length) { stylist.open = false; sfx.confirm(); return; } // DONE
    n.layer = 0; stylist.layer = 0; // descend into the category's options
    stylist.sel = wornRow(ST_CATS[stylist.cat].k);
    sfx.nav();
    return;
  }
  wearOrBuy(stylist.sel);
}

/** One key while creating a character from the main menu: Up/Down picks a
 *  row, Left/Right (or Z) changes it, DONE keeps the look and closes. */
function createKey(k: string): void {
  const n = CREATE_ROWS.length, key = rowKey(stylist.sel);
  if (k === 'up') { stylist.sel = (stylist.sel + n - 1) % n; sfx.nav(); }
  else if (k === 'down') { stylist.sel = (stylist.sel + 1) % n; sfx.nav(); }
  else if ((k === 'left' || k === 'right' || k === 'enter') && key) {
    let l = stepLook(myLook(), key, k === 'left' ? -1 : 1, offeredAt(null));
    if (key === 'body') l = { ...l, hat: startHat(l.body) }; // a new archer of hers starts in the scarf
    setMyLook(l);
    stylist.note = '';
    sfx.nav();
  } else if (k === 'enter') { stylist.open = false; sfx.confirm(); }
}

/** A navigation key: up, down, left, right, enter, escape. */
export function stylistKey(k: string): void {
  if (k === 'escape') { stylist.open = false; sfx.cancel(); return; }
  if (stylist.town) townKey(k); else createKey(k);
}

/* layout (screen space), shared with the drawing and the tap hit-test */
export const ST_W = 230, ST_H = 136, ST_ROW = 14, ST_TOP = 24, ST_ROWS_W = 166;
/** The town window's three columns - the category list, the option list and
 *  the preview - and how many option rows show at once. */
export const ST_CAT_W = 68, ST_OPT_W = 110, ST_PREV_W = 62, ST_SHOWN = 7;
export const ST_TOWN_W = ST_CAT_W + ST_OPT_W + ST_PREV_W, ST_TOWN_H = ST_TOP + ST_SHOWN * ST_ROW + 8;

/** Where the window sits, centred: the town's tabbed menu is wider than the
 *  creation rows (#1796). */
export function stylistBox(w: number, h: number): { x: number; y: number; w: number; h: number } {
  const bw = stylist.town ? ST_TOWN_W : ST_W, bh = stylist.town ? ST_TOWN_H : ST_H;
  return { x: Math.round((w - bw) / 2), y: Math.round((h - bh) / 2), w: bw, h: bh };
}

/** Where the '<' / '>' buttons around a look value sit, as offsets from R
 *  (9 px inside the rows column's right edge): '<' is drawn left-aligned at
 *  R − 76, '>' right-aligned at R, far enough apart for the widest value
 *  (TWIN DRILLS) between them (#1608). drawStylist and the tap hit-test share these. */
export const ST_ARROW_L = 76, ST_ARROW_R = 0;

/** Where a look value is centred: halfway between the arrows (offset from R). */
export const ST_VALUE_X = -ST_ARROW_L / 2;

/** Which of a row's drawn '<' / '>' buttons a tap lands on (null when it
 *  lands elsewhere on the row): the glyph plus 1 px of slack each side. */
export function stylistArrowAt(x: number, y: number, b: { x: number; y: number }, row: number): 'left' | 'right' | null {
  const R = b.x + ST_ROWS_W - 9, y0 = b.y + ST_TOP + row * ST_ROW + 1;
  if (y < y0 - 1 || y > y0 + TINY_H) return null;
  if (x >= R - ST_ARROW_L - 1 && x <= R - ST_ARROW_L + tinyWidth('<')) return 'left';
  if (x >= R - ST_ARROW_R - tinyWidth('>') - 1 && x <= R - ST_ARROW_R) return 'right';
  return null;
}

/** A tap inside the town window: the category column picks a category
 *  (DONE closes); an option row wears or buys it; the preview takes no taps. */
function townTap(rx: number, ry: number): void {
  if (rx < ST_CAT_W) {
    const i = Math.floor((ry - ST_TOP) / ST_ROW);
    if (i < 0 || i >= STYLIST_ROWS.length) return;
    if (i >= ST_CATS.length) { stylist.open = false; sfx.confirm(); return; }
    stylist.layer = 0;
    if (i !== stylist.cat) { stylist.cat = i; stylist.note = ''; }
    stylist.sel = wornRow(ST_CATS[i].k);
    sfx.nav();
    return;
  }
  if (rx >= ST_CAT_W + ST_OPT_W) return; // the preview
  const opts = townOptions(ST_CATS[Math.min(stylist.cat, ST_CATS.length - 1)].k);
  const row = listTop(opts.length) + Math.floor((ry - ST_TOP) / ST_ROW);
  if (row < 0 || row >= opts.length) return;
  stylist.layer = 0;
  wearOrBuy(row);
}

/** A tap (view coords): in town, the category column picks a category and
 *  the option list wears or buys its row; creating, a look row's drawn
 *  '<' / '>' buttons step the value as the keys do, else the row's left
 *  half steps back and its right half forward; DONE keeps the look;
 *  anywhere outside the window walks away. */
export function stylistTap(x: number, y: number, w: number, h: number): void {
  const b = stylistBox(w, h);
  if (x < b.x || x >= b.x + b.w || y < b.y || y >= b.y + b.h) { stylistKey('escape'); return; }
  if (stylist.town) { townTap(x - b.x, y - b.y); return; }
  const row = Math.floor((y - b.y - ST_TOP + 3) / ST_ROW);
  if (row < 0 || row >= stylistRows().length) return;
  const rx = x - b.x;
  if (rx >= ST_ROWS_W) return; // the preview
  stylist.sel = row;
  const k = rowKey(row);
  const arrow = k ? stylistArrowAt(x, y, b, row) : null;
  stylistKey(arrow ?? (!k ? 'enter' : rx < ST_ROWS_W / 2 ? 'left' : 'right'));
}
