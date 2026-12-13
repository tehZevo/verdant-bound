import { TILE } from './config';
import { NPC_H, NPC_W } from './npcart';
import type { Climbable, Floor, Npc, Portal } from './types';

/* ============================================================
   OVERLAP (#1244)
   Ropes, ladders, portals and NPCs never overlap, on path floors and
   in towns. Each takes a box: a portal its own width and height above
   the surface it stands on, an NPC its sprite's, a climb a tile's width
   from its top to its foot. Two boxes overlap when they share a column
   of pixels side to side and touch top to bottom: a climb that ends a
   pixel above a portal's floor, or hangs down from the surface a portal
   stands on, leads you straight into it, so it counts.
   ============================================================ */

/** A box in world space: left, right, top and bottom edges. */
export interface Box { x0: number; x1: number; y0: number; y1: number }

/** A portal: its width, centred on x, and its height above the surface it stands on. */
export const portalBox = (p: Pick<Portal, 'x' | 'y' | 'w' | 'h'>): Box =>
  ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h, y1: p.y });

/** An NPC: its sprite, centred on x, standing on y. */
export const npcBox = (n: Pick<Npc, 'x' | 'y'>): Box =>
  ({ x0: n.x - NPC_W / 2, x1: n.x + NPC_W / 2, y0: n.y - NPC_H, y1: n.y });

/** A piece of town decor: its canvas, centred on x, its bottom edge on y. */
export const decorBox = (d: { x: number; y: number; w: number; h: number }): Box =>
  ({ x0: d.x - d.w / 2, x1: d.x + d.w / 2, y0: d.y - d.h, y1: d.y });

/** A rope or ladder: a tile wide, from its top to its foot. */
export const climbBox = (c: Climbable): Box =>
  ({ x0: c.x - TILE / 2, x1: c.x + TILE / 2, y0: c.y1, y1: c.y2 });

/** Side by side they share a column; top to bottom they overlap or touch. */
export const overlaps = (a: Box, b: Box): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;

/** One thing on a floor that must keep clear of the rest, what it is, and
 *  whether it's a rope or ladder. */
export interface Piece { what: string; box: Box; climb?: boolean }

/** A floor's portals, NPCs and climbs, each with its box. */
export function floorPieces(f: Floor): Piece[] {
  return [
    ...f.portals.map((p) => ({ what: `portal ${p.label ?? ''}`, box: portalBox(p) })),
    ...(f.npcs ?? []).map((n) => ({ what: `npc ${n.kind}`, box: npcBox(n) })),
    ...f.ropes.map((c) => ({ what: `rope x${c.x}`, box: climbBox(c), climb: true })),
    ...f.ladders.map((c) => ({ what: `ladder x${c.x}`, box: climbBox(c), climb: true })),
  ];
}

/** Every pair of a floor's pieces that overlap. Two climbs may (a rope can
 *  run on past another's foot); anything else may not. */
export function floorOverlaps(f: Floor): [string, string][] {
  const ps = floorPieces(f), out: [string, string][] = [];
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    if (ps[i].climb && ps[j].climb) continue;
    if (overlaps(ps[i].box, ps[j].box)) out.push([ps[i].what, ps[j].what]);
  }
  return out;
}
