import { afterEach, describe, expect, it, vi } from 'vitest';
import { arena, BEE, climb, dummy, ground, release, step } from './helpers';
import { BAR_SHOW, damage, DYING_MAX, killMob, NUM_GAP, STUN_MIN } from '../src/combat';
import { AREA_MOB_CAP, AREA_MOBS, ELITE, MOB_ATK, MOB_BODIES, MOB_BY_NAME, MOB_TIERS, MOB_TYPES, NIGHT_TABLES, P } from '../src/config';
import { mobShots, sporeClouds } from '../src/mobattack';
import { hasStatus } from '../src/status';
import { drops } from '../src/economy';
import { DRAWN, hasMobArt, paintsIdle, paintsJump } from '../src/mobart';
import { areaMobs, floorMobs } from '../src/floor';
import { pathById, PATHS, pathsFrom } from '../src/world';
import { ANIM_RATE, BREATH, mobFrame, STANDING_VX } from '../src/mobanim';
import { TILESETS } from '../src/tileset';
import { mobAnim } from '../src/sprites';
import { BACKDROPS } from '../src/backdrop';
import { bossType } from '../src/boss';
import { game, gotoPlace, mobBounds, mobDmg, player, spawnMob, spawnWave } from '../src/state';
import { update } from '../src/update';
import { surfaceYAt } from '../src/physics';
import type { Mob } from '../src/types';

describe('enemy movement', () => {
  it('patrolling enemies turn at platform ends instead of freezing there', () => {
    const frozen: string[] = [];
    for (const n of [1, 2, 4]) {
      release();
      gotoPlace(climb(n));
      player.invuln = 1e9;
      player.x = 4;
      player.y = 0;
      player.climb = null;
      const lastX = new Map<Mob, number>(), stillFrames = new Map<Mob, number>();
      for (let i = 0; i < 150; i++) {
        step(1);
        player.hp = player.hpMax;
        for (const m of game.mobs) {
          const moved = Math.abs(m.x - (lastX.get(m) ?? -9)) > 0.2;
          stillFrames.set(m, moved ? 0 : (stillFrames.get(m) ?? 0) + 1);
          lastX.set(m, m.x);
        }
      }
      for (const m of game.mobs) {
        // a patrol pauses (MOB_PAUSE_T), so only standing longer than its longest pause counts
        if (!m.training && (stillFrames.get(m) ?? 0) > P.MOB_PAUSE_T[1] / P.STEP + 15) frozen.push(`floor ${n}: ${m.type} at x ${Math.round(m.x)}`);
      }
    }
    expect(frozen).toEqual([]);
  });

  /** A fresh enemy of kind `name` at x 100, faded in, with the player well out of its way. */
  function lone(name: string): Mob {
    arena(1);
    spawnMob({ x: 100, y: ground().y, types: [name] } as never, MOB_TYPES.find((t) => t.n === name)!);
    const m = game.mobs[game.mobs.length - 1];
    m.fadeIn = 0;
    player.x = 400;
    return m;
  }

  describe('a patrol stops and goes (#1176)', () => {
    /** A snail partway through a walk, its next stop `t` s away. */
    function walking(t: number): Mob {
      const m = lone('Garden Snail');
      m.paused = false;
      m.paceT = t;
      return m;
    }

    it('walks while its walk lasts', () => {
      const m = walking(10);
      step(15);
      expect(Math.abs(m.vx)).toBeGreaterThan(STANDING_VX);
    });

    it('stops when its walk runs out', () => {
      const m = walking(0.01);
      step(15);
      expect(Math.abs(m.vx)).toBeLessThan(STANDING_VX);
    });

    it('stands for a pause no longer than MOB_PAUSE_T', () => {
      const m = walking(0.01);
      step(1);
      expect(m.paceT).toBeLessThanOrEqual(P.MOB_PAUSE_T[1]);
    });

    it('walks on once its pause runs out', () => {
      const m = walking(0.01);
      step(1);
      m.paceT = 0.01;
      step(15);
      expect(Math.abs(m.vx)).toBeGreaterThan(STANDING_VX);
    });
  });

  describe('a jumper (Frog)', () => {
    const frog = (): Mob => lone('Frog');
    /** Step until the frog is in the air (or give up after two seconds). */
    function untilAirborne(m: Mob): void {
      for (let i = 0; i < 120 && m.vy === 0; i++) step(1);
    }

    it('hops at random: it leaves the ground, then lands', () => {
      const m = frog();
      untilAirborne(m);
      expect(m.vy).toBeLessThan(0);
      for (let i = 0; i < 60 && m.vy !== 0; i++) step(1);
      expect(m.vy).toBe(0);
    });

    it('hops up where it stands while its patrol pauses', () => {
      const m = frog();
      m.paused = true;
      m.paceT = 10;
      step(15); // settle to a stand
      m.hopT = 0;
      step(1);
      expect(m.vy).toBeLessThan(0);
      expect(Math.abs(m.vx)).toBeLessThan(STANDING_VX);
    });

    it('hops along while it walks, carried by its walk', () => {
      const m = frog();
      m.paused = false;
      m.paceT = 10;
      step(15); // up to its walking speed
      m.hopT = 0;
      step(1);
      expect(m.vy).toBeLessThan(0);
      expect(Math.abs(m.vx)).toBeGreaterThan(STANDING_VX);
    });

    it('walks between hops, like any other enemy', () => {
      const m = frog();
      m.paused = false;
      m.paceT = 10;
      m.hopT = 10;
      step(15);
      expect(m.vy).toBe(0);
      expect(Math.abs(m.vx)).toBeGreaterThan(STANDING_VX);
    });

    it('a hop is not a launch', () => {
      const m = frog();
      untilAirborne(m);
      expect(m.airTime).toBe(0);
    });
  });

  it('an angry enemy does not pin itself to the edge chasing a player it can\'t reach', () => {
    arena(1);
    const m = dummy(100);
    m.spd = 50;
    m.aggro = true;
    m.home = 80;
    m.range = 60;
    player.x = 300;
    player.y = ground().y - player.h;

    let stillFrames = 0, lastX = m.x;
    for (let i = 0; i < 90; i++) {
      step(1);
      stillFrames = Math.abs(m.x - lastX) < 0.2 ? stillFrames + 1 : 0;
      lastX = m.x;
    }
    expect(stillFrames).toBeLessThan(30);
  });
});

describe('enemy types', () => {
  const beach = areaMobs('Sunlit Shore').map((m) => m.n);

  it('every area fields its own 2 to AREA_MOB_CAP enemies', () => {
    for (const p of PATHS) {
      const fielded = areaMobs(p.name);
      expect(fielded.length, p.name).toBeGreaterThanOrEqual(2);
      expect(fielded.length, p.name).toBeLessThanOrEqual(AREA_MOB_CAP);
    }
  });

  it('every area fields its family across its own levels', () => {
    for (const p of PATHS) {
      const lvls = areaMobs(p.name).map((m) => m.lvl);
      expect(Math.min(...lvls), p.name).toBeLessThanOrEqual(p.lvl[0]);   // a mob at the area's floor
      expect(Math.max(...lvls), p.name).toBeGreaterThanOrEqual(p.lvl[1]); // and one at or over its top
    }
  });

  it('the Black Snail, the snails\' late cousin, is fielded in Clockwork Spire', () => {
    expect(areaMobs('Clockwork Spire').map((m) => m.n)).toContain('Black Snail');
  });

  it('the Black Snail sits in the Lv.56-60 band', () => {
    const lvl = MOB_TYPES.find((m) => m.n === 'Black Snail')!.lvl;
    expect(lvl).toBeGreaterThanOrEqual(56);
    expect(lvl).toBeLessThanOrEqual(60);
  });

  it('every enemy is fielded by an area, or is shelved', () => {
    const fielded = new Set(Object.values(AREA_MOBS).flat());
    const orphaned = MOB_TYPES.filter((m) => !fielded.has(m.n)).map((m) => m.n);
    expect(orphaned).toEqual(['Hawk', 'Gull', 'Cool Gull', 'Storm Gull', 'Clockwork Golem', 'Marionette', 'Jointed Puppet']); // shelved, #1647, #1490 and #1536; boss-only, #1481
  });

  it('every floor, the border ones too, fields only its own area\'s mobs', () => {
    for (const p of PATHS) {
      const own = new Set(areaMobs(p.name).map((m) => m.n));
      for (let f = 1; f <= p.floors; f++) {
        const foreign = floorMobs({ path: p.id, floor: f }).filter((n) => !own.has(n));
        expect(foreign, `${p.name} floor ${f}`).toEqual([]);
      }
    }
  });

  describe('on a Beach floor', () => {
    const beachFloors = [2, 3]; // the Beach's two floors

    it('the floor fields its beach pair, and its platforms use only those', () => {
      for (const n of beachFloors) {
        gotoPlace(climb(n));
        const spawns = game.floor.spawns;
        const pair = floorMobs({ path: 'shore', floor: n - 1 }); // the floor's own 2-3 types
        expect(pair.length).toBeGreaterThanOrEqual(2);
        for (const name of pair) expect(beach).toContain(name);
        for (const zone of spawns) for (const t of zone.types) expect(pair).toContain(t);
      }
    });

    it('some platforms field one type, some both', () => {
      let singles = 0, doubles = 0;
      for (const n of beachFloors) {
        gotoPlace(climb(n));
        for (const zone of game.floor.spawns.slice(0, -1)) {
          if (zone.types.length === 1) singles++;
          else doubles++;
        }
      }
      expect(singles).toBeGreaterThan(0);
      expect(doubles).toBeGreaterThan(0);
    });
  });

  it('a floor fields 2 or 3 types, and no platform more than 2', () => {
    for (const n of [2, 3, 5, 6]) { // the Shore's and the Woods' floors
      const place = climb(n);
      const types = floorMobs({ path: place.path!, floor: place.floor! });
      expect(types.length).toBeGreaterThanOrEqual(2);
      expect(types.length).toBeLessThanOrEqual(3);
      gotoPlace(place);
      for (const zone of game.floor.spawns) expect(zone.types.length).toBeLessThanOrEqual(2);
    }
  });

  it('the pair climbs the area\'s mobs as you go up', () => {
    const lvl = (floor: number): number[] => floorMobs({ path: 'shore', floor })
      .map((n) => MOB_TYPES.find((m) => m.n === n)!.lvl);
    const first = lvl(1), last = lvl(2); // the area's bottom and top floors
    expect(first[0]).toBeLessThan(last[0]); // the top fields a stronger mob than the bottom
    expect(first[1]).toBeGreaterThanOrEqual(first[0]); // the pair straddles upward
  });
});

describe("an area's night table (#1298)", () => {
  afterEach(() => { delete NIGHT_TABLES['Echoing Caves']; });

  /** The wall clock at `h` hours into the cycle. */
  const atHour = (h: number): void => { vi.spyOn(Date, 'now').mockReturnValue(h * 60_000); };

  it('an area with a night table fields it at night and its own roster by day', () => {
    NIGHT_TABLES['Echoing Caves'] = ['Bat', 'Glowmoth']; // the caves' own are Rock Crawler, Bat, Ember Crawler
    atHour(22);
    expect(areaMobs('Echoing Caves').map((m) => m.n)).toEqual(['Bat', 'Glowmoth']);
    atHour(12);
    const day = areaMobs('Echoing Caves').map((m) => m.n);
    expect(day).toContain('Bat');
    expect(day).not.toContain('Glowmoth'); // its own roster stands by day
    vi.restoreAllMocks();
  });

  it('an area without a night table is unchanged at any hour', () => {
    atHour(22);
    const night = areaMobs('Echoing Caves').map((m) => m.n);
    atHour(12);
    expect(areaMobs('Echoing Caves').map((m) => m.n)).toEqual(night);
    expect(night).toContain('Bat');
    vi.restoreAllMocks();
  });

  it('a table that does not resolve to a fieldable pair leaves the roster standing', () => {
    atHour(22);
    const own = areaMobs('Echoing Caves').map((m) => m.n);
    NIGHT_TABLES['Echoing Caves'] = ['Bat']; // one name: not a pair
    expect(areaMobs('Echoing Caves').map((m) => m.n)).toEqual(own);
    NIGHT_TABLES['Echoing Caves'] = ['Not A Mob']; // names nothing
    expect(areaMobs('Echoing Caves').map((m) => m.n)).toEqual(own);
    vi.restoreAllMocks();
  });
});



describe('a chasing jumper (#1174)', () => {
  /** An angry Frog at x 100, you on the ground at x 160, `above` px up. */
  function angryFrog(above = 0): Mob {
    arena(1, 160);
    spawnMob({ x: 100, y: ground().y, types: ['Frog'] } as never, MOB_TYPES.find((t) => t.n === 'Frog')!);
    const m = game.mobs[game.mobs.length - 1];
    m.fadeIn = 0;
    m.aggro = true;
    m.hopT = 5; // a long patrol wait, which the chase cuts short
    player.y = ground().y - player.h - above;
    return m;
  }
  /** Step one frame with you held where you are (no falling). */
  function hold(): void {
    const y = player.y;
    step(1);
    player.y = y; player.vy = 0;
  }
  afterEach(() => { game.mobs.length = 0; });

  it('with you on its level, its next hop is at most MOB_CHASE_HOP_GAP away', () => {
    const m = angryFrog();
    hold();
    expect(m.hopT).toBeLessThanOrEqual(P.MOB_CHASE_HOP_GAP[1]);
  });

  it('with you above it, its next hop is at most MOB_CLIMB_HOP_GAP away', () => {
    const m = angryFrog(40);
    hold();
    expect(m.hopT).toBeLessThanOrEqual(P.MOB_CLIMB_HOP_GAP[1]);
  });

  it('with you above it, it is soon in the air', () => {
    const m = angryFrog(40);
    for (let i = 0; i < 20 && m.vy === 0; i++) hold();
    expect(m.vy).toBeLessThan(0);
  });

  it('keeps running at you through its hop', () => {
    const m = angryFrog(40);
    for (let i = 0; i < 20 && m.vy === 0; i++) hold();
    expect(Math.sign(m.vx)).toBe(1);
  });
});

describe('chasing', () => {
  // a chasing enemy aims 3 tiles (48px) past you, so it keeps going as it closes
  function chaser(playerX: number): Mob {
    arena(1, playerX);
    const m = dummy(140);
    m.spd = 60;
    m.aggro = true;
    m.dir = 1;
    return m;
  }
  afterEach(() => { game.mobs.length = 0; });

  it('runs at full speed even right next to you', () => {
    const m = chaser(160);
    m.x = player.x - 40;
    step(1);
    expect(m.vx).toBeCloseTo(60, 6);
  });

  it('runs on past you rather than stopping on you', () => {
    const m = chaser(160);
    m.x = player.x - 10;
    step(1);
    expect(m.vx).toBe(60);
    expect(m.x).toBeGreaterThan(player.x - 10);
  });

  it('three tiles past you, it turns round at once and comes back at full speed', () => {
    const m = chaser(160);
    m.x = player.x + 48;
    m.vx = 60;
    step(1);
    expect(m.dir).toBe(-1);
    expect(m.vx).toBeCloseTo(-60, 6);
  });

  it('already past its turn point (you slipped behind it), it turns back toward you', () => {
    const m = chaser(200);
    const [, hi] = mobBounds(m);
    m.x = Math.min(player.x + 80, hi - 2); // clear of the platform's edge, or the clamp eats the turn
    step(1);
    expect(m.dir).toBe(-1);
    expect(m.vx).toBeLessThan(0);
  });

  it('with you at the end of its platform, it sweeps back from the edge instead of pressing on it', () => {
    const m = chaser(200);
    const [, edge] = mobBounds(m);
    player.x = edge - 6;
    m.x = edge - 30;
    m.vx = 0;
    let reached = false, minX = Infinity;
    for (let i = 0; i < 90; i++) {
      step(1);
      if (m.x >= edge - 1) reached = true;
      if (reached) minX = Math.min(minX, m.x);
    }
    expect(reached).toBe(true);
    expect(minX).toBeLessThan(edge - 20);
  });
});

describe('the roster (every enemy stands on its own, with no variants)', () => {
  const areas = Object.keys(AREA_MOBS);

  it('every enemy is named by an area, or is shelved', () => {
    // membership lives on the area now (#1490): every AREA_MOBS name resolves,
    // and the only enemies no area names are the shelved gulls, the puppets (#1536) and the boss-only Hawk and Clockwork Golem (#1481)
    for (const names of Object.values(AREA_MOBS))
      for (const n of names) expect(MOB_TYPES.some((m) => m.n === n), n).toBe(true);
    const fielded = new Set(Object.values(AREA_MOBS).flat());
    expect(MOB_TYPES.filter((m) => !fielded.has(m.n)).map((m) => m.n))
      .toEqual(['Hawk', 'Gull', 'Cool Gull', 'Storm Gull', 'Clockwork Golem', 'Marionette', 'Jointed Puppet']);
  });

  it('an area fields at most AREA_MOB_CAP of the enemies that live there', () => {
    for (const area of areas) {
      const fielded = areaMobs(area);
      expect(fielded.length).toBeLessThanOrEqual(AREA_MOB_CAP);
      for (const m of fielded) expect(AREA_MOBS[area]).toContain(m.n);
    }
  });

  it('the Bat fields in Echoing Caves at Lv.18, between the crawlers (#1161)', () => {
    expect(AREA_MOBS['Echoing Caves']).toContain('Bat');
    const bat = MOB_TYPES.find((m) => m.n === 'Bat')!;
    expect(bat.lvl).toBe(18); // the middle mob: it fields on every cave floor
    const cave = AREA_MOBS['Echoing Caves'].map((n) => MOB_TYPES.find((m) => m.n === n)!.lvl);
    expect(cave).toEqual([16, 18, 20]);
  });

  it('no two enemies share a drop (#1602)', () => {
    const owner = new Map<string, string>();
    for (const m of MOB_TYPES) {
      for (const drop of m.drops ?? []) {
        expect(owner.get(drop), `${drop} (${m.n})`).toBeUndefined();
        owner.set(drop, m.n);
      }
    }
  });

  it('a wave spawns the enemy its zone names', () => {
    gotoPlace(climb(2));
    game.mobs.length = 0;
    for (const zone of game.floor.spawns) zone.types = ['Blue Crab'];
    spawnWave();
    expect(game.mobs.length).toBeGreaterThan(0);
    for (const m of game.mobs) expect(m.type.n).toBe('Blue Crab');
  });
});

describe('elites (rare, the same size but quicker, tougher, worth more)', () => {
  /** A plain enemy and an elite of the same type, side by side. */
  function plainAndElite(): [Mob, Mob] {
    arena();
    const zone = { x: 100, y: ground().y, types: ['Enemy Crab'] } as never;
    spawnMob(zone, MOB_TYPES[1]);
    spawnMob(zone, MOB_TYPES[1], true);
    const [plain, elite] = game.mobs.slice(-2);
    return [plain, elite];
  }
  afterEach(() => {
    game.mobs = [];
    game.floor.spawns = [];
    drops.length = 0;
  });

  it('an elite is the same size, quicker, tougher and worth more EXP', () => {
    const [plain, elite] = plainAndElite();
    expect(plain.elite).toBeFalsy();
    expect(elite.elite).toBeTruthy();
    expect(elite.w).toBe(Math.round(plain.w * ELITE.SCALE));
    expect(elite.h).toBe(Math.round(plain.h * ELITE.SCALE));
    expect(elite.spd).toBe(Math.round(plain.spd * ELITE.SPD));
    expect(Math.round(elite.hpMax / plain.hpMax)).toBe(ELITE.HP);
    expect(elite.exp).toBe(plain.exp * ELITE.EXP);
  });

  it('each one\'s damage is a 50-100% roll of its own (elite-boosted) max', () => {
    const [plain, elite] = plainAndElite();
    const level = MOB_TYPES[1].lvl;
    for (const [m, mult] of [[plain, 1], [elite, ELITE.DMG]] as const) {
      const max = mobDmg(MOB_TYPES[1], level, mult);
      expect(m.dmg).toBeGreaterThanOrEqual(Math.round(max * 0.5) - 1);
      expect(m.dmg).toBeLessThanOrEqual(max);
    }
  });

  it('an elite stands on the ground like the rest, and keeps its name (quests count it)', () => {
    const [plain, elite] = plainAndElite();
    expect(elite.y + elite.h).toBeCloseTo(plain.y + plain.h, 2);
    expect(elite.name).toBe(plain.name);
  });
});

describe('dying (a cast lands its whole hit count before the mob dies)', () => {
  function weakEnemy(): Mob {
    arena(1);
    game.dmgNums.length = 0;
    return dummy(player.x + 30, 1);
  }
  afterEach(() => { game.mobs.length = 0; });

  it('every hit shows its number, and the last one kills it', () => {
    const m = weakEnemy(), kills = game.kills;
    damage(m, 1, { hits: 3 });
    step(8); // the three hits land one per NUM_GAP beat, the last one for all
    expect(game.dmgNums.length).toBe(3); // all three land, and all three show
    expect(game.mobs).not.toContain(m);
    expect(game.kills).toBe(kills + 1);
  });

  it('killing it again does nothing', () => {
    const m = weakEnemy(), kills = game.kills;
    damage(m, 1);
    killMob(m);
    expect(game.kills).toBe(kills + 1);
  });
});

describe('hitstun', () => {
  it('a hit stops a chasing enemy for a moment', () => {
    arena(1);
    const m = dummy(player.x + 60);
    m.spd = 60;
    m.aggro = true;
    m.vx = 60;
    damage(m, 1);
    step(1); // the hit lands on its own beat
    expect(m.hurt ?? 0).toBeGreaterThan(0);
    expect(m.hurt).toBeLessThanOrEqual(STUN_MIN);
    step(3);
    expect(Math.abs(m.vx)).toBeLessThan(30);
    step(Math.ceil(STUN_MIN / P.STEP) + 1);
    expect(m.hurt).toBeFalsy();
  });

  it('a 4-hit cast holds an enemy for one stun, not one per hit', () => {
    arena(1);
    const m = dummy(player.x + 60);
    damage(m, 1, { hits: 4 });
    step(1); // the first hit lands: the cast's one hitstun is on
    expect(m.hurt).toBe(STUN_MIN);
    step(13); // the later hits land inside the lockout and don't re-arm it
    expect(m.hurt!).toBeLessThan(STUN_MIN / 2);
  });

  it('a long cast holds the stun until its last hit has landed', () => {
    arena(1);
    const m = dummy(player.x + 60);
    const hits = 8; // one per NUM_GAP: they span longer than STUN_MIN
    damage(m, 1, { hits });
    step(Math.ceil(((hits - 1) * NUM_GAP) / P.STEP) + 1); // just after the last hit lands
    expect(m.hurt ?? 0).toBeGreaterThan(0);
  });

  it('a cast that lands inside the stun does not refresh it', () => {
    arena(1);
    const m = dummy(player.x + 60);
    damage(m, 1);
    step(1); // the first cast lands: its stun is on
    expect(m.hurt).toBe(STUN_MIN);
    damage(m, 1); // a second cast while the stun still runs
    step(1); // its hit lands inside the stun: the countdown keeps going
    expect(m.hurt!).toBeLessThan(STUN_MIN);
  });

  it('the next cast out of the stun puts a new one on', () => {
    arena(1);
    const m = dummy(player.x + 60);
    damage(m, 1);
    step(Math.ceil(STUN_MIN / P.STEP) + 2); // the stun runs its course
    expect(m.hurt).toBeFalsy();
    damage(m, 1);
    step(1);
    expect(m.hurt).toBe(STUN_MIN);
  });
});

describe('flying enemies', () => {
  /** A Bee hovering over the floor's first ramp, mid-slope. */
  function overRamp() {
    arena(15);
    game.floor.spawns = [];
    const ramp = game.floor.platforms.find((p) => p.slope && !p.inner)!;
    const x = ramp.x + ramp.w / 2;
    spawnMob({ x, y: surfaceYAt(ramp, x), types: ['Bee'], block: ramp.block } as never, BEE);
    const m = game.mobs[0];
    m.spd = 0; // and it stays put, so the test reads one spot
    return { m, ramp, x };
  }

  it('hover over a slope, rather than sinking through it', () => {
    const { m, ramp, x } = overRamp();
    expect(m.y + m.h).toBeLessThanOrEqual(surfaceYAt(ramp, x) + 0.5); // it starts on the surface
    m.y += 3; // sunk into the slope, as a fixed hover height leaves it
    step(1);
    expect(m.y + m.h).toBeLessThanOrEqual(surfaceYAt(ramp, m.x) + 0.5); // lifted back onto it
  });
});

describe('the returning singletons (#1860)', () => {
  it('Shadow Fox fields in Dreamwood', () => {
    expect(areaMobs('Dreamwood').map((m) => m.n)).toContain('Shadow Fox');
  });

  it('Choir Spirit fields in Chapel Spire', () => {
    expect(areaMobs('Chapel Spire').map((m) => m.n)).toContain('Choir Spirit');
  });

  it('Coral Crawler fields in Sky Reef', () => {
    expect(areaMobs('Sky Reef').map((m) => m.n)).toContain('Coral Crawler');
  });
});

describe('the Canopy Climb slimes (#714)', () => {
  it('field in Canopy Climb', () => {
    expect(areaMobs('Canopy Climb').map((m) => m.n)).toEqual(['Canopy Slime', 'Vine Slime']);
  });

  it('their slimes hop', () => {
    for (const m of areaMobs('Canopy Climb')) expect(m.jump, m.n).toBe(true);
  });

  it('a bouncing slime paints a jump frame', () => {
    expect(paintsJump('Canopy Slime')).toBe(true);
  });

  it('a bouncing slime paints an idle', () => {
    expect(paintsIdle('Canopy Slime')).toBe(true);
  });
});

describe('the leapers (#1178)', () => {
  const LEAPERS = ['Brown Hare', 'Slime', 'Bog Slime', 'Goooat', 'Sheep', 'Raaaam', 'Ghost Fox', 'Cinder Hound',
    'Magma Hound', 'Frost Wolf', 'Windup Mouse', 'Otter'];

  it('jump', () => {
    for (const n of LEAPERS) expect(MOB_TYPES.find((m) => m.n === n)?.jump, n).toBe(true);
  });

  it('paint a jump frame', () => {
    for (const n of LEAPERS) expect(paintsJump(n), n).toBe(true);
  });

  it('a floating blob paints no jump frame', () => {
    expect(paintsJump('Spore Puff')).toBe(false);
  });
});

describe('Heartwood Hollow (#715)', () => {
  it('fields its three enemies', () => {
    expect(areaMobs('Heartwood Hollow').map((m) => m.n)).toEqual(['Sap Slime', 'Borer Beetle', 'Glowmoth']);
  });

  it('its slime hops', () => {
    expect(paintsJump('Sap Slime')).toBe(true);
  });

  it('its moth flies', () => {
    expect(MOB_TYPES.find((m) => m.n === 'Glowmoth')?.fly).toBe(true);
  });

  it('has its own tileset', () => {
    expect(TILESETS['Heartwood Hollow']?.name).toBe('Heartwood Hollow');
  });

  it('has its own backdrop', () => {
    expect(BACKDROPS['Heartwood Hollow']).toBeDefined();
  });
});

describe('Toy Block Towers (#693)', () => {
  const toys = TILESETS['Toy Block Towers'];

  it('fields its three enemies', () => {
    expect(areaMobs('Toy Block Towers').map((m) => m.n)).toEqual(['Windup Mouse', 'Teddy Bear', 'Brick Golem']);
  });

  it('is guarded by a giant brick golem', () => {
    expect(bossType('Toy Block Towers').n).toBe('Brick Golem');
  });

  it('has its own tileset', () => {
    expect(toys?.name).toBe('Toy Block Towers');
  });

  it('has its own backdrop', () => {
    expect(BACKDROPS['Toy Block Towers']).toBeDefined();
  });

  it('a brick spans two tiles: its left half', () => {
    expect(toys?.blockAt?.(0, 0)).toBeLessThan(4);
  });

  it('a brick spans two tiles: its right half', () => {
    expect(toys?.blockAt?.(1, 0)).toBe(toys!.blockAt!(0, 0) + 4);
  });

  it('the next row is staggered by a tile', () => {
    expect(toys?.blockAt?.(1, 1)).toBe(toys!.blockAt!(2, 1) - 4);
  });
});

describe('Dragon Den (#1661)', () => {
  it('fields its three dragons', () => {
    expect(areaMobs('Dragon Den').map((m) => m.n)).toEqual(['Red Dragon', 'Blue Dragon', 'Black Dragon']);
  });

  it('is guarded by the black dragon', () => {
    expect(bossType('Dragon Den').n).toBe('Black Dragon');
  });

  it('the red dragon stands at Lv.81', () => {
    expect(MOB_BY_NAME['Red Dragon'].lvl).toBe(81);
  });

  it('the blue dragon stands at Lv.83', () => {
    expect(MOB_BY_NAME['Blue Dragon'].lvl).toBe(83);
  });

  it('the black dragon stands at Lv.85', () => {
    expect(MOB_BY_NAME['Black Dragon'].lvl).toBe(85);
  });

  it('the red dragon burns', () => {
    expect(MOB_BY_NAME['Red Dragon'].status).toBe('burn');
  });

  it('the blue dragon chills', () => {
    expect(MOB_BY_NAME['Blue Dragon'].status).toBe('chill');
  });

  it('has its own tileset', () => {
    expect(TILESETS['Dragon Den']?.name).toBe('Dragon Den');
  });

  it('has its own backdrop', () => {
    expect(BACKDROPS['Dragon Den']).toBeDefined();
  });

  it('is not on the map yet: no path leads there', () => {
    expect(PATHS.filter((p) => p.name === 'Dragon Den')).toEqual([]);
  });
});

describe('the dragon whelp (#1661)', () => {
  it('flits through Crystal Caverns between its golems', () => {
    expect(areaMobs('Crystal Caverns').map((m) => m.n)).toEqual(['Crystal Golem', 'Shard Bat', 'Dragon Whelp', 'Quartz Golem']);
  });

  it('stands at Lv.48', () => {
    expect(MOB_BY_NAME['Dragon Whelp'].lvl).toBe(48);
  });

  it('flies', () => {
    expect(MOB_BY_NAME['Dragon Whelp'].fly).toBe(true);
  });

  it('is much smaller than the den\'s dragons', () => {
    expect(MOB_BY_NAME['Dragon Whelp'].h).toBeLessThan(MOB_BY_NAME['Red Dragon'].h);
  });

  it('drops a Whelp Horn', () => {
    expect(MOB_BY_NAME['Dragon Whelp'].drops).toEqual(['Whelp Horn']);
  });
});

describe('the gulls, shelved with no area at all (#1126, #1465, #1490)', () => {
  it('leave Tide Pools to its two jellies', () => {
    expect(areaMobs('Tide Pools').map((m) => m.n)).toEqual(['Jellyfish', 'Blue Jelly']);
  });

  it('stay in the registry, named by no area', () => {
    const fielded = new Set(Object.values(AREA_MOBS).flat());
    for (const n of ['Gull', 'Cool Gull', 'Storm Gull']) {
      expect(MOB_TYPES.some((m) => m.n === n), n).toBe(true); // still in the registry
      expect(fielded.has(n), n).toBe(false); // no area names them
    }
    expect(areaMobs('Tide Pools').map((m) => m.n)).not.toContain('Gull');
  });

  it('keep their art, unused but harmless', () => {
    for (const n of ['Gull', 'Cool Gull', 'Storm Gull']) {
      expect(hasMobArt(n), n).toBe(true);
    }
  });
});

describe('Haunted Mansion (#803, #1536, #1555, #1787)', () => {
  it('fields a lone candle, the candelabra, its two plush dolls and the grandfather clock', () => {
    expect(areaMobs('Haunted Mansion').map((m) => m.n)).toEqual(['Candle', 'Candelabra', 'Stitched Doll', 'Grandfather Clock', 'Patchwork Doll']);
  });

  it('is guarded by a giant patchwork doll', () => {
    expect(bossType('Haunted Mansion').n).toBe('Patchwork Doll');
  });

  it('the lone candle takes the bottom slot at Lv.66', () => {
    expect(MOB_BY_NAME['Candle'].lvl).toBe(66);
  });

  it('the candelabra stands at Lv.67', () => {
    expect(MOB_BY_NAME['Candelabra'].lvl).toBe(67);
  });

  it('the lone candle is smaller than the candelabra', () => {
    expect(MOB_BY_NAME['Candle'].tier).toBe('S');
  });

  it('the lone candle floats', () => {
    expect(MOB_BY_NAME['Candle'].fly).toBe(true);
  });

  it('the stitched doll stands at Lv.68', () => {
    expect(MOB_BY_NAME['Stitched Doll'].lvl).toBe(68);
  });

  it('the patchwork doll stands at Lv.70', () => {
    expect(MOB_BY_NAME['Patchwork Doll'].lvl).toBe(70);
  });

  it('the grandfather clock stands at Lv.69', () => {
    expect(MOB_BY_NAME['Grandfather Clock'].lvl).toBe(69);
  });

  it('the grandfather clock is taller than the dolls', () => {
    expect(MOB_BY_NAME['Grandfather Clock'].h).toBeGreaterThan(MOB_BY_NAME['Patchwork Doll'].h);
  });

  it('the grandfather clock is the mansion\'s slowest walker', () => {
    const others = areaMobs('Haunted Mansion').filter((m) => m.n !== 'Grandfather Clock');
    expect(MOB_BY_NAME['Grandfather Clock'].spd).toBeLessThan(Math.min(...others.map((m) => m.spd)));
  });

  it('the grandfather clock hits as hard as the mansion\'s hardest', () => {
    const hardest = Math.max(...areaMobs('Haunted Mansion').map((m) => m.dmg));
    expect(MOB_BY_NAME['Grandfather Clock'].dmg).toBe(hardest);
  });

  it('the grandfather clock drops an Old Pendulum', () => {
    expect(MOB_BY_NAME['Grandfather Clock'].drops).toEqual(['Old Pendulum']);
  });

  it('shelves the marionette, still in the registry', () => {
    expect(MOB_BY_NAME['Marionette']).toBeDefined();
  });

  it('shelves the jointed puppet, still in the registry', () => {
    expect(MOB_BY_NAME['Jointed Puppet']).toBeDefined();
  });

  it('no area fields the marionette', () => {
    expect(Object.values(AREA_MOBS).flat()).not.toContain('Marionette');
  });

  it('no area fields the jointed puppet', () => {
    expect(Object.values(AREA_MOBS).flat()).not.toContain('Jointed Puppet');
  });

  it('has its own tileset', () => {
    expect(TILESETS['Haunted Mansion']?.name).toBe('Haunted Mansion');
  });

  it('has its own backdrop', () => {
    expect(BACKDROPS['Haunted Mansion']).toBeDefined();
  });

  it('the candelabra floats', () => {
    expect(MOB_TYPES.find((m) => m.n === 'Candelabra')?.fly).toBe(true);
  });
});

describe('size tiers (#1292)', () => {
  const tiered = MOB_TYPES.filter((m) => m.tier);

  /** The painted extent of a mob's persistent poses (its walk and idle frames;
   *  the hurt and jump frames are exempt): its tallest and widest runs of pixels. */
  function drawnSize(name: string): { w: number; h: number } {
    const a = mobAnim(name)!;
    let w = 0, h = 0;
    for (const { g } of [...a.frames, ...a.idle]) {
      let top = -1, bottom = -1, left = g.w, right = -1;
      for (let y = 0; y < g.h; y++) {
        for (let x = 0; x < g.w; x++) {
          if (g.px[(y * g.w + x) * 4 + 3] === 0) continue;
          if (top < 0) top = y;
          bottom = y;
          left = Math.min(left, x);
          right = Math.max(right, x);
        }
      }
      h = Math.max(h, bottom - top + 1);
      w = Math.max(w, right - left + 1);
    }
    return { w, h };
  }

  it('a mob with a tier is drawn exactly as tall as its tier (give or take its dh)', () => {
    for (const t of tiered) {
      expect(drawnSize(t.n).h, t.n).toBe(MOB_TIERS[t.tier!] + (t.dh ?? 0));
    }
  });

  it('Goooat and Raaaam stand 20px tall, about 15% under the standard size (#1528)', () => {
    expect(['Goooat', 'Raaaam'].map((n) => drawnSize(n).h)).toEqual([20, 20]);
  });

  it('the Sheep stands as tall as the goats (#1773)', () => {
    expect(drawnSize('Sheep').h).toBe(20);
  });

  it('the Woods snails read their level by height: green, then garden, then red (#1524)', () => {
    const [green, garden, red] = ['Green Snail', 'Garden Snail', 'Red Snail'].map((n) => drawnSize(n).h);
    expect([green, garden, red]).toEqual([10, 12, 13]);
  });

  it('a mob with a tier has a body shape', () => {
    for (const t of tiered) {
      expect(t.body, t.n).toBeDefined();
    }
  });

  it('a mob is drawn as wide as its body shape allows for its height (its tier, give or take its dh)', () => {
    for (const t of tiered) {
      const [min, max] = MOB_BODIES[t.body!], ratio = drawnSize(t.n).w / (MOB_TIERS[t.tier!] + (t.dh ?? 0));
      expect(ratio, t.n).toBeGreaterThanOrEqual(min);
      expect(ratio, t.n).toBeLessThanOrEqual(max);
    }
  });

  it('every mob has a tier', () => {
    for (const t of MOB_TYPES) {
      expect(t.tier, t.n).toBeDefined();
    }
  });
});

describe('real attacks (#889)', () => {
  /** An enemy of kind `name`, chasing you from `dx` px away, fully faded in. */
  function attacker(name: string, dx: number): Mob {
    arena(1, 200);
    spawnMob({ x: player.x + dx, y: ground().y, types: [name] } as never, MOB_BY_NAME[name]);
    const m = game.mobs[game.mobs.length - 1];
    m.fadeIn = 0;
    m.aggro = true;
    m.hp = 1e6;
    m.hpMax = 1e6;
    player.invuln = 0; // the arena makes you untouchable; these tests want you hit
    return m;
  }
  /** Run the game for `seconds`. */
  const wait = (seconds: number): void => step(Math.ceil(seconds / P.STEP));
  /** Its wind-up is over this step: the strike comes next. */
  function aboutToStrike(m: Mob): void {
    m.atk = { beat: 0, t: P.STEP / 2 };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    game.mobs.length = 0;
    mobShots.length = 0;
    sporeClouds.length = 0;
  });

  it('the roster: eight enemies have a real attack', () => {
    const named = MOB_TYPES.filter((t) => t.attack).map((t) => t.n).sort();
    expect(named).toEqual(['Bee', 'Crystal Golem', 'Goooat', 'Poison Frog', 'Raaaam', 'Ruin Guardian', 'Toadstool', 'Windup Soldier']);
  });

  it('every enemy with an attack has its wind-up, strike and recovery frames', () => {
    const missing = MOB_TYPES.filter((t) => t.attack && mobAnim(t.n)?.attack?.length !== 3).map((t) => t.n);
    expect(missing).toEqual([]);
  });

  it('a chasing Bee in reach winds up first', () => {
    const m = attacker('Bee', 60);
    step(1);
    expect(m.atk?.beat).toBe(0);
  });

  it('an enemy without an attack just chases', () => {
    const m = attacker('Rabbit', 30);
    step(1);
    expect(m.atk).toBeUndefined();
  });

  it('after its wind-up, the Bee\'s sting flies off toward you', () => {
    const m = attacker('Bee', 60);
    step(1);
    wait(MOB_ATK.sting.wind);
    expect(mobShots.length).toBe(1);
    expect(Math.sign(mobShots[0].vx)).toBe(Math.sign(player.x - m.x));
  });

  it('the sting hurts you when it reaches you', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // no miss
    attacker('Bee', 60);
    const hp = player.hp;
    wait(MOB_ATK.sting.wind + 0.5);
    expect(player.hp).toBeLessThan(hp);
  });

  it('moving out of its way dodges the sting', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const m = attacker('Bee', 60);
    aboutToStrike(m);
    step(1);
    const hp = player.hp;
    player.x -= 400; // well out of its line
    wait(1.5);
    expect(player.hp).toBe(hp);
    expect(mobShots.length).toBe(0);
  });

  it('a hit during the wind-up breaks the attack off', () => {
    const m = attacker('Bee', 60);
    step(1);
    m.hurt = 0.3;
    step(1);
    expect(m.atk).toBeUndefined();
    expect(m.atkWait).toBeGreaterThan(0);
  });

  it('after an attack it waits out its cooldown before the next', () => {
    const m = attacker('Ruin Guardian', 30);
    step(1);
    const def = MOB_ATK.slam;
    wait(def.wind + def.strike + def.recover + 0.05);
    expect(m.atk).toBeUndefined();
    expect(m.atkWait).toBeGreaterThan(def.cd - 0.2);
  });

  it('a slam hits you standing on the ground beside it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const m = attacker('Ruin Guardian', 30);
    aboutToStrike(m);
    const hp = player.hp;
    step(1);
    expect(player.hp).toBeLessThan(hp);
  });

  it('jumping over a slam dodges it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const m = attacker('Ruin Guardian', 30);
    aboutToStrike(m);
    player.onGround = false;
    player.y -= 3 * 16;
    player.vy = -200;
    const hp = player.hp;
    step(1);
    expect(player.hp).toBe(hp);
  });

  it('a Goooat\'s butt drives it forward at you', () => {
    const m = attacker('Goooat', 70);
    aboutToStrike(m);
    step(1);
    expect(m.vx).toBeCloseTo(-m.spd * MOB_ATK.butt.speed!, 6);
  });

  it('a Toadstool\'s spores linger round it and poison you while you stand in them', () => {
    const m = attacker('Toadstool', 20);
    aboutToStrike(m);
    step(2);
    expect(sporeClouds.length).toBe(1);
    expect(hasStatus(player, 'poison')).toBe(true);
  });

  it('the spore cloud fades away after a while', () => {
    const m = attacker('Toadstool', 20);
    aboutToStrike(m);
    step(1);
    m.atkWait = 99; // no second cloud
    wait(MOB_ATK.spores.life! + 0.1);
    expect(sporeClouds.length).toBe(0);
  });
});
