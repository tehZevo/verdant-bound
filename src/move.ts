import { FX_DUR, P, TILE, WORLD } from './config';
import { hurtPlayer } from './boss';
import { game, player } from './state';
import { held, pressed } from './input';
import { catchClimbable, collideGround, integrate, surfaceAt, surfaceBetween } from './physics';
import { nimbleJump, nimbleSpeed } from './progress';
import { sfx } from './audio';
import { isIcy } from './world';
import { slowFactor } from './status';
import { clamp } from './util';
import { easeSlide, landDive, travelDive } from './rush';
import { setPose } from './skillfx';
import { streaming } from './rapid';

/** Countdown to Acrobatics's next rising-streak effect. */
let climbFxT = 0;

/** -1 / 1 while exactly one of Left / Right is held, else 0 (both, or neither). */
export const heldDir = (): -1 | 0 | 1 =>
  held('left') && held('right') ? 0 : held('left') ? -1 : held('right') ? 1 : 0;

/**
 * The player's movement for one fixed step: on a rope or ladder, hovering in
 * a Skyward Assault, or walking / falling under physics. `locked` (a skill's use
 * time) blocks movement input.
 */
export function movePlayer(dt: number, locked: boolean): void {
  const wasGround = player.onGround;
  // The landing lockout counts down here, wherever the player is (a rope, a
  // hover), so it always expires on game time.
  if (player.landLock > 0) {
    player.landLock -= dt;
    // Snap the float residue so the delay lasts exactly P.JUMP_DELAY of game
    // time, not one step longer.
    if (player.landLock < 1e-9) player.landLock = 0;
  }
  if (player.onGround || player.climb) player.glides = 0; // Feather Steps come back (P.GLIDE_MAX per jump)
  // Where the current fall is measured from: the footing you left, or, while
  // you're still rising, the top of the arc (see fallDamage).
  player.fallFrom = player.onGround || player.climb
    ? player.y + player.h
    : Math.min(player.fallFrom, player.y + player.h);
  // A freezing cast (Trefoil Tempest) pins you in place: no gravity, no drift.
  if (player.casting.freeze) {
    player.vx = 0; player.vy = 0;
    player.animState = 'jump';
    return;
  }
  // Jump only leaves a climbable with Left/Right held; otherwise it does nothing.
  const offDir = heldDir();
  if (player.climb && (!pressed('jump') || locked || offDir === 0)) climb(dt, locked);
  else {
    if (player.climb) jumpOffClimb(offDir);
    if (player.hang.t > 0) hover(dt);
    else walk(dt, locked);
  }
  clampToWorld();
  player.anim += dt * (player.animState === 'walk' ? 9 : 4);
  if (!wasGround && player.onGround) {
    // Touchdowns keep all of your horizontal momentum, but Jump is locked out
    // for P.JUMP_DELAY: you can't jump again until you've stood for that long.
    player.landLock = P.JUMP_DELAY;
    fallDamage();
  }
}

/** A long drop hurts on landing: more than P.FALL_TILES tiles of fall deals
 *  P.FALL_DMG_MIN damage, scaling up to P.FALL_DMG_MAX at P.FALL_TILES_FULL,
 *  with the usual knockback of any hit (see hurtPlayer). */
function fallDamage(): void {
  const drop = (player.y + player.h - player.fallFrom) / TILE;
  if (drop <= P.FALL_TILES) return;
  const scale = Math.min(1, (drop - P.FALL_TILES) / (P.FALL_TILES_FULL - P.FALL_TILES));
  const dmg = Math.round(P.FALL_DMG_MIN + scale * (P.FALL_DMG_MAX - P.FALL_DMG_MIN));
  // the usual knockback, off the floor and backward; the attacker's level is
  // your own, so the level gap never turns a long fall into a "miss" — and a
  // hard landing is no one's attack to dodge, so it takes no evasion either —
  // and armor takes none of it off (a hard landing hurts the same in any kit)
  hurtPlayer(dmg, player.x + player.face, player.level, false, false);
}

/** On a rope / ladder (v83 rules: see catchClimbable): Up/Down climbs, and
 *  with Acrobatics, Up + Jump rushes up and pops off the top. */
function climb(dt: number, locked: boolean): void {
  const r = player.climb!;
  if (!locked && pressed('jump') && held('up') && player.ranks['acrobatics']) { player.climbRush = true; sfx.jump(); }
  if (player.climbRush) {
    player.y -= P.CLIMB_RUSH * dt;
    // green streaks shoot up past her as she rushes
    climbFxT -= dt;
    if (climbFxT <= 0) { climbFxT = 0.1; game.fx.push({ type: 'climbRise', x: player.x, y: player.y + player.h, t: FX_DUR.climbRise }); }
  } else {
    climbFxT = 0;
    if (!locked && held('up')) player.y -= P.CLIMB * dt;
    else if (!locked && held('down')) player.y += P.CLIMB * dt;
  }
  const top = r.y1 - player.h, bot = r.y2 - player.h;
  player.y = clamp(player.y, top, bot);
  player.x = r.x;
  player.vx = 0; player.vy = 0;
  player.animState = 'climb';
  if (player.climbRush && player.y <= top + 0.5) {
    // reached the top mid-rush: jump up off it, then land on the platform
    player.climb = null;
    player.climbRush = false;
    player.onGround = false;
    player.vy = -P.JUMP_V * P.CLIMB_RUSH_POP;
  } else if (player.y <= top + 0.5 || player.y >= bot - 0.5) {
    player.climb = null;
    player.onGround = true;
  }
}

/** Jump off a climbable, in the held direction. */
function jumpOffClimb(dir: -1 | 1 | 0): void {
  player.climb = null;
  player.climbRush = false;
  player.onGround = false;
  player.vy = -P.JUMP_V * 0.45;
  player.vx = dir * P.JUMP_H;
  player.face = dir as 1 | -1;
  // holding Up would otherwise re-catch this rope the same frame
  player.leftClimbX = player.x;
}

/** Skyward Assault: hover in place for the cast's use time. All its damage
 *  lands as one application when the cast begins (see skillcasts), so this
 *  only holds her up. */
function hover(dt: number): void {
  player.hang.t -= dt;
  // (a Trefoil Tempest pressed during the hover fires as it ends: the finisher on
  // the Q -> W -> AB chain, see links.linkHeld)
  player.vx = 0; player.vy = 0;
  player.animState = 'jump';
}

/** Keep her inside the world's sides (x is her centre). Hitting one stops
 *  the speed into it, like the ceiling does, so she can walk away at once
 *  rather than first braking off the momentum that carried her there. */
function clampToWorld(): void {
  const lo = player.w / 2, hi = WORLD.w - player.w / 2;
  if (player.x <= lo && player.vx < 0) player.vx = 0;
  if (player.x >= hi && player.vx > 0) player.vx = 0;
  player.x = clamp(player.x, lo, hi);
}

/** Walking, jumping and falling: steer, apply the skills' pushes, integrate
 *  and collide, then catch a climbable or pick the animation. */
function walk(dt: number, locked: boolean): void {
  // Jump is movement, like walking: it reads the key directly, fires on the
  // ground whenever a skill's use time isn't locking movement, and is never
  // buffered. Holding it re-jumps once a touchdown's landing lockout
  // (P.JUMP_DELAY) has run out.
  if (!locked && player.onGround && player.landLock <= 0 && held('jump')) jump();
  // Walking is the held key, not the speed: Left/Right plays the walk from
  // the first frame, and a slide with neither held (friction, ice, a
  // knockback) shows the idle. Holding Down on the ground lies you flat, but
  // Left/Right wins: you stand straight up and walk, and lie back down when
  // you let go.
  const walking = !locked && (held('left') || held('right'));
  const prone = player.onGround && !locked && held('down') && !walking;
  steer(dt, locked);
  skillForces(dt);
  const prevFeet = player.y + player.h, prevX = player.x;
  // A fast slide on the ground (the Blitz's opening burst covers ~40px a
  // step) moves in short legs, each one stood on the ground and checked for
  // an edge, so it rides a ramp shorter than its step rather than leaping it.
  const legs = player.rush.t > 0 && player.onGround ? Math.max(1, Math.ceil(Math.abs(player.vx * dt) / RUSH_LEG)) : 1;
  for (let i = 0; i < legs; i++) {
    if (player.rush.t > 0 && player.onGround) edgeStop(dt / legs);
    const legFeet = player.y + player.h, legX = player.x;
    integrate(player, dt / legs);
    // clamp to the world before colliding, so the ground test uses the final x;
    // vertically too: chained aerial hops (Ember Rain's stacked momentum)
    // can't carry you off the top of the map
    clampToWorld();
    // Hitting the ceiling ends the rise, so the speed goes with the position
    // and you stop cleanly rather than sliding along the top of the map with
    // your jump's momentum still in you.
    if (player.y <= 0) { player.y = 0; player.vy = 0; }
    else player.y = Math.min(player.y, WORLD.h - player.h);
    collideGround(player, legFeet, legX);
  }
  // a Talon Dive counts its diagonal travel; touching down rolls into the rush this same frame
  if (player.diving && !player.rolling) travelDive(Math.hypot(player.x - prevX, player.y + player.h - prevFeet));
  landDive();
  // grab a rope/ladder first, so a rope hanging from the platform you're
  // standing on is caught before the drop-through consumes the Down press
  if (grabClimbable()) return;
  player.animState = !player.onGround ? (player.vy > 60 ? 'fall' : 'jump')
    : prone ? 'prone' : walking ? 'walk' : 'idle';
}

/** On ice, how much of your usual grip (acceleration and friction) you keep. */
export const ICE_GRIP = 0.2;

/** Your grip on the ground (1 = normal): the cold areas are slippery on every floor. */
export const grip = (): number => (isIcy(game.floor.place) ? ICE_GRIP : 1);

/** Horizontal control: accelerate toward the walk speed on the ground (ice
 *  slows the pickup and the stop); in the air, keep momentum and only brake. */
function steer(dt: number, locked: boolean): void {
  const slow = (player.cast === 'rush' || player.cast === 'dive' ? 0.55 : streaming() ? P.GALE_SLOW : 1) * slowFactor(player); // chill slows you
  // Facing follows the held direction while you're free; during a cast's lock
  // it stays put, and the buffered skill carries the direction you press it
  // with (see skills.ts's buffer). A Gale Stream holds its facing: walking
  // backward keeps it firing ahead. Holding both directions is no direction
  // and leaves your facing where it was.
  const turn = !streaming() && !locked;
  const faceDir = turn ? heldDir() : 0;
  if (faceDir !== 0) player.face = faceDir;
  let target = 0;
  const speed = P.WALK * nimbleSpeed();
  // holding both directions is no direction: you don't move left or right
  if (!locked && held('left') !== held('right')) target = (held('right') ? speed : -speed) * slow;
  if (!player.onGround) {
    // holding against your motion brakes toward a standstill but never turns you around
    if (target !== 0 && Math.sign(target) === -Math.sign(player.vx)) {
      const b = P.AIR_BRAKE * dt;
      player.vx = player.vx > 0 ? Math.max(0, player.vx - b) : Math.min(0, player.vx + b);
    } else {
      player.vx *= 0.995;
    }
  } else {
    const a = (target !== 0 ? P.ACCEL : P.FRICTION) * grip() * dt;
    player.vx += clamp(target - player.vx, -a, a);
  }
}

/** s of the jump's takeoff pose. */
const JUMP_POSE = 0.16;

/** Jump. Down + Jump drops through the platform underfoot (not the ground
 *  slab): a small hop, then fall; that whole block is ignored until the
 *  player lands on something else. While a Gale Stream streams, Jump is
 *  instead a dive roll: a small hop and a roll that's invulnerable, and the
 *  stream turns to fire the way you roll from. */
function jump(): void {
  if (streaming()) { jumpRoll(); return; }
  setPose('jump', JUMP_POSE);
  sfx.jump();
  player.skillPose = null; // a jump ends the last cast's spin / vanish pose
  const under = held('down') ? surfaceAt(player.x, player.y + player.h, player.w) : null;
  player.onGround = false;
  if (under && !under.ground && under.block !== undefined) {
    player.dropBlock = under.block;
    player.dropY = player.y + player.h;
    player.vy = -P.DROP_HOP_V;
    return;
  }
  player.vy = -P.JUMP_V * nimbleJump();
  // No horizontal snap — the jump keeps your momentum — but holding a
  // direction at takeoff adds a boost: up to P.JUMP_H that way, less the
  // faster you're already moving it, and you face the way you jump. Holding
  // nothing, or both directions, adds no boost and turns you nowhere.
  const dir = heldDir();
  if (dir !== 0) {
    const cap = P.JUMP_H;
    player.vx += dir * clamp(cap - player.vx * dir, 0, cap);
    player.face = dir;
  }
}

/** The dodge roll a Jump makes mid-Gale Stream: a short hop and a roll the
 *  way you're holding (away from your facing if you hold nothing),
 *  invulnerable for its length. The stream fires the opposite way to the
 *  roll, holding fire through the roll's use time (P.ROLL_USE) and picking
 *  up as its recovery (P.ROLL_DELAY) starts. The roll lands on its own (see
 *  rush.landDive): no rush slide, no strike, no damage. */
function jumpRoll(): void {
  const dir: 1 | -1 = held('left') ? -1 : held('right') ? 1 : player.face === 1 ? -1 : 1;
  setPose('jump', JUMP_POSE);
  sfx.jump();
  player.skillPose = null;
  player.onGround = false;
  player.vy = -P.ROLL_HOP_V;
  player.vx = dir * P.ROLL_VX;
  player.diving = true; // the roll's pose (no speed trail: see rolling)
  player.rolling = true;
  player.invuln = P.ROLL_INVULN;
  // the stream fires back the other way from the roll, and you face it
  player.rapid.face = dir === 1 ? -1 : 1;
  player.face = player.rapid.face;
  player.rapid.pauseT = P.ROLL_USE;
  // the roll's own commitment: its use time, then a short recovery
  player.casting.key = null;
  player.casting.useT = P.ROLL_USE;
  player.casting.recoverT = P.ROLL_DELAY;
}

/** The longest leg a grounded slide moves in one go (see walk). */
const RUSH_LEG = 8;

/** Rush Toss never slides you off a platform or past the map's edge: stop
 *  there instead (the eased slide would otherwise keep pushing into the wall). */
function edgeStop(dt: number): void {
  const feet = player.y + player.h, nx = player.x + player.vx * dt;
  const inWorld = nx >= player.w / 2 && nx <= WORLD.w - player.w / 2;
  if (!inWorld || !surfaceBetween(nx, 1, feet - 12, feet + 12)) player.vx = 0;
}

/** Skills that push the player around while they play. */
function skillForces(dt: number): void {
  easeSlide(dt);
  // Cyclone Sweep: the sweep lifts you gently, so you rise slowly through the animation
  if (player.cast === 'shoot' && player.skillPose === 'spin' && !player.onGround) {
    // half a step of gravity: integrate() moves on the average of the pre- and
    // post-gravity speeds, so this lifts you exactly SPIN_RISE_V px/s this step
    player.vy = -P.SPIN_RISE_V - P.GRAVITY * dt / 2;
  }

}

/** Catch a rope / ladder in reach (see catchClimbable); true if caught. */
function grabClimbable(): boolean {
  const c = catchClimbable();
  if (!c) return false;
  player.climb = c;
  player.dropBlock = null;
  // Grabbing the climb ends a movement skill's commitment: the rope takes
  // over from the Feather Step's tumble rather than waiting it out.
  player.casting.useT = 0;
  player.casting.recoverT = 0;
  player.casting.key = null;
  player.x = c.x;
  player.y = clamp(player.y, c.y1 - player.h, c.y2 - player.h);
  player.vx = 0; player.vy = 0;
  player.onGround = false;
  player.animState = 'climb';
  return true;
}

