import type { Sprite } from './sprites';

/* Shared pieces for tilesets (tileset.ts and tilesets/*.ts). */

/** Top decoration sprite size: 2px of overhang each side, 10px above the tile, 4px into it. */
export const TOP_W = 20, TOP_H = 14, TOP_Y = 10;
/** Bottom decoration sprite size: hangs from just under the tile. */
export const BOT_H = 12;

export type Paint = (x: number, y: number, col: string, w?: number, h?: number) => void;

export interface Edge {
  outer: string;
  inner: string;
  /** outline where the surface layer meets an exposed side */
  surfOuter?: string;
  surfInner?: string;
  /** round: corners cut on a diagonal of `r` px; chip: like round, with chunks
   *  knocked out of the sides; bevel: square, lit on the left side */
  style: 'round' | 'chip' | 'bevel';
  r: number;
  light?: string;
}

export interface Tileset {
  name: string;
  /** background gradient, top / middle / bottom */
  sky: [string, string, string];
  fill(x: number, y: number, v: number): string;
  surface(x: number, d: number, v: number): string | null;
  edge: Edge;
  top?(p: Paint, v: number, w: boolean, e: boolean): void;
  /** Top decoration variants that are all plants, swaying in the breeze
   *  (drawn live, see SWAY); the others (stones, posts, stumps) hold still. */
  sway?: number[];
  /** Top decoration variants that glow, pulsing brighter (crystals, glowing caps). */
  glow?: number[];
  bottom?(p: Paint, v: number): void;
  rope(p: Paint): void;
  /** The rope's end, painted in a 16px cell whose bottom row is the rope's
   *  foot; the strand comes down to row 8, so the end covers about rows 6-15.
   *  The top end is the same piece flipped. See the rope-end helpers below. */
  ropeEnd(p: Paint): void;
  /** The rope's top end, painted the right way up with the strand leaving
   *  from row 8; without it, the top is ropeEnd flipped upside down. */
  ropeTop?(p: Paint): void;
  ladder(p: Paint): void;
  /** Which fill variant (0 to BLOCK_VARIANTS - 1) the block at grid cell (tx,
   *  ty) uses, for a fill laid out across tiles (bricks two tiles wide);
   *  without it, each block's variant is random. */
  blockAt?(tx: number, ty: number): number;
}

/** Small integer hash → 0..1, for patterns and per-tile variants. */
export function hash(a: number, b: number, c = 0): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Fill variants per block piece (more than the decorations, so long floors don't repeat). */
export const BLOCK_VARIANTS = 8;
/** Which of `n` variants a tile at grid cell (tx, ty) uses; `salt` separates fill from decorations. */
export const variantAt = (tx: number, ty: number, salt = 0, n = 4): number => Math.floor(hash(tx, ty, salt + 11) * n);

/** Paint a sprite through a tileset painter. */
export const painter = (s: Sprite, put: (s: Sprite, x: number, y: number, c: string, w?: number, h?: number) => void): Paint =>
  (x, y, c, w, h) => put(s, x, y, c, w, h);

/* ---- Rope ends (Tileset.ropeEnd). The strand stops at row 8, the foot is row 15. ---- */

/** A fat overhand knot with a frayed tail: hemp, cord and other fibre ropes. */
export function ropeKnot(p: Paint, body: string, lit: string, dark: string): void {
  p(6, 6, body, 4, 1); p(5, 7, body, 6, 4); p(6, 11, body, 4, 1);
  p(6, 6, lit, 3, 1); p(5, 7, lit, 1, 3);
  p(6, 9, dark, 3, 1); p(8, 8, dark); p(10, 8, dark, 1, 3); p(6, 11, dark, 4, 1);
  // the tail, splaying into loose fibres
  p(7, 12, body, 2, 2); p(7, 12, lit); p(6, 14, body); p(8, 14, dark); p(9, 15, body);
}

/** A tuft of leaves fanning out where a vine or kelp strand gives out. */
export function ropeTuft(p: Paint, stem: string, leaf: string, lit: string, dark: string): void {
  p(7, 6, stem, 2, 5);
  p(3, 9, leaf, 4, 2); p(4, 9, lit, 2, 1); p(3, 11, dark, 3, 1);
  p(9, 8, leaf, 4, 2); p(10, 8, lit, 2, 1); p(10, 10, dark, 3, 1);
  p(6, 11, leaf, 4, 3); p(7, 11, lit, 2, 1); p(7, 14, dark, 2, 1);
}

/** A wider end link closing off a chain, open in the middle. */
export function ropeEndLink(p: Paint, metal: string, lit: string, dark: string): void {
  p(6, 8, metal, 4, 1); p(5, 9, metal, 1, 5); p(10, 9, metal, 1, 5); p(6, 14, metal, 4, 1);
  p(6, 8, lit, 2, 1); p(5, 9, lit, 1, 3); p(10, 12, dark, 1, 2); p(6, 14, dark, 4, 1);
}

/** A crimped clamp holding a cable's end, the cut wires showing below it. */
export function ropeClamp(p: Paint, metal: string, lit: string, dark: string, wire: string): void {
  p(5, 7, metal, 6, 4); p(5, 7, lit, 6, 1); p(5, 10, dark, 6, 1);
  p(6, 8, dark); p(9, 8, dark); // the two bolts
  p(7, 11, wire, 2, 2); p(6, 13, wire); p(9, 13, wire); p(7, 14, dark, 2, 1);
}

/** A tassel: a knob of `cap` with a fringe hanging off it (bell pulls, curtain cords). */
export function ropeTassel(p: Paint, cap: string, capLit: string, fringe: string, fringeDark: string): void {
  p(6, 7, cap, 4, 3); p(6, 7, capLit, 2, 1); p(5, 10, cap, 6, 1);
  p(5, 11, fringe, 6, 4); for (const x of [6, 8, 10]) p(x, 11, fringeDark, 1, 4);
  p(6, 15, fringe); p(9, 15, fringe);
}

/** A tassel's knob alone, binding the top of the same rope. */
export function ropeTasselTop(p: Paint, cap: string, capLit: string): void {
  p(5, 5, cap, 6, 1); p(6, 6, cap, 4, 3); p(5, 5, capLit, 3, 1); p(6, 6, capLit, 1, 2);
}

/** Fibres splaying apart at the end of a root or mycelium strand. */
export function ropeFray(p: Paint, strand: string, lit: string): void {
  p(7, 6, strand, 2, 4);
  p(6, 10, strand, 1, 2); p(5, 12, strand, 1, 2); p(4, 14, strand);
  p(8, 10, lit, 1, 4); p(8, 14, strand);
  p(9, 10, strand, 1, 2); p(10, 12, strand, 1, 3); p(11, 14, lit);
}
