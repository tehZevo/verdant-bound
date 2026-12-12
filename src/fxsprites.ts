/**
 * Skill effect animations: original pixel art in the style of classic MMOs'
 * glowing skill effects (white-hot core, cyan/teal halo, soft outer glow,
 * drawn additively). Each effect is a short strip of frames painted from
 * simple light primitives (rays, rings, discs, sparkles), then quantized to
 * a few palette steps so it stays crisp pixel art. These generators are the
 * authoring source: `npm run bake` writes them to PNG sheets in assets/fx,
 * which is what the game ships and draws (see fxsheets.ts).
 */
import { anim, arc, rng, type FxSheet, type Light, type RampName } from './fxlight';
import {
  AURA_H, AURA_W, AURA_X, AURA_Y, burst, crescent, CYCLONE_FRAMES, DROP_BACK, DROP_UP, FLURRY_FRAMES,
  BLITZ_CHEST, BLITZ_PATH, BLITZ_THICK, BOLT_H, BOLT_W, BOLT_X, BOLT_Y, glint, groundSpray, lance, RUSH_AURA_FRAMES, TOSS_FADE_FRAMES, TOSS_GROW_FRAMES,
  TOSS_H, TOSS_THICK, TOSS_W, TOSS_X, TOSS_Y, zap,
} from './fxprims';

// the frame counts and sizes the game reads from here (move.ts: DROP_BACK)
export { CYCLONE_FRAMES, DROP_BACK, DROP_UP, FLURRY_FRAMES, RUSH_AURA_FRAMES, TOSS_GROW_FRAMES } from './fxprims';
import { P } from './config';
import type { Grid } from './grid';

/** Hit: a burst centred on the struck enemy. */
function hitAnim(big: boolean, rp: RampName): FxSheet {
  const S = big ? 41 : 31, c = S / 2;
  return anim(S, S, c, c, 6, (L, f) => burst(L, f, c, c, big, rp));
}

/** Crystal Tide's hit: a purple burst on the enemy, and amethyst shards
 *  breaking off it and flying out, spinning away. Origin at the enemy's middle. */
function crystalHitAnim(): FxSheet {
  const S = 35, c = S / 2;
  const R = rng(461);
  const shards = Array.from({ length: 5 }, (_, i) => ({ a: -Math.PI / 2 + (i - 2) * 0.75 + (R() - 0.5) * 0.4, len: 4 + R() * 3, v: 3 + R() * 1.5 }));
  return anim(S, S, c, c, 7, (L, f) => {
    burst(L, f, c, c, false, f === 0 ? 'pink' : 'purple');
    if (f < 1) return;
    const fade = Math.max(0, 1 - (f - 1) / 6);
    for (const s of shards) {
      const r = s.v * f, x = c + Math.cos(s.a) * r, y = c + Math.sin(s.a) * r + f * f * 0.25; // they fall as they fly
      const spin = s.a + f * 0.9, dx = Math.cos(spin) * s.len / 2, dy = Math.sin(spin) * s.len / 2;
      L.line('purple', x - dx, y - dy, x + dx, y + dy, 1.8, 0.4, 1.15 * fade);
      L.line('pink', x - dx * 0.6, y - dy * 0.6, x + dx * 0.6, y + dy * 0.6, 0.7, 0.3, 1.05 * fade);
    }
  });
}

/* ---- Crystal Tide: big faceted amethyst crystals burst out of the ground
   in a wave rolling out in front of you (as far as Double Shot reaches), at
   mixed angles, a back row behind the front one; they hold, then shatter
   about a second later. The hits share the timing below, so they land as
   the wave reaches each enemy. ---- */

/** Frames in a Crystal Tide sheet. */
export const TIDE_FRAMES = 14;
/** The frame the wave front reaches `d` px out (0..TIDE_REACH). */
export const tideArrives = (d: number): number => 0.5 + 3.5 * Math.min(1, d / P.TIDE_REACH);
/** The frame the crystals start to shatter. */
const TIDE_BREAK = 9;
/** How deep the crystals' roots run below the ground line: the sheet is
 *  drawn behind the floor (drawfx UNDER_FX), so on flat ground the roots hide,
 *  and where the ground falls away ahead of you (a slope) they reach down to it. */
const TIDE_SINK = 24;
const TIDE_OX = 6, TIDE_W = TIDE_OX + 128 + 26, TIDE_BY = 72, TIDE_H = TIDE_BY + TIDE_SINK;

type Rgb = [number, number, number];
type Pt = [number, number];
interface TideCrystal { d: number; back: boolean; h: number; w: number; ang: number; tip: number }

/** How opaque a crystal is: the ones behind show through the ones in front. */
const CRYSTAL_ALPHA = 0.75;

/** Lay colour c over a frame's pixel at CRYSTAL_ALPHA (source-over). */
function blend(g: Grid, x: number, y: number, c: Rgb): void {
  const o = (y * g.w + x) * 4, da = g.px[o + 3] / 255, sa = CRYSTAL_ALPHA, oa = sa + da * (1 - sa);
  for (let k = 0; k < 3; k++) g.px[o + k] = (c[k] * sa + g.px[o + k] * da * (1 - sa)) / oa;
  g.px[o + 3] = Math.round(oa * 255);
}

/** Paint a convex polygon (see-through, at CRYSTAL_ALPHA) onto a frame, keeping to above the ground line. */
function fillPoly(g: Grid, pts: Pt[], c: Rgb, by: number): void {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(g.w - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(by, g.h - 1, Math.ceil(Math.max(...ys)));
  // the polygon's winding, so "inside" is the same side of every edge
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by2] = pts[(i + 1) % pts.length]; area += ax * by2 - bx * ay; }
  const sign = Math.sign(area) || 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    let inside = true;
    for (let i = 0; i < pts.length && inside; i++) {
      const [ax, ay] = pts[i], [bx, by2] = pts[(i + 1) % pts.length];
      if (((bx - ax) * (py - ay) - (by2 - ay) * (px - ax)) * sign < 0) inside = false;
    }
    if (!inside) continue;
    blend(g, x, y, c);
  }
}

/** A one-pixel line (a crystal's edge), above the ground line. */
function edge(g: Grid, a: Pt, b: Pt, c: Rgb, by: number): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
  for (let i = 0; i <= n; i++) {
    const x = Math.floor(a[0] + (b[0] - a[0]) * i / n), y = Math.floor(a[1] + (b[1] - a[1]) * i / n);
    if (x < 0 || y < 0 || x >= g.w || y > by || y >= g.h) continue;
    blend(g, x, y, c);
  }
}

const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
// the facets, lit from the upper left: the point's two faces, then the body's
// (amethyst: the sheet is drawn solid, not additively, see drawfx SOLID_FX)
const FACE_TIP_L: Rgb = [216, 172, 255], FACE_TIP_R: Rgb = [156, 98, 240];
const FACE_BODY_L: Rgb = [125, 64, 213], FACE_BODY_R: Rgb = [81, 30, 159];
const RIDGE: Rgb = [242, 218, 255], RIM: Rgb = [178, 121, 244];

/** One crystal, `lift` (0..1) of the way out of the ground, at brightness k:
 *  a six-sided column pointed at both ends (the root's short point shows
 *  where a crystal hangs off a platform's edge), its near faces split by a ridge. */
function crystalPoints(c: TideCrystal, lift: number): Record<string, Pt> {
  const bx = TIDE_OX + c.d, by = TIDE_BY, sink = c.h * (1 - lift);
  const sh = c.h * 0.6; // where the body meets the point
  const root = TIDE_SINK - 2, rs = root - c.w * 0.9; // the root's point, and where it starts
  const local: Record<string, Pt> = {
    bt: [c.tip * c.w * 0.5, root],
    bl: [-c.w, rs], br: [c.w, rs], m0: [-c.w * 0.2, rs],
    sl: [-c.w * 1.05, -sh], sr: [c.w * 1.05, -sh], v: [-c.w * 0.2, -sh + c.w * 0.5],
    t: [c.tip * c.w, -c.h],
  };
  const cos = Math.cos(c.ang), sin = Math.sin(c.ang);
  const at = (p: Pt): Pt => [bx + p[0] * cos - p[1] * sin, by + sink + p[0] * sin + p[1] * cos];
  return Object.fromEntries(Object.entries(local).map(([n, p]) => [n, at(p)])) as Record<string, Pt>;
}

/** The ridges down a crystal's near faces: the cross its facets meet in. */
const RIDGES = [['bt', 'm0'], ['m0', 'v'], ['v', 't'], ['sl', 'v'], ['v', 'sr']] as const;

function paintCrystal(g: Grid, c: TideCrystal, lift: number, k: number): void {
  const by = TIDE_H - 1, P2 = crystalPoints(c, lift);
  fillPoly(g, [P2.bl, P2.bt, P2.m0], dim(FACE_BODY_L, k * 0.8), by);
  fillPoly(g, [P2.m0, P2.bt, P2.br], dim(FACE_BODY_R, k * 0.8), by);
  fillPoly(g, [P2.bl, P2.m0, P2.v, P2.sl], dim(FACE_BODY_L, k), by);
  fillPoly(g, [P2.m0, P2.br, P2.sr, P2.v], dim(FACE_BODY_R, k), by);
  fillPoly(g, [P2.sl, P2.v, P2.t], dim(FACE_TIP_L, k), by);
  fillPoly(g, [P2.v, P2.sr, P2.t], dim(FACE_TIP_R, k), by);
  for (const [a, b] of [['bt', 'bl'], ['bl', 'sl'], ['sl', 't'], ['t', 'sr'], ['sr', 'br'], ['br', 'bt']] as const) edge(g, P2[a], P2[b], dim(RIM, k), by);
  for (const [a, b] of RIDGES) edge(g, P2[a], P2[b], dim(RIDGE, k), by);
}

/** How far out of the ground a crystal is, `t` frames after the wave reached it. */
const lift = (t: number): number => t < 0 ? 0 : t < 1 ? 0.45 : t < 2 ? 0.85 : 1;

/** Lay out a row of crystals over the reach. Near you they're small and all
 *  point away; they grow to full size quickly (by a third of the way out),
 *  and get more unruly the further out they stand, leaning every which way. */
function tideRow(seed: number, n: number, back: boolean, h: [number, number], w: [number, number]): TideCrystal[] {
  const R = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const d = 8 + (i + (back ? 0.5 : 0)) * (120 / n) + (R() * 6 - 3);
    const u = Math.max(0, d / P.TIDE_REACH);
    const size = 0.5 + 0.5 * Math.min(1, u / 0.33);
    const chaos = Math.min(1, Math.max(0, (u - 0.15) / 0.6));
    const away = 25 * DEG * (1 - chaos * 0.5);
    return {
      d, back,
      h: (h[0] + R() * (h[1] - h[0])) * size, w: (w[0] + R() * (w[1] - w[0])) * size,
      // never tipped past 45° either way, so each still reads as standing up
      ang: Math.max(-40 * DEG, Math.min(40 * DEG, away + (R() * 2 - 1) * 40 * DEG * chaos)), tip: R() * 0.6 - 0.3,
    };
  });
}

const DEG = Math.PI / 180;
/** The layout's seed: picked so the wave has no gaps along its length. */
const TIDE_SEED = 510;
/** The crystals, back row first. */
const TIDE_CRYSTALS: TideCrystal[] = [
  ...tideRow(TIDE_SEED, 7, true, [30, 42], [4.5, 6]),
  ...tideRow(TIDE_SEED + 1, 7, false, [24, 36], [4.5, 6.5]),
];

const tideBreakAt = (c: TideCrystal): number => TIDE_BREAK + (c.d / P.TIDE_REACH) * 1.5;
/** A crystal's growth on frame f, or null while it isn't standing. */
const standing = (c: TideCrystal, f: number): number | null => {
  const t = f - tideArrives(c.d);
  return t < 0 || f >= tideBreakAt(c) ? null : lift(t);
};

/** Crystal Tide's crystals: faces right; origin at your feet, so the wave
 *  runs from just ahead of you out to TIDE_REACH. Solid, see-through facets,
 *  drawn normally (not added as light, see drawfx SOLID_FX); its light lives
 *  in crystalTideGlow, drawn additively over it. */
function crystalTideAnim(): FxSheet {
  const sheet = anim(TIDE_W, TIDE_H, TIDE_OX, TIDE_BY, TIDE_FRAMES, () => undefined);
  sheet.frames.forEach((g, f) => {
    for (const c of TIDE_CRYSTALS) {
      const up = standing(c, f);
      if (up !== null) paintCrystal(g, c, up, c.back ? 0.7 : 1);
    }
  });
  return sheet;
}

/** Crystal Tide's light, added over the crystals: the ridge cross on each
 *  crystal glowing, the flash and dust as each bursts out, and the glints it
 *  shatters into. */
function crystalTideGlowAnim(): FxSheet {
  const sheet = anim(TIDE_W, TIDE_H, TIDE_OX, TIDE_BY, TIDE_FRAMES, (L, f) => {
    const R = rng(431 + f);
    for (const c of TIDE_CRYSTALS) {
      const x = TIDE_OX + c.d, t = f - tideArrives(c.d), b = f - tideBreakAt(c);
      // bursting out: a flash and a kick of dust at the base
      if (t >= 0 && t < 2) {
        L.disc(t < 1 ? 'pink' : 'purple', x, TIDE_BY - 2, 8 - t * 3, c.back ? 0.8 : 1.2);
        for (let k = 0; k < 3; k++) L.disc('dust', x + (R() * 2 - 1) * 8, TIDE_BY - R() * 3, 1.5 + R(), 0.8);
      }
      // standing: its ridges glow
      const up = standing(c, f);
      if (up !== null) {
        const P2 = crystalPoints(c, up);
        for (const [p, q] of RIDGES) L.line('purple', P2[p][0], P2[p][1], P2[q][0], P2[q][1], 1.3, 1.3, c.back ? 0.7 : 0.95);
      }
      // shattering: glints fly up and out from where it stood
      if (b >= 0 && b < 4) {
        const fade = 1 - b / 4;
        for (let k = 0; k < 5; k++) {
          const a = R() * Math.PI, r = 4 + b * 6 * (0.5 + R());
          L.spark(k ? 'purple' : 'pink', x + Math.cos(a) * r * (R() < 0.5 ? -1 : 1), TIDE_BY - c.h * 0.5 - Math.sin(a) * r, 1.1 * fade, k === 0);
        }
      }
    }
  });
  // nothing glows below the roots (the ridges start under them)
  for (const g of sheet.frames) g.px.fill(0, (TIDE_H - 1) * g.w * 4);
  return sheet;
}

/** Double Shot muzzle: a bright streak with teal crescents curling round the tip. Faces right. */
function muzzleAnim(): FxSheet {
  // kept tight to the bow: the origin is the muzzle, everything within ~16px of it
  const W = 22, H = 18, y = H / 2;
  return anim(W, H, 1, y, 6, (L, f) => {
    const R = rng(3 + f);
    const fade = f < 3 ? 1 : 1 - (f - 2) / 4;
    const head = 7 + f * 1.5;
    // twin streaks (dual shot), core brightest at the head
    L.line('cyan', 1, y - 2, head, y - 2, 0.3, 1.3, 1.2 * fade);
    L.line('cyan', 1, y + 2, head - 2, y + 2, 0.3, 1.1, 1.0 * fade);
    // crescents swirling round the muzzle
    const cx = 4 + f;
    L.ring('teal', cx, y, 3 + f * 0.5, 5 + f * 0.5, 1.2, 1.0 * fade, -1.4, 1.4);
    if (f >= 1) L.ring('teal', cx + 5, y, 2 + f * 0.4, 4 + f * 0.4, 1.0, 0.8 * fade, -1.3, 1.3);
    for (let i = 0; i < 3; i++) L.spark('cyan', cx + R() * 10, y - 6 + R() * 12, 0.9 * fade, i === 0);
  });
}

/** Frames in a launch flash (launchAnim). */
const LAUNCH_FRAMES = 5;

/** Double Shot / Bolt Flurry launch (#1402): one bolt flashing out of her
 *  repeater, one per strike, so a volley reads as its own number of shots.
 *  The bolt shoots out from the muzzle, its trail thinning as it goes, and
 *  fades on its own within the strike gap. Faces right; origin at the muzzle. */
function launchAnim(glow: RampName, core: RampName): FxSheet {
  const W = 30, H = 11, y = Math.floor(H / 2);
  return anim(W, H, 1, y, LAUNCH_FRAMES, (L, f) => {
    const R = rng(83 + f * 7);
    const fade = f < 2 ? 1 : 1 - (f - 1) / LAUNCH_FRAMES;
    const tip = 9 + f * 4.5, len = 8 + f * 1.5;
    // a kick of light at the repeater as the bolt leaves it
    if (f < 2) L.disc(core, 2 + f, y, 2.4 - f, 1.2);
    L.line(glow, Math.max(1, tip - len - 6), y, tip - len, y, 0.1, 0.7, 0.5 * fade); // the trail
    L.line(glow, tip - len, y, tip - 2, y, 0.3, 1.1, 1.15 * fade); // the shaft
    L.line(core, tip - len * 0.5, y, tip - 3, y, 0.2, 1.5, 0.6 * fade); // its hot core
    for (const s of [-1, 1]) L.line(glow, tip, y, tip - 3, y + s * 2, 0.5, 0.4, 1.1 * fade); // the barbs
    L.disc(core, tip - 1, y, 0.9, 1.3 * fade);
    if (f >= 1) L.spark(core, tip - 4 - R() * len, y + (R() < 0.5 ? -2 : 2), 0.8 * fade, f === 1);
  });
}

/** Gale Stream muzzle: a small green gust ring snapping open at the bow,
 *  with leaf-like sparks spun off it. Faces right; origin at the muzzle. */
function galeMuzzleAnim(): FxSheet {
  const W = 20, H = 18, y = H / 2;
  return anim(W, H, 1, y, 4, (L, f) => {
    const R = rng(41 + f), fade = 1 - f / 4, cx = 4 + f * 1.5;
    L.ring('lime', cx, y, 2 + f * 1.2, 3.5 + f * 1.6, 1.1, 1.1 * fade, -1.5, 1.5);
    L.line('green', 1, y, 6 + f * 3, y, 0.4, 1.2, 1.15 * fade);
    for (let i = 0; i < 3; i++) L.spark(i ? 'green' : 'lime', cx + 2 + R() * 9, y - 6 + R() * 12, 0.95 * fade, i === 0);
  });
}

/** Gale Stream shot: one green bolt with a twist of wind wrapped round it,
 *  whipping out to the target. Faces right; origin at the muzzle; drawn W px long
 *  (the shot's own length), so it is never stretched. */
function galeShotAnim(W: number): FxSheet {
  const H = 11, y = 5.5;
  const spans: [number, number][] = [[0, 0.55], [0.2, 1], [0.6, 1], [0.88, 1]];
  return anim(W, H, 0, y, spans.length, (L, f) => {
    const [a, b] = spans[f], fade = f < 2 ? 1 : 1 - (f - 1) / 3;
    const x0 = 1 + a * (W - 2), x1 = b * (W - 2);
    L.line('lime', x0, y, x1, y, 0.3, 1.3, 1.2 * fade);
    // the wind twisting round the bolt: a sine strand either side
    const wy = (x: number): number => y + Math.sin((x + f * 6) / 4) * 3.2;
    for (let x = x0; x < x1 - 2; x += 2) L.line('green', x, wy(x), x + 2, wy(x + 2), 0.5, 0.5, 0.75 * fade);
  }, 0.35);
}

/** Arrow projectile: a long thin glowing streak. Faces right; origin at the tip. */
function arrowAnim(): FxSheet {
  return anim(26, 7, 24, 3.5, 1, (L) => {
    L.line('cyan', 1, 3.5, 24, 3.5, 0.3, 1.4, 1.2);
    L.line('teal', 8, 3.5, 22, 3.5, 0.2, 2.2, 0.55);
  }, 0.35);
}

/** One crossbow bolt for a volley's sprite, its tip at (x, y), facing right:
 *  a glowing shaft `len` px long with a brighter core toward the front, a
 *  barbed head and a little fletch at the tail. */
function bolt(L: Light, glow: RampName, core: RampName, x: number, y: number, len: number): void {
  L.line(glow, x - len, y, x - 2, y, 0.3, 1.1, 1.1);
  L.line(core, x - len * 0.6, y, x - 3, y, 0.2, 1.7, 0.55);
  for (const s of [-1, 1]) {
    L.line(glow, x, y, x - 3, y + s * 2, 0.5, 0.4, 1.15); // the barbs
    L.line(glow, x - len + 3, y, x - len, y + s * 1.5, 0.4, 0.3, 0.6); // the fletch
  }
  L.disc(glow, x - 1, y, 0.9, 1.3);
}

/** One Double Shot strike: a single heavy cyan bolt with a speed trail
 *  fading out behind it, so each of the cast's strikes reads as its own shot
 *  as they fly out one after another. One frame. Faces right; origin at the tip. */
function strikeAnim(): FxSheet {
  const W = 34, H = 9, tip = W - 2, y = H / 2;
  return anim(W, H, tip, y, 1, (L) => {
    L.line('teal', 1, y, tip - 18, y, 0.1, 0.9, 0.5); // the trail, thinning to nothing
    bolt(L, 'cyan', 'teal', tip, y, 22);
  }, 0.35);
}

/** Frames in the Wind Arrows shot's looping twist (windAnim). */
const WIND_FRAMES = 4;

/** Wind Arrows shot: a pale phantom arrow (shaft, barbed head and fletching)
 *  with a ribbon of teal wind spiralling round it, the twist turning a quarter
 *  each frame so it corkscrews as it flies. Loops (see drawShot). Faces right;
 *  origin at the tip. */
function windAnim(): FxSheet {
  const W = 36, H = 13, tip = W - 2, y = H / 2;
  return anim(W, H, tip, y, WIND_FRAMES, (L, f) => {
    // the arrow: a thin pale shaft, a barbed head, two fletches at the tail
    L.line('sky', 9, y, tip - 3, y, 0.4, 0.8, 1.1);
    L.line('sky', tip, y, tip - 5, y - 3, 0.6, 0.5, 1.2);
    L.line('sky', tip, y, tip - 5, y + 3, 0.6, 0.5, 1.2);
    L.disc('sky', tip - 1, y, 1.2, 1.3);
    for (const s of [-1, 1]) L.line('sky', 13, y, 9, y + s * 3, 0.4, 0.4, 0.8);
    // the wind: two strands of a helix, the near one brighter, widening and
    // fading toward the tail
    const phase = (f / WIND_FRAMES) * Math.PI * 2;
    for (let x = 1; x < tip - 4; x += 1) {
      const k = 1 - x / (tip - 4), amp = 1.5 + k * 3.5;
      for (const off of [0, Math.PI]) {
        const a = x * 0.4 - phase + off, near = Math.cos(a) > 0;
        L.disc('teal', x, y + Math.sin(a) * amp, 0.8, (near ? 1.25 : 0.5) * (1 - k * 0.45));
      }
    }
  }, 0.4);
}

/** Wind Arrows hit: a little whirlwind. Three teal arcs spin out from the
 *  point of impact and fade, shedding pale motes. Faces right; origin at the hit. */
function windHitAnim(): FxSheet {
  const S = 30, c = S / 2, n = 6;
  return anim(S, S, c, c, n, (L, f) => {
    const R = rng(71 + f), fade = 1 - f / n, spin = f * 0.9;
    if (f < 2) L.disc('sky', c, c, 3 - f, 1.3);
    for (let i = 0; i < 3; i++) {
      const a0 = spin + (i / 3) * Math.PI * 2, rad = 3 + f * 1.9;
      arc(L, 'teal', c, c, rad, rad * 0.8, 1.1, 1.1 * fade, a0, a0 + 1.6);
    }
    if (f >= 1) for (let i = 0; i < 4; i++) {
      const a = R() * Math.PI * 2, d = 4 + f * 2 + R() * 3;
      L.spark('sky', c + Math.cos(a) * d, c + Math.sin(a) * d * 0.8, 0.9 * fade, i === 0);
    }
  });
}

/** A pet warping back to you: a blue circle expands from where it appears
 *  and fades, a bright core blinking out at its start. Origin at the centre. */
function petWarpAnim(): FxSheet {
  const S = 32, c = S / 2, n = 7;
  return anim(S, S, c, c, n, (L, f) => {
    const fade = 1 - f / n, rad = 2 + f * 2;
    if (f < 2) L.disc('sky', c, c, 3 - f, 1.3);
    L.ring('sky', c, c, rad, rad, 1.2, 1.2 * fade);
  });
}

/** Double Shot tracer: twin streaks whipping out from the bow across
 *  the range. Faces right; origin at the muzzle; drawn W px long (the shot's
 *  own length), so it is never stretched. */
function tracerAnim(W: number): FxSheet {
  const H = 9, y = 4.5;
  // [tail, head] of each streak per frame, as fractions of W
  const spans: [number, number][] = [[0, 0.45], [0.1, 1], [0.45, 1], [0.75, 1], [0.92, 1]];
  return anim(W, H, 0, y, spans.length, (L, f) => {
    const [a, b] = spans[f], fade = f < 2 ? 1 : 1 - (f - 1) / 4;
    L.line('cyan', 1 + a * (W - 2), y - 1.5, b * (W - 2), y - 1.5, 0.3, 1.1, 1.1 * fade);
    // the second shot trails slightly behind the first
    L.line('teal', 1 + Math.max(0, a - 0.08) * (W - 2), y + 1.5, Math.max(0.1, b - 0.08) * (W - 2), y + 1.5, 0.3, 1.0, 0.95 * fade);
  }, 0.35);
}

/** Trefoil Tempest: a white-hot whip of energy lashes out of you and ties a
 *  trefoil knot across the whole area: it leaps forward and up, curls over
 *  the top lobe and drops back through its own first leg, swings round the
 *  low lobe far ahead, cuts back across the middle and loops round the lobe
 *  behind you, home. Every lobe turns the same way. The line itself stays
 *  thin and bright; behind its head it bursts into a ragged pink flame
 *  fringe, and red needles shoot down out of it. On the ground (air false)
 *  the needles stab all the way down to the floor and the low lobe strikes
 *  it in a lavender splash; in midair (air true) they are short shards
 *  falling free, the splash is a full ring in the air, and the sheet has
 *  clear room on every side so nothing is cut off. Faces right (each lobe
 *  turning counterclockwise; clockwise once mirrored to face left); origin
 *  at your feet. */
function tempestAnim(air: boolean): FxSheet {
  // in midair the knot sits DY down a taller sheet, with clear room on every
  // side, and your feet just under its start; on the ground your feet (and
  // the floor) are at the sheet's bottom
  const W = 171, H = air ? 120 : 96, OX = 50, DY = air ? 12 : 0, FEET = air ? 83 + DY + 10 : H - 3, n = 13;
  // the knot, as points a Catmull-Rom spline runs through: the leap (0-4),
  // the top lobe (4-10), the low lobe far ahead (10-15), back across the
  // middle (15-18), the lobe behind you (18-22)
  const P: [number, number][] = [
    [OX, 83], [73, 73], [96, 54], [110, 31], [118, 13], [110, 7], [94, 8], [88, 23],
    [92, 39], [99, 56], [110, 72], [129, 86], [147, 77], [155, 59], [148, 42], [131, 34],
    [105, 27], [78, 25], [45, 28], [23, 39], [16, 56], [24, 73], [40, 83],
  ].map(([x, y]) => [x, y + DY] as [number, number]);
  const END = P.length - 1;
  const path = (u: number): [number, number] => {
    const i = Math.max(0, Math.min(END - 1, Math.floor(u))), t = Math.max(0, Math.min(1, u - i));
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(END, i + 2)];
    const c = (k: 0 | 1): number => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t
      + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t);
    return [c(0), c(1)];
  };
  // where the whip's head is each frame (home on frame 10), and where its
  // tail has burnt away to
  const HEAD = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, END, END, END];
  const TAIL = [0, 0, 0, 0, 0, 2, 4, 6, 8, 10, 13, 16, 19.5];
  const frameAt = (u: number): number => HEAD.findIndex((h) => h >= u);
  // the needles, shot down out of the whip as its head passes: on the
  // ground they stab down to the floor (reaching part of the way up from
  // it); in midair they are shards falling free (len long, falling v a frame)
  const R0 = rng(61), needles: { u: number; dx: number; reach: number; len: number; v: number; ramp: RampName }[] = [];
  const stab = (u0: number, u1: number, count: number): void => {
    for (let i = 0; i < count; i++) needles.push({
      u: u0 + (u1 - u0) * ((i + R0()) / count), dx: -(0.04 + R0() * 0.18), // all leaning forward at the top
      reach: 0.55 + R0() * 0.45, ramp: (['red', 'red', 'orange', 'pink'] as RampName[])[Math.floor(R0() * 4)],
      len: air ? 9 + R0() * 10 : 0, v: air ? 4 + R0() * 3 : 0, // (drawn only in midair; the ground look keeps its own random draws)
    });
  };
  stab(1, 21, 72);
  // the lavender burst where the low lobe whips round: a full ring in the
  // air, or a splash up off the floor
  const burst = (L: Light, x: number, y: number, age: number, R: () => number): void => {
    if (age < 0 || age > 4) return;
    const g = age / 4, I = 1.4 * (1 - g * 0.6);
    if (!air) {
      L.ring('purple', x, FEET, 7 + g * 14, 3 + g * 6, 1.8 - g * 0.6, I, -Math.PI, 0);
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * (0.08 + 0.84 * R()), d = 6 + g * 10 + R() * 8;
        L.line('purple', x, FEET - 1, x + Math.cos(a) * d, FEET - 1 + Math.sin(a) * d * 1.3, 1.8, 0.2, I);
      }
      if (age < 2) L.disc('purple', x, FEET - 2, 5 - age * 2, 1.5);
      return;
    }
    L.ring('purple', x, y, 6 + g * 10, 4 + g * 7, 1.8 - g * 0.6, I);
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * 2 * (i + R()) / 10, d = 5 + g * 8 + R() * 6;
      L.line('purple', x, y, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 1.6, 0.2, I);
    }
    if (age < 2) L.disc('purple', x, y, 4 - age * 1.5, 1.5);
  };
  return anim(W, H, OX, FEET, n, (L, f) => {
    const R = rng(611 + f), head = HEAD[f], tail = TAIL[f];
    const STEPS = Math.ceil((head - tail) * 12);
    for (let k = 0; k < STEPS; k++) {
      const u0 = tail + (head - tail) * (k / STEPS), u1 = tail + (head - tail) * ((k + 1) / STEPS);
      const [x0, y0] = path(u0), [x1, y1] = path(u1);
      const age = head - u0;                       // how long ago the head passed here, in course points
      const burn = Math.min(1, (u0 - tail) / 0.8);  // the tail end crumbling away
      const fresh = Math.max(0, 1 - age / 2.5);     // the line is brightest just behind the head
      // the whip line: thin and white-hot, a little fatter right behind the head
      L.line('pink', x0, y0, x1, y1, 1.6 + fresh * 1.8, 1.6 + fresh * 1.8, (0.6 + fresh * 0.4) * burn);
      L.line('pink', x0, y0, x1, y1, 0.4 + fresh * 0.7, 0.4 + fresh * 0.7, (1.2 + fresh * 0.5) * burn);
      // the flame fringe: torn tongues that flare up as the line ages, on
      // the outside of the turn (its underside along the top)
      const flare = Math.min(1, Math.max(0, (age - 0.4) / 1.4)) * burn;
      if (flare > 0.05) {
        const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1;
        let nx = -dy / d, ny = dx / d;
        if (ny < 0) { nx = -nx; ny = -ny; }
        // a mass of torn tongues, a few long ones licking well out, swept back
        const len = (3 + R() * (R() < 0.35 ? 13 : 6)) * flare, lean = -(1 + R() * 4);
        L.line('pink', x0, y0, x0 + nx * len + dx / d * lean, y0 + ny * len + dy / d * lean, 2.6 * flare, 0.2, 1.25 * flare);
        if (k % 3 === 0) L.line('pink', x0, y0, x0 - nx * len * 0.4, y0 - ny * len * 0.4, 1.8 * flare, 0.2, 1.0 * flare);
        if (R() < 0.25) L.disc('purple', x0 + nx * len * 0.6, y0 + ny * len * 0.6, 2.5 * flare, 0.6 * flare);
      }
    }
    // the white-hot head, while it flies
    if (head < END) {
      const [hx, hy] = path(head);
      L.disc('pink', hx, hy, 2.2, 1.8);
      L.spark('pink', hx, hy, 1.1, true);
    }
    // the needles: each shot down from where the head passed, lingering a
    // few frames as they fade
    for (const nd of needles) {
      const at = frameAt(nd.u), age = f - at;
      if (at < 0 || age < 0 || age > 4) continue;
      if (!air) {
        // stabbed down to the floor
        const [sx, sy] = path(nd.u), span = FEET - sy - 4;
        if (span < 6) continue;
        const len = span * nd.reach * (age === 0 ? 0.6 : 1), top = FEET - len, I = age < 2 ? 1.3 : 1.3 * (1 - (age - 1) / 4);
        L.line(nd.ramp, sx + (top - sy) * nd.dx, top, sx + (FEET - sy) * nd.dx, FEET, 0.2, 0.9, I);
        continue;
      }
      // falling free, tapered to a point at both ends
      const [sx, sy] = path(nd.u), top = sy + 2 + age * nd.v;
      const tip = Math.min(H - 5, top + nd.len * (age === 0 ? 0.6 : 1)), mid = (top + tip) / 2;
      if (tip - top < 3) continue;
      const I = age < 2 ? 1.3 : 1.3 * (1 - (age - 1) / 4), xAt = (y: number): number => sx + (y - sy) * nd.dx;
      L.line(nd.ramp, xAt(top), top, xAt(mid), mid, 0.2, 0.8, I);
      L.line(nd.ramp, xAt(mid), mid, xAt(tip), tip, 0.8, 0.2, I);
    }
    burst(L, P[11][0], P[11][1], f - frameAt(11), R);
  });
}

/** Cyclone Sweep: a storm of blades whirling round you out to the sweep's
 *  full reach (SPIN_R). Three thick crescents with white-hot leading edges
 *  turn a turn and a half, wind streaks race round with them, a shockwave
 *  ring bursts out to the edge of the reach, and sparks fling off the rim.
 *  Origin at your feet (the whirl is centred on your middle). */
function spinAnim(rp: RampName = 'red', wind: RampName = 'orange'): FxSheet {
  const RX = 44, RY = 34, W = RX * 2 + 10, H = RY * 2 + 10, cx = W / 2, cy = H / 2, MID = 12, N = 8;
  return anim(W, H, cx, cy + MID, N, (L, f) => {
    const R = rng(71 + f), t = f / N, fade = f < 5 ? 1 : 1 - (f - 4) / 4;
    const grow = Math.min(1, (f + 1) / 3); // the whirl flares out to full size over the first frames
    // the blades: each a stack of arcs, thickest and brightest at the front
    for (let b = 0; b < 3; b++) {
      const head = -Math.PI / 2 + t * Math.PI * 3 + b * (Math.PI * 2 / 3);
      const rx = RX * (0.55 + 0.4 * grow), ry = RY * (0.55 + 0.4 * grow);
      for (let k = 0; k < 4; k++) {
        const a1 = head - k * 0.32, kx = 1 - k * 0.07;
        arc(L, k < 2 ? rp : wind, cx, cy, rx * kx, ry * kx, 3.2 - k * 0.6, (1.3 - k * 0.22) * fade, a1 - 0.9 + k * 0.1, a1);
      }
      // the leading edge: a hot streak from the rim inward
      const ex = Math.cos(head), ey = Math.sin(head);
      L.line(rp, cx + ex * rx * 0.45, cy + ey * ry * 0.45, cx + ex * rx, cy + ey * ry, 0.8, 2.4, 1.25 * fade);
    }
    // wind streaks racing round between the blades
    for (let i = 0; i < 6; i++) {
      const a = t * Math.PI * 3.6 + i * 1.05 + R() * 0.3, k = 0.35 + R() * 0.45;
      arc(L, wind, cx, cy, RX * k, RY * k, 1.4, 1.0 * fade, a - 1.0, a);
    }
    // the shockwave: bursts out to the reach, then thins away
    if (f >= 1 && f <= 5) {
      const g = (f - 1) / 4;
      L.ring(rp, cx, cy, RX * (0.7 + 0.3 * g), RY * (0.7 + 0.3 * g), 2.2 - g, 1.1 * (1 - g * 0.7));
    }
    // the eye of the storm
    L.disc(rp, cx, cy, (f < 3 ? 8 : 6) * fade + 1, 1.0 * fade);
    // sparks flung off the rim
    for (let i = 0; i < 8; i++) {
      const a = R() * Math.PI * 2, d = 0.85 + R() * 0.2;
      L.spark(i % 3 ? rp : wind, cx + Math.cos(a) * RX * d, cy + Math.sin(a) * RY * d, 0.95 * fade, i < 3);
    }
  });
}

/** One arm of a spiral from the core outward: `turn` radians of sweep from
 *  angle a0, its radius growing from r0 to r1 (squashed to the body's
 *  height by `tall`), thick and bright at the core, thinning to its tip. */
function spiralArm(L: Light, rp: RampName, cx: number, cy: number, a0: number, turn: number, r0: number, r1: number, tall: number): void {
  const steps = 18;
  const at = (t: number): [number, number] => {
    const a = a0 + t * turn, r = r0 + t * (r1 - r0);
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * tall];
  };
  for (let k = 0; k < steps; k++) {
    const t0 = k / steps, t1 = (k + 1) / steps, [x0, y0] = at(t0), [x1, y1] = at(t1);
    L.line(rp, x0, y0, x1, y1, 1.7 - t0 * 1.1, 1.7 - t1 * 1.1, 1.25 - t0 * 0.5);
  }
}

/** Cyclone Sweep's whirl, drawn in place of the archer while the sweep
 *  plays: a body-sized vortex of three spiral arms wound out of a white-hot
 *  core, trailing as they turn round it frame by frame so the spin is in the
 *  art. Origin at the middle (the archer's body middle). */
function cycloneAnim(): FxSheet {
  const W = 36, H = 40, c = W / 2, m = H / 2, ARMS = 3, TURN = -Math.PI * 1.3, TALL = 1.15;
  return anim(W, H, c, m, CYCLONE_FRAMES, (L, f) => {
    const R = rng(131 + f), spin = (f / CYCLONE_FRAMES) * (Math.PI * 2 / ARMS);
    L.disc('red', c, m, 4.5, 1.3); // the white-hot core
    for (let b = 0; b < ARMS; b++) {
      const a0 = spin + b * (Math.PI * 2 / ARMS);
      spiralArm(L, 'red', c, m, a0, TURN, 2, 15, TALL);
      // the arm's tip flung off as an orange spark
      const tip = a0 + TURN;
      L.spark('orange', c + Math.cos(tip) * 16, m + Math.sin(tip) * 16 * TALL, 0.9, b === 0);
    }
    for (let i = 0; i < 2; i++) { const a = R() * 6.28, d = 6 + R() * 8; L.spark('orange', c + Math.cos(a) * d, m + Math.sin(a) * d * TALL, 0.7); }
  });
}

/** A ground flash where a light column lands: a flat burst along the ground
 *  and a ring spreading out from it, `age` frames after it starts (4 frames). */
function groundFlash(L: Light, rp: RampName, bx: number, by: number, age: number, reach: number): void {
  if (age < 0 || age >= 4) return;
  const k = age / 4, len = reach * (0.5 + k * 0.5), I = 1.25 * (1 - k);
  L.line(rp, bx, by, bx - len, by, 3.5 * (1 - k) + 1, 0.5, I);
  L.line(rp, bx, by, bx + len, by, 3.5 * (1 - k) + 1, 0.5, I);
  L.ring(rp, bx, by, reach * (0.4 + k * 0.6), 2 + k * 2, 1.3, 0.9 * (1 - k));
}

/** A column of golden light at the player's feet: a soft outer glow round a
 *  beam with a white-hot core, shooting up over the first frames, a ground
 *  flash where it lands, gold rings rising up it and gold/lime sparkles. The
 *  job upgrade's column (`job`) is the same a tier up, and adds green rings
 *  spreading outward, green sparks spiralling up round it and a second
 *  ground flash halfway through. Origin at the feet. */
function lightColumnAnim(W: number, H: number, n: number, job: boolean): FxSheet {
  const bx = W / 2, by = H - 6, reach = H - 12, half = W * 0.2, hold = Math.round(n * 0.6);
  return anim(W, H, bx, by, n, (L, f) => {
    const R = rng((job ? 311 : 77) + f), rise = Math.min(1, (f + 1) / 3);
    const fade = f < hold ? 1 : 1 - (f - hold + 1) / (n - hold + 1);
    const top = by - rise * reach;
    L.line('gold', bx, by, bx, top, half, half * 0.6, 0.62 * fade); // the soft outer glow
    L.line('gold', bx, by, bx, top, half * 0.6, half * 0.3, 0.95 * fade); // the beam
    L.line('gold', bx, by, bx, top, 3, 1.2, 1.35 * fade); // the white-hot core
    groundFlash(L, 'gold', bx, by, f, W * 0.45);
    // gold rings rising up the column
    const rings = job ? 3 : 2, period = 9;
    for (let k = 0; k < rings; k++) {
      const g = ((f + k * period / rings) % period) / period;
      L.ring('gold', bx, by - g * reach * 0.6, half + g * half * 1.4, 2 + g * 3, 1.3, (1 - g) * 0.95 * fade);
    }
    for (let i = 0; i < 8; i++) L.spark(i % 2 ? 'gold' : 'lime', bx - half * 1.8 + R() * half * 3.6, by - 8 - R() * reach * rise, 0.9 * fade, i === 0);
    if (!job) return;
    groundFlash(L, 'green', bx, by, f - Math.round(n / 2), W * 0.48);
    // green rings spreading outward from the column, one after another up it
    for (let k = 0; k < 3; k++) {
      const age = f - 2 - k * 3;
      if (age < 0 || age >= 7) continue;
      const g = age / 7, r = half + g * W * 0.36;
      L.ring('green', bx, by - reach * (0.2 + k * 0.25), r, r * 0.28, 1.3, (1 - g) * 1.1 * fade);
    }
    // green sparks spiralling up round the column, bright as they pass in front
    for (let j = 0; j < 8; j++) {
      const climb = ((f * 0.12 + j / 8) % 1), a = j * Math.PI / 4 + f * 0.9;
      const x = bx + Math.cos(a) * (half * 1.1 + climb * 3), y = by - 6 - climb * reach * rise;
      const front = Math.sin(a) > 0;
      L.spark('green', x, y, (front ? 1.2 : 0.7) * fade, front);
    }
  });
}

/** Aqua Barrier (passive): a glossy shield bubble around the archer that gently
 *  wobbles, a gloss arc and glint up on its left. Loops; origin at her feet. */
function bubbleAnim(): FxSheet {
  // room on every side for the rim at its widest wobble (it dips a few px below her feet)
  const W = 34, H = 40, cx = W / 2, by = H - 7, cy = by - 12;
  return anim(W, H, cx, by, 8, (L, f, n) => {
    const w = Math.sin((f / n) * Math.PI * 2) * 0.7;
    const rx = 12.5 + w, ry = 15 - w;
    L.ring('sky', cx, cy, rx, ry, 1.4, 0.6);
    arc(L, 'cyan', cx, cy, rx - 3, ry - 3, 1.2, 0.8, -2.7, -1.9);
    L.spark('cyan', cx - rx * 0.45, cy - ry * 0.62, 0.9);
  }, 0.25);
}

/** Rush Toss: a spiral horn of light erupting from the ground, dust at its base. Origin at the base.
 *  `hue`/`rim` colour the horn and its wings (the Talon Dive's landing is yellow). */
function rushAnim(hue: RampName = 'cyan', rim: RampName = 'teal'): FxSheet {
  const W = 30, H = 52, bx = W / 2, by = H - 4;
  return anim(W, H, bx, by, 8, (L, f) => {
    const R = rng(11 + f);
    if (f === 0) {
      // a pillar of light shoots up first
      L.line(hue, bx, by, bx, 6, 3.5, 1, 0.9);
      L.ring(hue, bx, by, 9, 2.5, 1.5, 0.6);
      return;
    }
    const fade = f < 5 ? 1 : 1 - (f - 4) / 4;
    const tip = 4 + Math.max(0, 3 - f) * 3, base = by - 6, top = tip;
    // the horn: a cone with spiral bands
    for (let yy = top; yy <= base; yy++) {
      const t = (yy - top) / (base - top);            // 0 tip → 1 base
      const half = 0.6 + t * 5.2;
      for (let xx = -Math.ceil(half); xx <= Math.ceil(half); xx++) {
        const edge = 1 - Math.abs(xx) / (half + 0.5);
        if (edge <= 0) continue;
        const band = 0.55 + 0.45 * Math.sin(yy * 0.9 + xx * 0.7 - f * 1.2); // spiral stripes
        L.disc(hue, bx + xx + 0.5, yy + 0.5, 0.9, fade * (0.45 + edge * 0.75 * band));
      }
    }
    L.line(hue, bx, top, bx, base, 0.2, 1.1, 1.1 * fade);      // bright spine
    // swept-back "wings" at the hilt
    L.ring(rim, bx - 5, base - 1, 5, 4, 1.2, 0.9 * fade, -0.4, 1.6);
    L.ring(rim, bx + 5, base - 1, 5, 4, 1.2, 0.9 * fade, 1.5, 3.14);
    // dust puffs spreading at the base
    const spread = 4 + f * 2.2, dfade = Math.max(0, 1 - f / 7);
    for (let i = 0; i < 7; i++) {
      const sx = bx + (R() * 2 - 1) * spread, sy = by - R() * 3;
      L.disc('dust', sx, sy, 1.5 + R() * 1.5, 0.9 * dfade);
    }
  }, 0.4);
}

/** Rush Toss's strike: the streak slams in and erupts upward as a white-hot
 *  horn with a blue body, flaring sideways along the ground. Origin at the ground. */
function tossStrikeAnim(): FxSheet {
  const W = 44, H = 64, bx = W / 2, by = H - 4;
  return anim(W, H, bx, by, 8, (L, f) => {
    const R = rng(13 + f);
    const fade = f < 4 ? 1 : 1 - (f - 3) / 5;
    // the flare along the ground: the streak's heat spilling both ways
    const flare = Math.max(0, 1 - f / 4);
    if (flare > 0) {
      L.line('cyan', bx - 6 - f * 4, by - 2, bx, by - 3, 0.3, 4 * flare + 1, 1.3);
      L.line('cyan', bx, by - 3, bx + 8 + f * 5, by - 2, 4 * flare + 1, 0.3, 1.3);
    }
    if (f === 0) {
      L.line('cyan', bx, by - 2, bx, 8, 5, 1.5, 1.35); // the pillar shoots up first
      return;
    }
    // the horn: white-hot spine, blue body, tapering to a point that rises
    const tip = 4 + Math.max(0, 3 - f) * 4, base = by - 4, half = TOSS_THICK / 2 * (f < 3 ? 1 : 0.85);
    L.line('cyan', bx, tip, bx, base, 0.5, half, 1.4 * fade);
    // spiral bands winding up it
    for (let k = 0; k < 4; k++) {
      const yy = base - ((k * 12 + f * 4) % (base - tip)), w = half * (yy - tip) / (base - tip);
      L.line('sky', bx - w, yy + 2, bx + w, yy - 2, 0.6, 0.6, 1.0 * fade);
    }
    // swept-back wings at the hilt
    L.ring('cyan', bx - 7, base - 1, 6, 5, 1.3, 1.0 * fade, -0.4, 1.6);
    L.ring('cyan', bx + 7, base - 1, 6, 5, 1.3, 1.0 * fade, 1.5, 3.14);
    // embers thrown up with the toss
    for (let i = 0; i < 5; i++) L.spark('cyan', bx + (R() * 2 - 1) * 14, base - 6 - R() * (base - tip) * (0.4 + f / 10), 1.1 * fade, i < 2);
    // dust spreading at the base
    const spread = 6 + f * 2.5, dfade = Math.max(0, 1 - f / 7);
    for (let i = 0; i < 7; i++) L.disc('dust', bx + (R() * 2 - 1) * spread, by - R() * 3, 1.5 + R() * 1.5, 0.9 * dfade);
  }, 0.5);
}

/** Skyward Assault strike: a white-blue crescent swoosh that sweeps and thins. Faces right. */
function swooshAnim(rp: RampName = 'cyan'): FxSheet {
  const W = 30, H = 30, c = W / 2;
  return anim(W, H, c, c, 4, (L, f) => {
    const R = rng(21 + f);
    const fade = 1 - f / 4, a0 = -2.2 + f * 0.35, a1 = 0.6 + f * 0.35;
    L.ring(rp, c - 3, c, 10, 12, 1.8 - f * 0.3, 1.15 * fade, a0, a1);
    L.ring(rp, c - 5, c + 1, 8, 10, 1.0, 0.7 * fade, a0 + 0.3, a1 - 0.2);
    for (let i = 0; i < 3; i++) L.spark(rp, c + R() * 12 - 2, c - 8 + R() * 16, 0.8 * fade);
  });
}

/** Skyward Assault's leap: a big crescent hooking up from her feet round
 *  the front and over her head, a spray off the ground where she kicked off,
 *  and a wind streak up her path. Faces right; origin at her feet where she left. */
function assaultRiseAnim(): FxSheet {
  const W = 72, H = 128, ox = 24, oy = H - 10, N = 7;
  const cx = ox + 8, cy = oy - 54, rx = 28, ry = 54;
  return anim(W, H, ox, oy, N, (L, f) => {
    const R = rng(151 + f), p = Math.min(1, (f + 1) / 3), fade = f < 4 ? 1 : 1 - (f - 3) / 4;
    // the head sweeps from by her feet round the front to over the top
    crescent(L, 'sky', 'cyan', cx, cy, rx, ry, Math.PI / 2 + 0.2 - p * (Math.PI + 0.3), 0.6 + p * 1.9, -1, fade, 5);
    // her path up: a long lance from the ground
    lance(L, 'cyan', ox, oy, ox + 2, oy - 64 * p, 2.4, 0.9 * fade);
    if (f < 4) groundSpray(L, R, ox, oy, f / 4, 9, 18);
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + R() * Math.PI, d = 0.9 + R() * 0.25;
      L.spark('sky', cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 0.9 * fade, i < 2);
    }
  });
}

/** One of Skyward Assault's strikes in the air: lances of light crossing
 *  at the strike point, a big star glint where they meet with a long streak
 *  through it, then a crescent whipping round the glint. `k` scales it: the
 *  full bang (1) plays in the air ahead when a strike finds nobody, and a
 *  smaller one (0.5) on each enemy it strikes, so a crowd doesn't drown in
 *  overlapping bangs. Faces right; origin at the strike point. */
function assaultBangAnim(k = 1): FxSheet {
  const W = Math.round(96 * k), H = Math.round(72 * k), c = W / 2, m = H / 2, N = 6;
  const w = Math.max(0.6, k); // strokes thin less than the shape shrinks, so the small one stays bold
  return anim(W, H, c, m, N, (L, f) => {
    const R = rng(171 + f), fade = f < 3 ? 1 : 1 - (f - 2) / 4;
    // two lances crossing at the strike, stabbing in from up-back and down-back
    if (f < 3) {
      const g = Math.min(1, (f + 1) / 2) * k;
      lance(L, 'sky', c - 34 * g, m - 24 * g, c + 30 * g, m + 18 * g, 2.6 * w, 1.2);
      lance(L, 'cyan', c - 30 * g, m + 20 * g, c + 28 * g, m - 22 * g, 2.0 * w, 1.0);
    }
    // the bang: a long horizontal streak and a star glint
    if (f >= 1 && f < 4) {
      const g = f === 1 ? 1 : f === 2 ? 0.8 : 0.45;
      lance(L, 'sky', c - 46 * g * k, m, c + 46 * g * k, m, 2.4 * w, 1.2 * g);
      glint(L, 'sky', c, m, 16 * g * k, 12 * g * k, 1.2);
    }
    // a crescent whipping round the glint
    if (f >= 2) {
      const t = (f - 2) / 3;
      crescent(L, 'sky', 'cyan', c, m, 20 * k, 13 * k, -0.4 + t * 2.4, 1.6 * w, 1, fade, 3);
    }
    for (let i = 0; i < 7; i++) {
      const a = R() * Math.PI * 2, d = (8 + f * 4 + R() * 8) * k;
      L.spark(i % 3 ? 'sky' : 'cyan', c + Math.cos(a) * d * 1.4, m + Math.sin(a) * d, 0.9 * fade, i < 2);
    }
  });
}

/** Skyward Assault's last strike: lances of light driving down and ahead
 *  from her into the ground, a star where they leave her, and a spray of
 *  streaks and dust thrown up where they land, settling. Faces right;
 *  origin on the ground where they land; she is `up` px above, `back` px behind. */
function assaultDropAnim(): FxSheet {
  const W = 84, H = DROP_UP + 32, ox = DROP_BACK + 14, oy = H - 10, N = 8;
  const sx = ox - DROP_BACK, sy = oy - DROP_UP;
  return anim(W, H, ox, oy, N, (L, f) => {
    const R = rng(191 + f), fade = f < 4 ? 1 : 1 - (f - 3) / 5;
    // the lances: a fan from her down into the ground, reaching it by frame 1
    if (f < 4) {
      const k = Math.min(1, (f + 1) / 2), I = f < 2 ? 1.2 : 0.8;
      for (const [dx, w] of [[-8, 1.4], [0, 3], [7, 1.8], [14, 1.2]] as const) {
        lance(L, dx ? 'cyan' : 'sky', sx, sy, sx + (ox + dx - sx) * k, sy + (oy - sy) * k, w, I * fade);
      }
      if (f < 2) glint(L, 'sky', sx, sy, 12, 9, 1.1);
    }
    // the impact: a flash, then the spray settling into dust
    if (f >= 1) {
      const g = (f - 1) / (N - 1);
      if (f < 3) L.disc('sky', ox, oy - 2, 6 - f, 1.3);
      groundSpray(L, R, ox, oy, g, 11, 28);
    }
  });
}

/** A Skyward Assault hit on an enemy: a white flash with a crescent
 *  orbiting it, a spiky star, then the crescent's fading arc and specks. */
function assaultHitAnim(): FxSheet {
  const S = 44, c = S / 2;
  return anim(S, S, c, c, 6, (L, f) => {
    const R = rng(211 + f), fade = f < 2 ? 1 : 1 - (f - 1) / 5;
    if (f < 2) L.disc('sky', c, c, f === 0 ? 7 : 5, 1.35);
    if (f >= 1 && f < 3) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + f * 0.3, l = (f === 1 ? 17 : 12) * (i % 2 ? 0.55 : 1);
        lance(L, 'sky', c, c, c + Math.cos(a) * l, c + Math.sin(a) * l, 1.6, 1.15);
      }
    }
    crescent(L, 'sky', 'cyan', c, c, 13 + f, 9 + f * 0.6, 2.2 + f * 0.7, 1.4, 1, fade, 2.4);
    for (let i = 0; i < 6; i++) {
      const a = R() * Math.PI * 2, d = 5 + f * 3 + R() * 6;
      L.spark('cyan', c + Math.cos(a) * d, c + Math.sin(a) * d, 0.85 * fade);
    }
  });
}

/** Rising Arrows: a volley of yellow-green arrows raining down onto the target,
 *  spiky gold impacts, a flat green crescent swirl and dust. Origin at the base. */
function rainAnim(): FxSheet {
  const W = 40, H = 64, bx = W / 2, by = H - 6;
  const cols = [-7, 3, -2, 8, -10, 5]; // streak x offsets
  return anim(W, H, bx, by, 8, (L, f) => {
    const R = rng(31 + f);
    const fade = f < 5 ? 1 : 1 - (f - 4) / 4;
    // arrows streaking down, staggered
    cols.forEach((dx, i) => {
      const head = -10 + (f * 2 + i) * 9 % 72;           // head y from the top
      if (head < 4 || head > by + 2) return;
      const tail = Math.max(0, head - 22);
      L.line('lime', bx + dx, tail, bx + dx, head, 0.3, 1.3, 1.05 * fade);
    });
    // spiky gold impact at the base
    if (f < 7) {
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.45, l = 6 + R() * 5;
        L.line('gold', bx + (R() * 6 - 3), by - 2, bx + Math.cos(a) * l, by - 2 + Math.sin(a) * l, 1.2, 0.3, 1.1 * fade);
      }
      L.disc('gold', bx, by - 2, 3, 1.1 * fade);
    }
    // flat green crescent swirling round the base (on the 1st and 4th frames)
    if (f % 3 === 0 && f < 6) L.ring('lime', bx, by, 14, 4, 1.4, 1.0, -0.4, 2.9);
    // dust
    if (f >= 2) for (let i = 0; i < 6; i++) L.disc('dust', bx + (R() * 2 - 1) * (6 + f * 2), by + 1 - R() * 3, 1.6, 0.8 * (1 - f / 8));
  }, 0.4);
}

/* Ground rush looks, a family in white-hot blue: Rush Toss's streak trailing
   her slide, and Electric Blitz's lightning bolt that she rides as a spark,
   with the scuffs each leaves behind. They face right, origin at her feet. */

/** Rush Toss's streak: a white-hot, blue-bodied comet tail, thickest at her
 *  body and tapering back along the way she came, `len` px long (0..1 `fx`
 *  of the way to fading out). `f` flickers the wisps round it. */
function tossStreak(L: Light, f: number, len: number, fade: number): void {
  const R = rng(61 + f), y = TOSS_Y - 11, nose = TOSS_X + 5, I = 1 - fade;
  const thick = TOSS_THICK / 2 * (1 - fade * 0.6);
  // the body: tapering from her back to a point at the tail
  L.line('cyan', nose - 4 - len, y + 1, nose - 4, y, 0.4, thick, 1.35 * I);
  L.disc('cyan', nose - 4, y, thick, 1.35 * I);
  // wisps peeling off above and below, streaming back
  [-thick - 1, thick + 1, -thick * 0.5, thick * 0.6].forEach((dy, i) => {
    const l = len * (0.35 + ((i * 3 + f) % 4) * 0.12), x1 = nose - 6 - ((i + f) % 3) * 3;
    L.line(i < 2 ? 'sky' : 'cyan', x1 - l, y + dy * 1.2, x1, y + dy, 0.2, 1, 0.95 * I);
  });
  // embers shed off the tail
  for (let i = 0; i < 4; i++) L.spark('cyan', nose - 8 - R() * len, y + (R() * 2 - 1) * thick, 1.05 * I, i === 0);
  // dust kicked up behind her heels
  for (let i = 0; i < 4; i++) L.disc('dust', TOSS_X - 6 - R() * 16, TOSS_Y - R() * 3, 1.5, 0.7 * I);
}

function tossRushAnim(): FxSheet {
  return anim(TOSS_W, TOSS_H, TOSS_X, TOSS_Y, TOSS_GROW_FRAMES, (L, f, n) => {
    tossStreak(L, f, 12 + (P.RUSH_DIST - 12) * f / (n - 1), 0);
  }, 0.5);
}

/** The streak left where the slide stopped: it thins and pulls in after her. */
function tossFadeAnim(): FxSheet {
  return anim(TOSS_W, TOSS_H, TOSS_X, TOSS_Y, TOSS_FADE_FRAMES, (L, f, n) => {
    const g = (f + 1) / (n + 1);
    tossStreak(L, f, P.RUSH_DIST * (1 - g * 0.7), g);
  }, 0.5);
}

/** Electric Blitz, riding the bolt: she's gone into it (see drawPlayer), a
 *  white-hot spark with a blue body racing along at chest height. */
function blitzRushAnim(): FxSheet {
  return anim(AURA_W, AURA_H, AURA_X, AURA_Y, RUSH_AURA_FRAMES, (L, f) => {
    const R = rng(71 + f * 13), y = AURA_Y - BLITZ_CHEST;
    L.line('cyan', AURA_X - 22, y, AURA_X, y, 0.3, 5, 1.2);
    L.disc('cyan', AURA_X, y, 5.5 + (f % 2), 1.4);
    // crackles jumping off it
    for (let k = 0; k < 3; k++) {
      const a = R() * Math.PI * 2, l = 7 + R() * 6;
      zap(L, R, 'sky', AURA_X, y, AURA_X + Math.cos(a) * l, y + Math.sin(a) * l, 3, 1.1);
    }
  }, 0.5);
}

/** Frames of Electric Blitz's bolt (each 1/20s): it builds while she stands,
 *  holds while she rides it, then fades. */
const BOLT_BUILD = 4, BOLT_RIDE = 5, BOLT_FADE = 3;
export const BOLT_FRAMES = BOLT_BUILD + BOLT_RIDE + BOLT_FADE;

/** The bolt's corners in the sheet, jittered a little by `R` (all but its ends). */
function boltCorners(R: () => number, j: number): [number, number][] {
  const n = BLITZ_PATH.length - 1;
  return BLITZ_PATH.map(([dx, dy], i) =>
    [BOLT_X + dx + (i > 0 && i < n ? (R() * 2 - 1) * j : 0), BOLT_Y - BLITZ_CHEST + dy + (i > 0 && i < n ? (R() * 2 - 1) * j : 0)]);
}

/** Electric Blitz's bolt: one thick white-hot Z with a blue body, the length
 *  of the blitz, from where she set off. A faint crackle creeps out along it
 *  as it builds, then it strikes at full heat and fades. */
function blitzBoltAnim(): FxSheet {
  return anim(BOLT_W, BOLT_H, BOLT_X, BOLT_Y, BOLT_FRAMES, (L, f) => {
    const R = rng(101 + f * 7);
    const pts = boltCorners(R, f < BOLT_BUILD ? 2 : 1);
    if (f < BOLT_BUILD) {
      // building: a thin crackle creeping out along the path, a charge at her chest
      const reach = (f + 1) / BOLT_BUILD, I = 0.55 + f * 0.12;
      const [cx, cy] = pts[0];
      L.disc('cyan', cx, cy, 2 + f, 1.2);
      for (let i = 1; i < pts.length && (i - 1) / (pts.length - 1) < reach; i++) {
        zap(L, R, 'sky', pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 4, I);
      }
      return;
    }
    const k = f - BOLT_BUILD, fading = k >= BOLT_RIDE, g = fading ? (k - BOLT_RIDE + 1) / (BOLT_FADE + 1) : 0;
    const I = 1.4 * (1 - g), w = (BLITZ_THICK / 2) * (1 - g * 0.5);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      L.line('cyan', x0, y0, x1, y1, w, w, I);
      L.disc('cyan', x1, y1, w, I); // round the corners
    }
    L.disc('cyan', pts[0][0], pts[0][1], w, I);
    // small forks crackling off the corners
    if (!fading || g < 0.5) {
      for (let i = 1; i < pts.length - 1; i++) {
        const [x, y] = pts[i], a = R() * Math.PI * 2, l = 6 + R() * 6;
        zap(L, R, 'sky', x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 3, 1.0 * (1 - g));
      }
    }
    for (let i = 0; i < 4; i++) {
      const [x, y] = pts[1 + Math.floor(R() * (pts.length - 1))];
      L.spark('cyan', x + (R() * 2 - 1) * 8, y + (R() * 2 - 1) * 6, 1.1 * (1 - g), i === 0);
    }
  }, 0.55);
}

/** A scuff left on the ground: Rush Toss dust and a skid line. Origin at the ground. */
function tossTrailAnim(): FxSheet {
  const W = 22, H = 10, bx = 11, by = H - 2;
  return anim(W, H, bx, by, 5, (L, f) => {
    const R = rng(81 + f), fade = 1 - f / 5;
    L.line('teal', bx - 9, by, bx + 3, by, 0.2, 0.9, 0.8 * fade);
    for (let i = 0; i < 3; i++) L.disc('dust', bx - 4 - R() * 6, by - f - R() * 2, 1.6, 0.7 * fade);
  });
}

/** Electric Blitz's scuff: a scorch line that sparks, and a little arc jumping off it. */
function blitzTrailAnim(): FxSheet {
  const W = 22, H = 14, bx = 11, by = H - 2;
  return anim(W, H, bx, by, 5, (L, f) => {
    const R = rng(91 + f * 7), fade = 1 - f / 5;
    L.line('cyan', bx - 9, by, bx + 3, by, 0.5, 1.8, 0.9 * fade); // as thick as the bolt's tail
    if (f < 3) zap(L, R, 'sky', bx - 6 + R() * 6, by, bx - 4 + R() * 6, by - 6 - R() * 4, 2, 1.1 * fade);
    L.spark('cyan', bx - R() * 10, by - 1 - R() * 3, fade);
  });
}

/** One Bolt Flurry strike: a single green bolt with a charge of stun
 *  crackling round its head, the sparks jumping each frame. Loops (see
 *  drawShot). Faces right; origin at the tip. */
function stunBoltAnim(): FxSheet {
  const W = 30, H = 13, tip = W - 3, y = H / 2;
  return anim(W, H, tip, y, FLURRY_FRAMES, (L, f) => {
    const R = rng(61 + f * 13);
    L.line('green', 1, y, tip - 16, y, 0.1, 0.8, 0.45); // the trail
    bolt(L, 'green', 'lime', tip, y, 20);
    L.disc('lime', tip - 2, y, 1.6 + (f % 2) * 0.6, 0.9); // the charge, pulsing
    for (let i = 0; i < 2; i++) {
      const a = R() * Math.PI * 2, d = 3 + R() * 2;
      L.spark('lime', tip - 3 + Math.cos(a) * d, y + Math.sin(a) * d, 0.9, i === 0);
    }
  }, 0.35);
}

/** Bolt Flurry hit: green-white starburst with a long horizontal streak and a fading crescent
 *  (drawn mirrored so the streak points back toward the shooter). */
function stunHitAnim(): FxSheet {
  const W = 56, H = 34, c = 22, y = H / 2;
  return anim(W, H, c, y, 6, (L, f) => {
    const R = rng(41 + f);
    const fade = 1 - f / 6;
    if (f <= 2) {
      const len = 13 - f * 3;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3, l = len * (i % 2 ? 0.5 : 1);
        L.line('green', c, y, c + Math.cos(a) * l, y + Math.sin(a) * l, 1.5, 0.3, 1.1);
      }
      L.disc('green', c, y, 4 - f, 1.3);
    }
    L.line('green', c - 6, y, c + 30 - f * 2, y, 0.4, 1.0, 0.9 * fade); // horizontal streak
    if (f >= 2) L.ring('lime', c + 4 + f * 2, y - 6, 4, 4, 1, 0.8 * fade, -2.6, 1.0); // crescent
    if (f >= 1) for (let i = 0; i < 4; i++) L.spark('green', c + R() * 20 - 6, y + R() * 14 - 7, 0.8 * fade);
  });
}

/** Feather Step launch: concentric green rings (a portal seen side-on) with
 *  streaks extending to the right of them. Drawn mirrored so the rings are
 *  ahead of the player and the streaks trail behind. */
function spiritAnim(): FxSheet {
  const W = 44, H = 34, cx = 10, y = H / 2;
  return anim(W, H, cx, y, 7, (L, f) => {
    const R = rng(51 + f);
    const fade = f < 3 ? 1 : 1 - (f - 2) / 5;
    for (let k = 0; k < 3; k++) {
      const ry = 5 + k * 4 + f * 0.8;
      L.ring('green', cx + k * 2, y, 2 + k, ry, 1.1, (1 - k * 0.2) * fade);
    }
    if (f >= 1) {
      const len = 8 + f * 5;
      L.line('lime', cx + 2, y, cx + 2 + len, y, 0.4, 1.4, 1.1 * fade);
      L.ring('green', cx + len * 0.6, y - 1, len * 0.5, 5, 1, 0.8 * fade, -2.4, -0.4);
      L.ring('green', cx + len * 0.6, y + 1, len * 0.5, 5, 1, 0.8 * fade, 0.4, 2.4);
    }
    for (let i = 0; i < 3; i++) L.spark('lime', cx + 4 + R() * 26, y - 10 + R() * 20, 0.8 * fade);
  });
}

/** One burning crossbow bolt flying from (x0, y0) toward (x1, y1), its head
 *  a fraction `t` of the way: a white-hot point, a gold shaft and a red-orange
 *  flame trailing back up its line. */
function burningBolt(L: Light, x0: number, y0: number, x1: number, y1: number, t: number, I: number): void {
  const hx = x0 + (x1 - x0) * t, hy = y0 + (y1 - y0) * t;
  const tail = Math.max(0, t - 0.3), tx = x0 + (x1 - x0) * tail, ty = y0 + (y1 - y0) * tail;
  const mx = (hx + tx) / 2, my = (hy + ty) / 2;
  L.line('red', tx, ty, hx, hy, 0.3, 1.9, 0.8 * I);     // the flame it drags
  L.line('orange', mx, my, hx, hy, 0.4, 1.4, 1.1 * I);  // the burning shaft
  L.line('gold', hx - (hx - mx) * 0.4, hy - (hy - my) * 0.4, hx, hy, 0.5, 0.9, 1.25 * I); // white-hot head
}

/** Ember Rain, on the archer: a broad glowing ring spinning above her head,
 *  and a pair of big ember wings flaring behind her that fade fast. Origin
 *  at her feet (it follows her through the hop). */
function emberHaloAnim(): FxSheet {
  const W = 88, H = 58, cx = W / 2, by = 54, hy = by - 32, n = 6;
  return anim(W, H, cx, by, n, (L, f) => {
    const R = rng(211 + f), fade = f < 3 ? 1 : 1 - (f - 2) / 4;
    // the ring: faint all round, a bright arc racing round it
    const spin = f * 1.6;
    L.ring('orange', cx, hy, 14, 5, 1.4, 0.6 * fade);
    arc(L, 'gold', cx, hy, 14, 5, 1.7, 1.2 * fade, spin, spin + 2.2);
    if (f < 2) L.disc('gold', cx, hy, 5 - f * 1.5, 1.1);
    // the wings: swept feathers fanning up and out, gone by frame 3
    if (f < 3) {
      const w = 1 - f / 3;
      for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
        const a = -0.35 - k * 0.32, len = (32 - k * 5) * (0.7 + 0.3 * Math.min(1, f + 0.5));
        const x0 = cx + side * 3, y0 = by - 16;
        L.line(k ? 'red' : 'orange', x0, y0, x0 + side * Math.cos(a) * len, y0 + Math.sin(a) * len, 2.0, 0.3, (1.05 - k * 0.12) * w);
      }
    }
    for (let i = 0; i < 6; i++) L.spark(i % 2 ? 'orange' : 'gold', cx + (R() * 2 - 1) * 22, hy - 4 + R() * 22, 0.9 * fade, i < 2);
  });
}

/** Ember Rain's volley: the ring above her fires a downward fan of burning
 *  bolts into the column below, centre first and out to the edges. Origin at
 *  the ring (P.EMBER_RING above her feet); it reaches EMBER_RING + depth down. */
function emberFanAnim(width: number, depth: number): FxSheet {
  const W = width + 8, H = Math.round(depth) + 6, cx = W / 2, top = 2, n = 8;
  // 18 bolts landing across the column, a pair at a time (one each side),
  // in a shuffled order so the rain doesn't sweep out in a neat line; each
  // pair fires a beat after the last
  const order = [0, 4, 2, 7, 1, 5, 8, 3, 6];
  const bolts = order.flatMap((k, i) => [-1, 1].map((side) => ({ u: side * (k + 0.5) / 9, at: i * 0.3 })));
  return anim(W, H, cx, top, n, (L, f) => {
    const fade = f < n - 2 ? 1 : (n - f) / 3;
    for (const b of bolts) {
      const t = (f - b.at + 1) / 3; // three frames from the ring to the ground
      if (t <= 0 || t > 1.35) continue;
      burningBolt(L, cx + b.u * 4, top + 1, cx + b.u * (width / 2), H - 2, Math.min(1, t), (t > 1 ? 2.35 - t * 1.4 : 1) * fade);
    }
    // the ring's muzzle flash as it fires
    if (f < 4) L.disc(f % 2 ? 'orange' : 'gold', cx, top + 1, 3.5 - f * 0.6, 1.1);
  }, 0.35);
}

/** A landed Ember Rain bolt: a short spiky flare kicked up off the ground
 *  that breaks into sparks drifting up. Origin at the ground point. */
function emberFlareAnim(): FxSheet {
  const W = 26, H = 28, cx = W / 2, by = H - 2, n = 6;
  const spikes = [-0.5, -0.2, 0, 0.25, 0.55];
  return anim(W, H, cx, by, n, (L, f) => {
    const R = rng(241 + f), fade = 1 - f / n;
    if (f < 3) {
      const grow = f === 0 ? 0.7 : f === 1 ? 1 : 0.55;
      spikes.forEach((a, i) => {
        const len = (i % 2 ? 9 : 14) * grow;
        L.line(i === 2 ? 'gold' : 'orange', cx, by, cx + Math.sin(a) * len, by - Math.cos(a) * len, 1.6, 0.3, 1.15);
      });
      L.disc(f ? 'orange' : 'gold', cx, by - 1, 4 - f, 1.2);
      L.ring('red', cx, by, 4 + f * 3, 1.2 + f * 0.4, 1.0, 0.9);
    }
    if (f >= 1) {
      for (let i = 0; i < 6; i++) {
        const sx = cx + (R() * 2 - 1) * (4 + f * 2), sy = by - 4 - f * 3 - R() * 10;
        L.spark(i % 3 ? 'orange' : 'gold', sx, sy, 0.95 * fade, i === 0 && f < 4);
      }
    }
  }, 0.4);
}

/** A burning enemy: little flames licking up over it with embers rising
 *  off them. Loops; origin at the enemy's middle. */
function burningAnim(): FxSheet {
  const W = 16, H = 18, cx = W / 2, cy = 11, n = 4;
  const tongues = [-4, 0, 4];
  return anim(W, H, cx, cy, n, (L, f) => {
    const R = rng(261 + f);
    tongues.forEach((dx, i) => {
      const k = (f + i) % n, len = 4 + ((k * 3) % 5);
      L.line(i === 1 ? 'orange' : 'red', cx + dx, cy + 4, cx + dx + (k % 2 ? 1 : -1), cy + 4 - len, 1.4, 0.3, 0.95);
    });
    L.spark('gold', cx + (R() * 2 - 1) * 5, cy - 3 - ((f * 3) % 7), 0.9);
  }, 0.35);
}

/** Acrobatics's rush: green streaks shooting up past the archer with
 *  sparkles left behind. Origin at her feet. */
function climbRiseAnim(): FxSheet {
  const W = 24, H = 44, bx = W / 2, by = H - 2;
  const lanes = [-7, 6, -2, 9, -10, 3];
  return anim(W, H, bx, by, 6, (L, f) => {
    const R = rng(151 + f), fade = 1 - f / 6;
    lanes.forEach((dx, i) => {
      const head = by - 6 - ((f * 7 + i * 9) % 34), len = 10 + (i % 3) * 3;
      L.line(i % 2 ? 'green' : 'lime', bx + dx, head + len, bx + dx, head, 0.3, 1.1, 1.0 * fade);
    });
    for (let i = 0; i < 4; i++) L.spark('lime', bx + (R() * 2 - 1) * 10, by - R() * 30, 0.85 * fade, i === 0);
  }, 0.35);
}

/** Talon Dive: gold crescents flare open behind you like a single wingbeat
 *  as you coil, then three thick parallel talon streaks rake down and forward
 *  along the dive, each tapering to a white-hot point, with glints scattering
 *  off them. One sprite for the coil and the plunge, left where the dive
 *  starts (you plunge down through it). Faces right; origin at your middle. */
function diveWindupAnim(): FxSheet {
  const OX = 26, OY = 18, n = 8;
  // the dive's line, down and forward (DIVE_VX : DIVE_VY), and how far it goes
  const len = Math.hypot(P.DIVE_VX, P.DIVE_VY), UX = P.DIVE_VX / len, UY = P.DIVE_VY / len, D = P.DIVE_DIST;
  // the frame fits the streaks' reach along the line at any angle: their
  // farthest point (D + 5), plus the outer streaks' and glints' spread off it
  const W = Math.ceil(OX + UX * (D + 5) + UY * 16 + 8), H = Math.ceil(OY + UY * (D + 5) + UX * 16 + 8);
  const along = (d: number, side = 0): [number, number] => [OX + UX * d - UY * side, OY + UY * d + UX * side];
  return anim(W, H, OX, OY, n, (L, f) => {
    const R = rng(461 + f);
    // the coil: the wingbeat crescents opening behind you
    if (f < 3) {
      const open = 0.6 + f * 0.35;
      arc(L, 'yellow', OX - 2, OY, 10 * open, 12 * open, 3.0, 1.3, Math.PI * 0.55, Math.PI * 1.25);
      arc(L, 'gold', OX - 2, OY, 15 * open, 17 * open, 2.2, 1.0, Math.PI * 0.6, Math.PI * 1.2);
      L.spark('gold', OX + 2, OY - 2, 1.2, true);
      return;
    }
    // the plunge: three talon streaks racing down the line, the outer two a
    // little behind the middle one
    const k = (f - 3) / (n - 4), fade = f < 6 ? 1 : 1 - (f - 5) / 3;
    const head = 20 + k * (D - 12), tail = Math.max(-4, head - 50);
    for (const s of [-1, 0, 1]) {
      const lag = Math.abs(s) * 6, [x0, y0] = along(tail - lag, s * 9), [x1, y1] = along(head - lag, s * 9);
      L.line('yellow', x0, y0, x1, y1, 0.6, 4.8 - Math.abs(s) * 0.8, 1.05 * fade); // the streak
      L.line('yellow', x0, y0, x1, y1, 0.3, 2.0, 1.45 * fade);                     // its white-hot core
      const [hx, hy] = along(head - lag + 5, s * 9);
      L.line('gold', x1, y1, hx, hy, 3.0, 0.4, 1.35 * fade);                       // the talon's point
    }
    for (let i = 0; i < 5; i++) {
      const [x, y] = along(tail + R() * (head - tail), (R() * 2 - 1) * 16);
      L.spark(i % 2 ? 'gold' : 'yellow', x, y, 0.95 * fade, i < 2);
    }
  }, 0.4);
}

/** Effects that span a distance (muzzle to target): built at runtime for each
 *  length they're drawn at (see fxSized), so they keep their natural
 *  resolution instead of a fixed sheet stretched to fit. Not baked. */
export const FX_SIZED: Record<string, (len: number) => FxSheet> = {
  tracer: (len) => tracerAnim(len),
  galeShot: (len) => galeShotAnim(len),
};

/** Every effect's generator, by name: the authoring source. The game draws
 *  the baked PNG sheets (assets/fx, see fxsheets.ts) and only runs these for
 *  an effect that hasn't been baked yet. */
export const FX_GEN: Record<string, () => FxSheet> = {
  hit: () => hitAnim(false, 'cyan'),
  crit: () => hitAnim(true, 'green'),
  muzzle: () => muzzleAnim(),
  shotLaunch: () => launchAnim('cyan', 'teal'),
  boltLaunch: () => launchAnim('green', 'lime'),
  arrow: () => arrowAnim(),
  strike: () => strikeAnim(),
  'crystal-tide': () => crystalTideAnim(),
  'crystal-tide-glow': () => crystalTideGlowAnim(),
  'trefoil-tempest': () => tempestAnim(false),
  'trefoil-tempest-air': () => tempestAnim(true),
  spin: () => spinAnim(),
  cyclone: () => cycloneAnim(),
  levelUp: () => lightColumnAnim(60, 100, 12, false),
  jobUp: () => lightColumnAnim(76, 128, 18, true),
  bubble: () => bubbleAnim(),
  rush: () => tossStrikeAnim(),
  diveLand: () => rushAnim('yellow', 'gold'),
  swoosh: () => swooshAnim(),
  skySwoosh: () => swooshAnim('sky'),
  // per-skill hit sparks, in each attack's colour
  diveHit: () => hitAnim(false, 'yellow'),
  crystalHit: () => crystalHitAnim(),
  tempestHit: () => hitAnim(false, 'pink'),
  skyHit: () => hitAnim(false, 'sky'),
  spinHit: () => hitAnim(false, 'red'),
  emberHalo: () => emberHaloAnim(),
  emberFan: () => emberFanAnim(P.PLUNGE_W, P.EMBER_RING + P.PLUNGE_DEPTH),
  emberFlare: () => emberFlareAnim(),
  burning: () => burningAnim(),
  climbRise: () => climbRiseAnim(),
  diveWindup: () => diveWindupAnim(),
  rain: () => rainAnim(),
  rainHit: () => hitAnim(false, 'gold'),
  stunBolt: () => stunBoltAnim(),
  tossRush: () => tossRushAnim(),
  tossFade: () => tossFadeAnim(),
  blitzRush: () => blitzRushAnim(),
  blitzBolt: () => blitzBoltAnim(),
  tossTrail: () => tossTrailAnim(),
  blitzTrail: () => blitzTrailAnim(),
  stunHit: () => stunHitAnim(),
  spirit: () => spiritAnim(),
  assaultRise: () => assaultRiseAnim(),
  assaultBang: () => assaultBangAnim(),
  assaultStrike: () => assaultBangAnim(0.5),
  assaultDrop: () => assaultDropAnim(),
  assaultHit: () => assaultHitAnim(),
  galeMuzzle: () => galeMuzzleAnim(),
  galeHit: () => hitAnim(false, 'lime'),
  wind: () => windAnim(),
  windHit: () => windHitAnim(),
  petWarp: () => petWarpAnim(),
};
