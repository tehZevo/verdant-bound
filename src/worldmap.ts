import { pathFound, townFound } from './discovery';
import { isTown, pathById, PATHS, seamInto, START_TOWN, townById, type Path, type Place } from './world';

/* ============================================================
   WORLD MAP
   The world's real shape, laid out like the climb: the start town at the
   bottom, each area a stretch of trail as long as its floors, and the
   town it leads to above it. Ways up that leave the same town fan out
   side by side. Only the towns and areas you've set foot in show (see
   discovery.ts); the rest stay hidden until you get there.

   Map units: x across (0 is the start town's column), y up from the
   start town. The Esc menu's MAP page draws it (worldmapdraw.ts).
   ============================================================ */

/** Height of one floor of trail, the gap between a town and the trail on
 *  either side of it, and the space between ways up that fan out. */
export const FLOOR_H = 8, TOWN_GAP = 10, BRANCH_W = 64;

interface Pt { x: number; y: number }

/** One stop on the map: a town (a point), or an area (a stretch of trail
 *  from `y0` to `y1`, one FLOOR_H per floor). `below` is where its line comes
 *  up from: the town it starts at, or the area it follows at a seam. */
export interface MapStop {
  kind: 'town' | 'path';
  id: string;
  x: number;
  y0: number;
  y1: number;
  below?: Pt;
  /** A town where routes merge (#1023): where each later route's line comes up
   *  from, besides `below` (the route that placed it). */
  joins?: Pt[];
}

/** A town's ways up: the paths that leave it and don't follow another at a seam. */
const waysUp = (town: string): Path[] => PATHS.filter((p) => p.from.includes(town) && !p.next);

/** Every stop, positioned. Walks up from the start town: each way up is a
 *  chain of areas joined at seams, ending at a town; a town reached twice
 *  keeps the spot it got first. */
function layout(): MapStop[] {
  const stops: MapStop[] = [{ kind: 'town', id: START_TOWN, x: 0, y0: 0, y1: 0 }];
  const placed = new Set([START_TOWN]);
  for (let i = 0; i < stops.length; i++) {
    const town = stops[i];
    if (town.kind !== 'town') continue;
    const ways = waysUp(town.id);
    ways.forEach((first, w) => {
      const x = town.x + (w - (ways.length - 1) / 2) * BRANCH_W;
      let below: Pt = { x: town.x, y: town.y0 }, y = town.y0 + TOWN_GAP;
      let path: Path | undefined = first, last = first;
      while (path) {
        const top = y + path.floors * FLOOR_H;
        stops.push({ kind: 'path', id: path.id, x, y0: y, y1: top, below });
        below = { x, y: top };
        y = top;
        last = path;
        path = seamInto(path)[0];
      }
      const end = last.to[0];
      if (!end) return;
      if (placed.has(end)) {
        // a merge: the town keeps its spot, and this route's line joins it
        const at = stops.find((t) => t.kind === 'town' && t.id === end);
        if (at && at !== town) (at.joins ??= []).push(below);
        return;
      }
      placed.add(end);
      stops.push({ kind: 'town', id: end, x, y0: y + TOWN_GAP, y1: y + TOWN_GAP, below });
    });
  }
  return stops;
}

/** The whole map, laid out once (the world doesn't change while you play). */
export const MAP: readonly MapStop[] = layout();

const found = (s: MapStop): boolean => (s.kind === 'town' ? townFound(s.id) : pathFound(s.id));

/** The stops you've discovered, highest first (the MAP page's rows). */
export const shownStops = (): MapStop[] => MAP.filter(found).sort((a, b) => b.y1 - a.y1 || a.x - b.x);

/** A stop's name, as the map writes it. */
export const stopName = (s: MapStop): string =>
  (s.kind === 'town' ? townById(s.id).name : pathById(s.id)!.name).toUpperCase();

/** Where you are on the map: your town's spot, or the middle of your floor's
 *  stretch of your area's trail. Undefined for a place the map doesn't hold. */
export function hereOnMap(p: Place): Pt | undefined {
  if (isTown(p)) {
    const s = MAP.find((m) => m.kind === 'town' && m.id === p.town);
    return s && { x: s.x, y: s.y0 };
  }
  const s = MAP.find((m) => m.kind === 'path' && m.id === p.path);
  return s && { x: s.x, y: s.y0 + (p.floor - 0.5) * FLOOR_H };
}

/** The stop you're at, of the ones shown. */
export const hereStop = (p: Place): MapStop | undefined =>
  shownStops().find((s) => (isTown(p) ? s.kind === 'town' && s.id === p.town : s.kind === 'path' && s.id === p.path));

/** The MAP page's cursor: the stop picked (-1: none, the map centres on you). */
export const mapUi = { sel: -1 };
