import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   PORTALS
   The warp pad: a tall oval of light standing on a glowing ring on the
   ground. Two looks are baked with the scenery (see artsheets.ts):
     portal/<frame>     blue, its inside wound into three spiral arms that
                        turn round a bright eye (town to town, and tinted
                        red for a way back down)
     portal-up/<frame>  no pad: a glowing fracture hanging in the air, light
                        streaming down from it like sunrays (the ways up)
   drawworld.ts plays the frames and tints them (a way down, a sealed portal).
   ============================================================ */

export const PORTAL_FRAMES = 8, PORTAL_FPS = 10;
export const PORTAL_W = 20, PORTAL_H = 30;

/** The pad oval's half-width and half-height, and its centre (above the ground ring). */
const RX = 9, RY = 12.5, CX = PORTAL_W / 2, CY = 13;

/** A portal's colours from the rim inward, its ground ring, and what fills
 *  the oval inside the rim at (dx, dy) from the centre (in radii, r the
 *  distance) on frame f. */
interface PadLook {
  rimDark: string; rim: string; ring: string; ringLit: string;
  inside: (dx: number, dy: number, r: number, f: number) => string;
}

/** Blue, with three spiral arms that wind further round the further in. */
const SPIRAL: PadLook = {
  rimDark: '#2a4f9a', rim: '#bfefff', ring: '#3a6ea5', ringLit: '#6fd3ff',
  inside: (dx, dy, r, f) => {
    if (r < 0.16) return '#ffffff'; // the eye
    const turn = (f / PORTAL_FRAMES) * (Math.PI * 2 / 3); // three arms: a third of a turn loops
    const arm = Math.cos(3 * (Math.atan2(dy, dx) - turn + r * 5));
    return arm > 0.45 ? '#9fe6ff' : arm > -0.25 ? '#4fb4f0' : '#2f6cc4';
  },
};

/** Frame f of a portal in its look. */
function padGrid(look: PadLook, f: number): Grid {
  const g = newGrid(PORTAL_W, PORTAL_H);
  // the ground ring: a flat oval of light under the portal
  for (let x = 0; x < PORTAL_W; x++) for (let y = PORTAL_H - 4; y < PORTAL_H; y++) {
    const d = Math.hypot((x + 0.5 - CX) / (RX + 0.5), (y + 0.5 - (PORTAL_H - 2)) / 2.2);
    if (d <= 1) fillRect(g, x, y, 1, 1, d > 0.7 ? look.ring : look.ringLit);
  }
  for (let y = 0; y < PORTAL_H - 3; y++) for (let x = 0; x < PORTAL_W; x++) {
    const dx = (x + 0.5 - CX) / RX, dy = (y + 0.5 - CY) / RY, r = Math.hypot(dx, dy);
    if (r > 1) continue;
    const col = r > 0.88 ? look.rimDark : r > 0.74 ? look.rim : look.inside(dx, dy, r, f);
    fillRect(g, x, y, 1, 1, col);
  }
  return g;
}

/** Frame f of the blue spiral portal (town to town; a way down tints it red). */
export const portalGrid = (f = 0): Grid => padGrid(SPIRAL, f);

/* The way up: a crack in the air, its light pouring down to the ground. */

/** The fracture's rows, top to bottom from FRACTURE_TOP: how far each row's
 *  white core sits from the portal's centre line and how wide it is (0: only
 *  the light-blue edge, where the crack thins to a hairline). */
const FRACTURE_TOP = 1;
const FRACTURE: [number, number][] = [
  [0, 0], [0, 0], [1, 1], [1, 1], [0, 1], [-1, 1], [-1, 2], [-2, 2], [-1, 2],
  [0, 2], [1, 2], [1, 1], [0, 1], [-1, 1], [-1, 1], [0, 0], [0, 0],
];
/** Hairline cracks splitting off the fracture: runs of [x, y] edge pixels. */
const BRANCHES: [number, number][][] = [
  [[12, 5], [13, 4], [14, 4]],
  [[7, 11], [6, 12], [5, 12]],
  [[13, 11], [14, 12]],
];
/** The sunrays: where each one meets the ground, x px (the portal is 20 wide). */
const RAY_ENDS = [1, 5.5, 10, 14.5, 19];
/** Where the rays leave the fracture, its widest part. */
const RAY_FROM = { x: CX, y: FRACTURE_TOP + 8 };

const CORE = '#ffffff', EDGE = '#9fdcfa', GLOW = '#4fa4e4', RAY = [216, 244, 255];

/** Set a pixel to a colour at an alpha 0..255, unless it's already brighter. */
function light(g: Grid, x: number, y: number, rgb: number[], a: number): void {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  const i = (y * g.w + x) * 4;
  if (g.px[i + 3] >= a) return;
  g.px[i] = rgb[0]; g.px[i + 1] = rgb[1]; g.px[i + 2] = rgb[2]; g.px[i + 3] = a;
}

/** The sunrays fanning down from the fracture: soft beams two px wide that
 *  fade out toward the ground, each swelling in turn so a shimmer sweeps
 *  across them as the frames loop. */
function paintRays(g: Grid, f: number): void {
  RAY_ENDS.forEach((ex, k) => {
    const swell = 0.5 + 0.5 * Math.cos(2 * Math.PI * (f / PORTAL_FRAMES - k / RAY_ENDS.length));
    for (let y = RAY_FROM.y; y < PORTAL_H; y++) {
      const t = (y - RAY_FROM.y) / (PORTAL_H - 1 - RAY_FROM.y);
      const x = RAY_FROM.x - 1 + (ex - RAY_FROM.x) * t;
      const l = (1 - t) * (0.5 + 0.5 * swell);
      // quantized to three steps so the rays stay crisp pixel art
      const a = l > 0.6 ? 110 : l > 0.3 ? 70 : l > 0.08 ? 36 : 0;
      if (!a) continue;
      light(g, Math.floor(x), y, RAY, a);
      light(g, Math.floor(x) + 1, y, RAY, a);
    }
  });
}

/** The fracture itself: a jagged white core in a light-blue edge, in a soft
 *  glow that breathes with the frames, a glint running down it. */
function paintFracture(g: Grid, f: number): void {
  const glow = 150 + Math.round(70 * Math.sin(2 * Math.PI * f / PORTAL_FRAMES));
  const glowRgb = [1, 3, 5].map((i) => parseInt(GLOW.slice(i, i + 2), 16));
  const glint = (f * 2) % FRACTURE.length;
  FRACTURE.forEach(([dx, core], r) => {
    const y = FRACTURE_TOP + r, x0 = Math.floor(CX) - Math.ceil(core / 2) + dx;
    light(g, x0 - 2, y, glowRgb, glow);
    light(g, x0 + core + 1, y, glowRgb, glow);
    fillRect(g, x0 - 1, y, core + 2, 1, EDGE);
    if (core) fillRect(g, x0, y, core, 1, CORE);
    if (r === glint || r === glint + 1) fillRect(g, x0 - 1, y, core + 2, 1, CORE);
  });
  for (const run of BRANCHES) for (const [x, y] of run) fillRect(g, x, y, 1, 1, EDGE);
}

/** Frame f of a way up: the fracture with its sunrays, no pad. */
export function upPortalGrid(f = 0): Grid {
  const g = newGrid(PORTAL_W, PORTAL_H);
  paintRays(g, f);
  paintFracture(g, f);
  return g;
}
