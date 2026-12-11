import { game, gotoPlace } from './state';
import { confirmed, pressed } from './input';
import { wallet } from './economy';
import { sfx } from './audio';
import { isTown, lastTown, townById, type Place } from './world';
import { bump } from './achievements';

/* ============================================================
   WARP
   The portal on a town's summit takes you up the usual way, and also
   warps to any town you have already reached for a fee. Up/Down picks
   a destination, Z (Enter, Space) goes, Esc (X) cancels. The list
   scrolls to keep the picked row in view. State and input only;
   drawn in warpdraw.ts.

   The towns on offer are the ones reached this run, held in game.visited
   (see state.ts) and saved with the rest of the run.
   ============================================================ */

/** What a warp to a town you've reached costs. */
export const WARP_FEE = 500;

/** Rows shown at once (the list scrolls to keep the picked row in view). */
export const WARP_ROWS = 8;

export const warpUi = {
  open: false,
  sel: 0,
  note: '',
};

/** One row of the list: where it goes, what it costs, and what it's called. */
export interface WarpRow { to: Place; price: number; label: string }

/** The pedestal's list: every town you've reached that isn't the one you're
 *  standing in (for the fee), but for an event town (see Town.gate). The way up out of town is a portal of its own. */
export function warpRows(): WarpRow[] {
  const home = lastTown(game.floor.place);
  return game.visited
    .filter((id) => id !== home && !townById(id).gate) // an event town is reached only through its portal (#1580)
    .map((id) => ({ to: { town: id }, price: WARP_FEE, label: townById(id).name }));
}

/** The row at the top of the window, kept under the picked one. */
export const warpScroll = (): number => {
  const n = Math.min(WARP_ROWS, warpRows().length);
  return Math.max(0, Math.min(warpUi.sel - (n >> 1), Math.max(0, warpRows().length - n)));
};

export function openWarp(): void { warpUi.open = true; warpUi.sel = 0; warpUi.note = ''; }
export function closeWarp(): void { warpUi.open = false; warpUi.note = ''; }

/** Pay and travel. A town you can't afford stays on the list. */
function choose(row: WarpRow): void {
  if (row.price > wallet.coins) { warpUi.note = `NEED ${row.price}G`; return; }
  sfx.confirm();
  wallet.coins -= row.price;
  closeWarp();
  if (!isTown(row.to) && !game.floor.town) bump('floors'); // climbed past a combat floor
  sfx.portal();
  gotoPlace(row.to);
}

/** The window's keys: Up/Down pick, Z goes, Esc (or X) cancels. */
export function warpInput(): void {
  const n = warpRows().length;
  if (pressed('up')) { warpUi.sel = (warpUi.sel + n - 1) % n; warpUi.note = ''; sfx.nav(); }
  else if (pressed('down')) { warpUi.sel = (warpUi.sel + 1) % n; warpUi.note = ''; sfx.nav(); }
  else if (pressed('escape') || pressed('pick-up')) { closeWarp(); sfx.cancel(); }
  else if (confirmed()) choose(warpRows()[warpUi.sel]);
}
