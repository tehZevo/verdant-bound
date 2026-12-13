import { MOB_POWDER, SCROLL_LINES, SCROLL_RECIPES, SMITH } from './config';
import { pressed } from './input';
import { sfx } from './audio';
import { gearPrice, mobForMisc, qtyArrows, wallet } from './economy';
import { equip, GEAR_LADDER, type GearItem, type GearKind } from './gear';
import { game } from './state';
import { mobLevel } from './world';
import { clamp } from './util';
import {
  addPowder, addScroll, CARRY_MAX, invFull, inventory, powderCount, powderFits, scrollCount, takePowder, takeTrophy,
  trophyCount,
} from './inventory';
import type { MobType, Powder, ScrollLine, ScrollTier } from './types';

/* ============================================================
   THE BLACKSMITH (#1501)
   A town NPC who runs the scrolling system's exchange (specs/scrolling):
   he crushes your trophies into the powder of their mob's theme (more
   powder from Lv.61+ mobs), sells scrolls for powder, each line costing
   the powders its recipe names, and sells the town's gear for gold
   (#1766). His window has three tabs, CRUSH (the trophies you
   carry), SCROLLS (every line at each tier he sells) and GEAR (three
   weapons and three armour pieces); Left/Right flip them, Up/Down pick
   a row, Z opens the how-many dialog the shop uses (a piece of gear is
   bought on the spot), Esc/X closes.
   ============================================================ */

/** The tiers the blacksmith sells, surest first: the dark tiers are not sold. */
export const SMITH_TIERS: ScrollTier[] = ['100', '60', '30'];

/** One row of his window: a trophy stack to crush, a scroll or a piece of gear to buy. */
export type SmithRow =
  | { type: 'crush'; trophy: string; mob: MobType }
  | { type: 'scroll'; line: ScrollLine; tier: ScrollTier }
  | { type: 'gear'; item: GearItem };

export type SmithTab = 'crush' | 'scrolls' | 'gear';
/** His tabs, in the order Left/Right walk them. */
export const SMITH_TABS: SmithTab[] = ['crush', 'scrolls', 'gear'];

export const smith = { open: false, tab: 'crush' as SmithTab, sel: 0, qty: 1, qtyOpen: false };

export function openSmith(): void {
  smith.open = true; smith.tab = 'crush'; smith.sel = 0; smith.qty = 1; smith.qtyOpen = false;
}

/** How much powder one of this mob's trophies crushes into: a flat amount,
 *  higher from Lv.61 up. */
export const crushYield = (mob: MobType): number => (mob.lvl >= SMITH.CRUSH_HIGH_LVL ? SMITH.CRUSH_HIGH : SMITH.CRUSH_LOW);

/** The powder this mob's trophy crushes into. */
export const crushPowder = (mob: MobType): Powder => MOB_POWDER[mob.n];

/** Crush up to `n` of a trophy into its powder, one at a time, stopping when
 *  the trophies run out or the powder's stack is full. Returns how many were crushed. */
export function crush(trophy: string, n: number): number {
  const mob = mobForMisc(trophy);
  if (!mob) return 0;
  const powder = crushPowder(mob), gain = crushYield(mob);
  let crushed = 0;
  while (crushed < n && trophyCount(trophy) > 0 && powderFits(powder, gain)) {
    takeTrophy(trophy);
    addPowder(powder, gain);
    crushed++;
  }
  if (crushed) sfx.coin();
  return crushed;
}

/** What one scroll costs: its tier's price, split evenly across the powders
 *  its line names (a hybrid pays half in each). */
export function scrollCost(line: ScrollLine, tier: ScrollTier): { powder: Powder; n: number }[] {
  const recipe = SCROLL_RECIPES[line];
  const n = (SMITH.SCROLL_PRICE[tier] ?? Infinity) / recipe.length; // (never Infinity: only SMITH_TIERS are sold)
  return recipe.map((powder) => ({ powder, n }));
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

/** Three consecutive ladder steps of a slot about `lvl` (#1766): the step
 *  below the one for that level, that step, and the one above. At either end
 *  of the ladder the three slide inward, so there are always three. */
export function smithGear(kind: GearKind, lvl: number): GearItem[] {
  const steps = GEAR_LADDER[kind];
  const at = Math.max(0, steps.filter((s) => s.lvl <= lvl).length - 1);
  const first = clamp(at - 1, 0, steps.length - 3);
  return steps.slice(first, first + 3).map((s) => ({ kind, name: s.name, lvl: s.lvl }));
}

/** His gear stock: three weapons, then three armour pieces, about the town's
 *  own mob level, so each town's stock is fixed. */
export const smithStock = (): GearItem[] => {
  const lvl = mobLevel(game.floor.place);
  return [...smithGear('weapon', lvl), ...smithGear('armor', lvl)];
};

/** Buy one piece of his gear at the shop's gear price, into the bag. False
 *  (nothing spent) when you're short of gold or the bag is full. */
export function buySmithGear(item: GearItem): boolean {
  const price = gearPrice(item.lvl, item.kind);
  if (wallet.coins < price || !equip({ ...item })) return false;
  wallet.coins -= price;
  sfx.coin();
  return true;
}

/** The rows of the tab showing: the crushable trophies you carry, in bag
 *  order, or every scroll he sells, line by line, surest tier first. */
export function smithRows(tab: SmithTab = smith.tab): SmithRow[] {
  if (tab === 'gear') return smithStock().map((item): SmithRow => ({ type: 'gear', item }));
  if (tab === 'scrolls') return SCROLL_LINES.flatMap((line) => SMITH_TIERS.map((tier): SmithRow => ({ type: 'scroll', line, tier })));
  return inventory.flatMap((i): SmithRow[] => {
    const mob = i.what === 'trophy' ? mobForMisc(i.trophy) : undefined;
    return i.what === 'trophy' && mob ? [{ type: 'crush', trophy: i.trophy, mob }] : [];
  });
}

/** The most a row's how-many dialog can take: the trophies you carry, or the
 *  scrolls your powder covers. At most 99. (A gear row has no dialog: one.) */
export function smithQtyMax(row: SmithRow): number {
  if (row.type === 'gear') return 1;
  const n = row.type === 'crush' ? trophyCount(row.trophy) : scrollsAffordable(row.line, row.tier);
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
    if (row.type === 'crush') crush(row.trophy, smith.qty);
    else if (row.type === 'scroll') buyScrolls(row.line, row.tier, smith.qty);
    return;
  }
  if (pressed('escape') || pressed('pick-up')) { smith.qtyOpen = false; sfx.cancel(); }
}

/** Z on a gear row buys the piece on the spot; one you can't buy plays the
 *  back-out sound. */
function buyGearRow(row: { item: GearItem }): void {
  if (!buySmithGear(row.item)) sfx.cancel();
}

/** Left/Right walk the tabs, Up/Down pick a row, Z opens its how-many
 *  dialog (or buys a piece of gear), Esc/X closes. */
export function smithInput(dt: number): void {
  const rows = smithRows();
  smith.sel = Math.max(0, Math.min(smith.sel, rows.length - 1));
  if (smith.qtyOpen) { smithQtyInput(rows[smith.sel], dt); return; }
  if (pressed('left') || pressed('right')) {
    const n = SMITH_TABS.length, step = pressed('left') ? n - 1 : 1;
    smith.tab = SMITH_TABS[(SMITH_TABS.indexOf(smith.tab) + step) % n];
    smith.sel = 0;
    sfx.nav();
    return;
  }
  const n = rows.length;
  if (n && pressed('up')) { smith.sel = (smith.sel + n - 1) % n; sfx.nav(); }
  if (n && pressed('down')) { smith.sel = (smith.sel + 1) % n; sfx.nav(); }
  if (n && (pressed('double-shot') || pressed('enter') || pressed(' '))) {
    const row = rows[smith.sel];
    if (row.type === 'gear') buyGearRow(row); else openSmithQty(row);
  }
  if (pressed('escape') || pressed('pick-up')) { smith.open = false; sfx.cancel(); }
}
