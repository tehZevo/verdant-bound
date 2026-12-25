import { mobSize } from './mobart';
import type { GearKind } from './gear';
import type { PotionKind } from './inventory';
import type { Fx, LootRates, MobAttack, MobType, Powder, ScrollLine, ScrollTier, SkillDef, SkillKey } from './types';

/* ============================================================
   MOVEMENT ENGINE
   Real client constants (Map.wz/Physics.img), 30 Hz fixed step,
   trapezoidal integration so jump height is frame-rate proof.
   ============================================================ */
export const P = {
  WAVE_EVERY: 10,      // s between enemy waves (each brings half the floor's mob budget)
  WAVE_MIN: 0.5,       // a platform keeps at least this much of its default group...
  WAVE_MAX: 1.5,       // ...and at most this much, so a wave has room to land
  WATT_BASE: 5,        // a Lv.1 weapon's watt: base attack is this × DEX (see gear.weaponWatt)
  WATT_MAX: 100,       // ...and a Lv.100 weapon's, scaling exponentially between the two
  DEF_BASE: 4,         // a Lv.1 armour piece's DEF: flat damage it takes off a hit (see gear.armorDef)
  DEF_END: 1200,       // ...and a Lv.100 piece's, scaling exponentially between the two (a steady ~30% of a mob's hit)
  // The three game-wide drop rates, one per kind of loot (see #953 and gear.ts).
  // An item's own chance is its kind's rate divided by its rarity.
  LOOT_RATES: { trophy: 1 / 3, gear: 1 / 500, potion: 1 / 10 } satisfies LootRates,
  // A boss's loot: every rate above, times this one knob.
  BOSS_LOOT_MULT: 5,
  STAT_START: 10,      // every core stat starts at this; AP is the only growth (see progress.statsForLevel)
  // WIS accuracy: the base chance your shot lands, and the gain per invested WIS point (see combat.shotMissChance).
  ACCURACY_BASE: 0.9,      // 90% of shots land before any WIS is invested
  ACCURACY_PER_POINT: 0.05, // ...and each point above STAT_START adds 5% landing chance
  STEP: 1 / 30,        // g_FrameDt30FPS = 0.0333
  GRAVITY: 694.98,     // px/s^2 (10% under 772.2)
  TERMINAL: 670,       // terminalVelocity (enemies, coins)
  FALL_MAX: 384,       // the player's top falling speed, px/s (24 tiles/s): long drops feel less floaty
  FALL_TILES: 24,      // tiles of drop before a landing hurts
  FALL_DMG_MIN: 10,    // damage at exactly that height...
  FALL_TILES_FULL: 48, // ...rising to the full amount once the drop is this deep
  FALL_DMG_MAX: 50,    // ...the damage a drop of FALL_TILES_FULL (or more) deals
  WALK: 66,            // halved from 131
  JUMP_V: 189,         // 10% under 210
  JUMP_H: 81.25,       // halved from 162.5
  JUMP_DELAY: 0.05,    // s a touchdown locks Jump out for: you can't jump again until 0.05s has passed on the ground
  ROLL_HOP_V: 120,     // a Gale Stream jump's small hop (less than a full jump)
  ROLL_VX: 150,        // ...and the dive roll's forward speed, px/s
  ROLL_INVULN: 0.3,    // s of invulnerability the dive roll grants
  ROLL_USE: 0.5,       // s the dodge roll's use time (the Gale Stream holds fire through it)...
  ROLL_DELAY: 0.2,     // ...and its recovery (the stream fires again as this starts)
  CLIMB_RUSH: 528,     // Up + Jump on a rope/ladder: rush speed, px/s (the Acrobatics bonus, folded in)
  CLIMB_RUSH_POP: 1.1, // ...then hop off the top at this fraction of JUMP_V: clears AIR_MIN_H, so an aerial can follow
  CLIMB: 90,           // rope/ladder climb speed, px/s (was 140)
  ROPE_GAP: [0, 16] as [number, number], // px a generated floor's rope foot hangs above its surface (seeded per rope, 0-1 tiles): jump to grab it
  CLIMB_REACH: 12,     // px above your feet a jump catches a rope or ladder by (your hands), so a rope's raised foot is in reach
  DROP_HOP_V: 110,     // Down+Jump hop before falling through (v²/2g ≈ 6px)
  GLIDE_VX: 190,       // Feather Step forward launch speed, px/s (was 160; ×1-1.3 with rank)
  GLIDE_VY_MAX: 162,   // max upward speed after Feather Step (10% under 180)
  GLIDE_MAX: 2,        // Feather Steps per jump (they come back once you stand or climb)
  REGEN_EVERY: 5,      // s between HP/MP regen ticks
  REGEN_FRAC: 0.05,    // fraction of max HP/MP restored per tick
  COMBAT_TIME: 5,      // s after attacking or being hit with no HP regen (and no sitting down)
  SIT_EVERY: 1,        // s between HP/MP regen ticks while seated on a chair (see SIT_REGEN)
  SIT_REGEN: 0.05,     // share of max HP and of max MP restored per tick while seated on a chair
  BARRAGE_UP: 43,      // px Skyward Assault warps straight up: a fixed rise (~2/3 of the old 64, so the strike lands sooner; a launched enemy peaks ~90px up, so it stays in the strike box)
  ARROW_V: 600,        // arrow speed (px/s)
  BOLT_V: 420,         // Bolt Flurry bolt speed (px/s)
  FLURRY_W: 128,       // px ahead of you Bolt Flurry's box reaches (Wind Arrows shares it)
  FLURRY_H: 54,        // px tall Bolt Flurry's box is
  WIND_V: 240,         // Wind Arrows arrow speed (px/s)
  WIND_FADE: 0.25,     // Wind Arrows arrow fade-in (s): alpha 0 to 1 from spawn
  Z_WINDUP: 0.10,      // s Double Shot draws the bow before the arrows fly
  GALE_RATE: 8,        // Gale Stream shots per second (Haste speeds it up)
  GALE_RANGE: 176,     // px ahead of you Gale Stream reaches
  GALE_SLOW: 0.6,      // walk speed while streaming
  USE_TIME: 0.5,       // s an attack skill locks other skills + movement (links bypass)
  DELAY_TIME: 0.2,     // s of recovery after the animation (see delayTime; links skip it)
  BANNER_T: 5,         // s a big on-screen banner (Sage, level-up, achievement) stays up
  BANNER_FADE: 0.4,    // s of that it spends fading out (the rest is full brightness)
  ACCEL: 800,          // groundedAccelForce
  MOB_SPEED: 0.5,     // ...and the most move too fast: every enemy's spd is halved
  SPAWN_FADE: 0.5,    // s a fresh enemy takes to fade in (it can't hit you until it's in)
  MOB_HOP_V: 150,     // a jumper's hop off the ground, px/s up (about a tile high)
  MOB_HOP_GAP: [0.8, 2.6] as [number, number], // s between a jumper's random hops while it patrols or stands (random in this range)
  MOB_CHASE_HOP_GAP: [0.6, 1.6] as [number, number], // ...while it chases you on its level or below it
  MOB_CLIMB_HOP_GAP: [0.05, 0.25] as [number, number], // ...while it chases you from below, trying to hop up to you
  MOB_ABOVE: 8, // px your feet must be over a chaser's before it counts you as above it
  MOB_WALK_T: [1.2, 3.2] as [number, number], // s a patrolling enemy walks before it stops (random in this range)
  MOB_PAUSE_T: [1, 5] as [number, number], // s it stands before walking on (random in this range)
  RUSH_DIST: 80,      // px the Rush Toss slide always travels: it stops here, not early
  RUSH_GRAB: 22,      // px ahead of the player the slide picks enemies up
  RUSH_GRAB_BACK: 32, // ...and px behind (two tiles), so an enemy at your back is pulled round to the front
  RUSH_HIT: 1,        // the slide hits each enemy once as it scoops them up, for the skill's advertised damage (the toss adds its own hit on top)
  // Electric Blitz: Q's charged upgrade. A rush you can bank up to 2 of.
  OVERDRAW_CD: 2,      // s Overdraw adds to its skills' cooldowns (Blitz: its charge time)
  BLITZ_CHARGE_T: 4,   // s to recharge one charge, its only cooldown: one charge refills at a time (a linked skill cuts 1s off)
  BLITZ_MAX: 2,        // charges banked at full
  FERVOR_MAX: 20,      // Fervor stacks at full (one per link); Eye of the Storm adds its bonus
  FERVOR_CRIT: 0.01,   // crit chance each Fervor stack adds (past 100% it becomes crit damage)
  FERVOR_T: 10,        // s without a link before every stack is lost
  TEMPEST_FERVOR: 10,  // stacks Trefoil Tempest spends
  AQUA_FERVOR: 10,     // Aqua Barrier only holds above this many stacks
  TOSS_T: 0.2,        // s the toss takes, after the slide's use time and before the recovery (see castTime): the move is 0.7s end to end
  BLITZ_DIST: 128,     // px the blitz travels
  BLITZ_BUILD: 0.1,    // s she stands while the bolt builds, before she's fired along it (part of the use time: the slide gets the rest)
  // Talon Dive: Q's air form. A diagonal plunge that carries enemies with you.
  DIVE_WINDUP: 0.1,    // s she coils before the plunge starts (the windup)
  DIVE_VX: 420,        // px/s forward (as fast as down: a 45° plunge)
  DIVE_VY: 420,        // px/s down
  DIVE_TIME: 0.3,      // s the plunge lasts before the landing roll
  DIVE_DIST: 96,       // px the Talon Dive travels in all, plunge plus landing roll
  DIVE_EASE: 24,       // px before the dive's travel runs out (still airborne) that it slows over
  PLUNGE_W: 140,       // Ember Rain: width of the column it rains into, px (its bolts fan out
                       // to its edges: a 60 degree cone from the ring)
  PLUNGE_DEPTH: 88,    // ...and how far below your feet it reaches, px (half the old 176)
  PLUNGE_HOP: 121.5,   // px/s bump added to your upward velocity (10% under 135)
  PLUNGE_MAX: 160,     // ...capped so vy never exceeds -160 (upward); faster speeds are left untouched
  EMBER_RING: 32,      // Ember Rain: how far above your feet its ring hangs (its bolts fire from there), px
  EMBER_BURN_DUR: 10,  // Ember Rain: seconds the burn it lights lasts, matching a plain burn (each cast restarts it)
  EMBER_BURN_DOT: 0.4, // ...damage per second, as a fraction of your attack
  // Crystal Tide: E's ground form. Amethyst crystals erupt in a wave ahead of you.
  TIDE_CD: 8,          // s (a long cooldown, shortened by linked skills)
  TIDE_REACH: 128,     // px: the wave runs from just ahead of you out to this far in front
  SHOT_REACH: 85,      // px: how far ahead the Z slot finds its targets (Quick Shot and Double Shot share it)
  SPIN_R: 44,          // Cyclone Sweep: reach of the sweep around you, px
  SPIN_RISE_V: 22.5,   // px/s: the midair sweep lifts you at this steady speed (was a slow fall)
  SPIN_CD: 8,          // ...and its cooldown, s (so one jump gets one sweep)

  TEMPEST_CD: 10,      // s Trefoil Tempest's cooldown (a long cooldown, shortened by linked skills)
  TEMPEST_R: 96,       // Trefoil Tempest: radius of the sweep around you, px
  RISE_VY: 430,        // Rising Arrow: your jump matches a launched enemy's (see damage's launch), so you rise together
  RISE_VX: 40,         // ...with a little forward drift, to stay over them
  FRICTION: 500,       // ground friction when no input (a long slide)
  SLOPE_LAND: 1,       // share of a fall's speed along a ramp kept as a slide down it on landing
  AIR_BRAKE: 128,      // px/s^2: in the air, holding against your motion only slows you (never reverses)
  HIT_HOP: 130,        // px/s up when an enemy hits you: a little ~8px bump off the ground...
  HIT_PUSH: 90,        // ...and this fast back, away from the enemy
} as const;

/* ---------------- world / map ----------------
   A floor is taller than it is wide: a vertical climb of platforms.
   All geometry snaps to a TILE-pixel grid so the world is tile based.
   WORLD follows the floor being built: every floor is laid out at its
   path's size (#1694, see FLOOR_SIZES and Path.size), a rest's width is
   REST_W (#1538), a room's is the view's width — see generateFloor,
   townFloor and roomFloor. */
export const FLOOR_W = 640;
/** A rest's width: half a floor's, so a rest is a short walk across (#1538). */
export const REST_W = FLOOR_W / 2;
/** A floor's aspect (#1694): tall floors are narrow and long, wide floors
 *  broad and short, square is the 40×40 floor. Each path declares its size
 *  (Path.size in world.ts); a floor is laid out at its size and trimmed to
 *  its content (see floorframe.ts), so its world is only as tall as the
 *  climb it holds. */
export type FloorSize = 'tall' | 'square' | 'wide';
/** The sizes in pixels: 30×60, 40×40 and 60×30 tiles (#1694). */
export const FLOOR_SIZES: Record<FloorSize, { w: number; h: number }> = {
  tall: { w: 480, h: 960 }, square: { w: FLOOR_W, h: 640 }, wide: { w: 960, h: 480 },
};
export const WORLD = { w: FLOOR_W, h: 640 };

/* ---------------- areas ---------------- */
/* The map is divided into named regions, one per town block: floors 1-9
   (capped by the town on 10) are the Beach, floors 11-19 the Forest, and so
   on, cycling every 10 floors. */

/* (which area a floor is in, and what it's called: see world.ts) */

/** Camera deadzone, as fractions of the view: the player (centre x, feet y)
 *  moves freely inside this box; outside it the camera eases toward the
 *  position that puts the player back on the box edge. */
export const CAM = { left: 0.46, right: 0.54, top: 0.60, bottom: 0.76, LERP: 8 };
export const TILE = 16;

/* ---------------- skills ----------------
   Five active buttons. The main attack (Z) is available from Lv.1 and a new
   skill unlocks every 5 levels. Jump (C) and Feather Step (D) are movement. */
/** What a launcher (Rush Toss, Electric Blitz, Crystal Tide, Ember Rain, the
 *  Talon Dive's landing) links into: the link skills, the Q slot (Talon
 *  Dive in the air) and W's air form, the Cyclone Sweep. */
const LAUNCHER_LINKS: SkillKey[] = ['rising-arrows', 'skyward-assault', 'rush-toss', 'electric-blitz', 'talon-dive', 'cyclone-sweep'];

export const SKILLS: Record<SkillKey, SkillDef> = {
  // `use` is the use time (see SkillDef); the Z slot's shots have no
  // cooldown, so their pace is their use time alone (which Haste speeds up).
  // The rows run by job, and within a job the skills you press come before the
  // passives: this is the order the skills screen lists each tab in.
  // The shelved first attack (#1360): kept dark as the Z chain's base, with
  // Double Shot — learned from Lv.1 — as the attack that fires. Nothing offers
  // or shows Quick Shot; the chain and its reference sites stay as they are.
  'quick-shot': { id: 'quick-shot', key: 'z', linksInto: [], keyed: true, hidden: true, name: 'Quick Shot', job: 1,
       cd: 0, use: 0.2, delay: 0.3, mp: 0, dmg: 100, hits: 1, targets: 1,
       desc: 'Hits the closest enemy in range' },
  'double-shot': { id: 'double-shot', key: 'z', linksInto: ['rush-toss', 'electric-blitz', 'talon-dive', 'crystal-tide', 'trefoil-tempest'], upgrades: 'quick-shot', name: 'Double Shot', job: 1,
       cd: 0, use: 0.2, delay: 0.3, mp: 5, dmg: 60, hits: 2, targets: 3,
       desc: 'Hits the 3 closest enemies in range twice, +30% vs burning' },
  'feather-step': { id: 'feather-step', key: 'd', linksInto: ['feather-step', 'talon-dive', 'ember-rain', 'double-shot', 'bolt-flurry'], keyed: true, noShave: true, name: 'Feather Step', job: 1, learn: true,
       cd: 0, use: 0.3, delay: 0, mp: 10, dmg: 0,
       desc: 'A mid-air second jump that launches you forward' },
  // A movement passive: faster and higher jumps. Bought with SP like every
  // other passive, so it carries the learn flag against the auto-learn below.
  'nimble': { id: 'nimble', name: 'Nimble', job: 1, learn: true, passive: true,
        cd: 0, mp: 0, dmg: 0,
        desc: 'Move speed up 40%, jump height up 20%' },
  'rush-toss': { id: 'rush-toss', key: 'q', linksInto: [...LAUNCHER_LINKS.filter((k) => k !== 'rush-toss'), 'double-shot', 'bolt-flurry', 'crystal-tide', 'trefoil-tempest'], keyed: true, bar: true, name: 'Rush Toss', job: 2,
       cd: 2, use: 0.3, delay: 0.5, mp: 20, dmg: 80, targets: 6,
       desc: 'Launch enemies airborne, linking into the aerial kit' },
  'rising-arrows': { id: 'rising-arrows', key: 'w', keyed: true, bar: true, name: 'Rising Arrows', job: 2,
       cd: 0, use: 0.4, delay: 0.2, mp: 30, dmg: 30, hits: 4, targets: 4, requires: 'rush-toss',
       desc: 'Airborne-only volley after Rush Toss' },
  'acrobatics': { id: 'acrobatics', name: 'Acrobatics', job: 2, passive: true,
        cd: 0, mp: 0, dmg: 0,
        desc: 'Up + Jump rushes up ropes and ladders' },
  'fervor': { id: 'fervor', name: 'Fervor', job: 2, passive: true,
        cd: 0, mp: 0, dmg: 0,
        desc: 'Each link builds a Fervor stack (up to 20): 1% crit chance each. They fade 10s after your last link' },
  // The air forms of Q, W and E: their own rows and unlock levels, each with
  // no cooldown (use time only) and chaining into its ground form.
  'talon-dive': { id: 'talon-dive', key: 'q', linksInto: ['rising-arrows', 'skyward-assault', 'rush-toss', 'electric-blitz', 'crystal-tide', 'double-shot', 'bolt-flurry', 'trefoil-tempest'], name: 'Talon Dive', job: 3,
       cd: 2, use: 0.3, delay: 0.5, mp: 40, dmg: 140, hits: 1, targets: 6, requires: 'rush-toss',
       desc: 'Mid-air Q: rake down on golden talons, then roll into the ground rush' },
  'skyward-assault': { id: 'skyward-assault', key: 'w', linksInto: ['cyclone-sweep', 'talon-dive', 'trefoil-tempest', 'double-shot', 'bolt-flurry', 'rush-toss', 'ember-rain', 'feather-step'], upgrades: 'rising-arrows', name: 'Skyward Assault', job: 3,
       cd: 0, use: 0.6, delay: 0.2, mp: 40, dmg: 80, hits: 4, targets: 6, requires: 'rising-arrows',
       desc: 'After Rush Toss launches enemies: warp up and strike those still airborne, linking into the aerial kit' },
  'ember-rain': { id: 'ember-rain', key: 'e', linksInto: ['cyclone-sweep', 'talon-dive', 'feather-step', 'trefoil-tempest', 'ember-rain'], name: 'Ember Rain', job: 3,
       cd: 0, use: 0.4, delay: 0.2, mp: 30, dmg: 160, hits: 2, targets: 6,
       desc: 'Mid-air E: rain burning bolts down onto enemies beneath you, setting them alight, half damage vs burning' },
  // Passives: no key; their effect is `bonus` (0 until learned).
  // Rides on the Z slot (Quick Shot, Double Shot, Bolt Flurry, Gale Stream):
  // every shot that lands summons a wind arrow into an enemy (#706), its
  // damage magic, from WIS in place of DEX (#1306).
  'wind-arrows': { id: 'wind-arrows', name: 'Wind Arrows', job: 2, passive: true,
        cd: 0, mp: 0, dmg: 120, hits: 1, targets: 1,
        desc: 'Every Z shot that lands summons a wind arrow at a random enemy in range for 120% magic damage, based on WIS' },
  // A defensive passive: a shell of water that blunts every hit. It only
  // raises a shield while Fervor is high, so it asks for the Fleetfoot skill.
  'aqua-barrier': { id: 'aqua-barrier', name: 'Aqua Barrier', job: 3, passive: true,
        requires: 'fervor',
        cd: 0, mp: 0, dmg: 0, bonus: 0.3,
        desc: 'Above 10 Fervor, an aqua barrier shields you: damage taken down 30%' },
  // Ties Ember Rain's burn into Fervor: links on burning enemies build faster.
  // Hidden from the skill list for now (#1214); it stays in the data.
  'kindling': { id: 'kindling', name: 'Kindling', job: 3, hidden: true, passive: true,
        requires: 'fervor',
        cd: 0, mp: 0, dmg: 0,
        desc: 'Links that hit a burning enemy build 2 Fervor instead of 1' },
  'haste': { id: 'haste', name: 'Haste', job: 3, passive: true,
        cd: 0, mp: 0, dmg: 0, bonus: 0.2,
        desc: 'Attack speed up (shorter use time, not cooldowns)' },
  // Frees the ground W from the rush (#1625): with no rush to link off, W
  // throws its own toss first, then fires (see skills.gate).
  'quick-toss': { id: 'quick-toss', name: 'Quick Toss', job: 3, passive: true,
        requires: 'rush-toss',
        cd: 0, mp: 0, dmg: 0,
        desc: 'Ground W without a rush first: it tosses the enemies ahead, then fires' },
  'bolt-flurry': { id: 'bolt-flurry', key: 'z', linksInto: ['rush-toss', 'electric-blitz', 'talon-dive', 'crystal-tide', 'trefoil-tempest'], upgrades: 'double-shot', name: 'Bolt Flurry', job: 4,
       cd: 0, use: 0.2, delay: 0.3, mp: 80, dmg: 160, hits: 4, targets: 6,
       desc: 'Multi-arrow burst that stuns, +30% vs burning' },
  'electric-blitz': { id: 'electric-blitz', key: 'q', linksInto: ['rising-arrows', 'skyward-assault', 'rush-toss', 'electric-blitz', 'double-shot', 'bolt-flurry', 'crystal-tide', 'trefoil-tempest'], upgrades: 'rush-toss', name: 'Electric Blitz', job: 4,
       cd: 0, use: 0.5, delay: 0.5, mp: 120, dmg: 380, hits: 2, targets: 10, rushHits: 2,
       desc: 'A charged rush that carries enemies with you (2 charges), +30% vs stunned' },
  'cyclone-sweep': { id: 'cyclone-sweep', key: 'w', linksInto: ['feather-step', 'talon-dive', 'ember-rain', 'double-shot', 'bolt-flurry', 'trefoil-tempest'], name: 'Cyclone Sweep', job: 4,
       cd: P.SPIN_CD, use: 0.6, delay: 0.4, mp: 200, dmg: 200, hits: 4, targets: 8, requires: 'ember-rain',
       desc: 'Mid-air W: a 360-degree sweep around you' },
  'crystal-tide': { id: 'crystal-tide', key: 'e', linksInto: ['rush-toss', 'electric-blitz', 'double-shot', 'bolt-flurry', 'trefoil-tempest'], keyed: true, bar: true, name: 'Crystal Tide', job: 4,
       cd: P.TIDE_CD, use: 0.4, delay: 0.6, mp: 160, dmg: 400, hits: 2, targets: 4,
       desc: 'Amethyst crystals erupt in a wave along the ground ahead of you, +30% vs stunned' },
  // Raises the Fervor cap: the last stacks past 100% crit sit behind it (#705).
  'eye-of-the-storm': { id: 'eye-of-the-storm', name: 'Eye of the Storm', job: 4, passive: true,
        requires: 'fervor',
        cd: 0, mp: 0, dmg: 0, bonus: 10,
        desc: 'Raises the Fervor cap from 20 to 30' },
  'twin-echoes': { id: 'twin-echoes', name: 'Twin Echoes', job: 4, passive: true,
        cd: 0, mp: 0, dmg: 0, bonus: 2,
        desc: 'A shadow archer shoots with you, doubling the arrows your attacks fire. Each arrow deals 60% damage' },
  // Trades a looser rotation for bigger numbers on the launcher and its
  // follow-ups (OVERDRAW_SKILLS): more damage, longer cooldowns (#762).
  'overdraw': { id: 'overdraw', name: 'Overdraw', job: 4, passive: true,
        cd: 0, mp: 0, dmg: 0, bonus: 0.2,
        desc: 'Rush Toss, Electric Blitz, Talon Dive, Crystal Tide and Cyclone Sweep hit 20% harder, but cool down 2s slower' },
  // Fired by holding Z: after a Double Shot / Bolt Flurry, keep Z held to stream
  // arrows into the closest enemy ahead (see rapid.ts). mp is per shot.
  'gale-stream': { id: 'gale-stream', key: 'z', name: 'Gale Stream', job: 4,
       requires: 'bolt-flurry',
       cd: 0, use: 0.1, mp: 30, dmg: 110, hits: 2, targets: 1,
       desc: 'Hold Z after a shot: a stream of arrows into the closest enemy, and you can walk while firing' },
  'trefoil-tempest': { id: 'trefoil-tempest', key: 'r', linksInto: ['rush-toss', 'electric-blitz', 'talon-dive', 'ember-rain', 'double-shot', 'bolt-flurry', 'feather-step', 'crystal-tide', 'cyclone-sweep', 'trefoil-tempest'], keyed: true, bar: true, name: 'Trefoil Tempest', job: 4,
       requires: 'gale-stream',
       cd: P.TEMPEST_CD, use: 0.6, mp: 260, dmg: 300, hits: 6, targets: 12,
       desc: 'Spends 10 Fervor: a storm sweeps up and around you, striking every enemy it passes' },
};

/** Skills you start with learned (1st job skills, except those bought with SP). */
export const startsLearned = (k: SkillKey): boolean => SKILLS[k].job === 1 && !SKILLS[k].learn;

/** The skills fired by their own key (an upgrade fires from its base's key,
 *  an air form from its ground form's: see castrules.AIR_FORM). */
export const SKILL_ORDER: SkillKey[] = (Object.keys(SKILLS) as SkillKey[]).filter((k) => SKILLS[k].keyed);

/** The action (input binding id) a skill fires from: Rush Toss, its Electric
 *  Blitz upgrade and its Talon Dive air form all ride the Q action. */
export const slotOf = (k: SkillKey): string => SKILLS[k].key ?? '';

/** The buttons shown in the on-canvas skill bar: the attack keys Z (main), Q,
 *  W, E, R. Slots upgrade in place (Double Shot to Bolt Flurry at Lv.30). */
export const SKILL_BAR: { label: string; skill: SkillKey }[] = SKILL_ORDER
  .filter((k) => SKILLS[k].bar)
  .map((k) => ({ label: slotOf(k), skill: k }));

/** The skills Overdraw drives harder and cools down slower. */
export const OVERDRAW_SKILLS: SkillKey[] = ['rush-toss', 'electric-blitz', 'talon-dive', 'crystal-tide', 'cyclone-sweep'];

/** Skills that only work as a link (off Rush Toss and the other launchers),
 *  unless Quick Toss throws their toss for them on the ground. */
export const LINKED_SKILLS: SkillKey[] = ['rising-arrows', 'skyward-assault'];

/** The old terse key codes (pre-slug), mapped to their current slug, so saves
 *  written before the rename load correctly. RA (Rising Arrow) is retired. */
export const LEGACY_KEYS: Record<string, SkillKey> = {
  // the terse codes of the first saves
  Z: 'quick-shot', AC: 'acrobatics', D: 'feather-step', Q: 'rush-toss', W: 'rising-arrows', E: 'crystal-tide', R: 'trefoil-tempest',
  AB: 'skyward-assault', S: 'bolt-flurry', EB: 'electric-blitz', AD: 'talon-dive', PV: 'ember-rain', MS: 'cyclone-sweep', ES: 'twin-echoes',
  IR: 'fervor', HA: 'haste', NI: 'nimble', RA: 'quick-shot',
  // the ids before the slugs (save v4 and earlier)
  z: 'quick-shot', d: 'feather-step', ac: 'acrobatics', 'ground-q': 'rush-toss', 'ground-w': 'rising-arrows', 'ground-e': 'crystal-tide',
  s: 'bolt-flurry', 'air-q': 'talon-dive', 'air-w': 'cyclone-sweep', 'air-e': 'ember-rain', r: 'trefoil-tempest', eb: 'electric-blitz',
  ab: 'skyward-assault', 'held-z': 'gale-stream', es: 'twin-echoes', ir: 'fervor', ha: 'haste',
  ni: 'nimble', bu: 'aqua-barrier',
};

/* ---------------- loot ----------------
 * Gear and potions come from these two shared pools; a mob's own list only
 * says which trophies it carries (see types.MobType and gear.ts). Each entry
 * carries a rarity, defaulting to 1.0, and its chance is the pool's game-wide
 * rate (P.LOOT_RATES) divided by that rarity, so a rarity of 2 is half as
 * common as its neighbours and most items need no numbers at all. */

/** The gear pool: one entry per piece, weighted within the slot by rarity.
 *  A piece is made for the level it is handed or dropped at (see gearFor,
 *  gearDropFor). */
export const GEAR_POOL: Record<GearKind, Array<{ rarity?: number }>> = {
  weapon: [{}, {}],
  armor: [{}, {}],
};

/** The potion pool. */
export const POTION_POOL: Array<{ potion: PotionKind; count?: number; rarity?: number }> = [
  { potion: 'hp' }, { potion: 'mp' },
];

/* ---------------- mobs ---------------- */
/** Mob size tiers (#1292): the height of a mob's drawn sprite (not its box,
 *  before any scaling) in its size class, so size reads at a glance. Widths
 *  follow the body within the height. S is a critter (half the player), M the
 *  standard mob (the player's height), L an area heavy (1.5x), XL a brute (2x,
 *  the ceiling: past it a mob clips the level geometry). Bosses scale on top. */
export const MOB_TIERS = { S: 12, M: 24, L: 36, XL: 48 } as const;
export type MobTier = keyof typeof MOB_TIERS;
/** Width bands by body shape (#1292): how wide a mob is drawn, as a multiple
 *  of its tier's height. A round critter (snail, slime) is about square, a
 *  crawler, a four-legged walker or a flier with its wings out is wide and
 *  low, a biped is narrow like the player, a mass (a stuffed doll) a little
 *  wider than tall. Two families have shapes of their own (#1519): a bird,
 *  side on with its wings beating, a little narrower than the wide fliers;
 *  a golem, a hulking boulder of rock about as wide as it is tall. */
export const MOB_BODIES = {
  round: [0.9, 1.25], wide: [1.5, 2], biped: [0.6, 0.75], mass: [1.1, 1.3], bird: [1.3, 1.6], golem: [1, 1.2],
} as const;
export type MobBody = keyof typeof MOB_BODIES;

export const MOB_TYPES: MobType[] = [
  // Sunlit Shore (the crabs, Lv.1-5)
  { n: 'Blue Crab', lvl: 1, hp: 90, w: 20, h: 12, tier: 'S', body: 'wide', spd: 92, dmg: 2.7, col: '#4a8ae8', drops: ['Crab Leg'] },
  { n: 'Hermit Crab', lvl: 3, hp: 150, w: 18, h: 12, tier: 'S', body: 'wide', spd: 40, dmg: 4.5, col: '#e8b48a', drops: ['Hermit Shell'] },
  { n: 'Enemy Crab', lvl: 5, hp: 125, w: 20, h: 12, tier: 'S', body: 'wide', spd: 70, dmg: 3.8, col: '#e8643c', drops: ['Crab Claw'] },
  // Whispering Woods (the snails, Lv.6-10)
  { n: 'Green Snail', lvl: 6, hp: 80, w: 12, h: 10, tier: 'S', dh: -2, body: 'round', spd: 58, dmg: 2.4, col: '#4aa84a', drops: ['Green Shell'] },
  { n: 'Garden Snail', lvl: 8, hp: 90, w: 15, h: 12, tier: 'S', body: 'round', spd: 52, dmg: 2.8, col: '#5fb8f0', drops: ['Blue Shell'] },
  { n: 'Red Snail', lvl: 10, hp: 115, w: 15, h: 13, tier: 'S', dh: 1, body: 'round', spd: 44, dmg: 3.4, col: '#f07a5a', drops: ['Red Shell'] },
  // Sunny Meadows (the rabbit and bee, Lv.11-15)
  { n: 'Rabbit', lvl: 11, hp: 150, ...mobSize('Rabbit'), tier: 'S', body: 'round', spd: 95, dmg: 4.5, col: '#f4eee4', drops: ['Rabbit\'s Foot'], jump: true },
  { n: 'Bee', lvl: 13, hp: 80, ...mobSize('Bee'), tier: 'S', body: 'wide', spd: 100, dmg: 2.4, col: '#f0c030', fly: true, drops: ['Bee Stinger'], attack: 'sting' },
  { n: 'Brown Hare', lvl: 15, hp: 115, ...mobSize('Brown Hare'), tier: 'S', body: 'round', spd: 115, dmg: 3.4, col: '#a8784a', drops: ['Hare\'s Foot'], jump: true },
  // Echoing Caves (the crawlers and the bat, Lv.16-20)
  { n: 'Rock Crawler', lvl: 16, hp: 115, ...mobSize('Rock Crawler'), tier: 'S', body: 'wide', spd: 45, dmg: 3.4, col: '#6a6878', drops: ['Rock Shard'] },
  { n: 'Bat', lvl: 18, hp: 80, ...mobSize('Bat'), tier: 'S', body: 'wide', spd: 105, dmg: 2.4, col: '#5a3a6a', fly: true, drops: ['Bat Wing'] },
  { n: 'Ember Crawler', lvl: 20, hp: 150, ...mobSize('Ember Crawler'), tier: 'S', body: 'wide', spd: 55, dmg: 4.5, col: '#8a2a1a', drops: ['Ember Shard'] },
  // Canopy Climb (the bouncing slimes, Lv.11-20; #714) — shelved: the 11-20
  // areas are the Meadows and the Caves; the slimes stay tagged to their theme
  // until the map widens
  { n: 'Canopy Slime', lvl: 11, hp: 115, ...mobSize('Canopy Slime'), tier: 'S', body: 'round', spd: 70, dmg: 3.4, col: '#6ae08a', drops: ['Canopy Gel'], jump: true },
  { n: 'Vine Slime', lvl: 15, hp: 150, ...mobSize('Vine Slime'), tier: 'S', body: 'round', spd: 60, dmg: 4.5, col: '#3aa868', drops: ['Vine Tendril'], jump: true },
  // Heartwood Hollow (inside the great tree, past the canopy, Lv.16-20; #715):
  // its assets only, not on the map yet
  { n: 'Sap Slime', lvl: 16, hp: 115, ...mobSize('Sap Slime'), tier: 'S', body: 'round', spd: 65, dmg: 3.4, col: '#4ae0d0', drops: ['Glowing Sap'], jump: true },
  { n: 'Borer Beetle', lvl: 18, hp: 150, ...mobSize('Borer Beetle'), tier: 'S', body: 'wide', spd: 50, dmg: 4.5, col: '#3a5a58', drops: ['Borer Shell'] },
  { n: 'Glowmoth', lvl: 20, hp: 80, ...mobSize('Glowmoth'), tier: 'S', body: 'wide', spd: 90, dmg: 2.4, col: '#7af0e0', fly: true, drops: ['Glowmoth Dust'] },
  // Misty Riverbank (the frogs and otter, Lv.21-25)
  { n: 'Frog', lvl: 21, hp: 115, ...mobSize('Frog'), tier: 'S', body: 'wide', spd: 80, dmg: 3.4, col: '#5aa84a', drops: ['Frog Leg'], jump: true },
  { n: 'Otter', lvl: 23, hp: 150, ...mobSize('Otter'), tier: 'S', body: 'wide', spd: 85, dmg: 4.5, col: '#8a5a34', drops: ['Otter Pelt'], jump: true },
  { n: 'Poison Frog', lvl: 25, hp: 80, ...mobSize('Poison Frog'), tier: 'S', body: 'wide', spd: 85, dmg: 2.4, status: 'poison', col: '#3a6ae0', drops: ['Poison Gland'], jump: true, attack: 'spit' },
  // Craggy Mountains (the goats, Lv.26-30)
  { n: 'Goooat', lvl: 26, hp: 115, ...mobSize('Goooat'), tier: 'M', dh: -4, body: 'wide', spd: 75, dmg: 3.4, col: '#e8e4dc', drops: ['Goooat Horn'], jump: true, attack: 'butt' },
  { n: 'Sheep', lvl: 28, hp: 120, ...mobSize('Sheep'), tier: 'M', dh: -4, body: 'wide', spd: 72, dmg: 3.6, col: '#f4f0e8', drops: ['Wooool'], jump: true },
  { n: 'Raaaam', lvl: 30, hp: 125, ...mobSize('Raaaam'), tier: 'M', dh: -4, body: 'wide', spd: 68, dmg: 3.8, col: '#8a8478', drops: ['Raaaam Horn'], jump: true, attack: 'butt' },
  // Parked for Phase 2 (#1023): the themes the straight 1-60 does not field
  { n: 'Slime', lvl: 26, hp: 115, ...mobSize('Slime'), tier: 'S', body: 'round', spd: 50, dmg: 3.4, status: 'poison', col: '#7ac04a', drops: ['Slime Goo'], jump: true },
  { n: 'Bog Slime', lvl: 30, hp: 150, ...mobSize('Bog Slime'), tier: 'S', body: 'round', spd: 42, dmg: 4.5, status: 'poison', col: '#7a5a8a', drops: ['Bog Goo'], jump: true },
  // Mushroom Grotto (the mushrooms, Lv.31-35)
  { n: 'Mushling', lvl: 31, hp: 115, ...mobSize('Mushling'), tier: 'S', body: 'round', spd: 55, dmg: 3.4, col: '#b4508a', drops: ['Mushroom Cap'] },
  { n: 'Spore Puff', lvl: 33, hp: 80, ...mobSize('Spore Puff'), tier: 'S', body: 'round', spd: 60, dmg: 2.4, status: 'poison', col: '#c8a8f0', fly: true, drops: ['Spore Dust'] },
  { n: 'Toadstool', lvl: 35, hp: 150, ...mobSize('Toadstool'), tier: 'M', body: 'round', spd: 45, dmg: 4.5, status: 'poison', col: '#d83a3a', drops: ['Toadstool Cap'], attack: 'spores' },
  // Sunken Ruins (the ruins, Lv.36-40)
  { n: 'Ruin Guardian', lvl: 36, hp: 125, ...mobSize('Ruin Guardian'), tier: 'M', body: 'biped', spd: 45, dmg: 3.8, col: '#5a7a7a', drops: ['Ruin Brick'], attack: 'slam' },
  { n: 'Ruin Sentinel', lvl: 40, hp: 150, ...mobSize('Ruin Sentinel'), tier: 'M', body: 'biped', spd: 40, dmg: 4.5, col: '#8a7a4a', drops: ['Sentinel Sigil'] },
  // The Hawk left Craggy Mountains' roster (#1647) and comes back as the
  // area's boss (#942, AREA_BOSS below): it fields there only as that boss,
  // at the area's top level.
  { n: 'Hawk', lvl: 30, hp: 90, ...mobSize('Hawk'), tier: 'S', body: 'bird', spd: 110, dmg: 2.8, col: '#8a5a34', fly: true, drops: ['Hawk Feather'] },
  // Dreamwood (the moth and fox, Lv.41-45)
  { n: 'Dream Moth', lvl: 41, hp: 80, ...mobSize('Dream Moth'), tier: 'S', body: 'wide', spd: 90, dmg: 2.4, col: '#c8b0e8', fly: true, drops: ['Dream Dust'] },
  { n: 'Ghost Fox', lvl: 45, hp: 115, ...mobSize('Ghost Fox'), tier: 'S', body: 'wide', spd: 125, dmg: 3.4, col: '#d8e4f0', drops: ['Spectral Pelt'], jump: true },
  { n: 'Shadow Fox', lvl: 43, hp: 150, ...mobSize('Shadow Fox'), tier: 'S', body: 'wide', spd: 115, dmg: 4.5, col: '#4a3a6a', drops: ['Shadow Pelt'], jump: true }, // #1860
  // Crystal Caverns (the golems, Lv.46-50)
  { n: 'Crystal Golem', lvl: 46, hp: 150, ...mobSize('Crystal Golem'), tier: 'M', body: 'golem', spd: 40, dmg: 4.5, status: 'chill', col: '#7a6ac8', drops: ['Crystal Shard'], attack: 'slam' },
  // the Caverns' small dragon (#1661): an amethyst whelp flitting among the golems
  { n: 'Dragon Whelp', lvl: 48, hp: 80, ...mobSize('Dragon Whelp'), tier: 'S', dh: 2, body: 'wide', spd: 105, dmg: 2.4, status: 'chill', col: '#8a5ad8', fly: true, drops: ['Whelp Horn'] },
  { n: 'Quartz Golem', lvl: 50, hp: 115, ...mobSize('Quartz Golem'), tier: 'M', body: 'golem', spd: 50, dmg: 3.4, col: '#e8dce8', drops: ['Quartz Chunk'] },
  { n: 'Shard Bat', lvl: 47, hp: 80, ...mobSize('Shard Bat'), tier: 'S', body: 'wide', spd: 110, dmg: 2.4, col: '#5a5a8a', fly: true, drops: ['Bat Crystal'] }, // #1860
  // Tide Pools (the jellies, Lv.51-55)
  { n: 'Jellyfish', lvl: 51, hp: 125, ...mobSize('Jellyfish'), tier: 'S', body: 'round', spd: 50, dmg: 3.8, col: '#e8a0d8', fly: true, drops: ['Jelly Stinger'] },
  { n: 'Blue Jelly', lvl: 55, hp: 90, ...mobSize('Blue Jelly'), tier: 'S', body: 'round', spd: 65, dmg: 2.7, col: '#70a8f0', fly: true, drops: ['Blue Glob'] },
  // The gulls (Gull, Cool Gull, Storm Gull) are shelved: Tide Pools was their
  // only area and the 56-60 home went to the clockwork family (#1465). They
  // stay in the registry — stats, drops and art intact — but no area names them
  // (AREA_MOBS below), so they field nowhere until an area takes them (#1490).
  { n: 'Gull', lvl: 56, hp: 80, w: 18, h: 12, tier: 'S', body: 'wide', spd: 90, dmg: 2.4, col: '#f4f7fc', fly: true, drops: ['Gull Feather'] },
  { n: 'Cool Gull', lvl: 58, hp: 110, w: 18, h: 12, tier: 'S', body: 'wide', spd: 95, dmg: 3.4, col: '#f4f7fc', fly: true, drops: ['Tiny Shades'] },
  { n: 'Storm Gull', lvl: 60, hp: 150, w: 18, h: 12, tier: 'S', body: 'wide', spd: 105, dmg: 4.5, col: '#8a94a8', fly: true, drops: ['Storm Feather'] },
  // Void Garden
  { n: 'Void Blossom', lvl: 56, hp: 115, ...mobSize('Void Blossom'), tier: 'M', body: 'round', spd: 30, dmg: 3.4, status: 'poison', col: '#8a4ad8', drops: ['Void Petal'] },
  { n: 'Thorn Blossom', lvl: 60, hp: 150, ...mobSize('Thorn Blossom'), tier: 'M', body: 'round', spd: 30, dmg: 4.5, col: '#d83a5a', drops: ['Thorn Branch'] },
  // Clockwork Spire (the clockwork, Lv.56-60)
  { n: 'Windup Soldier', lvl: 56, hp: 115, ...mobSize('Windup Soldier'), tier: 'M', body: 'biped', spd: 70, dmg: 3.4, col: '#a83a3a', drops: ['Clockwork Cog'], attack: 'jab' },
  { n: 'Clockwork Bird', lvl: 58, hp: 80, ...mobSize('Clockwork Bird'), tier: 'S', body: 'bird', spd: 115, dmg: 2.4, col: '#a8803a', fly: true, drops: ['Windup Key'] },
  { n: 'Black Snail', lvl: 59, hp: 125, w: 15, h: 12, tier: 'S', body: 'round', spd: 40, dmg: 3.8, col: '#3a3a4e', drops: ['Black Shell'] },
  { n: 'Windup Captain', lvl: 60, hp: 150, ...mobSize('Windup Captain'), tier: 'M', body: 'biped', spd: 62, dmg: 4.5, status: 'burn', col: '#3a5aa8', drops: ['Brass Cog'] },
  // The Spire's boss (#1481, AREA_BOSS below): a golem wound up like the rest
  // of the clockwork. It fields only as that boss, never on the roster.
  { n: 'Clockwork Golem', lvl: 60, hp: 150, ...mobSize('Clockwork Golem'), tier: 'M', body: 'golem', spd: 40, dmg: 4.5, col: '#5a6070', drops: ['Mainspring'] },
  // Toy Block Towers (wind-up toys, plush and bricks, Lv.31-35; #693, #1023):
  // the second 30-60 road's first area. The Brick Golem, its strongest walker, is its boss
  { n: 'Windup Mouse', lvl: 31, hp: 80, ...mobSize('Windup Mouse'), tier: 'S', body: 'wide', spd: 115, dmg: 2.4, col: '#a8a8b8', drops: ['Tin Gear'], jump: true },
  { n: 'Teddy Bear', lvl: 33, hp: 115, ...mobSize('Teddy Bear'), tier: 'M', body: 'biped', spd: 55, dmg: 3.4, col: '#b87a4a', drops: ['Plush Stuffing'] },
  { n: 'Brick Golem', lvl: 35, hp: 150, ...mobSize('Brick Golem'), tier: 'M', body: 'biped', spd: 40, dmg: 4.5, col: '#e0402e', drops: ['Toy Brick'] },
  // Haunted Mansion (plush dolls, a lone candle and a candelabra, floating,
  // and a lumbering grandfather clock, Lv.66-70; #803, #1536, #1555, #1787),
  // past the Old Keep. The Patchwork Doll, its
  // strongest walker, is its boss
  { n: 'Candle', lvl: 66, hp: 80, ...mobSize('Candle'), tier: 'S', body: 'biped', spd: 75, dmg: 2.4, col: '#d8443a', fly: true, drops: ['Burnt Wick'] },
  { n: 'Candelabra', lvl: 67, hp: 80, ...mobSize('Candelabra'), tier: 'M', body: 'biped', spd: 70, dmg: 2.4, col: '#c8a040', fly: true, drops: ['Candle Stub'] },
  { n: 'Stitched Doll', lvl: 68, hp: 115, ...mobSize('Stitched Doll'), tier: 'M', body: 'mass', spd: 70, dmg: 3.4, col: '#7ab8d8', drops: ['Felt Eye'] },
  { n: 'Grandfather Clock', lvl: 69, hp: 150, ...mobSize('Grandfather Clock'), tier: 'M', dh: 8, body: 'biped', spd: 35, dmg: 4.5, col: '#7a4a2a', drops: ['Old Pendulum'] },
  { n: 'Patchwork Doll', lvl: 70, hp: 150, ...mobSize('Patchwork Doll'), tier: 'M', body: 'mass', spd: 50, dmg: 4.5, col: '#b48ad8', drops: ['Cloth Patch'] },
  // The Marionette and the Jointed Puppet are shelved (#1536): the dolls took
  // their places in the mansion. They stay in the registry — stats, drops and
  // art intact — but no area names them, like the gulls (#1490)
  { n: 'Marionette', lvl: 68, hp: 115, ...mobSize('Marionette'), tier: 'M', body: 'biped', spd: 80, dmg: 3.4, col: '#e8d8c0', drops: ['Puppet Strings'] },
  { n: 'Jointed Puppet', lvl: 70, hp: 150, ...mobSize('Jointed Puppet'), tier: 'M', body: 'biped', spd: 45, dmg: 4.5, col: '#a87a4a', drops: ['Wooden Joint'] },
  // Mirror Lake
  { n: 'Reflection', lvl: 66, hp: 115, ...mobSize('Reflection'), tier: 'M', body: 'biped', spd: 85, dmg: 3.4, status: 'chill', col: '#a8c8e8', drops: ['Mirror Shard'] },
  { n: 'Dark Reflection', lvl: 70, hp: 150, ...mobSize('Dark Reflection'), tier: 'M', body: 'biped', spd: 95, dmg: 4.5, status: 'chill', col: '#2a3a5a', drops: ['Shadow Shard'] },
  // Sky Reef (Lv.66-70, past the Chapel Spire)
  { n: 'Reef Ray', lvl: 66, hp: 80, ...mobSize('Reef Ray'), tier: 'S', body: 'wide', spd: 115, dmg: 2.4, col: '#5ad8c8', fly: true, drops: ['Ray Fin'] },
  { n: 'Storm Ray', lvl: 70, hp: 115, ...mobSize('Storm Ray'), tier: 'S', body: 'wide', spd: 125, dmg: 3.4, col: '#3a4a7a', fly: true, drops: ['Storm Fin'] },
  { n: 'Coral Crawler', lvl: 68, hp: 150, ...mobSize('Coral Crawler'), tier: 'S', body: 'wide', spd: 60, dmg: 4.5, col: '#d8705a', drops: ['Coral Branch'] }, // #1860
  // Old Keep (Lv.61-65, Banneret Keep's left way up)
  { n: 'Armor Knight', lvl: 61, hp: 125, ...mobSize('Armor Knight'), tier: 'M', body: 'biped', spd: 45, dmg: 3.8, col: '#8a8e9c', drops: ['Knight\'s Plate'] },
  { n: 'Black Knight', lvl: 65, hp: 150, ...mobSize('Black Knight'), tier: 'M', body: 'biped', spd: 42, dmg: 4.5, col: '#2a2c34', drops: ['Blackened Plate'] },
  // Tusker Grove (the boars, Lv.36-40, the second 30-60 road; #797)
  { n: 'Boar', lvl: 36, hp: 115, ...mobSize('Boar'), tier: 'S', body: 'wide', spd: 78, dmg: 3.4, col: '#7a5a44', drops: ['Boar Tusk'] },
  { n: 'Wild Boar', lvl: 40, hp: 150, w: 23, h: 18, tier: 'S', dh: 3, body: 'wide', spd: 70, dmg: 4.5, col: '#8a5a3a', drops: ['Wild Bristle'] },
  // Ember Wastes (Lv.41-45, the second 30-60 road, #1023)
  { n: 'Cinder Hound', lvl: 41, hp: 115, ...mobSize('Cinder Hound'), tier: 'S', body: 'wide', spd: 100, dmg: 3.4, status: 'burn', col: '#3a2a26', drops: ['Cinder Fang'], jump: true },
  { n: 'Magma Hound', lvl: 45, hp: 150, ...mobSize('Magma Hound'), tier: 'S', body: 'wide', spd: 105, dmg: 4.5, status: 'burn', col: '#a8401a', drops: ['Magma Fang'], jump: true },
  // Starfall Observatory
  { n: 'Star Sprite', lvl: 81, hp: 80, ...mobSize('Star Sprite'), tier: 'S', body: 'round', spd: 120, dmg: 2.4, status: 'burn', col: '#fff0a0', fly: true, drops: ['Star Dust'] },
  { n: 'Comet Golem', lvl: 85, hp: 115, ...mobSize('Comet Golem'), tier: 'M', body: 'biped', spd: 58, dmg: 3.4, status: 'burn', col: '#4a5a7a', drops: ['Comet Shard'] },
  // Beetle Warren (the beetles, Lv.46-50, the second 30-60 road; #798)
  { n: 'Beetle', lvl: 46, hp: 115, ...mobSize('Beetle'), tier: 'S', dh: -2, body: 'wide', spd: 60, dmg: 3.4, col: '#3a7a4a', drops: ['Beetle Shell'] },
  { n: 'Horned Beetle', lvl: 50, hp: 150, ...mobSize('Horned Beetle'), tier: 'S', body: 'wide', spd: 55, dmg: 4.5, col: '#8a5a2a', drops: ['Beetle Horn'] },
  // Frozen Summit (Lv.51-55, the second 30-60 road, #1023)
  { n: 'Frost Wolf', lvl: 51, hp: 80, ...mobSize('Frost Wolf'), tier: 'S', body: 'wide', spd: 115, dmg: 2.4, status: 'chill', col: '#c8dcf0', drops: ['Frost Fang'], jump: true },
  { n: 'Ice Yeti', lvl: 55, hp: 150, ...mobSize('Ice Yeti'), tier: 'M', body: 'biped', spd: 50, dmg: 4.5, status: 'chill', col: '#7ab0e0', drops: ['Yeti Fur'] },
  // Keep Undercroft (the keep's vermin, Lv.56-60, the second 30-60 road; #800)
  { n: 'Keep Rat', lvl: 56, hp: 115, ...mobSize('Keep Rat'), tier: 'S', dh: -1, body: 'wide', spd: 100, dmg: 3.4, col: '#6a5a4a', drops: ['Rat Tail'] },
  { n: 'Iron Hog', lvl: 60, hp: 150, ...mobSize('Iron Hog'), tier: 'S', dh: 1, body: 'wide', spd: 60, dmg: 4.5, col: '#6a7a8a', drops: ['Rivet Plate'] },
  // Dragon Den (#1661, Lv.81-85): the first area of a Bellcourt Abbey route
  // (#921). Its assets only, not on the map yet: nothing above Lv.70 is built.
  // The Black Dragon, its strongest walker, is its boss
  { n: 'Red Dragon', lvl: 81, hp: 115, ...mobSize('Red Dragon'), tier: 'M', dh: 6, body: 'wide', spd: 70, dmg: 3.4, status: 'burn', col: '#c8382a', drops: ['Red Scale'] },
  { n: 'Blue Dragon', lvl: 83, hp: 125, ...mobSize('Blue Dragon'), tier: 'M', dh: 6, body: 'wide', spd: 65, dmg: 3.8, status: 'chill', col: '#3a6ad0', drops: ['Blue Scale'] },
  { n: 'Black Dragon', lvl: 85, hp: 150, ...mobSize('Black Dragon'), tier: 'M', dh: 6, body: 'wide', spd: 60, dmg: 4.5, col: '#2a2a36', drops: ['Black Scale'] },
  // Rolling Hills (the hill animals, Lv.21-25, #1023)
  { n: 'Mole', lvl: 21, hp: 115, ...mobSize('Mole'), tier: 'S', body: 'wide', spd: 60, dmg: 3.4, col: '#3a3440', drops: ['Mole Claw'] },
  { n: 'Hedgehog', lvl: 23, hp: 150, ...mobSize('Hedgehog'), tier: 'S', body: 'round', spd: 55, dmg: 4.5, col: '#c8a878', drops: ['Hedgehog Quill'] },
  { n: 'Badger', lvl: 25, hp: 125, ...mobSize('Badger'), tier: 'S', body: 'wide', spd: 75, dmg: 3.8, col: '#8a8a90', drops: ['Badger Pelt'] },
  // Chapel Spire (Lv.61-65, Banneret Keep's right way up)
  { n: 'Gargoyle', lvl: 61, hp: 115, ...mobSize('Gargoyle'), tier: 'S', body: 'bird', spd: 100, dmg: 3.4, col: '#7a7a84', fly: true, drops: ['Stone Wing'] },
  { n: 'Bronze Gargoyle', lvl: 65, hp: 150, ...mobSize('Bronze Gargoyle'), tier: 'S', body: 'bird', spd: 95, dmg: 4.5, status: 'burn', col: '#a8803a', fly: true, drops: ['Bronze Wing'] },
  { n: 'Choir Spirit', lvl: 63, hp: 125, ...mobSize('Choir Spirit'), tier: 'S', body: 'round', spd: 85, dmg: 3.8, col: '#e8e8f8', fly: true, drops: ['Hymn Sheet'] }, // #1860
];

/** The mob registry keyed by name: every MobType above, by its `n` (the array
 *  is the ordered source of truth; this is the lookup). Area rosters (AREA_MOBS)
 *  and night tables reference mobs by these names, so a mob's stats, drops and
 *  art live on the mob and never move when an area hides it (#1490). */
export const MOB_BY_NAME: Record<string, MobType> = Object.fromEntries(MOB_TYPES.map((m) => [m.n, m]));

/** Each area's roster: the names of the mobs it fields (see areaMobs in
 *  floor.ts). Membership lives on the area, not on the mob (#1490): hiding a
 *  mob is dropping its name here, and its definition stays in MOB_TYPES. A mob
 *  no area names is shelved — it fields nowhere and joins no pool (the gulls). */
export const AREA_MOBS: Record<string, string[]> = {
  'Sunlit Shore': ['Blue Crab', 'Hermit Crab', 'Enemy Crab'],
  'Whispering Woods': ['Green Snail', 'Garden Snail', 'Red Snail'],
  'Sunny Meadows': ['Rabbit', 'Bee', 'Brown Hare'],
  'Echoing Caves': ['Rock Crawler', 'Bat', 'Ember Crawler'],
  'Canopy Climb': ['Canopy Slime', 'Vine Slime'],
  'Heartwood Hollow': ['Sap Slime', 'Borer Beetle', 'Glowmoth'],
  'Misty Riverbank': ['Frog', 'Otter', 'Poison Frog'],
  'Craggy Mountains': ['Goooat', 'Sheep', 'Raaaam'],
  'Rolling Hills': ['Mole', 'Hedgehog', 'Badger'],
  'Murky Swamp': ['Slime', 'Bog Slime'],
  'Tusker Grove': ['Boar', 'Wild Boar'],
  'Beetle Warren': ['Beetle', 'Horned Beetle'],
  'Keep Undercroft': ['Keep Rat', 'Iron Hog'],
  'Mushroom Grotto': ['Mushling', 'Spore Puff', 'Toadstool'],
  'Sunken Ruins': ['Ruin Guardian', 'Ruin Sentinel'],
  'Dreamwood': ['Dream Moth', 'Shadow Fox', 'Ghost Fox'],
  'Crystal Caverns': ['Crystal Golem', 'Shard Bat', 'Dragon Whelp', 'Quartz Golem'],
  'Tide Pools': ['Jellyfish', 'Blue Jelly'],
  'Void Garden': ['Void Blossom', 'Thorn Blossom'],
  'Clockwork Spire': ['Windup Soldier', 'Clockwork Bird', 'Black Snail', 'Windup Captain'],
  'Toy Block Towers': ['Windup Mouse', 'Teddy Bear', 'Brick Golem'],
  'Haunted Mansion': ['Candle', 'Candelabra', 'Stitched Doll', 'Grandfather Clock', 'Patchwork Doll'],
  'Mirror Lake': ['Reflection', 'Dark Reflection'],
  'Sky Reef': ['Reef Ray', 'Coral Crawler', 'Storm Ray'],
  'Old Keep': ['Armor Knight', 'Black Knight'],
  'Ember Wastes': ['Cinder Hound', 'Magma Hound'],
  'Starfall Observatory': ['Star Sprite', 'Comet Golem'],
  'Frozen Summit': ['Frost Wolf', 'Ice Yeti'],
  'Chapel Spire': ['Gargoyle', 'Choir Spirit', 'Bronze Gargoyle'],
  'Dragon Den': ['Red Dragon', 'Blue Dragon', 'Black Dragon'],
};

/** An area's boss when it is not the area's strongest walker (see bossType
 *  in boss.ts): the mob, by name, its last floor fields at boss scale instead.
 *  The boss's signature moves are its BOSS_KITS entry. */
export const AREA_BOSS: Record<string, string> = {
  'Craggy Mountains': 'Hawk', // #942
  'Clockwork Spire': 'Clockwork Golem', // #1481
};

/** The general pool: the mobs that field in an area with no roster of its own
 *  (the fallback in areaMobs). Empty today — every area fields its own family —
 *  so a shelved mob (no area names it) never appears by falling through; to give
 *  an area-less mob a home, name it here rather than leaving it unassigned. */
export const GENERAL_MOBS: string[] = [];
/** How many enemy types an area fields. Areas with fewer keep what they have. */
export const AREA_MOB_CAP = 6;

/** An area's night table: the mob names its floors field in place of the
 *  area's own roster when the clock says night (see isNight). An area without
 *  one fields its own roster at every hour — there is no global night rule,
 *  and which areas get a table is a per-area content call, decided as each
 *  area ships. A table that does not resolve to at least two roster mobs
 *  leaves the area's own roster standing (see areaMobs). */
export const NIGHT_TABLES: Record<string, string[]> = {};

/** Elites: now and then a floor enemy spawns bigger and tougher, with a gold
 *  outline, and is worth more. Multiples of the normal enemy's stats. */
/** The training dummy's DPS meter (see dummydps.ts): a combo ends GAP s after
 *  its last hit; DPS divides by at least MIN_T s, so the first hit doesn't read
 *  as infinite; only combos of BEST_MIN s or more can set the BEST. */
export const DUMMY_DPS = { GAP: 2, MIN_T: 1, BEST_MIN: 3 } as const;
/** One kind of real attack (#889, mobattack.ts). It starts once the enemy is
 *  chasing you and you are within `reach` px (side to side) of it, then runs
 *  three beats: `wind` s of wind-up (the telegraph: it stops, shudders and
 *  draws back), `strike` s of the strike, `recover` s of recovery; then `cd`
 *  s before it can start again. `dmg` multiplies its touch damage. */
export interface MobAttackDef {
  reach: number; wind: number; strike: number; recover: number; cd: number; dmg: number;
  /** a shot's speed (px/s), or a lunge's (a multiple of its walk speed) */
  speed?: number;
  /** a slam's reach either side along the ground, or a spore cloud's radius (px) */
  r?: number;
  /** how long a spore cloud lingers (s) */
  life?: number;
}
export const MOB_ATK: Record<MobAttack, MobAttackDef> = {
  /** the Bee: a sting shot at you, flying straight */
  sting: { reach: 112, wind: 0.5, strike: 0.15, recover: 0.45, cd: 2.6, dmg: 1, speed: 140 },
  /** the Poison Frog: a glob of spit along the ground, poisoning what it hits */
  spit: { reach: 96, wind: 0.5, strike: 0.15, recover: 0.45, cd: 2.8, dmg: 1, speed: 120 },
  /** the Toadstool: a cloud of spores puffed round it, poisoning whoever stands in it */
  spores: { reach: 48, wind: 0.6, strike: 0.2, recover: 0.6, cd: 5, dmg: 0, r: 24, life: 3.5 },
  /** the Goooat and Raaaam: rear back, then a short headlong charge */
  butt: { reach: 72, wind: 0.6, strike: 0.35, recover: 0.5, cd: 3, dmg: 1.5, speed: 3 },
  /** the Ruin Guardian and Crystal Golem: fists overhead, then down on the ground either side */
  slam: { reach: 36, wind: 0.7, strike: 0.15, recover: 0.6, cd: 3.2, dmg: 1.5, r: 30 },
  /** the Windup Soldier: it crouches, winding, then springs forward in a jab */
  jab: { reach: 48, wind: 0.45, strike: 0.2, recover: 0.4, cd: 2.4, dmg: 1.4, speed: 3 },
};
export const ELITE = { CHANCE: 1 / 25, SCALE: 1, SPD: 1.2, HP: 5, DMG: 1.5, EXP: 5, COINS: 5 } as const; // rarer, tougher, quicker, richer: 1/25, the same size, 20% faster, 5x HP, 1.5x damage, 5x EXP, 5 piles (#1022)

/* ---------------- invasions (#1578) ----------------
   Now and then a floor is struck by an invasion: elites of the mobs the floor
   itself fields (#1623) flood its platforms, and the whole map's drop rates
   are multiplied while they run. The roll is random — there is no summon
   item — and the waves return to normal once the duration is up. */
export const INVASION = {
  GRACE: 60,       // s after entering a map, or an invasion ending, before the countdown starts (#1612)...
  EVERY: [120, 300] as [number, number], // ...then s until the strike (random within the range)
  MIN_TOP: 31,     // an area's band must reach this level to be invaded: none up to Craggy Mountains (26-30)
  DUR: 60,         // s an invasion lasts before the waves return to normal
  DROP_MULT: 5,    // the whole map's drop rates are multiplied by this while it runs
  FLOOD_MIN: 4,    // the fewest elites the initial flood brings...
  FLOOD_FRAC: 1 / 3, // ...and a share of the floor's mob budget beyond that
  PER_WAVE: 1,     // extra invader elites each normal wave brings while it runs
} as const;

/* ============================================================
   POWDERS AND SCROLLS (#821)
   The scrolling system's items. A trophy crushes into the powder of its
   mob's theme, and powders buy scrolls. The blacksmith (#1501) crushes and
   sells, the upgrade screen (#1500) applies.
   ============================================================ */

export const POWDERS: Powder[] = ['might', 'ward', 'grace'];

/** A colour's hue (0-360), saturation and lightness (0-1). */
function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

/** The powder a mob's trophy crushes into (specs/scrolling). Its hits decide
 *  first: a mob that burns gives Might, one that chills gives Ward. Otherwise
 *  its colour does: red and orange give Might; blue, purple and dark greys give
 *  Ward; yellow, green, brown and pale greys give Grace. */
export function mobPowder(m: MobType): Powder {
  if (m.status === 'burn') return 'might';
  if (m.status === 'chill') return 'ward';
  const { h, s, l } = hsl(m.col);
  if (s < 0.25 || l > 0.92 || l < 0.2) return l < 0.5 ? 'ward' : 'grace'; // a grey, near-white or near-black
  if (h >= 330 || h < 15) return 'might'; // red
  if (h < 40) return s >= 0.5 ? 'might' : 'grace'; // orange, or brown
  return h < 170 ? 'grace' : 'ward'; // yellow and green, or blue and purple
}

/** Every mob's powder, by mob name. */
export const MOB_POWDER: Record<string, Powder> = Object.fromEntries(MOB_TYPES.map((m) => [m.n, mobPowder(m)]));

/** The powders each scroll line costs (#1776): singles are the pure lines,
 *  pairs the hybrids; no line costs all three. */
export const SCROLL_RECIPES: Record<ScrollLine, Powder[]> = {
  attack: ['might'],
  defense: ['ward'],
  dex: ['might', 'grace'],
  vit: ['might', 'ward'],
  wis: ['ward', 'grace'],
  lifesteal: ['might', 'ward'],
  crit: ['might', 'grace'],
  evasion: ['ward', 'grace'],
  burn: ['might', 'grace'],
  poison: ['ward', 'grace'],
  chill: ['might', 'ward'],
};
export const SCROLL_LINES = Object.keys(SCROLL_RECIPES) as ScrollLine[];

/** Treasure chests on hunting floors (#1767): the chance a visit finds one,
 *  the s of play after a chest before that floor can hold another, how many
 *  pieces it spills (inclusive), and the odds of each kind of piece and of
 *  each scroll tier. */
export const CHEST = {
  CHANCE: 0.1,
  COOLDOWN: 600,
  PILE: [2, 4],
  KIND_ODDS: { gear: 0.4, scroll: 0.3, misc: 0.3 },
  SCROLL_ODDS: { '100': 0.6, '60': 0.3, '30': 0.1 } as Partial<Record<ScrollTier, number>>,
} as const;

/** The blacksmith's rates (#1501, #1776). A trophy crushes into CRUSH_LOW
 *  powder, or CRUSH_HIGH from a mob of Lv.CRUSH_HIGH_LVL and up. A scroll
 *  costs its tier's price in powder, split evenly across the colours its
 *  line's recipe names: a pure line pays it all in one colour, a hybrid half
 *  in each. The dark tiers are not for sale. */
export const SMITH = {
  CRUSH_HIGH_LVL: 61,
  CRUSH_LOW: 1,
  CRUSH_HIGH: 2,
  SCROLL_PRICE: { '100': 10, '60': 20, '30': 10 } as Partial<Record<ScrollTier, number>>,
} as const;

/** Each scroll tier's chance to succeed, and its gain relative to a 100%
 *  scroll's: the rarer the success, the bigger the gain. The gains are
 *  placeholders until the upgrade screen is tuned in play. The dark tiers
 *  are reserved for dark scrolls, whose failure rule is not designed yet. */
export const SCROLL_TIERS: Record<ScrollTier, { success: number; gain: number; dark?: true }> = {
  '100': { success: 1, gain: 1 },
  '60': { success: 0.6, gain: 2 },
  '30': { success: 0.3, gain: 3 },
  dark70: { success: 0.7, gain: 2, dark: true },
  dark30: { success: 0.3, gain: 5, dark: true },
};
export const SCROLL_TIER_LIST = Object.keys(SCROLL_TIERS) as ScrollTier[];

/** What one applied scroll of each line is worth at the 100% tier, before the
 *  tier's gain multiplies it (#1500). Placeholders until the upgrade screen is
 *  tuned in play. The attack line rides the gear curve (see gear.gearCurve) so
 *  its flat points keep pace with the watt curve; the rest are flat. Defense
 *  is a share of the armour's DEF; lifesteal, crit, evasion and the status
 *  lines (burn, poison, chill) are shares or chances; dex, vit and wis are flat points to their stat. */
export const SCROLL_BONUS: Record<ScrollLine, number> = {
  attack: 5,
  defense: 0.05,
  dex: 2,
  vit: 2,
  wis: 2,
  lifesteal: 0.03,
  crit: 0.02,
  evasion: 0.03,
  burn: 0.05,
  poison: 0.05,
  chill: 0.05,
};

/** Animation length of each effect; an effect's lifetime t must not exceed it. */
export const FX_DUR: Record<Fx['type'], number> = {
  tracer: 0.14, levelUp: 1.1, jobUp: 1.6,
  'crystal-tide': 1.1, 'trefoil-tempest': 0.8, 'trefoil-tempest-air': 0.8, spin: SKILLS['cyclone-sweep'].use ?? P.USE_TIME,
  muzzle: 0.18, shotLaunch: 0.15, boltLaunch: 0.15, hit: 0.24, crit: 0.28, rush: 0.4, swoosh: 0.2,
  rain: 0.4, rainHit: 0.24, stunHit: 0.3, spirit: 0.3,
  skySwoosh: 0.2, diveHit: 0.24, crystalHit: 0.28, tempestHit: 0.24, skyHit: 0.24, spinHit: 0.24,
  emberHalo: 0.4, emberFan: 0.4, emberFlare: 0.3, burning: 0.5, climbRise: 0.3, diveWindup: 0.4, diveLand: 0.4,
  tossTrail: 0.3, blitzBolt: 0.6, tossFade: 0.16, blitzTrail: 0.35,
  galeMuzzle: 0.15, galeShot: 0.12, galeHit: 0.24, windHit: 0.3,
  assaultRise: 0.35, assaultBang: 0.3, assaultStrike: 0.3, assaultDrop: 0.4, assaultHit: 0.24,
  petWarp: 0.35,
};
