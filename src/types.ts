import type { Place } from './world';
import type { BossState } from './boss';
import type { MobBody, MobTier } from './config';
export type SkillKey = 'quick-shot' | 'double-shot' | 'feather-step' | 'acrobatics' | 'rush-toss' | 'rising-arrows' | 'crystal-tide'
  | 'trefoil-tempest' | 'skyward-assault' | 'bolt-flurry' | 'electric-blitz' | 'talon-dive' | 'ember-rain' | 'cyclone-sweep'
  | 'twin-echoes' | 'fervor' | 'haste' | 'nimble' | 'aqua-barrier' | 'kindling' | 'gale-stream'
  | 'eye-of-the-storm' | 'overdraw' | 'wind-arrows' | 'quick-toss';

/** The real attacks a few enemies make (#889, see mobattack.ts): a ranged
 *  sting or spit, a lingering spore cloud, or a telegraphed butt, slam or jab. */
export type MobAttack = 'sting' | 'spit' | 'spores' | 'butt' | 'slam' | 'jab';

/** A status effect (see status.ts). */
export type StatusKind = 'poison' | 'burn' | 'chill';
/** The three powders a trophy crushes into (#821): one per mob theme. */
export type Powder = 'might' | 'ward' | 'grace';
/** A scroll's line: what it boosts on a piece of gear (#821). */
export type ScrollLine =
  | 'attack' | 'defense' | 'dex' | 'vit' | 'wis' | 'lifesteal' | 'crit' | 'evasion' | 'burn' | 'poison' | 'chill';
/** A scroll's tier, named by its success chance. The dark tiers are reserved
 *  for dark scrolls: their art and data exist, nothing hands them out yet. */
export type ScrollTier = '100' | '60' | '30' | 'dark70' | 'dark30';
export interface Status {
  kind: StatusKind;
  /** Seconds left (a fresh dose restarts it). */
  t: number;
  /** Damage per second on an enemy, as a fraction of your attack, when it
   *  isn't the kind's usual rate (Ember Rain's burn). */
  dot?: number;
  /** Damage each tick deals you, fixed by the mob that inflicted it. */
  hit?: number;
  /** Seconds to the next damage tick. */
  tick: number;
}

/** The vitals a party member broadcasts to the rest of the party (#1406):
 *  current and max HP and MP, and the kinds of status they're carrying.
 *  They ride the member's motion packets (see ghost.ts). */
export interface Vitals {
  h: number; hm: number;
  m: number; mm: number;
  st: StatusKind[];
}

/** A party invite: the party's id and its leader's join time (#1406). */
export interface PartyInvite { id: string; y: number }

/** A party bonus: the party's id and the EXP and gold one of its members'
 *  kills and pickups earned; the others earn 10% of each (#1406). */
export interface PartyBonus { p: string; x: number; g: number }

/** The three core stats, each upgraded with ability points (AP). */
export interface CoreStats {
  dex: number; // attack power
  vit: number; // max HP
  wis: number; // crit chance and max MP (the old SPI and LUK, merged)
}
export type StatKey = keyof CoreStats;

export interface SkillDef {
  id: SkillKey;
  /** The action (input binding) it fires from: an upgrade or air form rides
   *  its base skill's (see slotOf). Passives have none. */
  key?: string;
  name: string;
  desc: string;
  /** Job tier that grants this skill (1 = Archer). */
  job: number;
  cd: number;
  /** Use time, s: how long a cast locks other skills and movement (attack
   *  skills default to P.USE_TIME). Haste shortens it. */
  use?: number;
  /** Post-animation recovery (see delayTime); links skip it. Defaults to P.DELAY_TIME. */
  delay?: number;
  /** The skills a press during this one's cast links into (see links.ts). */
  linksInto?: SkillKey[];
  /** Linking into this skill leaves the long cooldowns (and Blitz) unshaved,
   *  so the combo's tempo comes from the skills you land, not the hops. */
  noShave?: boolean;
  /** Not listed on the skills screen's job tab (the starter attack). */
  hidden?: boolean;
  /** MP cost per cast, and damage as a percent. */
  mp: number;
  dmg: number;
  /** Shots per target; defaults to 1. */
  hits?: number;
  /** Hits the rush slide lands on each scooped enemy (see rush.grab);
   *  defaults to 1. Twin Echoes doubles it via shotCount. */
  rushHits?: number;
  /** Passive skills have no key; their effect is `bonus` once acquired. */
  passive?: boolean;
  /** Bought with SP even though it is open from Lv.1 (otherwise Lv.1 skills come free). */
  learn?: boolean;
  /** Fired by its own key (the base slots: see SKILL_ORDER). */
  keyed?: boolean;
  /** Shown on the skill bar (the attack keys; see SKILL_BAR). */
  bar?: boolean;
  /** The base slot this skill upgrades in place: it replaces that skill on
   *  its key once learned, and a slot holds one upgrade branch at a time. */
  upgrades?: SkillKey;
  /** A prerequisite skill that must be acquired before this one can be
   *  learned. The skill list shows it as locked until then. */
  requires?: SkillKey;
  /** A passive's effect once learned (see passiveBonus). */
  bonus?: number;
  /** Enemies hit at once; defaults to 1. */
  targets?: number;
}

/** A skill's live stats, resolved from its SKILLS row (see skillStats). */
export interface SkillRank {
  mp: number;
  /** Fractional multiplier, e.g. 1.25 for 125%. */
  dmg: number;
  hits: number;
  targets: number;
}


/** Esc menu cursor. */
/** col 2 is the SETTINGS button (top right), col 3 the ACHIEVEMENTS button (top left). */
/** The Esc menu's pages, opened from its rail and floating over the frozen
 *  world (see pausemenu.ts). */
export type PausePage = 'stats' | 'inventory' | 'upgrade' | 'skills' | 'map' | 'settings' | 'awards' | 'help';
/** The open Esc menu (#1537): a right-side rail listing the pages, or one
 *  page's floating panel over the frozen world. `page` null: the rail shows,
 *  and `row` is the entry it has picked. With a page open, `row` is that
 *  page's own cursor. */
export interface PauseMenu { page: PausePage | null; row: number; /** Which layer of the page's stack the cursor is in (see nav.ts); 0 is the page's list. */ layer?: number; /** The bag page's item menu, open over the slot its cursor is on. */ menu?: ItemMenu | null; /** Why the last EQUIP failed, shown at the bag's foot until the cursor moves (#1243). */ warn?: string; /** The stats page's queued AP, per stat, until APPLY commits it; closing the menu drops it. */ alloc?: Partial<Record<StatKey, number>>; }

/** The bag page's little menu: it sits over one slot and offers what can be
 *  done to the piece in it (see pausemenu.ts). */
export interface ItemMenu { /** The slot the menu was opened on. */ slot: number; /** Which option the cursor is on. */ sel: number; }

export interface JobDef {
  job: number;
  level: number;
  name: string;
  title: string;
  /** Flat HP and MP bonus the Sage's advancements add at this job */
  hpmp: number;
}

/** Tiles a slope runs over while rising one tile (2:1 or 4:1). */
export type SlopeRun = 2 | 4;

export interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  ground?: boolean;
  /** A slope tile. dir 1 rises right, -1 rises left. */
  slope?: boolean;
  dir?: 1 | -1;
  /** Tiles the slope runs over while rising one tile: 2 (a 2:1 slope, the
   *  default) or 4 (a gentler 4:1 slope). */
  run?: SlopeRun;
  /** Which of the run's tiles this is, from the low end: on a 2:1 slope part 0
   *  rises 0-8px and part 1 8-16px; on a 4:1 slope parts 0-3 rise 4px each. */
  part?: number;
  /** A tile with another tile on top of it: drawn as dirt, no grass cap. */
  inner?: boolean;
  /** Block tiles: bitmask of solid neighbours (see NB) for autotiling. */
  nb?: number;
  /** Solid, but drawn by its decor instead of as a tile (the dais, #1547). */
  bare?: boolean;
  /** Id of the block (platform) this tile belongs to; the ground slab has none. */
  block?: number;
}

/** A rope or a ladder: a vertical climbable spanning y1 (top) to y2 (bottom). */
export interface Climbable {
  x: number;
  y1: number;
  y2: number;
  /** How far a rope's foot hangs above the surface it reaches (a generated
   *  floor's P.ROPE_GAP roll, see hangClimb): kept so buryAndLift can re-place
   *  the foot when a later block becomes the platform beneath (#1668). */
  gap?: number;
  /** The block this climb was hung for (1-based; see floor.ts). Used to tell a
   *  block's own climb from one an earlier block hung that a later block's
   *  buryAndLift lifted onto this block's surface (#1464). */
  blk?: number;
}

export interface MobType {
  n: string;
  lvl: number;
  hp: number;
  w: number;
  h: number;
  /** Its size tier (MOB_TIERS): its drawn sprite is exactly that tall. Every
   *  mob in MOB_TYPES has one (the training dummy does not). */
  tier?: MobTier;
  /** Its body shape (MOB_BODIES), which sets how wide it is drawn for its
   *  tier's height. Every mob with a tier has one. */
  body?: MobBody;
  /** Drawn this many px taller (negative: shorter) than its tier, so a
   *  family's ladder reads by height (#1524). Absent: exactly its tier. */
  dh?: number;
  spd: number;
  dmg: number;
  col: string;
  fly?: boolean;
  /** A jumper: it walks its patrol like the rest and hops at random on top of
   *  it, and hops as it chases you, near constantly with you above it (see mobai.ts). */
  jump?: boolean;
  /** The element this kind's touch inflicts on you (see status.ts). Roughly a
   *  third of the roster has one; the rest hit for plain damage. */
  status?: StatusKind;
  /** Its real attack (#889, MOB_ATK in config.ts), on top of the touch that
   *  every enemy deals; absent: it only fights by walking into you. */
  attack?: MobAttack;
  /** The trophies this kind carries, e.g. ['Green Shell'] (see #750 and #953).
   *  Each one rolls on its own at the game's trophy rate. */
  drops?: string[];
}

/** The game's three drop rates, one per kind of loot (see P.LOOT_RATES). An
 *  item's own chance is its kind's rate divided by its rarity, and a boss
 *  multiplies all three (see gear.ts's `dropTable`). */
export interface LootRates {
  trophy: number;
  gear: number;
  potion: number;
}

/** A spawn zone: one per platform that has enemies. Waves top it up to `cap`. */
export interface Spawn {
  x: number;
  y: number;
  /** Enemy types (MobType names) this zone spawns, picked at random per enemy. */
  types: string[];
  /** Surface spots (tile centres) a mob can appear on; defaults to (x, y). */
  spots?: { x: number; y: number }[];
  /** The platform's default group (see groupSize): a wave keeps each
   *  platform between WAVE_MIN and WAVE_MAX of this. */
  cap?: number;
  /** Patrol bounds (the platform's walkable extent). */
  minX?: number;
  maxX?: number;
  /** The platform block the zone sits on (undefined = the ground). */
  block?: number;
}

export interface Mob {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  home: number;
  range: number;
  dir: number;
  type: MobType;
  name: string;
  hp: number;
  hpMax: number;
  spd: number;
  dmg: number;
  fly: boolean;
  col: string;
  /** Level (from the stage, see mobLevel): sets the EXP and coins it's worth. */
  level: number;
  /** Experience awarded on death (see mobExp). */
  exp: number;
  stun: number;
  atkCd: number;
  /** >0 while launched by Rush Toss; grants the airborne damage bonus. */
  airTime: number;
  /** A jumper's countdown (s) to its next hop (random while it patrols, steady while it chases). */
  hopT?: number;
  /** Its patrol's countdown (s) to the next stop or start (see patrol). */
  paceT?: number;
  /** Stopped for a moment on its patrol. */
  paused?: boolean;
  /** Set once the player attacks it; only then does it chase the player. */
  aggro: boolean;
  hitFlash: number;
  /** Seconds of the spawn fade-in left (see SPAWN_FADE): the enemy acts
   *  normally while its sprite comes up, only the drawing is faded. */
  fadeIn?: number;
  /** Seconds of hitstun left: it flinches and stops in place (see STUN_MIN). */
  hurt?: number;
  /** px of the knockback's slow slide left to travel away from the player
   *  (see KNOCKBACK): the enemy is held out of its AI while it slides. */
  knock?: number;
  /** Set when a multi-hit attack drops its HP to 0 with hits still to land:
   *  it stays (inert) to take them, and dies on the last one (or when this
   *  failsafe timer runs out). */
  dying?: number;
  /** Already killed: killMob ignores it after the first time. */
  dead?: boolean;
  /** Seconds left to show the HP bar; set on each hit, so undamaged enemies show none. */
  barT: number;
  /** The walk/flap clock (ANIM_RATE units a second); a walker's stops while it stands. */
  anim: number;
  /** Seconds it has stood still (its idle's clock); 0 while it moves. */
  idleT: number;
  spawn: Spawn;
  /** A rare, tougher spawn (see ELITE in config.ts): the same size but gold-outlined
   *  and quicker, worth more. */
  elite?: boolean;
  /** A town's training dummy: it takes hits and shows their numbers, but never dies, moves or fights back. */
  training?: boolean;
  /** The training dummy's DPS meter (see dummydps.ts). */
  dps?: DpsMeter;
  /** Status effects on it (see status.ts). */
  effects?: Status[];
  /** Set on an area's boss: what it's doing (see boss.ts). */
  boss?: BossState;
  /** Its real attack under way (#889, see mobattack.ts): the beat it is on
   *  (0 the wind-up, 1 the strike, 2 the recovery), the seconds left of it,
   *  and whether the strike has already landed. */
  atk?: { beat: 0 | 1 | 2; t: number; landed?: boolean };
  /** Seconds until it can start its real attack again. */
  atkWait?: number;
}

/** A DPS reading: damage per second over a combo `len` s long. */
export interface DpsRead { dps: number; len: number }

/** The training dummy's combo tracker. A combo runs from its first hit until
 *  DUMMY_DPS.GAP s pass with no hits. */
export interface DpsMeter {
  /** Damage dealt in the current (or just-finished) combo. */
  dmg: number;
  /** game.time of its first and latest hits. */
  start: number;
  end: number;
  /** Still running (false once it's frozen, waiting for the next hit). */
  live: boolean;
  /** The previous combo's final reading, and the best of any long-enough combo. */
  last?: DpsRead;
  best?: DpsRead;
}

/** Anything the ground physics apply to. x is the horizontal centre. */
export interface Body {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  onGround: boolean;
  plat: Platform | null;
}


export interface Casting {
  /** s left of the current skill's use time: no other skills or movement. */
  useT: number;
  /** The skill spending that use time (null between casts). Movement skills
   *  stay grabbable: see castrules.grabCancels. */
  key: SkillKey | null;
  /** s of recovery after the animation: blocks new skills, not movement. Links skip it. */
  recoverT: number;
  /** True for a cast that pins you in place: gravity stops and vx/vy are
   *  zeroed for its whole duration (Trefoil Tempest), not just the ground lock. */
  freeze: boolean;
  /** A skill pressed too early, fired on the first free frame. */
  queued: SkillKey | null;
  /** The direction held when that buffered skill was pressed (0 = none): the
   *  buffered skill fires facing this way, and holding a new direction while
   *  it's buffered re-aims it. The current cast's facing stays locked. */
  queuedFace: -1 | 0 | 1;
  /** True when that buffered skill's direction is locked in — a W chained off a
   *  Q keeps the Q's direction — so the stick doesn't re-aim it while it waits. */
  queuedLocked: boolean;
}

export interface RushState {
  /** s left of the slide (0 = not rushing). */
  t: number;
  /** The way the slide travels, fixed when it starts: the enemies it carries
   *  and the toss that ends it follow this, not your facing (you can turn
   *  mid-slide, and a buffered shot goes the way you hold). */
  dir: 1 | -1;
  /** The slide is over but its toss waits on the chain: another rush carries
   *  the enemies on, anything else (or nothing) tosses them (see rush.ts). */
  hold?: boolean;
  /** px of the slide covered, and the px it travels (Rush Toss vs Electric Blitz). */
  dist: number;
  goal: number;
  /** An eased slide (the ground rushes, the dive's landing roll): the x it
   *  eases to a stop on, and the ease's power (3 cubic, 2 quadratic). Unset
   *  for a physics slide (the dive's plunge). */
  ease?: { target: number; power: number };
  /** Enemies being pushed along, at their distance ahead of the player. */
  carry: { m: Mob; off: number }[];
  /** The slide's own effect on the archer, and the scuffs it leaves (null: none, e.g. the dive). */
  look?: RushLook | null;
  /** The skill this slide is a rush of (Rush Toss / Electric Blitz): its
   *  `rushHits` sets how many hits the scoop lands (see rush.grab). */
  key?: SkillKey;
  /** px slid since the last ground scuff. */
  scuff?: number;
}

export interface Hover {
  /** s left hovering (no gravity): the Skyward Assault's use time, which its
   *  single application of damage lands inside. */
  t: number;
}

export interface Player extends Body {
  face: 1 | -1;
  /** Feather Step (double jump) charge; refilled on landing. */
  climb: Climbable | null;
  /** x of the climbable just jumped off: climbables there can't be caught
   *  until the player leaves its grab range or lands (others catch instantly). */
  leftClimbX: number | null;
  /** Block being down-jumped through: ignored until the feet have dropped
   *  below its surface (dropY), so rising back above it makes it solid again. */
  dropBlock: number | null;
  dropY: number;
  /** Rushing up the current rope/ladder (Up + Jump): fast climb, hop off the top. */
  climbRush: boolean;
  /** The current skill's use time, recovery and buffered follow-up. */
  casting: Casting;
  /** Rush Toss / Electric Blitz slide (see the rush in skills.ts). */
  rush: RushState;
  /** How the current cast draws you, over its usual pose: whirling
   *  round (Cyclone Sweep), gone (Trefoil Tempest) or aiming up at the sky
   *  (Rising Arrows). Cleared by the next cast. */
  skillPose?: 'spin' | 'vanish' | 'aimUp' | null;
  /** Skyward Assault's hover: time left, strikes left and their pacing / damage / reach. */
  hang: Hover;
  /** Seconds until the next regen tick. */
  regenT: number;
  /** Seconds left "in combat" (since last attacking or being hit): no HP regen. */
  combatT: number;
  /** Seconds a touchdown has left locked out of jumping (see movePlayer). */
  landLock: number;
  hp: number;
  hpMax: number;
  mp: number;
  mpMax: number;
  /** Seconds left on each cooldown slot: a key ("E"), or a key's air form
   *  ("E.air"), which cools down on its own (see cdSlot in skills.ts). */
  cd: Record<string, number>;
  /** The full length of each slot's current cooldown (the bar's dark fill). */
  cdMax: Record<string, number>;
  /** Counts down right after a slot's cooldown finishes, driving the
   *  yellow ready-glow on its bar icon (see hud.ts). */
  readyT: Record<string, number>;
  /** Per-slot countdown of the flash that confirms a cast (see hud.skillSlot). */
  usedT: Record<string, number>;
  /** True while a Talon Dive is in flight; the landing rolls into the rush. */
  diving: boolean;
  /** True for the duration of a Gale Stream dive roll (see move.jumpRoll). The
   *  roll keeps the dive pose and its landing slide, but shows no speed trail. */
  rolling: boolean;
  /** px the Talon Dive has travelled so far (plunge plus landing roll: P.DIVE_DIST in all). */
  diveDist: number;
  /** Feet height (y) the current fall is measured from: the top of your arc,
   *  so a Feather Step off a jump counts the whole climb and drop (see fallDamage). */
  fallFrom: number;
  /** Feather Steps used since you last stood or climbed (P.GLIDE_MAX per jump). */
  glides: number;
  /** Gale Stream (see rapid.ts): `armed` once a Z shot fires with Z held,
   *  `on` while the stream runs, `t` s to its next shot, `face` the way it
   *  fires (locked for the whole stream). */
  rapid: { armed: boolean; on: boolean; t: number; face: 1 | -1; pauseT: number };
  /** Electric Blitz charges banked (full = 2) and the timer refilling the next. */
  blitz: { charges: number; t: number };
  cast: CastName | null;
  castT: number;
  castTotal: number;
  invuln: number;
  /** True when the current invulnerability came from a miss: it protects
   *  without the flashing-sprite visual. */
  invulnQuiet: boolean;
  anim: number;
  animState: 'idle' | 'walk' | 'jump' | 'fall' | 'climb' | 'prone';
  /** Fervor stacks from linked skills. */
  fervor: number;
  fervorT: number;
  /** The cast in progress is a link that hasn't touched an enemy yet: its
   *  first contact adds the Fervor stack. */
  fervorPending: boolean;
  superStance: number;
  /** The skill whose cast links read off (see links.ts), null when none is running. */
  linkFrom: SkillKey | null;
  /** Progression. */
  level: number;
  exp: number;
  expNext: number;
  /** Unspent skill points (one every 5 levels). */
  sp: number;
  /** Unspent ability points for core stats (one per level). */
  ap: number;
  /** The four core stats (base growth is added on top of these). */
  stats: CoreStats;
  dex: number;
  /** Weapon attack power; the base of every damage calculation. */
  war: number;
  job: JobDef;
  /** Which skills are learned. */
  ranks: Record<SkillKey, boolean>;
  /** Status effects on you (see status.ts). */
  effects: Status[];
}

export type CastName =
  | 'shoot' | 'jump' | 'rush' | 'barrage' | 'tornado' | 'dive' | 'moon' | 'gale' | 'flurry';

/** The baked sheets a flying shot can draw: Quick Shot's arrow streak, Double
 *  Shot's pair of bolts, Bolt Flurry's volley, or a Wind Arrows gust (see
 *  fxsprites.ts). */
export type ShotSprite = 'arrow' | 'strike' | 'stunBolt' | 'wind';

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  /** Runs when the arrow reaches its target (applies the hit). */
  onHit?: () => void;
  /** Which baked sprite to draw (default: the arrow streak). */
  sprite?: ShotSprite;
  /** Seconds before it launches (hidden and still until then). */
  delay?: number;
  /** Drifts vertically toward this y while in flight (the wind arrow's
   *  vertical homing, #1401); the sprite keeps its horizontal angle. */
  homeY?: () => number;
  /** Seconds of fade-in left (alpha 0 to 1 over it, from spawn; #1401). */
  fade?: number;
}

/** Effects are all baked animations (see fxsprites.ts). */
export type FxKind = 'tracer' | 'crystal-tide' | 'trefoil-tempest' | 'trefoil-tempest-air' | 'spin' | 'levelUp' | 'jobUp' | 'muzzle' | 'shotLaunch' | 'boltLaunch' | 'hit' | 'crit' | 'rush' | 'swoosh' | 'rain' | 'rainHit' | 'stunHit' | 'spirit'
  | 'skySwoosh' | 'diveHit' | 'crystalHit' | 'tempestHit' | 'skyHit' | 'spinHit'
  | 'emberHalo' | 'emberFan' | 'emberFlare' | 'burning' | 'climbRise' | 'diveWindup' | 'diveLand' | 'tossTrail' | 'blitzBolt' | 'tossFade' | 'blitzTrail'
  | 'galeMuzzle' | 'galeShot' | 'galeHit' | 'windHit' | 'assaultRise' | 'assaultBang' | 'assaultStrike' | 'assaultDrop' | 'assaultHit'
  | 'petWarp';
/** The looping effect on the archer for a ground rush's slide (see drawRushAura). */
export type RushLook = 'tossRush' | 'blitzRush';

export interface Fx {
  type: FxKind;
  x: number;
  y: number;
  t: number;
  face?: number;
  col?: string;
  /** Length in px of a muzzle-to-target streak (tracer, galeShot): its sheet
   *  is built this long (see fxSized), never stretched. */
  len?: number;
  /** Stick to the player (level-up pillar). */
  follow?: boolean;
  /** Stick to her bow's muzzle, facing `face` (a launch flash, #1402). */
  bow?: boolean;
  /** Stick to another player's ghost instead, by peer id (their level-up pillar). */
  ghost?: string;
}

export interface DmgNum {
  x: number;
  y: number;
  v: number;
  t: number;
  /** s until it appears (a multi-hit's later numbers wait their turn). */
  delay?: number;
  vy: number;
  crit: boolean;
  /** Shown instead of the number (a missed attack reads "MISS"). */
  txt?: string;
  col: string;
}

export interface Banner {
  text: string;
  sub: string;
  t: number;
}

export interface DamageOpts {
  /** Hit effect to play (default: the cyan hit, or the crit burst). */
  fx?: FxKind;
  /** No hit spark at all (the skill draws its own single blast instead). */
  noFx?: boolean;
  airborne?: boolean;
  stun?: boolean;
  /** +30% damage to a target that is already stunned (Crystal Tide and
   *  Electric Blitz only; other sources ignore the stun). */
  stunBonus?: boolean;
  /** +30% damage to a target that is burning (Bolt Flurry only; it pays off
   *  the burn Ember Rain sets — other sources ignore it). */
  burnBonus?: boolean;
  launch?: boolean;
  /** How many hits this cast lands on the target (the skill's own count,
   *  doubled by Twin Echoes — see shotCount). They land one per NUM_GAP and
   *  the mob dies after the last of them. Defaults to 1. */
  hits?: number;
  /** The Fervor stacks this hit counts, when not the ones you carry now
   *  (Trefoil Tempest hits with the stacks it had before spending them). */
  fervor?: number;
}

/** A warp pad that sends the player to the next floor (or home on a town). */
export interface Portal {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The place it leads to. */
  to: Place;
  /** A way down: to the town below in the layout, whichever way you climbed
   *  here. Always open, even with a boss up, and always drawn in red — except
   *  Jollyville's way down, snowcapped in festive art (#1677). */
  down?: boolean;
  /** A portal between a town's wards: the blue spiral pad, like the warp's. */
  gate?: boolean;
  /** A town's warp pedestal: the one portal that offers the towns you've reached. */
  warp?: boolean;
  /** Shown above it (towns: where each portal goes). */
  label?: string;
  /** A town's ways up: the level of the enemies where it leads (shown under the label). */
  lvl?: number;
}

/** A town NPC: stands at (x, y = the surface under their feet). */
/** A town decoration standing on a surface at (x, y): x is its centre, y the ground it stands on. */
export interface Decor { x: number; y: number; kind: DecorKind; flip?: boolean }
export type DecorKind = 'house' | 'tower' | 'lamp' | 'bench' | 'crate' | 'barrel' | 'flowers' | 'well' | 'sign' | 'awning' | 'fence'
  | 'banner' | 'statue' | 'fountain' | 'brazier' | 'hedge' | 'cypress' | 'dais' | 'wreck' | 'xmastree' | 'giftBig' | 'giftSmall' | 'smithy' | RoomDecorKind;
/** The buildings that lead indoors, the rooms inside them and their furniture (see roomart.ts). */
export type RoomDecorKind = 'shop' | 'hall' | 'library' | 'sanctum' | 'salon'
  | 'shoproom' | 'hallroom' | 'libraryroom' | 'sanctumroom' | 'salonroom'
  | 'shelves' | 'counter' | 'cratestack' | 'weaponrack' | 'armorstand'
  | 'strawdummy' | 'haybale' | 'targetboard' | 'bowrack'
  | 'bookcase' | 'readingdesk' | 'bowcase'
  | 'conduit' | 'armillary' | 'legendcase'
  | 'vanity' | 'salonchair' | 'dyecart' | 'wigshelf';

export interface Npc {
  x: number; y: number; kind: 'shop' | 'stylist' | 'board' | 'pets' | 'sage' | 'chairs' | 'smith'; name: string;
  /** Wears another NPC's art (Jollyville's shopkeeper is Santa, #1580). */
  look?: 'santa';
}

/** A procedurally generated floor: its layout, enemies and exit portal. */
export interface Floor {
  /** Where this floor is: a town, or a path and floor (see world.ts). */
  place: Place;
  platforms: Platform[];
  ropes: Climbable[];
  ladders: Climbable[];
  spawns: Spawn[];
  /** The way on up (on a town, the right one). */
  portal: Portal;
  /** Every portal on the floor, `portal` included (towns have three). */
  portals: Portal[];
  /** People to talk to (towns): stand beside one and press Up. */
  npcs?: Npc[];
  /** Towns: buildings and street furniture, purely visual (see towndecor.ts). */
  decor?: Decor[];
  /** Towns: where the training dummy stands (its feet), on its own ledge against the right wall. */
  dummy?: { x: number; y: number };
  /** Towns: friendly onlookers that stand about (Jollyville's Reindeeeers and
   *  Snowman, #1580) — an enemy's idle animation, not a real mob: nothing to
   *  fight, nothing fights back (see drawFriends). */
  friends?: { n: string; x: number; y: number }[];
  town: boolean;
  /** Random floors: the layout style it was built with (see LAYOUTS in floor.ts). */
  layout?: string;
  /** Where you arrive: a climb floor's safe platform's flat top tiles (see
   *  floor.ts), or a town's stone dais beside its warp (#1547). */
  arrive?: Platform[];
  /** World width for this floor: a rest's is half a full floor's (#1538). */
  w: number;
  /** World height for this floor: its content plus a little sky (WORLD.h while on it). */
  h: number;
}
