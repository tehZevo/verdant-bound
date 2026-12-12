import { FX_DUR, P, SKILLS } from './config';
import type { FxKind, Mob, RushLook, SkillKey } from './types';
import { game, later, mobBounds, player } from './state';
import { damage, hitbox } from './combat';
import { surfaceBetween, surfaceYAt } from './physics';
import { sfx } from './audio';
import { skillStats, shotCount } from './progress';
import { alive, fxUnder, setPose } from './skillfx';
import { atkSpeed, castTime, tossTime, useTime } from './castrules';
import { standsOn } from './mobai';

/** The pending Rush Toss strike: armed by the rush, it tosses the carried
 *  enemies once the chain ends (see holdCarry and chainToss). */
let rushStrike: (() => void) | null = null;
/** The way the last slide pushed its carry, so a held carry stays in front. */
let carryFace = 1;

/** The airborne enemies the Talon Dive's rake hit: they come down with the
 *  plunge, and the landing roll carries them on (see landDive). */
let diveCarry: Mob[] = [];

/** Still with us: on the floor and not dying (one the rake killed dies where it was struck). */
const riding = (m: Mob): boolean => game.mobs.includes(m) && m.dying === undefined;

/** A raked enemy rides the dive while it's alive: one the rake's hits have
 *  already brought to 0 HP is left where it was struck, for its last hit. */
const alongForDive = (m: Mob): boolean => riding(m) && m.hp > 0;

/** The Talon Dive's rake struck `hit`: the airborne ones come down with you. */
export function carryDown(hit: Mob[]): void {
  diveCarry = hit.filter((m) => riding(m) && m.airTime > 0 && !m.training); // (the dummy's bolted down)
}

/** Drop a strike left over from an earlier rush, so it can't land later. */
export function clearRushStrike(): void {
  rushStrike = null;
  player.rush.hold = false;
}

/** The skills a held carry chains into: the next ground rush picks it up. */
const CARRIES = new Set<SkillKey>(['rush-toss', 'electric-blitz']);

/**
 * A cast fires while a rush's toss is held. Only a W link (Rising Arrows,
 * Skyward Assault) or no link at all gets the toss: the strike, its spike and
 * the launch (see tosses). Anything else skips it: no strike, no spike, no
 * toss damage. Another ground rush keeps the carry (its own slide scoops the
 * enemies up again); any other link lets them go where they stand.
 */
export function chainToss(kind: SkillKey): void {
  if (!player.rush.hold) return;
  if (tosses(kind)) rushStrike?.();
  else skipToss(kind);
}

/** The toss only plays into the aerial kit: when a W skill links off it, or
 *  when nothing does. */
const tosses = (next: SkillKey | null): boolean => !next || SKILLS[next].key === 'w';

/** Drop the toss: a ground rush keeps the carry, anything else releases it. */
function skipToss(next: SkillKey): void {
  clearRushStrike();
  if (!CARRIES.has(next)) player.rush.carry = [];
}

/** A finished slide holds its carry in front of you until the chain's next
 *  move is known: the toss lands at the end of the slide, and its own 0.2s
 *  plays out before the recovery. (A buffered press fires on a later step,
 *  and chainToss settles it then.) */
function holdCarry(): void {
  push(carryFace);
  // The cast's use time is the slide plus the toss (see castTime), so the
  // slide is over once the toss's time (tossTime) is left.
  const next = player.casting.queued;
  if (next && !tosses(next)) {
    // No toss means no toss phase: the link fires as the slide ends, rather
    // than waiting out a 0.2s that plays nothing.
    if (player.rush.t <= 0) endCastForChain();
    return;
  }
  if (player.casting.useT <= tossTime()) rushStrike?.();
}

/** Cut the cast at its slide's end, so the buffered rush that carries the
 *  enemies on fires on the next step (see update.bufferHeld). */
function endCastForChain(): void {
  player.casting.useT = 0;
  player.castT = 0;
}

/** Start a slide (or the Talon Dive's plunge) that scoops up enemies for `t` seconds. */
export function startSlide(t: number, goal = 0, look: RushLook | null = null, key: SkillKey = 'rush-toss'): void {
  player.rush.t = t;
  player.rush.dir = player.face; // the way the slide is headed, fixed for its length
  player.rush.dist = 0;
  player.rush.goal = goal;
  player.rush.carry = [];
  player.rush.look = look;
  player.rush.scuff = 0;
  player.rush.key = key;
  player.rush.ease = undefined;
}

/** px between the scuffs a ground rush leaves on the floor. */
const SCUFF_GAP = 12;
/** Leave a fading scuff where the slide has been (Rush Toss: dust and wind;
 *  Electric Blitz: scorch and sparks). */
function scuff(dx: number): void {
  const look = player.rush.look;
  if (!look || !player.onGround) return;
  player.rush.scuff = (player.rush.scuff ?? 0) + dx;
  if (player.rush.scuff < SCUFF_GAP) return;
  player.rush.scuff -= SCUFF_GAP;
  const type = look === 'blitzRush' ? 'blitzTrail' : 'tossTrail';
  game.fx.push({ type, x: player.x, y: player.y + player.h, t: FX_DUR[type], face: Math.sign(player.vx) || player.face });
}

/**
 * Rush Toss slide, on the fixed step (after the player moves): pick up the
 * enemies the slide runs into and push them along in front, and land the
 * strike when the slide ends (time up, slowed down, or left the ground).
 */
export function updateRush(dt: number): void {
  if (player.rush.t > 0) slideStep(dt);
  // after the slide's step, so the toss lands on the frame the slide ends
  if (player.rush.hold) holdCarry();
}

/** One fixed step of a slide that is still running. */
function slideStep(dt: number): void {
  player.rush.t -= dt;
  player.rush.dist += Math.abs(player.vx) * dt;
  scuff(Math.abs(player.vx) * dt);
  // the direction the slide started in, kept for its whole length
  const face = player.rush.dir;
  carryFace = face;
  grab(face, player.rush.key ?? 'rush-toss', Math.abs(player.vx) * dt);
  push(face);
  // the slide covers its fixed distance: contact with an enemy slows you, but
  // the slide keeps going until the distance (or the ground, or the clock) ends
  // (an eased ground rush runs its whole clock: it slows to a stop by design)
  const done = player.rush.ease ? player.rush.t <= 0
    : player.rush.dist >= player.rush.goal || player.rush.t <= 0 || Math.abs(player.vx) < 30;
  if (done || !player.onGround) endRush();
}

/** Scoop up the enemies the slide runs into; the charge hits each one for its
 *  per-skill rush count (Rush Toss once, Electric Blitz twice), doubled by
 *  Twin Echoes, at RUSH_HIT's share of the skill's damage. The count rides
 *  `shotCount`, so each hit is its own application and its own number. */
function grab(face: number, key: SkillKey, moved = 0): void {
  const r = skillStats(key);
  // the grab reaches behind you too, so an enemy at your back is scooped up
  // and carried round to the front, and back over the ground this step
  // covered, so a fast slide can't step past one
  const back = P.RUSH_GRAB_BACK + moved;
  const grabX = player.x + face * (P.RUSH_GRAB - back) / 2;
  for (const m of hitbox(grabX, player.y + player.h / 2, P.RUSH_GRAB + back, 40)) {
    if (player.rush.carry.length >= r.targets) break; // carry only as many as it hits
    if (player.rush.carry.some((c) => c.m === m) || m.training) continue; // (the dummy's bolted down)
    player.rush.carry.push({ m, off: Math.max(10, (m.x - player.x) * face) });
    // a carried enemy can't die mid-carry: its death waits for the strike (see mobai)
    // the scoop lands the skill's own rush hits (Blitz twice), doubled by Twin Echoes
    damage(m, r.dmg * P.RUSH_HIT, { hits: shotCount({ ...r, hits: SKILLS[key].rushHits ?? 1 }), stunBonus: key === 'electric-blitz' });
  }
}

/** Push the carried enemies along in front of the slide. */
function push(face: number): void {
  player.rush.carry = player.rush.carry.filter((c) => game.mobs.includes(c.m));
  for (const { m, off } of player.rush.carry) {
    const [lo, hi] = mobBounds(m);
    m.x = Math.max(lo, Math.min(hi, player.x + face * off)); m.vx = 0;
    // keep the pushed enemy standing on the surface at its new x (a slope can
    // rise or drop more than a frame's landing reach); a boss stands on any
    // platform, so it climbs a block's ramp rather than sinking into it
    const feet = m.y + m.h;
    const s = surfaceBetween(m.x, m.w, feet - 24, feet + 24, null, standsOn(m));
    if (s && m.airTime <= 0) { m.y = surfaceYAt(s, m.x) - m.h; m.vy = 0; }
  }
}

/** End a Rush Toss slide now; its strike waits on the chain (see holdCarry). */
export function endRush(): void {
  // Rush Toss's streak stays a moment where the slide stopped, fading
  if (player.rush.look === 'tossRush') {
    game.fx.push({ type: 'tossFade', x: player.x, y: player.y + player.h, t: FX_DUR.tossFade, face: carryFace });
  }
  player.rush.t = 0;
  player.rush.ease = undefined;
  player.rush.look = null;
  player.rush.hold = rushStrike !== null;
  // The Talon Dive runs as long as its fall, not a set use time: its toss
  // follows the landing roll, so the cast runs on for exactly the toss.
  if (player.rush.hold && player.casting.key === 'talon-dive') player.casting.useT = tossTime();
}

/**
 * The ground rush (Q on the ground): slide
 * forward, scooping up the enemies in the way and pushing them along; the
 * strike lands when the slide ends: out of time, slowed, or at a platform
 * edge (see updateRush). Electric Blitz is the charged version: a faster,
 * longer slide that spends a banked charge (`blitz`).
 */
export function groundRush(blitz: boolean): void {
  const key: SkillKey = blitz ? 'electric-blitz' : 'rush-toss';
  setPose('rush', castTime(key)); // the pose runs through the toss, not just the slide
  if (blitz) blitzBuild();
  else easedSlide(useTime(key), P.RUSH_DIST, key, 'tossRush', 'rush', 2); // a quadratic ease
}

/** Electric Blitz: she stands while the bolt builds ahead of her, then is
 *  fired along it (unless the cast was cut short meanwhile). */
function blitzBuild(): void {
  player.blitz.charges--;
  player.vx = 0;
  // The bolt builds, and the blitz flies, in the direction you're facing when
  // you press Q. You can turn freely during the build (steer() lets a rush
  // always turn), so this is the only place that direction is settled.
  const face = player.face;
  game.fx.push({ type: 'blitzBolt', x: player.x, y: player.y + player.h, t: FX_DUR.blitzBolt, face });
  later(P.BLITZ_BUILD / atkSpeed(), () => {
    if (player.cast !== 'rush' || player.castT <= 0 || !player.onGround) return;
    player.face = face; // the slide leaves the way the bolt was built, not wherever she's turned to since
    // the build is part of the use time: the slide gets what's left of it
    easedSlide(Math.max(P.STEP, useTime('electric-blitz') - P.BLITZ_BUILD / atkSpeed()), P.BLITZ_DIST, 'electric-blitz', 'blitzRush');
  });
}

/** Set up the strike that tosses the carry when the chain ends, and return it. */
function armStrike(key: SkillKey, fx: FxKind = 'rush'): void {
  sfx[key === 'electric-blitz' ? 'blitz' : 'rushToss']();
  rushStrike = (): void => {
    clearRushStrike();
    strike(player.rush.dir, fx, key); // the toss goes the way the slide went
  };
}

/** Slide forward at `v` px/s, for at most `t` s or `dist` px, striking (with
 *  burst `fx`) at the end; `look` is the slide's own effect on the archer. */
function slide(v: number, t: number, dist: number, key: SkillKey, fx: FxKind = 'rush', look: RushLook | null = null): void {
  armStrike(key, fx);
  player.vx = player.face * v;
  startSlide(t, dist, look, key);
}

/** A ground rush's slide: `dist` px in exactly `t` s (its share of the use
 *  time), on the curve easeSlide follows. The toss starts as it ends. */
function easedSlide(t: number, dist: number, key: SkillKey, look: RushLook | null, fx: FxKind = 'rush', power = 3): void {
  slide((power * dist) / t, t, dist, key, fx, look); // (the curve's opening speed)
  player.rush.ease = { target: player.x + player.face * dist, power };
}

/** Steer an eased slide (on the fixed step, before the move): an ease-out
 *  (quadratic for Rush Toss and the dive's roll, cubic for the Blitz) onto its
 *  target, fast off the foot and slowing to a stop just as its time runs out. Each step re-solves the curve from where she is over the
 *  time left (the ease is self-similar, so this is the same curve), which
 *  keeps it on target from any starting frame. It sets vx, not x, so slopes,
 *  the platform-edge stop (move.skillForces) and the carry all still apply. */
export function easeSlide(dt: number): void {
  const ease = player.rush.ease;
  if (!ease || player.rush.t <= 0) return;
  const s = Math.min(1, dt / player.rush.t);
  player.vx = ((ease.target - player.x) * (1 - (1 - s) ** ease.power)) / dt;
}

/** Quick Toss (#1625): a ground W with no rush first throws the rush's toss
 *  on the spot, launching the enemies ahead, so the W that follows has them
 *  airborne the same as off a Rush Toss. */
export function quickToss(): void {
  sfx.rushToss();
  strike(player.face, 'rush', 'rush-toss');
}

/** The rush's strike: the carried enemies, then the nearest ones ahead. `fx`
 *  is the burst under each target (the dive's landing has its own). `key` is
 *  the skill being cast (Rush Toss or its Electric Blitz upgrade). */
function strike(face: number, fx: FxKind, key: SkillKey): void {
  const r = skillStats(key);
  const carried = player.rush.carry.map((c) => c.m);
  player.rush.carry = [];
  const cx = player.x + face * 24;
  const near = hitbox(cx, player.y + player.h / 2, 96, 64).filter((m) => !carried.includes(m));
  const tg = alive([...carried, ...near]).slice(0, r.targets);
  // a horn of light erupts under each target (or ahead, if none)
  fxUnder(fx, tg, cx, player.y + player.h, FX_DUR[fx]);
  // the rush carries and hits (a Blitz strikes twice), tossing the targets
  // skyward; it lands as the chain ends, just before the skill that ends it
  // (only into a W link or none: see tosses). The toss itself lands as
  // exactly one hit at 100% of base attack for every variant — the skill's
  // dmg row, its hit count and Twin Echoes no longer stack on it (#1387)
  alive(tg).forEach((m) => damage(m, 1, { launch: true, hits: 1, stunBonus: key === 'electric-blitz' }));
}

/** The Talon Dive's plunge moved `d` px (on the fixed step, after the move).
 *  The dive covers P.DIVE_DIST in all: still in
 *  the air as it runs out, it eases off over the last P.DIVE_EASE px, then
 *  the plunge ends and you just drop, with no roll and no toss. */
export function travelDive(d: number): void {
  player.diveDist += d;
  // the raked enemies plunge alongside you, until they land on their own floor
  diveCarry = diveCarry.filter(alongForDive);
  for (const m of diveCarry) {
    if (m.airTime > 0) { m.vx = player.vx; m.vy = player.vy; }
  }
  if (player.onGround) return; // landed: the roll covers what's left (landDive)
  const left = P.DIVE_DIST - player.diveDist;
  if (left <= 0) {
    player.diving = false;
    diveCarry = []; // no roll to hand them to: they fall on their own from here
    player.vx *= 0.3; player.vy = Math.min(player.vy, 60); // the plunge spent: fall from here
    return;
  }
  if (left < P.DIVE_EASE) { player.vx *= 0.8; player.vy *= 0.8; }
}

/** The Talon Dive touched down: roll out of it with no pause, a slide of its
 *  own, eased to a stop over the dive's use time (the cast stretches to cover
 *  it), that scoops up and strikes like the rush, for whatever's left of the
 *  dive's P.DIVE_DIST. Its links fire off the landing roll's strike, not off
 *  the coil. */
/** A Gale Stream dodge roll touched down: it just ends, keeping the roll's
 *  sideways momentum to skid out on (no rush slide, no spike, no damage). */
function landRoll(): void {
  player.rolling = false;
}

export function landDive(): void {
  if (!player.diving || !player.onGround) return;
  player.diving = false;
  if (player.rolling) { landRoll(); return; }
  // The dive lands committed: the roll runs the way the plunge went, whatever
  // the facing has been turned to since (a buffered follow-up re-aims it every
  // frame it waits, see update.fireBuffered). The follow-up still fires the
  // way the stick points once it lands; the roll itself never turns.
  player.face = player.rush.dir;
  // The roll eases to a stop over the dive's own use time, covering what's
  // left of the distance; the cast stretches to cover it, so the toss lands
  // when the roll ends, not when the cast clock ran out (see endRush). The
  // dive's use time is the roll's knob: tuning it tunes the glide with it.
  // A plunge that landed with the distance spent doesn't roll: it tosses now.
  // (the distance left is measured along the plunge's diagonal; the roll covers
  // just its horizontal part)
  const left = Math.max(0, P.DIVE_DIST - player.diveDist) * P.DIVE_VX / Math.hypot(P.DIVE_VX, P.DIVE_VY);
  const t = left < 2 ? P.STEP : useTime('talon-dive');
  player.casting.useT = Math.max(player.casting.useT, t + tossTime());
  setPose('dive', t + tossTime()); // the roll and its toss are the tail of the dive's own animation
  easedSlide(t, left, 'rush-toss', null, 'diveLand', 2); // a gentler, quadratic ease
  // the enemies the rake brought down land with you (the roll's push sets
  // them on their own floor), and ride the roll in front of you, for its toss
  const face = player.face;
  const landed = diveCarry.filter(alongForDive);
  for (const m of landed) { m.y = player.y + player.h - m.h; m.vy = 0; m.airTime = 0; }
  player.rush.carry = landed.map((m) => ({ m, off: Math.max(10, (m.x - player.x) * face) }));
  diveCarry = [];
}
