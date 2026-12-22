import { isTown, type Place } from './world';

/* ============================================================
   DISCOVERY
   The towns and areas you've set foot in, which the world map shows
   (an unvisited one stays off it). Kept apart from the progress save,
   like the achievements record, so a fresh start (clearSave) keeps it.
   ============================================================ */

interface Discovered { towns: string[]; paths: string[] }
const STORE = 'verdant-bound:map';

const ids = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string'))].slice(0, 200) : [];

/** Validate a stored record (anything that isn't a list of ids is dropped). */
export function cleanDiscovered(v: unknown): Discovered {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Discovered, unknown>>;
  return { towns: ids(o.towns), paths: ids(o.paths) };
}

export const discovered: Discovered = (() => {
  try { return cleanDiscovered(JSON.parse(localStorage.getItem(STORE) ?? 'null')); } catch { return cleanDiscovered(null); }
})();

function store(): void {
  try { localStorage.setItem(STORE, JSON.stringify(discovered)); } catch { /* no storage */ }
}

/** You've set foot in a place: its town, or its path's area. */
export function discover(p: Place): void {
  const [list, id] = isTown(p) ? [discovered.towns, p.town] : [discovered.paths, p.path];
  if (list.includes(id)) return;
  list.push(id);
  store();
}

export const townFound = (id: string): boolean => discovered.towns.includes(id);
export const pathFound = (id: string): boolean => discovered.paths.includes(id);

/** Forget every discovery (for tests). */
export function forgetDiscoveries(): void {
  discovered.towns.length = 0;
  discovered.paths.length = 0;
  store();
}
