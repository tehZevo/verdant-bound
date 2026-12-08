import { ctx } from './canvas';
import { tinyText } from './tinyfont';
import { game } from './state';
import { pathById, placeWithFloor, townById } from './world';
import { FLOOR_H, hereOnMap, mapUi, shownStops, stopName, type MapStop } from './worldmap';

/* The Esc menu's MAP page (drawing only; see worldmap.ts): the trail you've
   climbed so far, centred on you (or on the stop picked), with the picked
   stop's details along the bottom. */

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', FAINT = '#5d708f', OUT = '#050a14', YOU = '#9be89b';
/** The footer's height, under the map. */
const FOOT = 24;

/** A 1px line between two points that share an x or a y. */
function line(x0: number, y0: number, x1: number, y1: number): void {
  ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1);
}

/** A filled square of side `s` centred on (x, y), with a 1px dark outline. */
function dot(x: number, y: number, s: number, col: string): void {
  const r = (s - 1) / 2;
  ctx.fillStyle = OUT; ctx.fillRect(x - r - 1, y - r - 1, s + 2, s + 2);
  ctx.fillStyle = col; ctx.fillRect(x - r, y - r, s, s);
}

/** What the footer says about a stop: a town's kind, or an area's levels and length. */
function details(s: MapStop): string {
  if (s.kind === 'town') return townById(s.id).rest ? 'REST STOP' : 'TOWN';
  const p = pathById(s.id)!;
  return `LV.${p.lvl[0]}-${p.lvl[1]}   ${p.floors} FLOORS`;
}

/** The MAP page (screen space), below the Esc menu's strip at `top`. */
export function drawWorldMap(w: number, h: number, top: number): void {
  const stops = shownStops(), place = game.floor.place, here = hereOnMap(place);
  const picked = stops[mapUi.sel];
  // the map scrolls to keep the picked stop (or you) in the middle
  const focus = picked ? (picked.y0 + picked.y1) / 2 : here?.y ?? 0;
  const bottom = h - FOOT, midY = Math.round((top + bottom) / 2), cx = Math.round(w / 2 - 48);
  const sx = (x: number): number => Math.round(cx + x), sy = (y: number): number => Math.round(midY - (y - focus));

  ctx.save();
  ctx.beginPath(); ctx.rect(0, top + 2, w, bottom - top - 4); ctx.clip();
  // the trail: each stop's line up from the one below it (a branch bends out
  // halfway up), then an area's own stretch with a tick per floor
  ctx.fillStyle = FAINT;
  for (const s of stops) {
    if (s.below) {
      const bx = sx(s.below.x), by = sy(s.below.y), x = sx(s.x), y = sy(s.y0), mid = Math.round((by + y) / 2);
      line(bx, by, bx, mid); line(bx, mid, x, mid); line(x, mid, x, y);
    }
    if (s.kind === 'path') line(sx(s.x), sy(s.y0), sx(s.x), sy(s.y1));
  }
  ctx.fillStyle = DIM;
  for (const s of stops) {
    if (s.kind !== 'path') continue;
    const x = sx(s.x);
    for (let f = 0; f < (s.y1 - s.y0) / FLOOR_H; f++) line(x - 1, sy(s.y0 + (f + 0.5) * FLOOR_H), x + 1, sy(s.y0 + (f + 0.5) * FLOOR_H));
    // a wider mark where one area runs into the next with no stop between
    if (s.below?.y === s.y0) line(x - 2, sy(s.y0), x + 2, sy(s.y0));
  }
  // the stops: towns as squares (a rest a smaller one), each name beside it
  stops.forEach((s, i) => {
    const x = sx(s.x), y = sy((s.y0 + s.y1) / 2), sel = i === mapUi.sel;
    if (s.kind === 'town') dot(x, y, townById(s.id).rest ? 3 : 5, GOLD);
    tinyText(ctx, stopName(s), x + 7, y - 3, sel ? GOLD : s.kind === 'town' ? HI : DIM, 'left');
    if (sel) tinyText(ctx, '>', x - 10, y - 3, GOLD, 'left');
  });
  // you, blinking on your spot
  if (here && Math.floor(performance.now() / 300) % 2 === 0) dot(sx(here.x), sy(here.y), 3, YOU);
  ctx.restore();

  // the footer: the picked stop, or where you are
  ctx.fillStyle = FAINT; ctx.fillRect(8, bottom, w - 16, 1);
  if (picked) {
    tinyText(ctx, stopName(picked), w / 2, bottom + 4, GOLD, 'center');
    tinyText(ctx, details(picked), w / 2, bottom + 13, DIM, 'center');
  } else {
    tinyText(ctx, 'YOU ARE HERE', w / 2, bottom + 4, YOU, 'center');
    tinyText(ctx, placeWithFloor(place), w / 2, bottom + 13, DIM, 'center');
  }
}
