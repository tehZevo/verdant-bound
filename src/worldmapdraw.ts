import { ctx } from './canvas';
import { tinyText, tinyWidth, tinyWrap, TINY_H } from './tinyfont';
import { game } from './state';
import { AREA_MOBS, MOB_BY_NAME } from './config';
import { pathById, townById } from './world';
import { FLOOR_H, hereOnMap, hereStop, mapUi, shownStops, stopName, type MapStop } from './worldmap';
import { drawIcon, PATH_ICON, REST_ICON, TOWN_ICONS } from './mapicons';

/* The Esc menu's MAP page (drawing only; see worldmap.ts), in two columns
   (#1558): on the left the trail you've climbed so far, each town its own
   icon (a rest a small tent, an area a small pair of swords), centred on
   the stop picked (or on you); on the right every map you've found, each
   with its name, a line or two about it and — for an area — the enemies
   found there with their levels, scrolled to the stop picked. */

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', FAINT = '#5d708f', OUT = '#050a14', YOU = '#9be89b';
/** The map column's width; the list takes the rest, past a gap. */
const MAP_W = 84, GAP = 6;
/** One line of the list's text, and the space between its entries. */
const LINE = TINY_H + 2, ENTRY_GAP = 5;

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

/** A stop's icon: its town's own, a rest's tent, or an area's swords. */
function iconFor(s: MapStop): readonly string[] {
  if (s.kind === 'path') return PATH_ICON;
  return TOWN_ICONS[s.id] ?? REST_ICON;
}

/** The line under a stop's name: a town's kind, or an area's levels and length. */
function kindLine(s: MapStop): string {
  if (s.kind === 'town') return townById(s.id).rest ? 'REST STOP' : 'TOWN';
  const p = pathById(s.id)!;
  return `LV.${p.lvl[0]}-${p.lvl[1]}   ${p.floors} FLOORS`;
}

/** An area's enemies with their levels, lowest first ("BLUE CRAB LV.1").
 *  None for a town. */
export function stopMobs(s: MapStop): string[] {
  if (s.kind === 'town') return [];
  return (AREA_MOBS[pathById(s.id)!.name] ?? [])
    .map((n) => MOB_BY_NAME[n]).filter((m) => m !== undefined)
    .sort((a, b) => a.lvl - b.lvl)
    .map((m) => `${m.n.toUpperCase()} LV.${m.lvl}`);
}

/** A stop's enemies packed into lines `w` px wide (a name never splits). */
function mobLines(s: MapStop, w: number): string[] {
  const out: string[] = [];
  for (const m of stopMobs(s)) {
    const last = out[out.length - 1], joined = last && `${last} · ${m}`;
    if (joined && tinyWidth(joined) <= w) out[out.length - 1] = joined;
    else out.push(m);
  }
  return out;
}

/** One entry of the list, as lines of text and their colours. */
interface Entry { lines: { text: string; col: string }[] }

function entryFor(s: MapStop, picked: boolean, here: boolean, w: number): Entry {
  const desc = s.kind === 'town' ? townById(s.id).desc : pathById(s.id)!.desc;
  return {
    lines: [
      { text: stopName(s), col: picked ? GOLD : s.kind === 'town' ? HI : DIM },
      { text: here ? `${kindLine(s)}   YOU ARE HERE` : kindLine(s), col: here ? YOU : FAINT },
      ...tinyWrap(desc, w).map((text) => ({ text, col: DIM })),
      ...mobLines(s, w).map((text) => ({ text, col: HI })),
    ],
  };
}

const entryH = (e: Entry): number => e.lines.length * LINE;

/** The map column: the trail and its icons, `w` by `h`, scrolled to `focus`. */
function drawTrail(stops: MapStop[], w: number, h: number, focus: number): void {
  const here = hereOnMap(game.floor.place);
  const midY = Math.round(h / 2), cx = Math.round(w / 2);
  const sx = (x: number): number => Math.round(cx + x), sy = (y: number): number => Math.round(midY - (y - focus));
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 2, w, h - 4); ctx.clip();
  // the trail: each stop's line up from the one below it (a branch bends out
  // halfway up), then an area's own stretch with a tick per floor
  ctx.fillStyle = FAINT;
  for (const s of stops) {
    for (const from of [s.below, ...(s.joins ?? [])]) {
      if (!from) continue;
      const bx = sx(from.x), by = sy(from.y), x = sx(s.x), y = sy(s.y0), mid = Math.round((by + y) / 2);
      line(bx, by, bx, mid); line(bx, mid, x, mid); line(x, mid, x, y);
    }
    if (s.kind === 'path') line(sx(s.x), sy(s.y0), sx(s.x), sy(s.y1));
  }
  ctx.fillStyle = DIM;
  for (const s of stops) {
    if (s.kind !== 'path') continue;
    const x = sx(s.x);
    for (let f = 0; f < (s.y1 - s.y0) / FLOOR_H; f++) line(x - 1, sy(s.y0 + (f + 0.5) * FLOOR_H), x + 1, sy(s.y0 + (f + 0.5) * FLOOR_H));
  }
  // the icons, the picked one marked
  stops.forEach((s, i) => {
    const x = sx(s.x), y = sy((s.y0 + s.y1) / 2);
    drawIcon(iconFor(s), x, y);
    if (i === mapUi.sel) tinyText(ctx, '>', x - 11, y - 2, GOLD, 'left');
  });
  // you, blinking on your spot
  if (here && Math.floor(performance.now() / 300) % 2 === 0) dot(sx(here.x) + 7, sy(here.y), 3, YOU);
  ctx.restore();
}

/** The list column: every map found, `w` by `h` from x0, scrolled so the
 *  picked entry (or yours) starts near the top. */
function drawList(stops: MapStop[], x0: number, w: number, h: number, focusIdx: number): void {
  const hereS = hereStop(game.floor.place);
  const entries = stops.map((s, i) => entryFor(s, i === mapUi.sel, s === hereS, w));
  const tops: number[] = [];
  let y = 0;
  for (const e of entries) { tops.push(y); y += entryH(e) + ENTRY_GAP; }
  const total = y - ENTRY_GAP;
  const scroll = Math.max(0, Math.min(tops[focusIdx] ?? 0, total - h + 4));
  entries.forEach((e, i) => {
    // whole lines only: one cut by the column's edge is left out
    e.lines.forEach((l, j) => {
      const y = 4 + tops[i] - scroll + j * LINE;
      if (y >= 2 && y + TINY_H <= h - 2) tinyText(ctx, l.text, x0, y, l.col, 'left');
    });
  });
}

/** The MAP page, in its floating panel's local space (`w`, `h` are the
 *  panel's inside). */
export function drawWorldMap(w: number, h: number): void {
  const stops = shownStops(), place = game.floor.place;
  const picked = stops[mapUi.sel], hereS = hereStop(place), here = hereOnMap(place);
  // both columns follow the picked stop, or you
  const focus = picked ? (picked.y0 + picked.y1) / 2 : here?.y ?? 0;
  drawTrail(stops, MAP_W, h, focus);
  ctx.fillStyle = FAINT; ctx.fillRect(MAP_W + GAP / 2, 6, 1, h - 12);
  drawList(stops, MAP_W + GAP, w - MAP_W - GAP, h, picked ? mapUi.sel : Math.max(0, stops.indexOf(hereS!)));
}
