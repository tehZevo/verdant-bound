import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   PORTALS
   The warp pad: a tall oval of light standing on a glowing ring on the
   ground. Three looks are baked with the scenery (see artsheets.ts):
     portal/<frame>     blue, its inside wound into three spiral arms that
                        turn round a bright eye (town to town, and tinted
                        red for a way back down)
     portal-up/<frame>  no pad: a wide rift torn across the air, a fan of
                        shimmering godrays pouring down from it (the ways up)
     portal-xmas/<frame> the Jollyville trip's (#1677): red and green,
                         snowcapped, the same spiral underneath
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

/* The Jollyville trip's portal (#1677): the same spiral pad in muted red and
   green, with snow settled on its head. */

/** The festive spiral's two halves, muted: a dusty brick and a soft pine. */
const FESTIVE_RED = '#c06068', FESTIVE_GREEN = '#6a9a74';

/** Mix two hex colours: t 0 takes `a`, t 1 takes `b`. */
function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const part = (shift: number): number =>
    Math.round((((pa >> shift) & 255) * (1 - t)) + (((pb >> shift) & 255) * t));
  return `#${((part(16) << 16) | (part(8) << 8) | part(0)).toString(16).padStart(6, '0')}`;
}

/** A muted red rim inside a muted green one, a muted green ground ring, and a
 *  slow spiral in which the red melts into the green — no hard bands, no
 *  gold — round a soft white light (#1677). */
const FESTIVE: PadLook = {
  rimDark: '#3a5c46', rim: '#b45a62', ring: '#527a5e', ringLit: '#88b294',
  inside: (dx, dy, r, f) => {
    const turn = (f / PORTAL_FRAMES) * (Math.PI * 2 / 3); // three arms, as the blue one's
    const arm = 0.5 + 0.5 * Math.cos(3 * (Math.atan2(dy, dx) - turn + r * 5));
    const col = mixHex(FESTIVE_GREEN, FESTIVE_RED, arm);
    return r < 0.22 ? mixHex(col, '#f4f1ee', 1 - r / 0.22) : col; // the eye: a soft light
  },
};

/** Snow settled on the portal's head: its topmost pixels, in lumpy drifts.
 *  The drifts stand still while the spiral turns underneath. */
const SNOW = '#f4f8ff', SNOW_SHADE = '#c8d8f0';
function snowCap(g: Grid): void {
  for (let x = 0; x < PORTAL_W; x++) {
    let top = -1;
    for (let y = 0; y < PORTAL_H; y++) {
      if (g.px[(y * PORTAL_W + x) * 4 + 3] > 0) { top = y; break; }
    }
    if (top < 0) continue;
    const depth = 1 + ((x * 5) % 4 === 0 ? 1 : 0); // lumpy drifts
    for (let k = 0; k < depth; k++) fillRect(g, x, top + k, 1, 1, k === depth - 1 && depth > 1 ? SNOW_SHADE : SNOW);
  }
}

/** Frame f of the festive snowcapped portal (#1677). */
export const festivePortalGrid = (f = 0): Grid => {
  const g = padGrid(FESTIVE, f);
  snowCap(g);
  return g;
};

/* The way up: a wide rift torn across the air, its light pouring down to the
   ground in a fan of shimmering godrays. Bigger than the pad, so it has its
   own frame size. */
export const UP_W = 40, UP_H = 40;

/** The rift's columns, left to right from RIFT_X: how far each column's white
 *  core sits from RIFT_Y and how tall it is (0: only the pale green edge, where
 *  the tear thins to a hairline at its tips). */
const RIFT_X = 5, RIFT_Y = 6;
const RIFT: [number, number][] = [
  [0, 0], [0, 0], [-1, 0], [-1, 1], [0, 1], [0, 1], [1, 1], [1, 2], [0, 2], [0, 2],
  [-1, 2], [-1, 3], [0, 3], [0, 3], [1, 3], [0, 3], [0, 3], [-1, 2], [-1, 2], [0, 2],
  [1, 2], [1, 2], [0, 1], [0, 1], [-1, 1], [-1, 1], [0, 1], [1, 0], [0, 0], [0, 0],
];
/** Hairline cracks splitting off the rift: runs of [x, y] edge pixels. */
const CRACKS: [number, number][][] = [
  [[9, 4], [8, 3], [7, 3]],
  [[17, 3], [18, 2]],
  [[24, 9], [25, 10], [26, 10]],
  [[30, 4], [31, 3]],
];

/** A white core in a pale sea-green edge and glow, its rays faintly green:
 *  the ways up lean slightly green, apart from the blue pads (#1652). */
const CORE = '#ffffff', EDGE = '#a4ecd8', GLOW = [84, 186, 196], RAY = [220, 250, 238];

/** Set a pixel to a colour at an alpha 0..255, unless it's already brighter. */
function light(g: Grid, x: number, y: number, rgb: number[], a: number): void {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  const i = (y * g.w + x) * 4;
  if (g.px[i + 3] >= a) return;
  g.px[i] = rgb[0]; g.px[i + 1] = rgb[1]; g.px[i + 2] = rgb[2]; g.px[i + 3] = a;
}

/** The godray streaks across the fan: [stripes across it, frames per sweep
 *  (signed: which way it drifts), weight]. Whole numbers of stripes and of
 *  sweeps per loop, so the frames loop seamlessly; mixing a few makes the
 *  beams vary in width and brightness and shimmer as they cross. */
const STREAKS: [number, number, number][] = [[7, 1, 0.45], [12, -1, 0.35], [19, 2, 0.2]];
/** The fan's half-width where it leaves the rift and where it meets the ground. */
const FAN_TOP = 11, FAN_FOOT = UP_W / 2;
/** Brightness steps (alpha) so the light stays crisp pixel art. */
const RAY_STEPS: [number, number][] = [[0.62, 120], [0.44, 86], [0.27, 56], [0.12, 30]];

/** The light under the rift: a continuous fan spreading down to the ground,
 *  brightest under the rift's middle, fading toward its sides and the ground,
 *  streaked by drifting godrays. */
function paintRays(g: Grid, f: number): void {
  const cx = UP_W / 2, top = RIFT_Y + 1, phase = f / PORTAL_FRAMES;
  for (let y = top; y < UP_H; y++) {
    const t = (y - top) / (UP_H - 1 - top); // 0 at the rift, 1 on the ground
    const half = FAN_TOP + (FAN_FOOT - FAN_TOP) * t;
    for (let x = 0; x < UP_W; x++) {
      const u = (x + 0.5 - cx) / half; // -1..1 across the fan
      if (Math.abs(u) >= 1) continue;
      const streak = STREAKS.reduce((sum, [n, sweep, w]) =>
        sum + w * (0.5 + 0.5 * Math.cos(Math.PI * n * u + 2 * Math.PI * sweep * phase)), 0);
      const l = (1 - u * u) * (1 - 0.8 * t) * (0.1 + 1.3 * streak * streak);
      const step = RAY_STEPS.find(([min]) => l > min);
      if (step) light(g, x, y, RAY, step[1]);
    }
  }
}

/** The rift itself: a jagged white core in a pale green edge, in a soft glow
 *  that breathes with the frames, a glint running along it. */
function paintRift(g: Grid, f: number): void {
  const glow = 150 + Math.round(70 * Math.sin(2 * Math.PI * f / PORTAL_FRAMES));
  const glint = Math.round((f / PORTAL_FRAMES) * RIFT.length);
  RIFT.forEach(([dy, core], c) => {
    const x = RIFT_X + c, y0 = RIFT_Y - Math.ceil(core / 2) + dy;
    light(g, x, y0 - 2, GLOW, glow);
    light(g, x, y0 + core + 1, GLOW, glow);
    fillRect(g, x, y0 - 1, 1, core + 2, EDGE);
    if (core) fillRect(g, x, y0, 1, core, CORE);
    if (Math.abs(c - glint) <= 1) fillRect(g, x, y0 - 1, 1, core + 2, CORE);
  });
  for (const run of CRACKS) for (const [x, y] of run) fillRect(g, x, y, 1, 1, EDGE);
}

/** Frame f of a way up: the rift with its godrays, no pad. */
export function upPortalGrid(f = 0): Grid {
  const g = newGrid(UP_W, UP_H);
  paintRays(g, f);
  paintRift(g, f);
  return g;
}
