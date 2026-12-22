/** The canvas's logical (backing-store) size: everything draws at integer
 *  pixels on this grid, and CSS upscales it to fit the screen with
 *  image-rendering:pixelated. Shared by the game (render.ts) and the boot
 *  screen (boot.ts). */
export const BASE_W = 240;
export const BASE_H = 180;

/* ---------------- smoothing ----------------
   The setting's three levels (see settings.ts). All three draw the game the
   same way, on the 240×180 grid:
     OFF  - crisp pixels, the plain look
     LOW  - that frame upscaled 2x onto a second canvas, then bilinear-filtered
     HIGH - the 240×180 frame bilinear-filtered as it is (what ON used to be) */
export type Smoothing = 'off' | 'low' | 'high';

export const SMOOTHING_LEVELS: Smoothing[] = ['off', 'low', 'high'];
export const SMOOTHING_NAMES: Record<Smoothing, string> = { off: 'OFF', low: 'LOW', high: 'HIGH' };
export const DEFAULT_SMOOTHING: Smoothing = 'off';
/** OFF is crisp; LOW and HIGH both bilinear-filter. */
export const smoothOn = (level: Smoothing): boolean => level !== 'off';
/** LOW's second canvas is this many times the main one's linear size. */
export const LOW_SCALE = 2;
/** The canvas's scale a level draws at: LOW doubles the grid, the rest are 1:1. */
export const scaleFor = (level: Smoothing): number => (level === 'low' ? LOW_SCALE : 1);

/** Where the settings live, so the boot screen can read them without settings.ts. */
export const SETTINGS_KEY = 'verdant-bound:settings';
/** A stored value; a saved boolean is an older setting (ON was HIGH). */
export const toSmoothing = (v: unknown): Smoothing =>
  v === true ? 'high' : v === false ? 'off'
    : SMOOTHING_LEVELS.includes(v as Smoothing) ? v as Smoothing : DEFAULT_SMOOTHING;

/** The smoothing level the player picked, read straight out of storage. The
 *  boot screen (boot.ts) paints before settings.ts runs, and needs to draw on
 *  the same size canvas the game is about to use. */
export const storedSmoothing = (): Smoothing => {
  try {
    return toSmoothing(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')?.smoothing);
  } catch {
    return DEFAULT_SMOOTHING;
  }
};
