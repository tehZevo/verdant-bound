/* ============================================================
   WINDOW NAVIGATION
   Every window drives on the same four keys (see specs/input):
   Up/Down move the cursor, Left/Right change the row's value or switch
   tabs, Z confirms (Enter and Space do the same), Esc closes.

   A window's controls stack bottom-up: its list, then its own tab row
   (if it has one). The cursor lives in one layer at a time; Up climbs a
   layer, Down descends, and Left/Right move along whichever layer the
   cursor is on (or the nearest tab row above it). At a stack's end, a
   list wraps round.
   ============================================================ */

/** One layer of a window's stack: a list of rows, or a row of tabs.
 *  The accessors read and write wherever that layer's selection lives,
 *  so a layer is just a view onto the window's own state. */
export interface Layer {
  count: () => number;
  get: () => number;
  set: (i: number) => void;
  /** True when the layer is a row of tabs (its own Left/Right, or Up/Down
   *  when it runs down the page, pick one). */
  tabs?: boolean;
  /** A tab row that runs down the page, so Up/Down pick from it. */
  vertical?: boolean;
  /** The layer's Left/Right action, when picking the next item isn't it
   *  (the settings' value stepper, a tab row that hands over at its end). */
  tab?: (d: -1 | 1) => void;
  /** The row Down lands on when it descends into this list with nothing
   *  picked (default: the first). */
  home?: () => number;
  /** How far Up/Down move through the list: a grid's column count, so they
   *  step a row instead of one cell. Defaults to one. */
  vstep?: number;
}

/** A window's stack, bottom (its list) first, and the layer the cursor is in. */
export interface Nav {
  layers: Layer[];
  layer: number;
}

const cur = (n: Nav): Layer => n.layers[n.layer];

/** A layer's own Up/Down: a list, or a tab row running down the page. */
const rows = (l: Layer): boolean => !l.tabs || !!l.vertical;

/** Up: move up the list, or climb to the layer above once at its top. A grid
 *  steps a whole row at a time (its layer's vstep). Climbing out of a plain
 *  list clears its row, so only one layer shows a selection (and coming back
 *  down starts at the top). With no layer above, a list wraps round to its
 *  bottom row. Returns whether the cursor actually moved, so a caller can
 *  sound the move. */
export function navUp(n: Nav): boolean {
  const l = cur(n);
  if (rows(l) && l.get() - (l.vstep ?? 1) >= 0) { l.set(l.get() - (l.vstep ?? 1)); return true; }
  if (n.layer + 1 < n.layers.length) {
    if (!l.tabs) l.set(-1);
    n.layer++;
    return true;
  }
  if (rows(l) && l.count()) { l.set(l.count() - 1); return true; }
  return false;
}

/** Down: move down the list, or descend once at its bottom. A grid steps a
 *  whole row at a time (its layer's vstep), clamped to the last row. With
 *  nothing picked, Down lands on the layer's home row (the first, unless the
 *  list remembers another). With no layer below, a list wraps round to its
 *  top. Returns whether the cursor actually moved. */
export function navDown(n: Nav): boolean {
  const l = cur(n);
  const n0 = l.count();
  if (l.get() < 0) { if (!n0) return false; l.set(l.home?.() ?? 0); return true; }
  if (rows(l) && l.get() < n0 - 1) { l.set(Math.min(n0 - 1, l.get() + (l.vstep ?? 1))); return true; }
  if (n.layer > 0) {
    n.layer--;
    const below = cur(n);
    if (rows(below) && below.get() < 0) below.set(below.home?.() ?? 0);
    return true;
  }
  if (rows(l) && n0) { l.set(0); return true; }
  return false;
}

/** Left/Right: move along the cursor's layer, or the nearest tab row above it
 *  when the cursor sits in a plain list. Returns whether the cursor moved. */
export function navTab(n: Nav, d: -1 | 1): boolean {
  let i = n.layer;
  while (i < n.layers.length - 1 && !n.layers[i].tabs && !n.layers[i].tab) i++;
  // the climb is the move: record it, so a caller writing the layer back
  // stores the layer that changed, not the one the cursor started in
  n.layer = i;
  const l = n.layers[i];
  if (l.tab) { l.tab(d); return true; }
  const n0 = l.count();
  if (n0) { l.set((l.get() + d + n0) % n0); return true; }
  return false;
}
