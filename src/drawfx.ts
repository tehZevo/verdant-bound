import { fx, fxSized } from './fxsheets';
import type { FxAnim } from './fxlight';
import { FX_DUR, P } from './config';
import { ctx } from './canvas';
import { clamp } from './util';
import { BOSS, gearSpot, QUAKE_T, type Cyclone } from './boss';
import { outlinedText } from './font';
import { bubbleable, bubbleText, dmgLabel, DMG_H } from './dmgfont';
import { gridCanvas } from './grid';
import { art } from './artsheets';
import { game } from './state';
import { CYCLONE_FRAMES, GEAR_FRAMES, GUST_FRAMES, SPIT_FRAMES, SPORE_FRAMES } from './mobshotart';
import type { MobShot, SporeCloud } from './mobattack';
import type { DmgNum, Fx, Mob, Shot } from './types';

/* Effects over the action: arrows, skill effects, damage numbers, boss quakes. */

/** A slam's shockwave: dust kicked up along the ground, spreading and fading. */
export function drawQuake(q: { x: number; y: number; t: number; r?: number }): void {
  const u = 1 - q.t / QUAKE_T, r = (q.r ?? BOSS.QUAKE_R) * (0.3 + 0.7 * u);
  ctx.fillStyle = `rgba(230, 210, 170, ${(1 - u) * 0.9})`;
  for (let i = -6; i <= 6; i++) {
    const x = q.x + (i / 6) * r, hgt = Math.round((1 - Math.abs(i) / 7) * 8 * (1 - u) + 2);
    ctx.fillRect(Math.round(x) - 2, Math.round(q.y) - hgt, 4, hgt);
  }
}

/** The gear shot's frame, `turns` frames into its spin. */
const gearImg = (turns: number): HTMLCanvasElement => art(`mobshot/gear/${Math.floor(turns) % GEAR_FRAMES}`);

/** An enemy's shot's frame now: the sting's one, the spit's wobble, the gust's flutter, the gear's turn. */
function shotImg(s: MobShot): HTMLCanvasElement {
  if (s.kind === 'sting') return art('mobshot/sting');
  if (s.kind === 'gear') return gearImg(game.time * 16);
  if (s.kind === 'gust') return art(`mobshot/gust/${Math.floor(game.time * 10) % GUST_FRAMES}`);
  return art(`mobshot/spit/${Math.floor(game.time * 8) % SPIT_FRAMES}`);
}

/** An enemy's sting, spit or gust in flight (#889, #942): the sting turned
 *  along its flight, the others facing the way they fly. */
export function drawMobShot(s: MobShot): void {
  const img = shotImg(s);
  ctx.save();
  ctx.translate(Math.round(s.x), Math.round(s.y));
  if (s.kind === 'sting') ctx.rotate(Math.atan2(s.vy, s.vx));
  else if (s.vx < 0) ctx.scale(-1, 1);
  ctx.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2));
  ctx.restore();
}

/** The gear shot's telegraph (#1481): while the boss winds it up, the gear
 *  shows where it will leave from, flickering in and spinning faster and
 *  faster till it rolls. */
export function drawGearWind(m: Mob): void {
  if (m.boss?.act !== 'windGearshot') return;
  const u = clamp(1 - m.boss.t / BOSS.GEAR_WIND, 0, 1);
  const img = gearImg(game.time * (4 + 16 * u));
  const { x, y } = gearSpot(m);
  ctx.save();
  ctx.globalAlpha = (0.35 + 0.65 * u) * (Math.floor(game.time * 16) % 2 ? 0.8 : 1);
  ctx.translate(Math.round(x), Math.round(y));
  if (m.dir < 0) ctx.scale(-1, 1);
  ctx.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2));
  ctx.restore();
}

/** How long a spore cloud takes to puff out, and to fade away (s). */
const SPORE_IN = 0.2, SPORE_OUT = 0.6;
/** Where a cloud's puffs sit over its dome: [angle up from its right, share of its radius]. */
const PUFFS: [number, number][] = [[0.15, 0.75], [0.8, 0.7], [1.57, 0.55], [2.35, 0.7], [3, 0.75], [1.2, 0.2], [2, 0.25]];

/** A Toadstool's spore cloud (#889): puffs of spores heaped over its dome,
 *  drifting, swelling in and fading out. */
export function drawSporeCloud(c: SporeCloud): void {
  ctx.save();
  ctx.globalAlpha = clamp((c.life - c.t) / SPORE_IN, 0, 1) * clamp(c.t / SPORE_OUT, 0, 1);
  PUFFS.forEach(([a, k], i) => {
    const img = art(`mobshot/spores/${(Math.floor(game.time * 3) + i) % SPORE_FRAMES}`);
    const bob = Math.round(Math.sin(game.time * 2 + i) * 1.5);
    const x = c.x + Math.cos(a) * c.r * k, y = c.y - Math.sin(a) * c.r * k - img.height / 2 + bob;
    ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
  });
  ctx.restore();
}

/** How long a cyclone takes to blow out (s), at the end of its life. */
const CYCLONE_OUT = 0.4;

/** A boss's cyclone (#942): forming, it's a faint whirl rising from the
 *  ground (the telegraph: no harm yet); formed, the full funnel, whirling,
 *  till it blows out. */
export function drawCyclone(c: Cyclone): void {
  const img = art(`mobshot/cyclone/${Math.floor(game.time * 12) % CYCLONE_FRAMES}`);
  const forming = c.age < BOSS.CYCLONE_FORM;
  const left = BOSS.CYCLONE_FORM + BOSS.CYCLONE_LIFE - c.age;
  // forming, it grows up out of the ground, flickering faint
  const shown = forming ? Math.max(2, Math.round(img.height * (0.25 + 0.75 * c.age / BOSS.CYCLONE_FORM))) : img.height;
  ctx.save();
  ctx.globalAlpha = forming ? (Math.floor(game.time * 16) % 2 ? 0.25 : 0.45) : clamp(left / CYCLONE_OUT, 0, 1);
  ctx.drawImage(img, 0, img.height - shown, img.width, shown,
    Math.round(c.x - img.width / 2), Math.round(c.y - shown), img.width, shown);
  ctx.restore();
}

export function drawShot(s: Shot): void {
  if (s.delay && s.delay > 0) return; // not launched yet
  const A = fx(s.sprite ?? 'arrow');
  ctx.save();
  // a fading arrow (the wind arrow's fade-in) starts invisible and ramps up
  if (s.fade && s.fade > 0) ctx.globalAlpha = clamp(1 - s.fade / P.WIND_FADE, 0, 1);
  ctx.globalCompositeOperation = 'lighter';
  // never rotated: arrows fly horizontally, mirrored when going left;
  // a looping sheet (the flurry's volley) steps a frame every 1/20s of flight
  const f = Math.floor(Math.max(0, s.t) * 20) % A.frames.length;
  const left = s.vx < 0, img = left ? A.flipped[f] : A.frames[f];
  const ox = left ? img.width - A.ox : A.ox;
  ctx.drawImage(img, Math.round(s.x - ox), Math.round(s.y - Math.floor(A.oy)));
  ctx.restore();
}

/** Draw the frame of a baked effect animation for progress k (0..1), additively. */
export const drawFxFrame = (name: string, x: number, y: number, k: number, face = 1): void => drawAnim(name, x, y, k, face);

/** Effects drawn solid rather than added as light (their deep colours would
 *  vanish additively: Crystal Tide's amethyst facets), each with the sheet of
 *  its light, added over it. */
const SOLID_FX: Record<string, string> = { 'crystal-tide': 'crystal-tide-glow' };

/** Effects rising out of the ground, drawn behind the floor's tiles but in
 *  front of its scenery and the enemies: their roots run deep below the
 *  ground line, so on a slope the ground hides what's under it and the rest
 *  still reaches down to meet it (Crystal Tide). */
export const UNDER_FX: ReadonlySet<string> = new Set(['crystal-tide']);

function drawAnim(name: string, x: number, y: number, k: number, face = 1, A: FxAnim = fx(name)): void {
  // clamped both ways: an effect living longer than its animation holds the first frame
  const f = Math.max(0, Math.min(A.frames.length - 1, Math.floor(k * A.frames.length)));
  const img = face < 0 ? A.flipped[f] : A.frames[f];
  const dx = Math.round(x - (face < 0 ? img.width - A.ox : A.ox)), dy = Math.round(y - A.oy);
  ctx.save();
  const glow = SOLID_FX[name];
  ctx.globalCompositeOperation = glow ? 'source-over' : 'lighter';
  // always 1:1, at the sheet's natural resolution
  ctx.drawImage(img, dx, dy);
  if (glow) {
    const G = fx(glow), gi = face < 0 ? G.flipped[f] : G.frames[f];
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(gi, Math.round(x - (face < 0 ? gi.width - G.ox : G.ox)), Math.round(y - G.oy));
  }
  ctx.restore();
}

/** A looping effect sheet at (x, y), stepping `fps` frames a second of time `t`. */
export function drawLoop(name: string, x: number, y: number, t: number, fps: number, face = 1): void {
  const n = fx(name).frames.length;
  drawAnim(name, x, y, (Math.floor(t * fps) % n + 0.5) / n, face);
}

export function drawFx(f: Fx): void {
  // a muzzle-to-target streak is built at its own length rather than stretched
  const A = f.len !== undefined ? fxSized(f.type, f.len) : fx(f.type);
  drawAnim(f.type, f.x, f.y, 1 - f.t / FX_DUR[f.type], f.face ?? 1, A);
}

/** Each damage number's bubble-font canvas, by text and colour (a few hundred at most). */
const dmgCanvases = new Map<string, HTMLCanvasElement>();
function dmgCanvas(s: string, col: string): HTMLCanvasElement {
  const key = `${col}${s}`;
  let c = dmgCanvases.get(key);
  if (!c) {
    if (dmgCanvases.size > 512) dmgCanvases.clear();
    dmgCanvases.set(key, (c = gridCanvas(bubbleText(s, col))));
  }
  return c;
}

export function drawDmg(d: DmgNum): void {
  if (d.delay && d.delay > 0) return;
  ctx.save();
  // fully solid for the first 3/4 of the rise, then a quick fade over the last 1/4
  ctx.globalAlpha = clamp(d.t / 0.25, 0, 1);
  const s = d.txt ?? dmgLabel(d.v, d.crit), y = Math.round(d.y) - 10;
  if (bubbleable(s)) {
    // the bubble font at its natural size, centred on d.x (d.y is the old text baseline)
    const c = dmgCanvas(s, d.col);
    ctx.drawImage(c, Math.round(d.x - c.width / 2), y + 10 - DMG_H);
  } else outlinedText(ctx, s, d.x, y, 2, d.col, -1);
  ctx.restore();
}
