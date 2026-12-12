import { MOB_POWDER, SCROLL_LINES, SCROLL_RECIPES, SMITH } from './config';
import { pressed } from './input';
import { sfx } from './audio';
import { mobForMisc, qtyArrows } from './economy';
import {
  addPowder, addScroll, CARRY_MAX, invFull, inventory, powderCount, powderFits, scrollCount, takePowder, takeTrophy,
  trophyCount,
} from './inventory';
import type { MobType, Powder, ScrollLine, ScrollTier } from './types';

/* ============================================================
   THE BLACKSMITH (#1501)
   A town NPC who runs the scrolling system's exchange (specs/scrolling):
   he melts your trophies into the powder of their mob's theme (more
   powder from higher-level mobs), and sells scrolls for powder, each
   line costing the powders its recipe names. His window has two tabs,
   MELT (the trophies you carry) and SCROLLS (every line at each tier
   he sells); Left/Right flip them, Up/Down pick a row, Z opens the
   how-many dialog the shop uses, Esc/X closes.
   ============================================================ */

/** The tiers the blacksmith sells, surest first: the dark tiers are not sold. */
export const SMITH_TIERS: ScrollTier[] = ['100', '60', '10'];

/** One row of his window: a trophy stack to melt, or a scroll to buy. */
export type SmithRow =
  | { type: 'melt'; trophy: string; mob: MobType }
  | { type: 'scroll'; line: ScrollLine; tier: ScrollTier };

export type SmithTab = 'melt' | 'scrolls';

export const smith = { open: false, tab: 'melt' as SmithTab, sel: 0, qty: 1, qtyOpen: false };

export function openSmith(): void {
  smith.open = true; smith.tab = 'melt'; smith.sel = 0; smith.qty = 1; smith.qtyOpen = false;
}

/** How much powder one of this mob's trophies melts into. */
export const meltYield = (mob: MobType): number => 1 + Math.floor(mob.lvl / SMITH.MELT_STEP);

/** The powder this mob's trophy melts into. */
export const meltPowder = (mob: MobType): Powder => MOB_POWDER[mob.n];

/** Melt up to `n` of a trophy into its powder, one at a time, stopping when
 *  the trophies run out or the powder's stack is full. Returns how many melted. */
export function melt(trophy: string, n: number): number {
  const mob = mobForMisc(trophy);
  if (!mob) return 0;
  const powder = meltPowder(mob), gain = meltYield(mob);
  let melted = 0;
  while (melted < n && trophyCount(trophy) > 0 && powderFits(powder, gain)) {
    takeTrophy(trophy);
    addPowder(powder, gain);
    melted++;
  }
  if (melted) sfx.coin();
  return melted;
}

/** What one scroll costs: its tier's price in each powder its line names. */
export function scrollCost(line: ScrollLine, tier: ScrollTier): { powder: Powder; n: number }[] {
  const n = SMITH.SCROLL_PRICE[tier] ?? Infinity; // (never: only SMITH_TIERS are sold)
  return SCROLL_RECIPES[line].map((powder) => ({ powder, n }));
}

/** How many of a scroll your powders cover. */
export const scrollsAffordable = (line: ScrollLine, tier: ScrollTier): number =>
  Math.min(...scrollCost(line, tier).map(({ powder, n }) => Math.floor(powderCount(powder) / n)));

/** Whether one more of a scroll fits in the bag. */
const scrollFits = (line: ScrollLine, tier: ScrollTier): boolean =>
  scrollCount(line, tier) < CARRY_MAX && (scrollCount(line, tier) > 0 || !invFull());

/** Buy up to `n` of a scroll, powder only leaving for what arrives. Returns
 *  how many were bought. */
export function buyScrolls(line: ScrollLine, tier: ScrollTier, n: number): number {
  let bought = 0;
  while (bought < n && scrollsAffordable(line, tier) > 0 && scrollFits(line, tier)) {
    for (const { powder, n: cost } of scrollCost(line, tier)) takePowder(powder, cost);
    addScroll(line, tier);
    bought++;
  }
  if (bought) sfx.coin();
  return bought;
}

/** The rows of the tab showing: the meltable trophies you carry, in bag
 *  order, or every scroll he sells, line by line, surest tier first. */
export function smithRows(tab: SmithTab = smith.tab): SmithRow[] {
  if (tab === 'scrolls') return SCROLL_LINES.flatMap((line) => SMITH_TIERS.map((tier): SmithRow => ({ type: 'scroll', line, tier })));
  return inventory.flatMap((i): SmithRow[] => {
    const mob = i.what === 'trophy' ? mobForMisc(i.trophy) : undefined;
    return i.what === 'trophy' && mob ? [{ type: 'melt', trophy: i.trophy, mob }] : [];
  });
}

/** The most a row's how-many dialog can take: the trophies you carry, or the
 *  scrolls your powder covers. At most 99. */
export function smithQtyMax(row: SmithRow): number {
  const n = row.type === 'melt' ? trophyCount(row.trophy) : scrollsAffordable(row.line, row.tier);
  return Math.min(99, n);
}

/** Z on a row opens its how-many dialog; one you cannot trade a single one
 *  of plays the back-out sound instead. */
function openSmithQty(row: SmithRow): void {
  if (smithQtyMax(row) < 1) { sfx.cancel(); return; }
  smith.qty = 1;
  smith.qtyOpen = true;
  sfx.nav();
}

/** The how-many dialog's keys: the shop's (see qtyArrows), Z trades the
 *  count, Esc/X backs out to the row. */
function smithQtyInput(row: SmithRow | undefined, dt: number): void {
  smith.qty = qtyArrows(smith.qty, row ? Math.max(1, smithQtyMax(row)) : 1, dt);
  if (pressed('double-shot') || pressed('enter') || pressed(' ')) {
    smith.qtyOpen = false;
    if (!row) return;
    sfx.confirm();
    if (row.type === 'melt') melt(row.trophy, smith.qty);
    else buyScrolls(row.line, row.tier, smith.qty);
    return;
  }
  if (pressed('escape') || pressed('pick-up')) { smith.qtyOpen = false; sfx.cancel(); }
}

/** Left/Right flip the tabs, Up/Down pick a row, Z opens its how-many
 *  dialog, Esc/X closes. */
export function smithInput(dt: number): void {
  const rows = smithRows();
  smith.sel = Math.max(0, Math.min(smith.sel, rows.length - 1));
  if (smith.qtyOpen) { smithQtyInput(rows[smith.sel], dt); return; }
  if (pressed('left') || pressed('right')) {
    smith.tab = smith.tab === 'melt' ? 'scrolls' : 'melt';
    smith.sel = 0;
    sfx.nav();
    return;
  }
  const n = rows.length;
  if (n && pressed('up')) { smith.sel = (smith.sel + n - 1) % n; sfx.nav(); }
  if (n && pressed('down')) { smith.sel = (smith.sel + 1) % n; sfx.nav(); }
  if (n && (pressed('double-shot') || pressed('enter') || pressed(' '))) openSmithQty(rows[smith.sel]);
  if (pressed('escape') || pressed('pick-up')) { smith.open = false; sfx.cancel(); }
}
