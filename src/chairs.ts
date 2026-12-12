import { P } from './config';
import { game, player } from './state';
import { pressed } from './input';
import { wallet } from './economy';
import { heldDir } from './move';
import { sfx } from './audio';
import { CHAIR_LIST, type ChairKind } from './chairart';
import type { Decor, Floor } from './types';

/* ============================================================
   CHAIRS
   The chair merchant (in about a third of the towns) sells six
   chairs, cosmetic apart from the price. Buying one keeps it for the
   run and you carry one at a time, so any chair you own can be picked
   up again for nothing. F sits you down on it anywhere, and
   while seated you restore a share of your max HP and MP in
   1-second ticks. You can't sit while in combat (see player.combatT), and
   F again, moving, jumping, attacking or taking damage stands you
   up. Other players see the chair and the pose (see net.ts). Saved
   with your coins. Some towns have benches: anyone can sit on one,
   chair or not, by pressing F next to it (same regen as a chair).
   ============================================================ */

export { CHAIR_LIST, type ChairKind };

export interface ChairDef { name: string; price: number; desc: string }

export const CHAIR_KINDS: Record<ChairKind, ChairDef> = {
  stool: { name: 'STOOL', price: 300, desc: 'A SIMPLE THREE-LEGGED STOOL' },
  wooden: { name: 'WOODEN CHAIR', price: 1500, desc: 'A STURDY LADDER-BACK CHAIR' },
  armchair: { name: 'ARMCHAIR', price: 5000, desc: 'DEEP RED VELVET, GOLD PIPING' },
  throne: { name: 'THRONE', price: 15000, desc: 'FIT FOR ROYALTY' },
  rocket: { name: 'ROCKET LAWNCHAIR', price: 25000, desc: 'LIT. PLEASE REMAIN SEATED' },
  porcelain: { name: 'PORCELAIN THRONE', price: 50000, desc: 'WHITE PORCELAIN, WITH A LID' },
};

/** The chairs you own, the one you carry (null: none yet), and whether you're
 *  sitting on it. Owning one is permanent; carrying it is a choice. */
export const chair = { owned: [] as ChairKind[], kind: null as ChairKind | null, sitting: false };

let seatedHp = 0;
let seatedOn: Floor | null = null;
let seatedT = 0; // time towards the next seated regen tick (see updateChair)

/** A bench's seat height (px above the ground; see paintBench), and how
 *  far either side of its middle you can sit down on it from. */
export const BENCH_SEAT = 8, BENCH_REACH = 10;

/** The town bench standing at (x, feet), if any. */
export function benchAt(x: number, feet: number): Decor | undefined {
  return (game.floor.decor ?? []).find((d) => d.kind === 'bench' && Math.abs(d.x - x) <= BENCH_REACH && Math.abs(d.y - feet) < 1);
}

/** The bench you're standing at, if any. */
export const benchHere = (): Decor | undefined => benchAt(player.x, player.y + player.h);

/** Whether you could sit down right now: a chair (or a bench here) to sit on,
 *  standing still on the ground, not mid-skill, and out of combat. */
export function canSit(): boolean {
  return (!!chair.kind || !!benchHere()) && player.hp > 0 && player.onGround && !player.climb && !player.cast
    && player.casting.useT <= 0 && player.combatT <= 0 && heldDir() === 0;
}

/** Sit down (if you can): on the bench you're at, else on your chair. A bench
 *  sits you in its middle. */
export function sit(): boolean {
  if (!canSit()) return false;
  const bench = benchHere();
  if (bench) player.x = bench.x;
  chair.sitting = true;
  player.vx = 0;
  seatedHp = player.hp;
  seatedT = 0;
  seatedOn = game.floor;
  return true;
}

export function stand(): void { chair.sitting = false; }

/** Whatever stands you up: moving, jumping or leaving the ground, a skill,
 *  combat (dealing or taking damage), losing HP, or a new floor. */
function standsYouUp(): boolean {
  return heldDir() !== 0 || !player.onGround || !!player.climb || !!player.cast
    || player.casting.useT > 0 || player.combatT > 0 || player.hp < seatedHp || game.floor !== seatedOn;
}

/** F sits or stands; seated, you restore HP and MP. Call each step, after the enemies move. */
export function updateChair(dt: number): void {
  if (!chair.sitting) {
    if (pressed('f')) sit();
    return;
  }
  if (pressed('f') || standsYouUp()) { stand(); return; }
  // Seated regen ticks like the normal regen does (see tickPlayer in
  // update.ts): 5% of max HP and MP each second, not a continuous trickle.
  seatedT += dt;
  if (seatedT >= P.SIT_EVERY) {
    seatedT -= P.SIT_EVERY;
    player.hp = Math.min(player.hpMax, player.hp + player.hpMax * P.SIT_REGEN);
    player.mp = Math.min(player.mpMax, player.mp + player.mpMax * P.SIT_REGEN);
  }
  seatedHp = player.hp;
}

/** Carry `kind`: one you already own is free, and a new one costs its price
 *  and joins the collection. False if it's the one you carry already or you
 *  can't afford it. */
export function buyChair(kind: ChairKind): boolean {
  if (chair.kind === kind) return false;
  const owned = chair.owned.includes(kind);
  if (!owned && wallet.coins < CHAIR_KINDS[kind].price) return false;
  if (!owned) {
    wallet.coins -= CHAIR_KINDS[kind].price;
    chair.owned.push(kind);
  }
  chair.kind = kind;
  sfx.coin();
  return true;
}

/** Forget every chair you own (a fresh start). */
export function clearChair(): void { chair.owned.length = 0; chair.kind = null; chair.sitting = false; }

/** Restore the saved collection (`active`: the one being carried), dropping
 *  anything that isn't a chair. */
export function loadChair(kinds: unknown, active?: unknown): void {
  clearChair();
  for (const k of Array.isArray(kinds) ? kinds : []) {
    if (CHAIR_LIST.includes(k as ChairKind) && !chair.owned.includes(k as ChairKind)) chair.owned.push(k as ChairKind);
  }
  chair.kind = chair.owned.includes(active as ChairKind) ? active as ChairKind : chair.owned[0] ?? null;
}

/* ---------------- the chair merchant's window ---------------- */

export const chairShop = { open: false, sel: 0 };

export function openChairShop(): void { chairShop.open = true; chairShop.sel = 0; }

/** Up/Down pick a chair, Z/Enter buys it, Esc/X closes. */
export function chairShopInput(): void {
  const n = CHAIR_LIST.length;
  if (pressed('up')) { chairShop.sel = (chairShop.sel + n - 1) % n; sfx.nav(); }
  if (pressed('down')) { chairShop.sel = (chairShop.sel + 1) % n; sfx.nav(); }
  if (pressed('double-shot') || pressed('enter') || pressed(' ')) { sfx.confirm(); buyChair(CHAIR_LIST[chairShop.sel]); }
  if (pressed('escape') || pressed('pick-up')) { chairShop.open = false; sfx.cancel(); }
}
