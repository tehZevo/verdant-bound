import { mobLook } from './event';
import { drawFxFrame, drawLoop } from './drawfx';
import { atkSpeed } from './castrules';
import { blinking, emoteFor, type Emote } from './emotes';
import { ELITE, FX_DUR, P } from './config';
import { TOMB, TOMB_PAL } from './tombart';
import { deathPose, DEATH_T, ghostRise, getPlayerDeath, PLAYER_DEATH_T, tombDrop, type Corpse, type PlayerDeath } from './deaths';
import { bakeDeathSheet, deathFrame, loadedDeathSheet } from './deathsheet';
import { ctx } from './canvas';
import { game, player } from './state';
import { baseAttack, bubbleUp, NUM_GAP } from './combat';
import { mobFrame } from './mobanim';
import { spawnAlpha } from './mobai';
import { lunge, mobAnim } from './sprites';
import { gridCanvas } from './grid';
import { localPose, roster } from './net';
import { party } from './party';
import { drawPetKind } from './petdraw';
import { PET_LIST, PET_MOTIONS } from './petart';
import { DEFAULT_LOOK, myLook, type Look } from './look';
import { deathAge, dueShots, ghostFx, myName, tintFor } from './presence';
import { wornTitleName } from './achievements';
import { isLearned } from './progress';
import { view } from './ghost';
import { ARCHER_H, ARCHER_W, galeStretch, pairFold, poseCycle, type ArcherPose } from './archer';
import { drawLayered } from './layered';
import { gear } from './gear';
import { clamp, fmtNum } from './util';
import { BOSS, windingUp } from './boss';
import { aimedAt } from './skillfx';
import { labelShadow, text, textWidth } from './font';
import { labelBackdrop, TINY_H, tinyText, tinyWidth } from './tinyfont';
import { dpsNow } from './dummydps';
import { bubbleFor, SELF } from './chat';
import { hasStatus, STATUS } from './status';
import { BENCH_SEAT, benchAt, chair, type ChairKind } from './chairs';
import { drawChair, sitLift } from './chairdraw';
import type { DpsRead, Mob, Vitals } from './types';

/* Everyone in the world: enemies (and their corpses), the archer sprite,
   other players' ghosts, your own archer, and your death. */

/** Green when you're at least the level, gold within 5 under it, red further under. */
export const levelCol = (lvl: number): string =>
  player.level >= lvl ? '#9be89b' : player.level >= lvl - 5 ? '#ffd166' : '#ff8a8a';

/** A sprite's silhouette in gold (cached per frame): an elite's outline. */
const glow = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function goldSilhouette(c: HTMLCanvasElement): HTMLCanvasElement {
  let g = glow.get(c);
  if (!g) {
    g = document.createElement('canvas'); g.width = c.width; g.height = c.height;
    const x = g.getContext('2d')!;
    x.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#ffd166'; x.fillRect(0, 0, g.width, g.height);
    glow.set(c, g);
  }
  return g;
}

/* ---------------- enemy deaths (see deaths.ts) ---------------- */

/** Each enemy's death sheet as canvases: its baked strip, or (until that
 *  loads) one built from its painter, made on its first death. */
const deathSheets = new Map<string, { frames: HTMLCanvasElement[]; cx: number; cy: number; baked: boolean }>();
function deathSheetFor(c: Corpse): { frames: HTMLCanvasElement[]; cx: number; cy: number } | null {
  const d = deathSheets.get(c.name), baked = loadedDeathSheet(c.name);
  if (d && (d.baked || !baked)) return d;
  const sheet = baked ?? bakeDeathSheet(c.name, c.recipe);
  if (!sheet) return null;
  const made = { cx: sheet.cx, cy: sheet.cy, frames: sheet.frames.map(gridCanvas), baked: !!baked };
  deathSheets.set(c.name, made);
  return made;
}

export function drawCorpse(c: Corpse): void {
  const d = deathSheetFor(c);
  if (!d) return;
  const p = Math.min(1, c.age / DEATH_T);
  // the sheet dies on the spot; a flier killed in the air also falls to the ground
  const fall = deathPose(c, p).dy;
  const img = d.frames[deathFrame(c.age)], mid = c.feet - c.h / 2;
  ctx.save();
  ctx.translate(Math.round(c.x), Math.round(mid + fall));
  ctx.scale(c.dir * c.k, c.k); // sheets face right: mirrored for one heading left
  ctx.drawImage(img, -d.cx, -d.cy);
  ctx.restore();
}

/** A mob that just struck you (contact damage resets atkCd to 1.1) lunges for this long. */
const LUNGE_FROM = 0.85;

/** The training dummy: a straw target on a post, rocking when it's hit. */
function drawDummy(m: Mob): void {
  const x = Math.round(m.x), feet = Math.round(m.y + m.h);
  const rock = (m.hurt ?? 0) > 0 ? (Math.floor((m.hurt ?? 0) * 20) % 2 ? 1 : -1) : 0;
  const px = (c: string, dx: number, dy: number, w: number, h: number): void => { ctx.fillStyle = c; ctx.fillRect(x + dx, feet - dy, w, h); };
  px('#5a3a1e', -1, 14, 2, 14);             // the post
  px('#3b2412', -4, 2, 8, 2);               // its foot
  px('#2a1a0c', -6 + rock, 23, 12, 11);     // the body's outline
  px('#c9a36b', -5 + rock, 22, 10, 9);      // straw
  px('#e8d3a0', -5 + rock, 22, 10, 2);      // lit top
  px('#d94a3a', -2 + rock, 19, 4, 4);       // the target
  px('#fff1d6', -1 + rock, 18, 2, 2);
  px('#8a6a3a', -7 + rock, 17, 14, 2);      // the crossbar arms
  if (m.hitFlash > 0) { ctx.globalAlpha = 0.5; px('#ffffff', -5 + rock, 22, 10, 9); ctx.globalAlpha = 1; }
}

/** A DPS reading as the meter prints it: 12.4K/S · 8.2S. */
export const fmtDps = (r: DpsRead): string => `${fmtNum(r.dps)}/S · ${r.len.toFixed(1)}S`;

/** The same reading as a % of your attack per second (#1705): 30 damage/s at
 *  100 attack reads 30%/S. */
export const fmtDpsPct = (r: DpsRead): string => `${fmtNum((r.dps / baseAttack()) * 100)}%/S`;

/** The training dummy's DPS meter, to its left (it stands against the right
 *  wall): the current combo's reading as a % of your attack over the raw
 *  reading, with LAST and BEST under it. Tiny font (#1545, #1705). */
export function drawDummyDps(m: Mob): void {
  const meter = m.dps;
  if (!m.training || !meter) return;
  const x = Math.round(m.x - m.w / 2 - 4);
  const now = dpsNow(meter);
  const lines: [string, string][] = [[fmtDpsPct(now), '#ffffff'], [fmtDps(now), '#ffffff']];
  if (meter.last) lines.push([`LAST ${fmtDps(meter.last)}`, '#c8c8c8']);
  if (meter.best) lines.push([`BEST ${fmtDps(meter.best)}`, '#ffd166']);
  labelShadow(ctx);
  lines.forEach(([s, col], i) => tinyText(ctx, s, x, m.y + i * 9, col, 'right'));
  labelShadow(ctx, false);
}

/** The HP bar under an enemy, for BAR_SHOW s after each hit: a 2px fill in a 1px black frame, corners cut.
 *  Every non-boss bar is the same 16px wide whatever the mob's size (#1443, #1529).
 *  Drawn on its own layer over the world, so the floor's front edge never hides it (bosses' bars are in the HUD). */
export function drawMobBar(m: Mob): void {
  if (m.barT <= 0 || m.boss || m.training) return;
  const bw = 16, pct = clamp(m.hp / m.hpMax, 0, 1);
  const bx = Math.round(m.x - bw / 2), by = Math.round(m.y + m.h) + 2;
  const fill = pct > 0 ? Math.max(1, Math.round((bw - 2) * pct)) : 0;
  ctx.fillStyle = '#000';
  ctx.fillRect(bx + 1, by, bw - 2, 4); ctx.fillRect(bx, by + 1, bw, 2);
  ctx.fillStyle = '#3a1a1a'; ctx.fillRect(bx + 1, by + 1, bw - 2, 2);
  ctx.fillStyle = pct > 0.5 ? '#6ee86e' : pct > 0.25 ? '#ffd166' : '#ff6b6b';
  ctx.fillRect(bx + 1, by + 1, fill, 2);
  // the enemy you're hitting, named under its bar so you know what you're hitting
  if (m === aimedAt()) {
    const line = `LV.${m.level} ${mobLook(m.name)}`, wpx = tinyWidth(line);
    const x = bx + bw / 2 - wpx / 2;
    labelBackdrop(ctx, Math.round(x) - 1, by + 5, wpx + 2, TINY_H + 2);
    tinyText(ctx, line, x, by + 6, '#eaf2ff');
  }
}

/** A town friend's idle rate (#1677): a quarter of its mob's own — they amble
 *  in the square — with a stable random offset of up to ±10%, keyed to where
 *  it stands, so each friend keeps its own unhurried rhythm forever. */
export const friendFps = (x: number, fps: number): number =>
  fps * 0.25 * (1 + 0.1 * Math.sin(x * 12.9898));

/** Town friends (#1580): the idle enemy standing in Jollyville's square —
 *  a Reindeeeer or a Snowman that is nobody's enemy. It cycles its idle's
 *  frames in its own rhythm, keyed to where it stands, like the decor's —
 *  a quarter-speed amble, each one's own (#1677). */
export function drawFriends(): void {
  const t = game.time; // the world's clock: the friends' idle holds still with it (#1615)
  for (const fr of game.floor.friends ?? []) {
    const a = mobAnim(fr.n);
    if (!a || !a.idle.length) continue;
    const f = a.idle[(Math.floor(t * friendFps(fr.x, a.fps)) + Math.abs(Math.round(fr.x * 0.13))) % a.idle.length];
    ctx.drawImage(f.c, Math.round(fr.x - f.w / 2), Math.round(fr.y - f.h));
  }
}

export function drawMob(m: Mob): void {
  if (m.training) { drawDummy(m); return; }
  const a = mobAnim(mobLook(m.type.n)); // a Christmas stand-in's look in December (#1580)
  // in hitstun it holds its hurt pose (eyes shut, recoiling); a boss shows its enemy's, grown huge
  const f = a && mobFrame(m, a.frames.length, a.fps, a.idle.length, !!a.jump);
  // in hitstun it holds the hurt pose for as long as the lockout lasts
  // making its real attack (#889), it holds that beat's frame: wind-up, strike, recovery
  const s = a && f && ((m.hurt ?? 0) > 0 && !m.dead ? a.hurt
    : m.atk && a.attack ? a.attack[m.atk.beat]
    : m.atkCd > LUNGE_FROM && !m.dead ? lunge(a) : f.jump ? a.jump! : f.idle ? a.idle[f.i] : a.frames[f.i]);
  // a boss is its enemy grown huge; winding up an attack, it shakes and flashes
  // (an enemy winding up its own attack only shudders: the telegraph)
  const k = m.boss ? BOSS.SCALE : m.elite ? ELITE.SCALE : 1, wind = windingUp(m);
  const shake = wind || m.atk?.beat === 0 ? (Math.floor(game.time * 20) % 2 ? 1 : -1) : 0; // the world's clock (#1615)
  // Walkers animate through their frames; fliers also float. The HP bar and
  // stun star stay anchored to the mob's body position, so they never move with it.
  const bob = m.fly ? -Math.cos(m.anim * 1.6) * 3 : 0;
  ctx.save();
  ctx.globalAlpha = spawnAlpha(m); // a fresh arrival is see-through, hitstun dims it
  if (m.hitFlash > 0) ctx.globalAlpha *= 0.75;
  if (wind && Math.floor(game.time * 10) % 2) ctx.filter = 'brightness(1.8) saturate(0.6)'; // the world's clock (#1615)

  if (s) {
    // sprites face right: mirror them when the enemy heads left
    // (a hurt enemy's squashed look is the sprited hurt pose; the knockback
    // moves its real position — see KNOCKBACK — so nothing eases back here)
    ctx.translate(Math.round(m.x) + shake, Math.round(m.y + bob));
    ctx.scale(m.dir < 0 ? -k : k, k);
    if (m.elite) {
      // a 1px (screen) gold outline: the silhouette nudged each way, under the sprite
      const g = goldSilhouette(s.c), o = 1 / k;
      for (const [ox, oy] of [[o, 0], [-o, 0], [0, o], [0, -o]]) ctx.drawImage(g, -Math.round(s.w / 2) + ox, oy);
    }
    ctx.drawImage(s.c, -Math.round(s.w / 2), 0);
  }
  ctx.restore();
  if (wind) {
    const ex = Math.round(m.x), ey = Math.round(m.y) - 18;
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) text(ctx, '!', ex + ox, ey + oy, 2, '#000', 'center');
    text(ctx, '!', ex, ey, 2, '#ff6b6b', 'center');
  }

  // a burning enemy has little flames licking up over it while it lasts
  if (hasStatus(m, 'burn')) drawLoop('burning', m.x, m.y + m.h / 2, game.time, 8); // the world's clock (#1615)
  // status effects: one coloured pip per effect over its head
  if (m.effects?.length) {
    let px = Math.round(m.x) - 1 - (m.effects.length - 1) * 2;
    const py = Math.round(m.y) - (m.stun > 0 ? 11 : 5);
    for (const e of m.effects) {
      ctx.fillStyle = '#000'; ctx.fillRect(px - 1, py - 1, 4, 4);
      ctx.fillStyle = STATUS[e.kind].col; ctx.fillRect(px, py, 2, 2);
      px += 4;
    }
  }
  if (m.stun > 0) {
    // a small pixel star over the enemy's head
    const sx = Math.round(m.x), sy = Math.round(m.y) - 6;
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(sx - 2, sy, 5, 1); ctx.fillRect(sx, sy - 2, 1, 5); ctx.fillRect(sx - 1, sy - 1, 3, 3);
  }
}

/** Draw an archer (the local player or a ghost) with feet at (x, feet), in a pose frame at cycle time t (s).
 *  `breathe` (off for the other players) cycles the idle's second frame, the
 *  one that sinks the body a pixel: a ghost standing still should stand still.
 *  A playing `emote` shows on its face, and `blink` shuts its eyes. It holds
 *  the named `weapon`'s crossbows (#1456; the plain pair without one). */
export function drawArcher(look: Look, x: number, feet: number, face: number, pose: ArcherPose, t: number, alpha = 1, since?: number, tint?: Tint, breathe = true, emote?: Emote | null, blink = false, weapon?: string): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (pose === 'spin') {
    // Cyclone Sweep: the archer becomes the whirl itself, the turn drawn
    // into the sheet's frames (a ghost's, with no cast clock, just loops)
    const k = since !== undefined ? Math.min(0.999, since / FX_DUR.spin) : (t * 2) % 1;
    drawFxFrame('cyclone', x, feet - ARCHER_H / 2, k, face);
    ctx.restore();
    return;
  }
  ctx.translate(Math.round(x), Math.round(feet));
  const { img, left, top } = drawLayered(look, poseCycle(pose, feet, t, breathe), pose, since, emote ?? undefined, blink, weapon);
  if (pose !== 'climb') ctx.scale(face, 1); // climbing is seen from behind
  ctx.drawImage(tint ? tinted(img, tint) : img, left, top);
  ctx.restore();
}
/** Sitting: the chair under an archer standing at (x, feet), and where her
 *  feet are drawn, lifted onto its seat. On a town bench she sits on the
 *  bench instead (no chair). Any other pose: just her feet. */
function seatedY(pose: ArcherPose, kind: ChairKind, x: number, feet: number): number {
  if (pose !== 'sit') return feet;
  return benchAt(x, feet) ? feet - (BENCH_SEAT - 4) : feet - sitLift(kind);
}

function seated(pose: ArcherPose, kind: ChairKind, x: number, feet: number, face: number): number {
  if (pose === 'sit' && !benchAt(x, feet)) drawChair(kind, x, feet, face);
  return seatedY(pose, kind, x, feet);
}

/** Talon Dive's colour: its afterimages wash yellow. */
const DIVE_TINT = washed('#ffe14d');

/** Afterimages trailing a Talon Dive, back along the line of the dive. */
function drawDiveTrail(look: Look, x: number, feet: number, face: number, t: number, alpha: number, tint?: Tint, weapon?: string): void {
  const len = Math.hypot(P.DIVE_VX, P.DIVE_VY), ux = (face * P.DIVE_VX) / len, uy = P.DIVE_VY / len;
  for (const [d, a] of [[14, 0.3], [7, 0.5]] as const) {
    drawArcher(look, x - ux * d, feet - uy * d, face, 'dive', t, alpha * a, undefined, tint, true, null, false, weapon);
  }
}

/** A colour laid over a frame's pixels, `wash` of the way (1 paints them solid). */
type Tint = { col: string; wash: number };
/** The usual tint: a light wash that keeps the frame's own shading. */
function washed(col: string): Tint {
  return { col, wash: 0.45 };
}

// scratch canvas for tinting a ghost's frame
const tintCv = document.createElement('canvas');
tintCv.width = ARCHER_W; tintCv.height = ARCHER_H;
const tintCtx = tintCv.getContext('2d') as CanvasRenderingContext2D;
/** The frame washed with a tint (only where the frame has pixels). */
function tinted(img: HTMLCanvasElement, tint: Tint): HTMLCanvasElement {
  // the prone and dive frames are bigger than standing ones
  if (tintCv.width !== img.width || tintCv.height !== img.height) { tintCv.width = img.width; tintCv.height = img.height; }
  tintCtx.globalCompositeOperation = 'source-over';
  tintCtx.globalAlpha = 1;
  tintCtx.clearRect(0, 0, img.width, img.height);
  tintCtx.drawImage(img, 0, 0);
  tintCtx.globalCompositeOperation = 'source-atop';
  tintCtx.globalAlpha = tint.wash;
  tintCtx.fillStyle = tint.col;
  tintCtx.fillRect(0, 0, img.width, img.height);
  return tintCv;
}

/** Other players: in their own look, with a name tag in their colour, played back
 *  smoothly, their skill effects replayed from their poses. */
export function drawGhosts(): void {
  const now = performance.now();
  game.fx.push(...dueShots(now));
  for (const [id, tr] of roster.tracks) {
    const g = view(tr, now);
    if (!g) continue;
    const col = tintFor(id);
    game.fx.push(...ghostFx(tr, g));
    // ghosts use the same 16x24 box; one on an older version (no look sent)
    // is washed in their colour instead
    const look = roster.looks.get(id), weapon = roster.weapons.get(id);
    // knocked out (#1339): their tombstone drops and their ghost rises, as
    // they saw it, timed from when they went down; after that they're out of
    // sight until they revive (waiting on their death dialog)
    const age = deathAge(tr, g, now);
    if (g.pose === 'dead') {
      if (age < PLAYER_DEATH_T) drawDeath({ x: g.x, y: g.y + 24, age, seed: 0 }, look ?? DEFAULT_LOOK, g.face);
      drawBubble(id, g.x, g.y - 2, now);
      continue;
    }
    if (g.pose === 'dive') drawDiveTrail(look ?? DEFAULT_LOOK, g.x, g.y + 24, g.face, now / 1000, 0.85, look ? undefined : washed(col), weapon);
    const feet = seated(g.pose, roster.chairs.get(id) ?? 'stool', g.x, g.y + 24, g.face);
    drawArcher(look ?? DEFAULT_LOOK, g.x, feet, g.face, g.pose, now / 1000, 0.85, g.since,
      look ? undefined : washed(col), false, emoteFor(id, now), blinking(id, now), weapon);
    // their pet, flying where they say it is (it fetches their coins, so it
    // isn't pinned to them), played back with them from their samples (#1337);
    // an older sender's pet only has the packet's own snapshot
    const pet = roster.pets.get(id);
    if (pet) {
      const at = g.pet ?? pet;
      drawPetKind(PET_LIST[pet.k] ?? 'goldfinch', at.x, at.y, now / 1000, pet.f, PET_MOTIONS[pet.m ?? 0], pet.h ?? 0, pet.e === 1);
    }
    // their level-up and job-up pillars ride along with them
    for (const f of game.fx) if (f.ghost === id) { f.x = g.x; f.y = g.y + 24; }
    const name = roster.names.get(id);
    // under her feet, in the tiny font the mob labels use: it stays out of the
    // way of the bubble above her head and reads on any tile — her name alone
    // now (#1614), on a translucent backdrop instead of a shadow
    if (name) {
      const nx = Math.round(g.x) - tinyWidth(name) / 2, ny = Math.round(feet) + 2;
      labelBackdrop(ctx, Math.round(nx) - 1, ny - 1, tinyWidth(name) + 2, TINY_H + 2);
      tinyText(ctx, name, nx, ny, col);
      // the title they wear rides under their name (#1588)
      drawTitleUnder(roster.titles.get(id) ?? '', g.x, ny + 9);
    }
    // a party member's vitals over their head (#1406): HP and MP bars and a
    // pip per status they're carrying; their bubble covers them when it's up
    if (roster.parties.get(id) === party.id) {
      const vit = roster.vitals.get(id);
      if (vit) drawVitals(vit, g.x, g.y);
    }
    drawBubble(id, g.x, g.y - 2, now);
  }
}

/** A party member's vitals over their head (#1406): HP and MP bars in the
 *  HUD's colours, and a pip for each status they're carrying. */
function drawVitals(v: Vitals, x: number, y: number): void {
  const bx = Math.round(x) - 9; // the 18px bars, centred on them
  const bar = (by: number, now: number, max: number, col: string): void => {
    ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, by - 1, 20, 4);
    ctx.fillStyle = '#16233a'; ctx.fillRect(bx, by, 18, 2);
    const fill = max > 0 ? Math.round(18 * clamp(now / max, 0, 1)) : 0;
    if (fill > 0) { ctx.fillStyle = col; ctx.fillRect(bx, by, fill, 2); }
  };
  bar(y - 8, v.h, v.hm, '#3fbf72');
  bar(y - 4, v.m, v.mm, '#3f8fd6');
  // their statuses, as pips beside the bars
  let px = bx + 21;
  for (const k of v.st) {
    const info = STATUS[k];
    if (!info) continue; // a status from a newer version we don't know
    ctx.fillStyle = '#000'; ctx.fillRect(px, y - 8, 4, 4);
    ctx.fillStyle = info.col; ctx.fillRect(px + 1, y - 7, 2, 2);
    px += 5;
  }
}

/** A sender's speech bubble, its bottom (tail tip) at (x, bottom). */
function drawBubble(id: string, x: number, bottom: number, now: number): void {
  const lines = bubbleFor(id, now);
  if (!lines) return;
  const px = Math.round(x); // the whole pixel the archer is drawn on, so the bubble rides with her
  const bw = Math.max(...lines.map((l) => textWidth(l))) + 6, bh = lines.length * 9 + 3;
  const bx = px - Math.round(bw / 2), by = Math.round(bottom - 3 - bh);
  ctx.fillStyle = '#0d1424'; ctx.fillRect(bx - 1, by, bw + 2, bh); ctx.fillRect(bx, by - 1, bw, bh + 2);
  ctx.fillStyle = '#f4f7fc'; ctx.fillRect(bx, by, bw, bh);
  // tail
  const tx = px;
  ctx.fillRect(tx - 1, by + bh, 3, 1); ctx.fillRect(tx, by + bh + 1, 1, 1);
  lines.forEach((l, i) => text(ctx, l, tx, by + 2 + i * 9, 1, '#1a2438', 'center'));
}

/** The Twin Echoes shadow: a black silhouette of the archer's own look and
 *  pose, ECHO_GAP px behind her, see-through at ECHO_ALPHA. */
const ECHO_TINT: Tint = { col: '#000', wash: 1 };
const ECHO_GAP = 4, ECHO_ALPHA = 0.75;

/** The pose the Twin Echoes shadow strikes, or null while it's hidden: it
 *  only steps out in combat (see player.combatT), stays out of Cyclone
 *  Sweep's whirl, and otherwise mirrors her pose, shooting only when she does. */
export function echoPose(): ArcherPose | null {
  if (!isLearned('twin-echoes') || player.combatT <= 0) return null;
  if (player.skillPose === 'spin' && player.castT > 0) return null;
  return localPose();
}

/** Seconds into the current cast, sped up by Haste (see atkSpeed), so the
 *  shoot animation's one-two fits a hasted attack; a Gale shot's clock is
 *  stretched so each of its shots plays the full one-two (galeStretch), and
 *  Bolt Flurry's clock folds into its strike pairs, so its one-two plays once
 *  per pair (pairFold). */
export const castSince = (): number => {
  const since = (player.castTotal - player.castT) * atkSpeed();
  if (player.cast === 'gale') return galeStretch('gale', since);
  if (player.cast === 'flurry') return pairFold(since, 2 * NUM_GAP * atkSpeed());
  return since;
};

/** A missed attack's i-frames are invisible (see combat's MISS_IFRAMES).
 *  A real hit blinks: she swaps between see-through and opaque every
 *  BLINK_STEP s, for the whole of the i-frames. */
export const BLINK_STEP = 1 / 8, HIT_ALPHA = 0.8;
export const invulnAlpha = (): number =>
  player.invuln > 0 && !player.invulnQuiet && Math.floor(player.invuln / BLINK_STEP) % 2 === 0 ? HIT_ALPHA : 1;

/** A worn title under its player's name tag (#1588): gold, centred on them,
 *  on a translucent backdrop like every other label (#1614). Nothing while
 *  no title is worn. */
function drawTitleUnder(title: string, cx: number, y: number): void {
  if (!title) return;
  const nx = Math.round(cx) - tinyWidth(title) / 2;
  labelBackdrop(ctx, Math.round(nx) - 1, y - 1, tinyWidth(title) + 2, TINY_H + 2);
  tinyText(ctx, title, nx, y, '#ffd166');
}

/** Your own name tag: identical to every other player's — your name under
 *  the feet, tiny font on a translucent backdrop (#1598, #1614), and your
 *  worn title under it (#1588). It draws before the sprite's early-outs, so
 *  the name stays at your position even while the sprite is hidden: death's
 *  stone and the ghost rise above your feet, not over the tag. */
function drawOwnTag(): void {
  const tag = myName();
  const feet = seatedY(localPose(), chair.kind ?? 'stool', player.x, player.y + player.h);
  const nx = Math.round(player.x) - tinyWidth(tag) / 2, ny = Math.round(feet) + 2;
  labelBackdrop(ctx, Math.round(nx) - 1, ny - 1, tinyWidth(tag) + 2, TINY_H + 2);
  tinyText(ctx, tag, nx, ny, tintFor(SELF));
  drawTitleUnder(wornTitleName(), player.x, ny + 9);
}

export function drawPlayer(): void {
  drawOwnTag();
  if (getPlayerDeath()) return; // down: the tombstone and ghost stand in for her (drawPlayerDeath)
  if (player.hang.t > 0) return; // Skyward Assault: she's gone into the strikes for the whole hover
  if (player.skillPose === 'vanish' && player.castT > 0) return; // Trefoil Tempest: she's gone for the whole cast
  // Electric Blitz: she's gone into the bolt for the rush, a spark riding it
  if (player.rush.t > 0 && player.rush.look === 'blitzRush') {
    drawLoop('blitzRush', player.x, player.y + player.h, game.time, 16, Math.sign(player.vx) || player.face); // the world's clock (#1615)
    return;
  }
  const weapon = gear.weapon?.name;
  if (player.diving && !player.rolling) drawDiveTrail(myLook(), player.x, player.y + player.h, player.face, game.time, invulnAlpha(), DIVE_TINT, weapon); // the world's clock (#1615)
  // Twin Echoes: the shadow archer fights at your side, mirroring your pose
  const echo = echoPose();
  if (echo) {
    drawArcher(myLook(), player.x - player.face * ECHO_GAP, player.y + player.h, player.face, echo,
      game.time, ECHO_ALPHA, castSince(), ECHO_TINT); // the world's clock (#1615)
  }
  // Rush Toss's streak grows behind her with the distance slid, its tail where she set off
  if (player.rush.t > 0 && player.rush.look === 'tossRush') {
    drawFxFrame('tossRush', player.x, player.y + player.h, player.rush.dist / player.rush.goal, Math.sign(player.vx) || player.face);
  }
  const pose = localPose();
  drawArcher(myLook(), player.x, seated(pose, chair.kind ?? 'stool', player.x, player.y + player.h, player.face), player.face, pose,
    game.time, invulnAlpha(), castSince(), undefined, true, emoteFor(SELF, performance.now()), blinking(SELF, game.time * 1000), weapon); // the sprite runs on the world's clock; the emote on its own (#1615)
  // Aqua Barrier: the shield bubble surrounds her for as long as the passive is learned
  if (bubbleUp()) drawLoop('bubble', player.x, player.y + player.h, game.time, 6); // the world's clock (#1615)
  drawBubble(SELF, player.x, player.y + player.h - ARCHER_H - 2, performance.now()); // over the sprite's head
}

/** A killed archer's own death: a tombstone drops out of the sky onto the
 *  spot she fell on, and her ghost rises out of it and fades (see deaths.ts).
 *  Drawn over the world, under the HUD. */
export function drawPlayerDeath(): void {
  const d = getPlayerDeath();
  if (d) drawDeath(d, myLook(), game.player.face);
}

/** A knocked-out archer's tombstone and rising ghost (hers, or another player's). */
function drawDeath(d: PlayerDeath, look: Look, face: number): void {
  const drop = tombDrop(d), rise = ghostRise(d);

  // the stone, dropped from above the screen: pixel art on whole pixels
  const y = Math.round(d.y - (1 - drop) * 90), x0 = Math.round(d.x) - (TOMB[0].length >> 1);
  ctx.save();
  ctx.globalAlpha = Math.min(1, drop * 2);
  TOMB.forEach((row, j) => [...row].forEach((ch, i) => {
    const col = TOMB_PAL[ch];
    if (col) { ctx.fillStyle = col; ctx.fillRect(x0 + i, y - TOMB.length + j, 1, 1); }
  }));
  ctx.restore();

  // the ghost: her own sprite, rising off the stone and fading out
  if (rise > 0) {
    const alpha = 1 - rise;
    drawArcher(look, d.x, d.y - 6 - rise * 34, face, 'idle', game.time, alpha * 0.85, undefined, washed('#cfe4ff')); // the world's clock (#1615)
  }
}
