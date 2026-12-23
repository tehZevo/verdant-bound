import { FX_DUR, P } from './config';
import { game, later, player } from './state';
import { airborneInBox, damage, hitbox, NUM_GAP, spawnArrow } from './combat';
import { surfaceBetween } from './physics';
import { surfaceYAt } from './surface';
import { sfx } from './audio';
import { netShot } from './net';
import { shotCount } from './progress';
import { endHover } from './links';
import { carryDown, clearRushStrike, groundRush, startSlide } from './rush';
import { atkSpeed, useTime } from './castrules';
import { applyStatus, hasStatus } from './status';
import { barrageTargets } from './skills';
import { DROP_BACK, TIDE_FRAMES, tideArrives } from './fxsprites';
import { alive, eachShot, flurryBox, fxUnder, nearest, pose, setPose, shotBox } from './skillfx';
import { windArrows } from './windarrows';
import { BAKED_FX } from './baked';
import { LAYER_W } from './layered';

import type { Mob, ShotSprite, SkillKey, SkillRank } from './types';

/**
 * What each skill does once cast() has let it through (and paid for it).
 * Every skill resolves on an instant hitbox; multi-hit skills re-evaluate the
 * box on each tick, exactly like classic MMOs' attack frames. Damage, MP cost,
 * hit count and target count come from the skill's stats (`r`).
 */
type Cast = (r: SkillRank) => void;

/** The bow's muzzle, px ahead of her centre (and down from her top). */
export const MUZZLE_X = 8, MUZZLE_Y = 13;
/** How far past the muzzle a shot's tip starts (#1309): far enough that its
 *  trail (the sheet's tip origin is the trail's length) ends at her front edge
 *  instead of poking out from behind her body (shots draw under her). */
export const shotLead = (sprite: ShotSprite): number => LAYER_W / 2 - MUZZLE_X + (BAKED_FX[sprite]?.x ?? 0);

/** Fire a cast's `n` strikes one after another, NUM_GAP apart, so each
 *  lands as the stack's next number rises: `fire(i)` looses strike i. The
 *  first goes now. Only the look and the sound are spaced out: the cast's
 *  targets and damage were settled when it was cast, and ride on strike 0. */
function strikes(n: number, fire: (i: number) => void): void {
  fire(0);
  for (let i = 1; i < n; i++) later(i * NUM_GAP, () => fire(i));
}

/** Where her bow's muzzle is now, facing `face`. */
const muzzleAt = (face: number): { x: number; y: number } => ({ x: player.x + face * MUZZLE_X, y: player.y + MUZZLE_Y });

/** A strike's launch (#1402): one bolt flashing out of her repeater, riding
 *  her muzzle as she moves, so a volley shows its own number of shots. */
function launchFlash(type: 'shotLaunch' | 'boltLaunch', face: number): void {
  const at = muzzleAt(face);
  game.fx.push({ type, x: at.x, y: at.y, t: FX_DUR[type], face, bow: true });
}

/** A launched arrow homes on its target's height as it flies (#1402). */
const homeOn = (m: Mob | undefined): (() => number) | undefined => m && ((): number => m.y + m.h / 2);

/** Quick Shot / Double Shot: draw the bow (a short windup), then release
 *  `n` strikes (Quick Shot's lone arrow, Double Shot's two bolts one after the
 *  other), each sending one arrow at each of the closest enemies, flying out
 *  at ARROW_V. Their hits carry the 1.3x bonus against burning enemies, like
 *  Bolt Flurry's (see burnBonus). Off a Skyward Assault hover it's a ground
 *  link, so it drops you (see links.ts). */
const twinShot = (sprite: ShotSprite, n: number, launch?: 'shotLaunch'): Cast => (r) => {
  endHover();
  pose('shoot', 'double-shot');
  const face = player.face;
  const tg = shotBox(r.targets);
  later(P.Z_WINDUP / atkSpeed(), () => {
    const mx = player.x + face * MUZZLE_X, my = player.y + MUZZLE_Y;
    // a whiff flies to the far end of the aim box (from the muzzle)
    const reach = P.SHOT_REACH - MUZZLE_X;
    const live = alive(tg);
    // other players see the shot reach the first target (or whiff across the range)
    const near = live[0];
    const shots = shotCount(r);
    netShot(mx, my, face, near ? Math.abs(near.x - mx) : reach, shots);
    // Each strike fires one arrow per target (a lone arrow across the range on
    // a whiff). The first strike's arrows land the cast's hits, their numbers
    // rising one per NUM_GAP, as the later strikes arrive; the first of them
    // to land (the nearest) summons the cast's wind arrows.
    const ends: (Mob | undefined)[] = live.length ? live : [undefined];
    // A launching cast's later strikes leave her muzzle wherever she is by then.
    strikes(n, (k) => {
      sfx.shoot();
      if (launch) launchFlash(launch, face);
      const at = muzzleAt(face);
      ends.forEach((m, i) => {
        const onHit = m && k === 0 ? (): void => { damage(m, r.dmg, { hits: shots, burnBonus: true }); if (i === 0) windArrows(face); } : undefined;
        spawnArrow(at.x, at.y, m ? m.x : mx + face * reach, onHit, {
          speed: P.ARROW_V, sprite, dir: face, lead: shotLead(sprite),
          noMuzzle: !!launch, homeY: launch ? homeOn(m) : undefined,
        });
      });
    });
  });
};

/** One Gale Stream shot (Z held after a shot, see rapid.ts): a quick arrow into
 *  the closest enemy ahead, hitting it twice (more with Twin Echoes). It fires
 *  the way the stream faces, not the way you walk. */
function galeShot(r: SkillRank): void {
  const face = player.rapid.face;
  // the gale cast: its shot plays the full one-two on itself, stretched to
  // the shot's own duration (see GALE_FRAME_SCALE in archer.ts)
  setPose('gale', 1 / P.GALE_RATE);
  const [m] = alive(nearest(player.x + face * P.GALE_RANGE / 2, player.y + player.h / 2, P.GALE_RANGE, 56, 1));
  const mx = player.x + face * MUZZLE_X, my = player.y + MUZZLE_Y;
  sfx.gale();
  game.fx.push({ type: 'galeMuzzle', x: mx, y: my, t: FX_DUR.galeMuzzle, face });
  const len = m ? Math.max(12, Math.abs(m.x - mx)) : P.GALE_RANGE * 0.7;
  netShot(mx, my, face, len, 1);
  // the bolt flies out at ARROW_V and lands its arrows (Twin Echoes doubles
  // them, their numbers rising one per NUM_GAP) when it arrives, not on the
  // frame it is fired; a shot at nothing flies the same length
  spawnArrow(mx, my, m ? m.x : mx + face * len,
    m ? () => { damage(m, r.dmg, { hits: shotCount(r), fx: 'galeHit' }); windArrows(face); } : undefined,
    { speed: P.ARROW_V, dir: face, lead: shotLead('arrow') });
}

/** Feather Step: acrobatic forward tumble; P.GLIDE_MAX times per jump (it links into itself). Off a Sky
 *  Assault hover it ends the hover, so the tumble carries you (the hover's
 *  own per-frame vx/vy reset would otherwise eat it). */
function glide(): void {
  endHover();
  pose('jump', 'feather-step');
  sfx.glide();
  player.glides++;
  const dir = player.face;          // launch in the direction you're facing
  player.vx = dir * P.GLIDE_VX;     // launches forward...
  player.vy += -90;                 // ...adds to your current vertical velocity,
  player.vy = Math.max(player.vy, -P.GLIDE_VY_MAX); // capped so it can't rocket you up
  // rings open ahead of her and the streaks trail behind (the art faces right, so mirror it)
  game.fx.push({ type: 'spirit', x: player.x + dir * 10, y: player.y + player.h / 2, t: 0.3, face: -dir });
}

/** Talon Dive (Q's air form): plunge diagonally down, carrying the enemies
 *  under and in front of you, and roll into the ground rush on landing
 *  (see landDive). */
function airDive(r: SkillRank): void {
  endHover(); // the dive's own momentum takes over at once, no stuck dive pose
  sfx.meteorDive();
  // The windup is the dive's coil: she hangs frozen for DIVE_WINDUP while the
  // golden talons flare, then rake down ahead of her (one sprite, coil and
  // plunge), and the pose covers the coil as well as the plunge.
  pose('dive', 'talon-dive');
  player.vx = player.vy = 0;
  // The dive commits its movement to the way it was cast: the plunge, its rake
  // and the landing roll all go the direction it was aimed in, whatever the
  // facing is turned to in the coil (a follow-up buffered during it re-aims the
  // facing every frame it waits, see update.fireBuffered).
  const dir = player.face;
  game.fx.push({ type: 'diveWindup', x: player.x, y: player.y + player.h / 2, t: FX_DUR.diveWindup, face: dir });
  clearRushStrike(); // (a strike left over from an earlier rush must not land now)
  // The plunge starts at the end of the coil, and lands on the enemies below.
  later(P.DIVE_WINDUP / atkSpeed(), () => {
    player.face = dir; // the plunge leaves the way the dive was aimed, not wherever the facing has turned to since
    player.vx = dir * P.DIVE_VX; // the diagonal plunge
    player.vy = P.DIVE_VY;
    startSlide(P.DIVE_TIME);
    player.diving = true;
    player.diveDist = 0; // it travels P.DIVE_DIST in all (see rush.travelDive)
    // the plunge rakes once per shot (Twin Echoes doubles it), each its own hit
    const raked = hitbox(player.x + dir * 20, player.y + player.h / 2, 96, 140).slice(0, r.targets);
    raked.forEach((m) => damage(m, r.dmg, { hits: shotCount(r), fx: 'diveHit' }));
    // the airborne ones come down with you from the first hit (queued after it,
    // so it lands first): waiting on the last (Twin Echoes doubles them) let a
    // short plunge land before the pick-up
    later(0, () => carryDown(raked));
  });
}

/** Rush Toss (Q on the ground): the ground rush (see rush.ts). Off a Skyward
 *  Assault hover it's a ground link, so it drops you (see links.ts). */
function skyToss(): void {
  endHover();
  groundRush(false);
}

/** Electric Blitz: the charged rush. It links into the next blitz (with a
 *  charge banked), skipping this one's ending lag. */
function electricBlitz(): void {
  groundRush(true);
}

/** Seconds until Crystal Tide's wave reaches this far in front of you
 *  (matching the effect: the nearest crystal bursts up at once, the farthest last). */
export const tideLands = (d: number): number =>
  tideArrives(d) * FX_DUR['crystal-tide'] / TIDE_FRAMES;

/** Crystal Tide (E's ground form): amethyst crystals erupt in a wave along
 *  the ground in front of you, nearest first. Each enemy in front is struck
 *  as the wave reaches it; you stay planted. */
function crystalTide(r: SkillRank): void {
  pose('barrage', 'crystal-tide');
  sfx.crystalTide();
  const face = player.face, x0 = player.x;
  game.fx.push({ type: 'crystal-tide', x: x0, y: player.y + player.h, t: FX_DUR['crystal-tide'], face });
  hitbox(x0 + face * P.TIDE_REACH / 2, player.y + player.h / 2, P.TIDE_REACH, 64)
    .slice(0, r.targets)
    .forEach((m) => later(tideLands(Math.abs(m.x - x0)), () => {
      // the wave strikes with the skill's full hit count (2, doubled by Twin Echoes)
      if (game.mobs.includes(m)) damage(m, r.dmg, { hits: shotCount(r), fx: 'crystalHit', stunBonus: true });
    }));
  player.vx = 0; // you plant in place: no run momentum carried
}

/** Ember Rain (E's air form): a small upward bump (no freeze: you keep
 *  your drift and fall right after) as a ring over your head fires a fan of
 *  burning bolts down into a column beneath you, hitting every enemy in it
 *  and setting them burning. */
function plungingVolley(r: SkillRank): void {
  endHover();
  pose('barrage', 'ember-rain');
  sfx.emberRain();
  const feet = player.y + player.h;
  // the column keeps its bottom 15/16 (a quarter of its height added upward),
  // so it reaches above your feet as well as below them
  const tg = hitbox(player.x, feet + P.PLUNGE_DEPTH / 32, P.PLUNGE_W, P.PLUNGE_DEPTH * 15 / 16)
    .sort((a, b) => a.y - b.y)
    .slice(0, r.targets);
  // leave a faster existing upward speed untouched; otherwise add the hop, capped at -PLUNGE_MAX
  player.vy = player.vy < -P.PLUNGE_MAX ? player.vy : Math.max(player.vy - P.PLUNGE_HOP, -P.PLUNGE_MAX);
  // the ring (and wings) ride along with her; the fan fires from where the ring is now
  game.fx.push({ type: 'emberHalo', x: player.x, y: feet, t: FX_DUR.emberHalo, follow: true });
  game.fx.push({ type: 'emberFan', x: player.x, y: feet - P.EMBER_RING, t: FX_DUR.emberFan });
  emberFlares(tg, feet);
  // A target already burning takes half the direct bolts (160%x2 becomes
  // 80%x2); its burn keeps its full rate. The snapshot reads the burn before
  // this cast lights its own, so a first cast stays full, and "already
  // burning" is any source's burn — the status itself (#1470).
  const alreadyBurning = tg.filter((m) => hasStatus(m, 'burn'));
  tg.forEach((m) => applyStatus(m, 'burn', { dur: P.EMBER_BURN_DUR, dot: P.EMBER_BURN_DOT }));
  // the rain's bolts (Twin Echoes doubles them) land together, a beat after the ring
  later(0.08, () => alive(tg).forEach((m) => damage(m, alreadyBurning.includes(m) ? r.dmg / 2 : r.dmg, { noFx: true, hits: shotCount(r) })));
}

/** Where Ember Rain's bolts land: a flare at each struck enemy's feet, and on
 *  the ground below wherever the column reaches it, as the bolts arrive. */
function emberFlares(tg: Mob[], feet: number): void {
  for (const m of tg) later(0.1, () => game.fx.push({ type: 'emberFlare', x: m.x, y: m.y + m.h, t: FX_DUR.emberFlare }));
  [0, -0.7, 0.7].forEach((u, i) => {
    const x = player.x + u * (P.PLUNGE_W / 2);
    const ground = surfaceBetween(x, 1, feet, feet + P.PLUNGE_DEPTH);
    if (ground) later(0.1 + i * 0.05, () => game.fx.push({ type: 'emberFlare', x, y: surfaceYAt(ground, x), t: FX_DUR.emberFlare }));
  });
}

/** Trefoil Tempest: you vanish (hidden for the whole cast, see drawPlayer) as a huge
 *  energy arrow sweeps up and arcs out ahead, striking every enemy in a wide
 *  radius (nearest first). */
function tempest(r: SkillRank): void {
  pose('shoot', 'trefoil-tempest');
  player.skillPose = 'vanish';
  player.invuln = player.castT; // you're untouchable while the storm sweeps out
  sfx.tempest();
  // the storm crits with the full count, then spends its stacks
  const fervor = player.fervor;
  player.fervor -= P.TEMPEST_FERVOR;
  const mx = player.x + player.face * MUZZLE_X, my = player.y + MUZZLE_Y;
  // the sweep leans 1/4 of its width into where she's facing
  const tg = nearest(player.x + player.face * (P.TEMPEST_R / 2), player.y + player.h / 2, P.TEMPEST_R * 2, P.TEMPEST_R * 2, r.targets);
  // one skill, two looks: cast in midair, the knot floats free of the floor
  const look = player.onGround ? 'trefoil-tempest' : 'trefoil-tempest-air';
  game.fx.push({ type: look, x: player.x, y: player.y + player.h, t: FX_DUR[look], face: player.face, follow: true });
  netShot(mx, my, player.face, P.TEMPEST_R);
  // each enemy the storm passes takes the full hit count (8, doubled by Twin
  // Echoes), once the bolt reaches it
  tg.forEach((m) => later(Math.abs(m.x - mx) / P.ARROW_V, () => {
    if (game.mobs.includes(m)) damage(m, r.dmg, { fx: 'tempestHit', hits: shotCount(r), fervor });
  }));
}

/** Cyclone Sweep (W's air form): a 360° sweep around you, cutting every enemy
 *  in reach several times. */
function midairSpin(r: SkillRank): void {
  pose('shoot', 'cyclone-sweep');
  player.vx = player.vy = 0; // the sweep holds its spot: no drifting on the jump's momentum
  player.skillPose = 'spin';
  endHover(); // swept out of a Skyward Assault hover: the spin takes over
  sfx.cyclone();
  game.fx.push({ type: 'spin', x: player.x, y: player.y + player.h, t: FX_DUR.spin, follow: true });
  const tg = hitbox(player.x, player.y + player.h / 2, P.SPIN_R * 2, P.SPIN_R * 2).slice(0, r.targets);
  // the sweep cuts each enemy once per hit (Twin Echoes doubles the cuts)
  alive(tg).forEach((m) => damage(m, r.dmg, { fx: 'spinHit', hits: shotCount(r) }));
}

/** How far above her head Rising Arrows' volley reaches. */
const VOLLEY_UP = 124;

/** Rising Arrows (W's ground form): a volley that rains on the enemies Q's
 *  rush has launched, hitting them before they land. Only a link off the rush
 *  makes this available. */
function skyfallVolley(r: SkillRank): void {
  pose('shoot', 'rising-arrows');
  player.skillPose = 'aimUp'; // drawn aiming at the sky, along the volley's flight
  sfx.risingArrows();
  const face = player.face;
  // a band from ~8 tiles above her head down to her feet: the Rush Toss
  // launches the enemy ~130px up, and this volley rains onto it mid-air (or
  // just off the ground, fresh from a Quick Toss). Only the airborne ones
  // count, so it rewards the combo rather than grazing the mob standing by her.
  const top = player.y - VOLLEY_UP, bottom = player.y + player.h;
  const tg = airborneInBox(player.x + face * 30, (top + bottom) / 2, 110, bottom - top).slice(0, r.targets);
  // the volley rains onto each target, or onto the ground just ahead if there are none
  fxUnder('rain', tg, player.x + face * 40, player.y + player.h, 0.4);
  // the volley rains on each target where it stands (only the Q tosses)
  tg.forEach((m) => damage(m, r.dmg, { hits: shotCount(r), fx: 'rainHit' }));
}

/** How far ahead of its origin the assaultRise sheet's visible middle sits. */
const ASSAULT_RISE_LEAD = 16;

/** Skyward Assault: knock the enemies ahead into the air and warp straight up
 *  with them (no horizontal movement), hovering for the cast's use time before
 *  dropping with normal gravity. All the hits land as a single application. */
function skyAssault(r: SkillRank): void {
  pose('barrage', 'skyward-assault');
  sfx.assaultRise();
  // The whole hover is one move, so it keeps the direction it was aimed in:
  // a skill buffered during it doesn't swing the assault round.
  const dir = player.face;
  const from = player.y + player.h / 2;
  // always the same rise (scaling it with the launched enemies' height sent
  // you ~3x higher off the top of their arc)
  player.y = Math.max(0, player.y - P.BARRAGE_UP);
  player.vx = 0; player.vy = 0; player.onGround = false;
  // a tall blue slash carving up from where she left to where she hangs
  // (the sheet's crescent sits ~16px ahead of its origin: centre it on her)
  game.fx.push({ type: 'assaultRise', x: player.x - dir * ASSAULT_RISE_LEAD, y: from, t: FX_DUR.assaultRise, face: dir });
  // the hover is the cast's use time: one number for the whole move
  player.hang.t = useTime('skyward-assault');
  // Twin Echoes adds arrows, not beats: the animation is the skill's own
  // `r.hits` strikes, one per 1/8s beat, and the extra hits only add numbers
  const echo = shotCount(r) / r.hits; // 1, or 2 with Twin Echoes
  const tg = barrageTargets().slice(0, r.targets);
  eachShot(r.hits, 0, (h) => {
    const hit = alive(tg);
    // the animation is the skill's own strikes: Twin Echoes' extra arrows add a
    // damage number, not another bang. The last strike slashes back down.
    if (hit.length) for (const m of hit) game.fx.push({ type: 'assaultStrike', x: m.x, y: m.y + m.h / 2, t: FX_DUR.assaultStrike });
    else game.fx.push({ type: 'assaultBang', x: player.x, y: player.y + player.h / 2, t: FX_DUR.assaultBang });
    if (h === r.hits - 1) {
      game.fx.push({ type: 'assaultDrop', x: player.x + dir * DROP_BACK, y: player.y + player.h + P.BARRAGE_UP, t: FX_DUR.assaultDrop, face: dir });
      sfx.assaultSlam();
    } else sfx.assaultBang();
    hit.forEach((m) => damage(m, r.dmg, { airborne: true, fx: 'assaultHit', hits: echo }));
  });
}

/** Bolt Flurry: FLURRY_STRIKES green bolts loosed one after another; every
 *  target takes all the cast's hits, and each hit stuns. The strikes are the
 *  skill's own fixed animation: Twin Echoes doubles the hits (a taller stack),
 *  not the bolts. Like Double Shot (whose slot it takes), off a Skyward
 *  Assault hover it's a ground link, so it drops you. */
const FLURRY_STRIKES = 4;
function shellBarrage(r: SkillRank): void {
  endHover();
  // the flurry cast lasts the whole volley — its strikes' fixed spacing — so
  // the one-two can restart on the third strike: its clock folds into pair
  // windows, each compressed into the full cycle (see pairFold)
  setPose('flurry', FLURRY_STRIKES * NUM_GAP);
  // the box starts at the player and reaches 128px out in front of her (no gap);
  // it keeps its bottom 3/4, so the top quarter is cut off
  const tg = flurryBox().slice(0, r.targets);
  const face = player.face, x0 = muzzleAt(face).x;
  const aim = tg.length ? tg[0].x : x0 + face * 200;
  // the first strike lands the cast's hits on every target when it reaches the
  // nearest; the rest follow it in
  const onHit = tg.length
    ? (): void => { alive(tg).forEach((t) => damage(t, r.dmg, { stun: true, burnBonus: true, fx: 'stunHit', hits: shotCount(r) })); windArrows(face); }
    : undefined;
  strikes(FLURRY_STRIKES, (k) => {
    sfx.flurry();
    launchFlash('boltLaunch', face);
    const at = muzzleAt(face);
    spawnArrow(at.x, at.y, aim, k === 0 ? onHit : undefined, {
      speed: P.BOLT_V, sprite: 'stunBolt', dir: face, lead: shotLead('stunBolt'), noMuzzle: true, homeY: homeOn(tg[0]),
    });
  });
}

export const CASTS: Partial<Record<SkillKey, Cast>> = {
  'quick-shot': twinShot('arrow', 1), 'double-shot': twinShot('strike', 2, 'shotLaunch'), 'feather-step': glide,
  'rush-toss': skyToss, 'electric-blitz': electricBlitz, 'talon-dive': airDive,
  'rising-arrows': skyfallVolley, 'skyward-assault': skyAssault, 'cyclone-sweep': midairSpin,
  'crystal-tide': crystalTide, 'ember-rain': plungingVolley,
  'trefoil-tempest': tempest, 'bolt-flurry': shellBarrage, 'gale-stream': galeShot,
};
