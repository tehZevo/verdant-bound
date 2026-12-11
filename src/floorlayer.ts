import { WORLD } from './config';
import { game } from './state';
import * as TB from './tilebake';
import { BLOCK_VARIANTS, TOP_Y, variantAt, type Tileset } from './tileset';
import { lastTown, townArea, townById, townIndex } from './world';
import { PROPS, propAt, propsFor } from './props';
import { art } from './artsheets';
import { AREA_STYLE, BACK_DECOR, decorEmKey, decorFrame, decorKey, DECOR_FRAMES, DECOR_SIZE, EMISSIVE, SMOKE, TOWN_PALS, type TownStyle } from './towndecor';
import { NB } from './nb';
import type { Sprite } from './sprites';
import type { Climbable, Floor } from './types';

/* The floor's static scenery, painted once per floor into three world-sized
   canvases, so a frame draws each with a single drawImage instead of
   hundreds (back to front, see render):
   - the scenery (town buildings, props, street furniture and the growth on
     tile edges), drawn behind the enemies;
   - the platform tiles, drawn in front of the effects rising out of the
     ground (UNDER_FX), so those break through the floor;
   - the rigging (ropes and ladders), in front of the platforms they hang
     from and land on.
   The enemies, like the archer, are drawn in front of all three. */

type Ctx = CanvasRenderingContext2D;

/** A floor's two baked layers (see above). */
export interface FloorLayers { scenery: HTMLCanvasElement; tiles: HTMLCanvasElement; rigging: HTMLCanvasElement }

let baked: { floor: Floor; area: string; layers: FloorLayers } | null = null;

/** A world-sized canvas painted by `paint`. */
function bake(paint: (g: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const g = c.getContext('2d') as Ctx;
  g.imageSmoothingEnabled = false;
  paint(g);
  return c;
}

/** The current floor's static layers, baked on first use (and again when the
 *  floor or its tileset changes). */
export function floorLayers(ts: Tileset): FloorLayers {
  if (baked && baked.floor === game.floor && baked.area === ts.name) return baked.layers;
  const scenery = bake((g) => {
    drawDecor(g, true); // buildings stand behind the town's levels...
    drawProps(g, ts);
    drawDecor(g, false); // ...street furniture on them
    drawDecorations(g, ts, () => true);
  });
  const tiles = bake((g) => drawPlatforms(g, ts));
  const rigging = bake((g) => {
    const rigs = [...game.floor.ropes, ...game.floor.ladders];
    for (const r of game.floor.ropes) drawRope(g, ts, r);
    for (const l of game.floor.ladders) drawLadder(g, ts, l);
    // the growth where they pass, again over them, so they look tied on
    drawDecorations(g, ts, (x, y) => rigs.some((c) => rigCrosses(c, x, y)));
  });
  baked = { floor: game.floor, area: ts.name, layers: { scenery, tiles, rigging } };
  return baked.layers;
}

const TS = 16;
/** Every block tile on the floor as (x, y, neighbours): the ground slab is
 *  split into its tiles so it gets the same variants and decorations. The
 *  varied ground run's tiles (#1077) are tiles already, autotiled like the
 *  blocks, and carry their own mask. */
function eachTile(f: (x: number, y: number, nb: number) => void): void {
  for (const p of game.floor.platforms) {
    if (p.slope || p.bare) continue;
    if (!p.ground) { f(p.x, p.y, p.nb ?? 0); continue; }
    for (let y = p.y; y < p.y + p.h; y += TS) for (let x = p.x; x < p.x + p.w; x += TS) {
      f(x, y, p.nb ?? (y === p.y ? NB.E | NB.W | NB.S | NB.SE | NB.SW : 255));
    }
  }
}

function drawPlatforms(g: Ctx, ts: Tileset): void {
  const blockVariant = (tx: number, ty: number): number => ts.blockAt?.(tx, ty) ?? variantAt(tx, ty, 0, BLOCK_VARIANTS);
  eachTile((x, y, nb) => g.drawImage(TB.block(ts, nb, blockVariant(x / TS, y / TS)).c, x, y));
  for (const p of game.floor.platforms) {
    if (!p.slope || p.bare) continue;
    const dir = p.dir ?? 1, run = p.run ?? 2, part = p.part ?? 0;
    g.drawImage(TB.slope(ts, dir, run, part).c, p.x, p.y);
    if (TB.hasFoot(run, part)) g.drawImage(TB.slopeFoot(ts, dir, run, part).c, p.x, p.y + TS);
  }
}

/** Whether rope or ladder `c` runs past the tile at (x, y), growth and all. */
function rigCrosses(c: Climbable, x: number, y: number): boolean {
  return Math.abs(c.x - (x + TS / 2)) < TS && y + TS * 2 > c.y1 && y - TS < c.y2;
}

/** Whether a bare tile (the dais, #1547) stands on the tile at (x, y): its
 *  top is covered by the dais art, so nothing grows or stands there. */
const underBare = (x: number, y: number): boolean =>
  game.floor.platforms.some((p) => p.bare && p.x === x && p.y + p.h === y);

/** What grows on exposed tops and hangs under exposed bottoms, on the tiles
 *  `only` picks. */
function drawDecorations(g: Ctx, ts: Tileset, only: (x: number, y: number) => boolean): void {
  eachTile((x, y, nb) => {
    if (!only(x, y)) return;
    const tx = x / TS, ty = y / TS;
    if (!(nb & NB.N) && !underBare(x, y) && !TB.livesTop(ts, variantAt(tx, ty, 1))) {
      const s = TB.topDeco(ts, variantAt(tx, ty, 1), !(nb & NB.W), !(nb & NB.E));
      if (s) g.drawImage(s.c, x - 2, y - TOP_Y);
    }
    if (!(nb & NB.S)) {
      const s = TB.bottomDeco(ts, variantAt(tx, ty, 2));
      if (s) g.drawImage(s.c, x, y + TS);
    }
  });
}

/** An area's props, one canvas each (see props.ts; baked, see artsheets.ts). */
function bakedProps(area: string): HTMLCanvasElement[] {
  const key = PROPS[area] ? area : 'Harbor';
  return propsFor(area).map((_, i) => art(`prop/${key}/${i}`));
}

/** Props on exposed tops with ground either side, kept clear of portals,
 *  people, ropes, ladders and the shipwreck (they never collide; they just shouldn't hide those). */
function drawProps(g: Ctx, ts: Tileset): void {
  const cs = bakedProps(ts.name);
  const f = game.floor;
  const clear = (x: number, y: number): boolean =>
    !f.portals.some((p) => Math.abs(p.x - x) < 30 && Math.abs(p.y - y) < 8)
    && !(f.npcs ?? []).some((n) => Math.abs(n.x - x) < 24 && Math.abs(n.y - y) < 8)
    && ![...f.ropes, ...f.ladders].some((c) => Math.abs(c.x - x) < 18 && y >= c.y1 - 8 && y <= c.y2 + 8)
    // nor in among the shipwreck's pieces (#1304)
    && !(f.decor ?? []).some((d) => d.kind === 'wreck' && Math.abs(d.x - x) < DECOR_SIZE.wreck.w / 2 + 16);
  eachTile((x, y, nb) => {
    if (nb & NB.N || !(nb & NB.W) || !(nb & NB.E) || underBare(x, y)) return;
    const i = propAt(ts.name, x / TS, y / TS);
    if (i === null || !clear(x + TS / 2, y)) return;
    g.drawImage(cs[i], x + TS / 2 - cs[i].width / 2, y - cs[i].height); // standing on the top, centred
  });
}

/** The town's decor palette (by its place on the map) and style (by its look). */
function townLook(): { pal: number; style: TownStyle | undefined } {
  const town = lastTown(game.floor.place);
  return { pal: townById(town).pal ?? townIndex(town) % TOWN_PALS.length, style: AREA_STYLE[townArea(town)] };
}

/** Town decor that holds still, in the town's palette and facing (see
 *  towndecor.ts; baked, see artsheets.ts). The moving pieces are drawn live. */
function drawDecor(g: Ctx, back: boolean): void {
  const { pal, style } = townLook();
  for (const d of game.floor.decor ?? []) {
    if (BACK_DECOR.has(d.kind) !== back || DECOR_FRAMES[d.kind] > 1) continue;
    const { w, h } = DECOR_SIZE[d.kind];
    g.drawImage(art(decorKey(d.kind, pal, style, 0), d.flip), Math.round(d.x - w / 2), Math.round(d.y - h));
  }
}

/** Houses stand behind the town's levels, so a chimney (and the air over
 *  it) can be hidden behind a platform: its smoke, drawn over the static
 *  layer, would then hang in front of the platform, so it isn't drawn. */
export function smokeHidden(sx: number, sy: number): boolean {
  const x1 = sx + SMOKE.w, y1 = sy + SMOKE.h + 14; // down to the chimney's base
  return game.floor.platforms.some((p) => p.x < x1 && p.x + p.w > sx && p.y < y1 && p.y + p.h > sy);
}

/** The town's moving decor, each frame over the static layer: flickering
 *  lamps, nodding flowers, rippling awnings, creaking signs, and smoke from
 *  every house's chimney. Each piece runs in its own phase. */
export function drawDecorLive(ctx: Ctx, t: number): void {
  const { pal, style } = townLook();
  for (const d of game.floor.decor ?? []) {
    const { w, h } = DECOR_SIZE[d.kind], phase = Math.abs(Math.round(d.x * 0.13));
    const x0 = Math.round(d.x - w / 2), y0 = Math.round(d.y - h);
    if (d.kind === 'house') {
      const f = (Math.floor(t * SMOKE.fps) + phase) % SMOKE.frames;
      const sx = x0 + (d.flip ? w - SMOKE.x - SMOKE.w : SMOKE.x), sy = y0 + SMOKE.y - SMOKE.h;
      if (!smokeHidden(sx, sy)) ctx.drawImage(art(`decor/smoke/${f}`, d.flip), sx, sy);
    }
    const n = DECOR_FRAMES[d.kind];
    if (n > 1) ctx.drawImage(art(decorKey(d.kind, pal, style, decorFrame(d.kind, d.x, t)), d.flip), x0, y0);
  }
}

/** The glowing decor over the night's tint (screen space): each lamp's and
 *  fire's emissive pixels — the same frame as its live art above, so the two
 *  stay in step — drawn back on top of the tint so the lights stay bright
 *  while the world dims (see daynight.ts). Draws nothing where nothing glows. */
export function drawDecorGlow(ctx: Ctx, t: number, cam: { x: number; y: number }): void {
  for (const d of game.floor.decor ?? []) {
    if (!EMISSIVE[d.kind]) continue;
    const { w, h } = DECOR_SIZE[d.kind];
    const x0 = Math.round(d.x - w / 2) - cam.x, y0 = Math.round(d.y - h) - cam.y;
    if (x0 > game.view.w || y0 > game.view.h || x0 + w < 0 || y0 + h < 0) continue; // off screen
    ctx.drawImage(art(decorEmKey(d.kind, decorFrame(d.kind, d.x, t)), d.flip), x0, y0);
  }
}

/** The swaying plants and glowing crystals on exposed tops, each frame over the static layer
 *  (only those in view: x0..x1, y0..y1), a gust rolling along the floor. */
export function drawTopsLive(ctx: Ctx, ts: Tileset, t: number, x0: number, y0: number, x1: number, y1: number): void {
  if (!ts.sway && !ts.glow) return;
  eachTile((x, y, nb) => {
    if (nb & NB.N || x < x0 - TS || x > x1 + TS || y < y0 - TS || y > y1 + TS) return;
    const tx = x / TS, ty = y / TS, v = variantAt(tx, ty, 1);
    if (!TB.livesTop(ts, v) || underBare(x, y)) return;
    // a gust rolling along the floor; a glow pulsing slower, each in its own phase
    const f = TB.sways(ts, v) ? Math.floor(t * TB.SWAY_FPS - tx * 0.25) & 3 : Math.floor(t * 1.5 + tx * 0.7 + ty * 0.3) & 3;
    const s = TB.topDeco(ts, v, !(nb & NB.W), !(nb & NB.E), f);
    if (s) ctx.drawImage(s.c, x - 2, y - TOP_Y);
  });
}

/** Tile a 16x16 sprite vertically between y1 and y2 at an integer x. */
function tileVertical(g: Ctx, s: Sprite, x: number, y1: number, y2: number): void {
  for (let y = y1; y < y2; y += 16) {
    const h = Math.min(16, y2 - y);
    g.drawImage(s.c, 0, 0, 16, h, x, y, 16, h);
  }
}

/** How far each end piece reaches along the rope before the plain strand takes over. */
const ROPE_END = 8;

/** A rope: the strand tiled down its length, tied off by an end piece at the top and the foot. */
function drawRope(g: Ctx, ts: Tileset, r: Climbable): void {
  const x = Math.round(r.x) - 8, y1 = Math.round(r.y1), y2 = Math.round(r.y2);
  tileVertical(g, TB.rope(ts), x, y1 + ROPE_END, y2 - ROPE_END);
  g.drawImage(TB.ropeTop(ts).c, x, y1);
  g.drawImage(TB.ropeEnd(ts).c, x, y2 - 16);
}

function drawLadder(g: Ctx, ts: Tileset, l: Climbable): void {
  tileVertical(g, TB.ladder(ts), Math.round(l.x) - 8, Math.round(l.y1), Math.round(l.y2));
}
