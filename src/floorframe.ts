import { WORLD, TILE } from './config';
import type { Floor, Platform } from './types';
import { roomOf } from './world';

/* The world frame every floor shares: the height it's laid out in, the
   ground slab it stands on, and the trim that fits it to its content. */

/** Floors are laid out in a world this tall, then trimmed to fit (see Floor.h).
 *  A path's floors are laid out at their size's height instead (#1694). */
export const GEN_H = 640;
/** Clear sky kept above the highest portal or block: a full jump from the top
 *  deck (head 1.5 tiles up, plus ~1.6 of jump) stays under the top of the world. */
export const SKY_MARGIN = 4 * TILE;
const MIN_H = 180;           // never shorter than the view
/** Towns are a few tiles taller than the view, so the camera follows you up
 *  to the deck and loft instead of sitting still (a one-screen town left it
 *  no room to move). */
export const TOWN_MIN_H = MIN_H + 4 * TILE;
/** A room (a shop's interior, #1479) is the view's height to the next whole
 *  tile: it holds still around you. */
export const ROOM_H = Math.ceil(MIN_H / TILE) * TILE;


/** Snap a coordinate to the tile grid. */
const snap = (v: number): number => Math.round(v / TILE) * TILE;

/** The full-width ground slab every floor stands on: 4 tiles, not a wall
 *  (it was 8, mostly unseen). `h` is the height of the world it's laid out
 *  in (GEN_H, or a path's size's height — see floor.ts). */
export function groundSlab(h: number = GEN_H): Platform {
  const slab = 4 * TILE;
  return { x: 0, y: snap(h - slab), w: WORLD.w, h: slab, ground: true };
}

/** The least height a floor is trimmed to. */
const minHeight = (f: Floor): number => (roomOf(f.place) ? ROOM_H : f.town ? TOWN_MIN_H : MIN_H);

/** Trim the sky: shift everything up so the highest portal sits a couple of
 *  tiles under the top of the world, and size the floor to fit (never
 *  shorter than the view). Whole tiles, so the 16px grid stays put.
 *  `genH` is the height of the world it was laid out in (GEN_H, or a
 *  path's size's height — see floor.ts). */
export function trim(f: Floor, genH: number = GEN_H): Floor {
  const { platforms, ropes, ladders, spawns, portals } = f;
  const top = Math.min(...portals.map((p) => p.y - p.h), ...platforms.map((p) => p.y)) - SKY_MARGIN;
  const shift = Math.max(0, Math.min(Math.floor(top / TILE) * TILE, genH - minHeight(f)));
  for (const p of platforms) p.y -= shift;
  for (const c of [...ropes, ...ladders]) { c.y1 -= shift; c.y2 -= shift; }
  for (const s of spawns) { s.y -= shift; s.spots?.forEach((q) => { q.y -= shift; }); }
  for (const p of portals) p.y -= shift;
  for (const n of f.npcs ?? []) n.y -= shift;
  for (const d of f.decor ?? []) d.y -= shift;
  for (const fr of f.friends ?? []) fr.y -= shift;
  if (f.dummy) f.dummy.y -= shift;
  f.h = genH - shift;
  return f;
}
