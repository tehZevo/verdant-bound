import { WORLD } from './config';
import { ctx } from './canvas';
import { game } from './state';
import { art } from './artsheets';
import { PORTAL_FPS, PORTAL_FRAMES } from './portalart';
import { tilesetFor, type Tileset } from './tileset';
import { XMAS_TOWN } from './event';
import { areaOf, ownSky, placeKey } from './world';
import { drawBackdrop } from './backdropdraw';
import { TOWN_SKIES } from './backdrop';
import { clamp } from './util';
import { portalOpen } from './boss';
import { labelBackdrop, TINY_H, tinyText, tinyWidth } from './tinyfont';
import type { Portal } from './types';

import { levelCol } from './drawentities';

/* The world behind the action: the area backdrop and the portals. */

/** `?area=Cave` previews an area's tileset on any floor (e.g. one not on the map yet). */
const previewArea = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('area') : null;
/** The tileset of the floor being drawn. */
export const tileset = (): Tileset => tilesetFor(previewArea ?? areaOf(game.floor.place));

/** The sky and the area's backdrop, scrolled for the camera at `cam` (see cameraPixel). */
export function drawBackground(ts: Tileset, cam: { x: number; y: number }): void {
  const { w, h } = game.view;
  // a town with a sky of its own (Town.sky) wears it over its look's tiles
  const own = previewArea ? undefined : ownSky(game.floor.place), sky = own ? TOWN_SKIES[own] : ts.sky;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, sky[0]); g.addColorStop(0.55, sky[1]); g.addColorStop(1, sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // the area's parallax layers and drifting particles (towns use the area below them)
  drawBackdrop(ctx, own ?? ts.name, cam.x, cam.y, w, h, game.time); // the world's clock: the drift holds still with the world (#1615)
}


/** A portal frame recoloured by a canvas filter, baked once per filter and
 *  frame (a live ctx.filter is slow, often a CPU fallback). */
const portalTints = new Map<string, HTMLCanvasElement>();
function portalSprite(key: string, filter: string): HTMLCanvasElement {
  const s = art(key);
  if (filter === 'none') return s;
  const tintKey = `${filter}|${key}`;
  let c = portalTints.get(tintKey);
  if (!c) {
    c = document.createElement('canvas'); c.width = s.width; c.height = s.height;
    const g = c.getContext('2d')!;
    g.filter = filter;
    g.drawImage(s, 0, 0);
    portalTints.set(tintKey, c);
  }
  return c;
}

/** Is this the Jollyville trip's portal (#1677): the entrance to Jollyville in
 *  Mossgate, or the way back down from Jollyville? Those wear the festive
 *  snowcapped art; the rest of the portals keep their looks. */
export function festivePortal(p: Portal): boolean {
  return placeKey(p.to) === XMAS_TOWN || (!!p.down && placeKey(game.floor.place) === XMAS_TOWN);
}

/** A portal's canvas filter — its look: dark while sealed (the boss still up),
 *  red for every way down (the way-back tint, #1313), the ways up and the
 *  town warp in their own art, and the festive trip's in none (#1677: its
 *  baked art already carries the colours). */
export function portalTint(p: Portal): string {
  if (!portalOpen(p)) return 'grayscale(1) brightness(0.55)';
  if (festivePortal(p)) return 'none';
  return p.down ? 'hue-rotate(150deg)' : 'none';
}

/** The portal's animated frame in its look: the ways up shine down from their
 *  rift, the town warp spins blue, a way down spins red, the Jollyville trip's
 *  snowcapped spiral turns, and a sealed portal is dark. */
function portalFrame(p: Portal): { s: HTMLCanvasElement; tinted: HTMLCanvasElement } {
  const f = Math.floor(game.time * PORTAL_FPS) % PORTAL_FRAMES; // the world's clock: the spin holds still with the world (#1615)
  const key = festivePortal(p) ? `portal-xmas/${f}`
    : p.down || p.warp || p.gate ? `portal/${f}` : `portal-up/${f}`;
  const filter = portalTint(p);
  return { s: art(key), tinted: portalSprite(key, filter) };
}

export function drawPortal(p: Portal): void {
  const { s, tinted } = portalFrame(p);
  ctx.drawImage(tinted, Math.round(p.x - s.width / 2), Math.round(p.y - s.height)); // it spins in place: no bob
}

/** The portal's name (and the level a way up is meant for). Drawn after the
 *  foreground layers, so the tiles and rigging in front of it don't clip it.
 *  Tiny font (#1545), on one translucent backdrop behind the whole label (#1614). */
export function drawPortalLabel(p: Portal): void {
  if (!p.label) return;
  const { s } = portalFrame(p);
  const down = !!p.down;
  // a way up from town also says the level it's meant for (under the name),
  // coloured by how you measure up
  const lines: [string, string][] = [[p.label, down ? '#8fe3c4' : '#e6d6ff']];
  if (p.lvl) lines.push([`LV.${p.lvl}+`, levelCol(p.lvl)]);
  // centred over the portal, but kept inside the world (town names are long)
  const wpx = Math.max(...lines.map(([l]) => tinyWidth(l)));
  const lx = Math.round(clamp(p.x, wpx / 2 + 2, WORLD.w - wpx / 2 - 2));
  const bx = Math.round(lx - wpx / 2), by = Math.round(p.y - s.height - (p.lvl ? 18 : 9));
  labelBackdrop(ctx, bx - 1, by - 1, wpx + 2, TINY_H + 2 + (lines.length - 1) * 9);
  lines.forEach(([l, col], i) => tinyText(ctx, l, lx, by + i * 9, col, 'center'));
}
