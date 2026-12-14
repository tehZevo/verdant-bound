import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { arena, climb, dummy, ground, release, SNAIL, step, tap } from './helpers';
import { TOWN_MIN_H } from '../src/floorframe';
import { miniRect, MINI_SCALE, toMini } from '../src/minimap';
import { drawMinimap } from '../src/minimapdraw';
import { runtime } from '../src/runtime';
import { CAM, FLOOR_SIZES, MOB_TYPES, P, TILE, WORLD } from '../src/config';
import { generateFloor, groundBackX, platformGroups, tileKey, LAYOUTS, type Layout } from '../src/floor';
import { NB } from '../src/nb';
import { floorOverlaps } from '../src/overlap';
import { net } from '../src/net';
import { grip, ICE_GRIP } from '../src/move';
import { coinValue, drops } from '../src/economy';
import { gear, gearFor } from '../src/gear';
import { cleanPlace, isIcy, isTown, mobLevel, pathById, PATHS, pathsInto, placeKey, relatedAreas, START, START_TOWN, townById, townDepth, TOWNS, type Path } from '../src/world';
import { forgetDiscoveries, pathFound } from '../src/discovery';
import { FLOOR_H, hereOnMap, MAP, mapUi, shownStops } from '../src/worldmap';
import { stopMobs } from '../src/worldmapdraw';
import { tinyable } from '../src/tinyfont';
import { TOWN_ICONS } from '../src/mapicons';
import { move, openPause } from '../src/pausemenu';
import { clearSave } from '../src/save';
import { killMob } from '../src/combat';
import { spawnAlpha } from '../src/mobai';
import { makeShape, SHAPES } from '../src/floorshape';
import { setKey } from '../src/input';
import { seeded } from '../src/rng';
import { cameraPixel, cameraTarget, floorBudget, game, gotoPlace, player, playerNudgeX, spawnMob, spawnWave, waveCeil } from '../src/state';
import { drawBlended, noteStep } from '../src/interp';
import { surfaceYAt } from '../src/surface';
import type { Platform } from '../src/types';
import { confirmUi } from '../src/confirm';
import { windowOpen } from '../src/windows';

/** Go to a place with no enemies. */
function emptyPlace(n: number): void {
  release();
  gotoPlace(climb(n));
  game.mobs = [];
  game.floor.spawns = [];
}

/** A random number between a and b. */
const between = (a: number, b: number): number => a + Math.random() * (b - a);

/** Did a move from (x0, feet0) to (x1, feet1) pass down through platform p's
 *  surface? Samples points along the move: being on or above the surface, then
 *  more than half a pixel under it, counts as passing through. */
function passedThrough(p: Platform, x0: number, feet0: number, x1: number, feet1: number): boolean {
  let above = false;
  for (let j = 0; j <= 32; j++) {
    const t = j / 32;
    const x = x0 + (x1 - x0) * t, feet = feet0 + (feet1 - feet0) * t;
    if (x < p.x || x >= p.x + p.w) { above = false; continue; }
    const depth = feet - surfaceYAt(p, x);
    if (depth <= 0) above = true;
    else if (above && depth > 0.5) return true;
  }
  return false;
}

describe('physics', () => {
  it('a long fall tops out at the fall speed cap', () => {
    arena();
    player.y = 0; player.vy = 0;
    player.onGround = false; player.climb = null;
    step(20); // ~0.7s of falling: far past the cap without one
    expect(player.vy).toBe(P.FALL_MAX);
  });

  it('falling or jumping never passes through a slope or ledge', () => {
    const failures: string[] = [];
    for (const n of [1, 2, 4]) {
      emptyPlace(n);
      const slopes = game.floor.platforms.filter((p) => p.slope);
      const solid = game.floor.platforms.filter((p) => !p.inner && !p.ground);
      for (let trial = 0; trial < 120 && slopes.length; trial++) {
        // throw the player at a random slope from a random spot and speed
        release();
        const s = slopes[Math.floor(Math.random() * slopes.length)];
        player.x = s.x + between(-40, 56);
        player.y = s.y - between(0, 40) - player.h;
        player.vx = between(-300, 300);
        player.vy = between(-320, 670);
        player.onGround = false; player.climb = null; player.dropBlock = null;
        for (let i = 0; i < 10; i++) {
          const x0 = player.x, feet0 = player.y + player.h;
          player.casting.useT = 1; // (no steering)
          step();
          if (player.onGround || player.climb) break;
          if (solid.some((p) => passedThrough(p, x0, feet0, player.x, player.y + player.h))) {
            failures.push(`floor ${n} trial ${trial}`);
            break;
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('walking over every slope shape, both ways and mirrored, stays on the surface', () => {
    const failures: string[] = [];
    for (const kind of SHAPES) for (const mirror of [false, true]) for (const dir of ['right', 'left']) {
      emptyPlace(2);
      const shape = makeShape(kind, 64, 400, 10, mirror, seeded(1));
      game.floor.platforms = [...shape.tiles];
      const columnAt = (x: number): Platform[] => shape.tiles.filter((t) => t.x <= x && x < t.x + 16);
      const topAt = (x: number): number => Math.min(...columnAt(x).map((t) => surfaceYAt(t, x)));
      player.x = dir === 'right' ? 70 : 64 + shape.w - 6;
      player.y = topAt(player.x) - player.h;
      player.vx = 0; player.vy = 0; player.onGround = true; player.climb = null; player.casting.useT = 0;

      setKey(dir, true);
      let worst = 0, airborne = 0;
      for (let f = 0; f < 200 && player.x > 66 && player.x < 64 + shape.w - 4; f++) {
        step();
        worst = Math.max(worst, Math.abs(player.y + player.h - topAt(player.x)));
        if (!player.onGround) airborne++;
      }
      setKey(dir, false);
      if (worst > 0.5 || airborne) failures.push(`${kind}${mirror ? ' mirrored' : ''} ${dir}: off by ${worst.toFixed(2)}, ${airborne} frames airborne`);
    }
    expect(failures).toEqual([]);
  });

  it('every shape ends in two flat columns each side and its summit row peaks in a flat pair, both ways and mirrored (#1672)', () => {
    const failures: string[] = [];
    for (const kind of SHAPES) for (const mirror of [false, true]) {
      const shape = makeShape(kind, 64, 400, 0, mirror, seeded(1));
      const colTop = (x: number): Platform | undefined =>
        shape.tiles.filter((t) => t.x === x).sort((a, b) => a.y - b.y)[0];
      const lo = Math.min(...shape.tiles.map((t) => t.x));
      const hi = Math.max(...shape.tiles.map((t) => t.x));
      // two flat columns at each end of the mass
      for (const x of [lo, lo + TILE, hi - TILE, hi]) {
        const t = colTop(x);
        if (!t || t.slope) failures.push(`${kind}${mirror ? ' mirrored' : ''}: column x=${x} does not end in a flat tile`);
      }
      // the summit row peaks in a pair of flat tiles, so a climb topping off
      // anywhere on it always has a flat tile beside it (#1149, #1672)
      const minY = Math.min(...shape.tiles.map((t) => t.y));
      const summit = shape.tiles.filter((t) => t.y === minY && !t.slope && !t.inner);
      const paired = summit.some((t) => summit.some((n) => n !== t && Math.abs(n.x - t.x) === TILE));
      if (!paired) failures.push(`${kind}${mirror ? ' mirrored' : ''}: summit row has no flat pair`);
    }
    expect(failures).toEqual([]);
  });

  it('a down-jump then Glide never falls back through the platform you dropped from', () => {
    const failures: string[] = [];
    for (const n of [1, 2, 4]) {
      emptyPlace(n);
      const tops = game.floor.platforms.filter((p) => !p.ground && !p.inner && !p.slope).slice(0, 8);
      for (const top of tops) for (const glideAfter of [2, 5]) {
        release();
        player.x = top.x + 8; player.y = top.y - player.h; player.vx = 0; player.vy = 0;
        player.onGround = true; player.climb = null; player.dropBlock = null;
        player.casting.useT = 0; player.mp = 999; player.cd['feather-step'] = 0;
        step();
        setKey('down', true); setKey('jump', true); // down-jump
        step();
        release();
        step(glideAfter);
        tap('d'); // Glide
        for (let i = 0; i < 60 && !player.onGround; i++) {
          const feet0 = player.y + player.h, x0 = player.x, dropping = player.dropBlock !== null;
          step();
          if (dropping || player.onGround || player.climb) continue;
          const feet = player.y + player.h;
          const fellThrough = game.floor.platforms.some((p) => !p.inner && p.block === top.block
            && player.x >= p.x && player.x < p.x + p.w
            && feet0 < surfaceYAt(p, x0) - 0.01 && feet > surfaceYAt(p, player.x) + 0.01);
          if (fellThrough) { failures.push(`floor ${n}, platform at ${top.x},${top.y}`); break; }
        }
      }
    }
    expect(failures).toEqual([]);
  });
});

describe('fall damage', () => {
  /** Stand `tiles` tiles above a bare floor and fall onto it. */
  function fall(tiles: number): void {
    arena();
    // a floor that is nothing but ground, tall enough for the longest drop
    const slab = { x: 0, y: 1000, w: WORLD.w, h: 4 * TILE, ground: true };
    game.floor.platforms = [slab];
    WORLD.h = slab.y + slab.h;
    player.x = slab.x + 100;
    player.y = slab.y - player.h - tiles * TILE;
    player.fallFrom = player.y + player.h; // the drop is measured from here
    player.vx = 0; player.vy = 0;
    player.onGround = false; player.climb = null; player.invuln = 0;
    player.hp = player.hpMax;
  }

  /** ...and fall all the way down, returning the HP lost. */
  const drop = (tiles: number): number => {
    fall(tiles);
    for (let i = 0; i < 300 && player.hp === player.hpMax; i++) step();
    return player.hpMax - player.hp;
  };

  it('starts past 24 tiles and scales to the full 50 by 48', () => {
    const got = [drop(10), drop(24), drop(36), drop(48), drop(80)];
    expect(got).toEqual([0, 0, 30, 50, 50]); // a normal drop, the threshold, halfway, the top, past it
  });

  it('armor takes none of it off', () => {
    gear.armor = gearFor('armor', 35); // 34 DEF on any other hit
    expect(drop(48)).toBe(50);
    gear.armor = null;
  });

  it('bounces you up and back, the way any hit does', () => {
    fall(48);
    for (let i = 0; i < 300 && player.hp === player.hpMax; i++) step();
    expect(player.hp).toBe(player.hpMax - 50);
    expect(player.vx).toBe(-player.face * P.HIT_PUSH); // a push backward...
    expect(player.vy).toBeLessThan(0); // ...and a bounce off the floor
  });
});

describe('enemy waves', () => {
  it('a wave brings half the floor budget, spread over the platforms', () => {
    release();
    gotoPlace(climb(2));
    player.invuln = 999;
    game.mobs = [];
    spawnWave();
    expect(game.mobs.length).toBe(Math.ceil(floorBudget() / 2));
    expect(new Set(game.mobs.map((m) => m.spawn)).size).toBeGreaterThan(1);
  });

  it('no platform takes more than half again its default group', () => {
    const over: string[] = [];
    for (const n of [2, 4, 6]) {
      release();
      gotoPlace(climb(n));
      player.invuln = 999;
      game.mobs = [];
      spawnWave();
      for (const z of game.floor.spawns) {
        const count = game.mobs.filter((m) => m.spawn === z).length;
        if (count > waveCeil(z)) over.push(`floor ${n}: ${count} on a platform of ${z.cap}`);
      }
    }
    expect(over).toEqual([]);
  });

  it('the emptiest platforms are filled toward their half first', () => {
    release();
    gotoPlace(climb(2));
    player.invuln = 999;
    game.mobs = [];
    const zones = game.floor.spawns.slice(0, 3);
    game.floor.spawns = zones;
    zones.forEach((z) => { z.cap = 6; });
    const on = (z: (typeof zones)[number]): number => game.mobs.filter((m) => m.spawn === z).length;

    spawnWave();
    // three platforms of 6 want 3 each (their half): the wave is half the
    // budget of 18, so it is exactly enough to give every one its floor
    expect(zones.map(on).reduce((a, b) => a + b, 0)).toBe(Math.ceil(floorBudget() / 2));
    expect(zones.every((z) => on(z) >= 3 && on(z) <= waveCeil(z))).toBe(true);
  });

  it('the mobs a floor starts with are already on it, and a wave\'s rise in', () => {
    release();
    gotoPlace(climb(2));
    expect(game.mobs.length).toBeGreaterThan(0);
    expect(game.mobs.every((m) => !m.fadeIn)).toBe(true);
    game.mobs = [];
    spawnWave();
    expect(game.mobs.length).toBeGreaterThan(0);
    expect(game.mobs.every((m) => m.fadeIn === P.SPAWN_FADE)).toBe(true);
  });

  it('a new enemy fades in over half a second, walking as it arrives', () => {
    arena();
    game.mobs = [];
    spawnMob({ x: player.x + 40, y: ground().y, types: ['Garden Snail'] } as never, SNAIL);
    const m = game.mobs[0];
    expect(spawnAlpha(m)).toBe(0); // it arrives transparent...
    step(Math.round(0.25 / P.STEP)); // ...half-way in, moving the whole time
    expect(m.fadeIn).toBeGreaterThan(0);
    expect(m.vx).not.toBe(0);
    expect(spawnAlpha(m)).toBeLessThan(1);
    step(Math.round(0.25 / P.STEP));
    expect(spawnAlpha(m)).toBeCloseTo(1); // half a second on, it is fully there
  });

  it('a fresh spawn cannot hurt you until it has faded in', () => {
    arena();
    game.mobs = [];
    spawnMob({ x: player.x, y: ground().y, types: ['Garden Snail'] } as never, SNAIL);
    const m = game.mobs[0];
    player.invuln = 0;
    m.x = player.x; // right on top of you, and still fading in
    expect(m.fadeIn).toBeGreaterThan(0);
    const hp = player.hp;
    step(1);
    expect(player.hp).toBe(hp);
    m.x = player.x;
    step(Math.round(P.SPAWN_FADE / P.STEP)); // fully arrived
    expect(m.fadeIn).toBe(0);
    m.x = player.x;
    step(1);
    expect(player.hp).toBeLessThan(hp);
  });
});

describe('walk animation follows the held key', () => {
  beforeEach(() => {
    arena(1);
    player.x = 300;
    player.vx = 0;
  });
  afterEach(() => release());

  it('pressing Right plays the walk on the very first step', () => {
    setKey('right', true);
    step(1);
    expect(player.animState).toBe('walk');
  });

  it('sliding with no key held shows the idle', () => {
    player.vx = 200;
    step(1);
    expect(player.vx).toBeGreaterThan(0);
    expect(player.animState).toBe('idle');
  });
});

describe('the world\'s sides', () => {
  beforeEach(() => arena(1));
  afterEach(() => release());

  it('slamming into the left side stops the speed into it', () => {
    player.x = player.w / 2 + 2;
    player.vx = -600; // a Feather Step's worth of speed into the wall
    step(1);
    expect(player.x).toBe(player.w / 2);
    expect(player.vx).toBe(0);
  });

  it('slamming into the right side stops the speed into it', () => {
    player.x = WORLD.w - player.w / 2 - 2;
    player.vx = 600;
    step(1);
    expect(player.vx).toBe(0);
  });

  it('walking away from the side starts at once', () => {
    player.x = player.w / 2;
    player.vx = -600;
    step(1);
    setKey('right', true);
    step(1);
    expect(player.vx).toBeGreaterThan(0);
  });
});

describe('lying flat (Down)', () => {
  function walkLeft(frames: number): number {
    const x = player.x;
    setKey('left', true);
    step(frames);
    setKey('left', false);
    return x - player.x;
  }

  beforeEach(() => {
    arena(1);
    player.x = 300;
    player.vx = 0;
    player.face = 1;
  });
  afterEach(() => release());

  it('holding Down on the ground lies you flat, without moving', () => {
    setKey('down', true);
    step(5);
    expect(player.animState).toBe('prone');
    expect(Math.abs(player.x - 300)).toBeLessThan(1);
  });

  it('Left or Right while lying stands you up and walks, at full speed', () => {
    const normalWalk = walkLeft(20);
    arena(1); // start the second walk from rest too
    player.x = 300;
    player.vx = 0;

    setKey('down', true);
    step(5);
    setKey('left', true);
    step(20);
    expect(player.animState).toBe('walk');
    expect(player.face).toBe(-1);
    setKey('left', false);
    expect(300 - player.x).toBeCloseTo(normalWalk, 2);
  });

  it('letting go of Left (Down still held) lies you back down; letting go of Down stands you up', () => {
    setKey('down', true);
    walkLeft(20);
    step(10);
    expect(player.animState).toBe('prone');

    setKey('down', false);
    step(2);
    expect(player.animState).toBe('idle');
  });
});

describe('slopes', () => {
  it('a 4:1 slope tile rises 4px across its width', () => {
    // the second of four tiles in a ramp rising to the right
    const tile: Platform = { x: 0, y: 0, w: 16, h: 16, slope: true, dir: 1, run: 4, part: 1 };
    const leftEdge = surfaceYAt(tile, 0);
    const rightEdge = surfaceYAt(tile, 16);
    expect(leftEdge).toBe(12);
    expect(rightEdge).toBe(8);
  });

  /** Drop the player from 40px above the middle of the floor's first 2:1
   *  ramp, standing still, and return the ramp once they've landed. */
  function dropOntoRamp(): Platform {
    arena();
    const ramp = game.floor.platforms.find((p) => p.slope && !p.inner && (p.run ?? 2) === 2)!;
    player.x = ramp.x + ramp.w / 2;
    player.y = surfaceYAt(ramp, player.x) - player.h - 40;
    player.onGround = false;
    for (let i = 0; i < 60 && !player.onGround; i++) step(1);
    return ramp;
  }

  it('falling onto a slope slides you down it', () => {
    const ramp = dropOntoRamp();
    const downhill = -ramp.dir!;
    expect(Math.sign(player.vx)).toBe(downhill);
  });

  it('the slide a hard fall adds is capped at walking speed', () => {
    arena();
    const ramp = game.floor.platforms.find((p) => p.slope && !p.inner && (p.run ?? 2) === 2)!;
    player.x = ramp.x + ramp.w / 2;
    player.y = surfaceYAt(ramp, player.x) - player.h - 40;
    player.onGround = false;
    player.vx = 0;
    player.vy = P.FALL_MAX; // a fall at top speed: uncapped, the kick would add ~153 px/s
    for (let i = 0; i < 60 && !player.onGround; i++) step(1);
    expect(Math.sign(player.vx)).toBe(-ramp.dir!);
    expect(Math.abs(player.vx)).toBeLessThanOrEqual(P.WALK);
  });

  it('falling onto flat ground leaves you standing still', () => {
    arena();
    player.y -= 40;
    player.onGround = false;
    for (let i = 0; i < 60 && !player.onGround; i++) step(1);
    expect(player.vx).toBe(0);
  });

  // Rush Toss's slide (~10px a frame) once outran the 4px ground stick on 2:1 ramps,
  // and the player dropped into the slope. Cast it both ways from every ramp tile.
  it('Rush Toss never sinks into a slope', () => {
    const slopes = (): Platform[] => game.floor.platforms.filter((p) => !p.inner && p.slope);
    // use the Beach floor with the most ramps
    let best = climb(2), most = -1;
    for (const n of [2, 3, 4]) {
      gotoPlace(climb(n));
      if (slopes().length > most) { best = climb(n); most = slopes().length; }
    }
    gotoPlace(best);
    const tiles = slopes();

    let tries = 0;
    const sank: string[] = [];
    for (const tile of tiles) {
      for (const face of [1, -1] as const) {
        arena(1);
        gotoPlace(best);
        game.mobs = [];
        game.floor.spawns = [];
        player.climb = null;
        player.x = tile.x + tile.w / 2;
        player.y = surfaceYAt(tile, player.x) - player.h;
        player.plat = tile;
        player.face = face;
        step(1);
        if (!player.onGround) continue;

        tries++;
        tap('q');
        const walkable = game.floor.platforms.filter((q) => !q.inner);
        for (let i = 0; i < 20; i++) {
          step(1);
          const feet = player.y + player.h;
          const inside = walkable.some((q) => player.x >= q.x && player.x < q.x + q.w
            && feet > surfaceYAt(q, player.x) + 3 && feet < surfaceYAt(q, player.x) + 14);
          if (inside) { sank.push(`tile at x=${tile.x}, facing ${face}`); break; }
        }
      }
    }
    expect(tries).toBeGreaterThan(20);
    expect(sank).toEqual([]);
  });
});

describe('floor layouts', () => {

  // up the whole ladder, from Saltwick Port to Tide Pools
  const pathFloors = Array.from({ length: 32 }, (_, i) => i + 1).filter((n) => !isTown(climb(n)));


  it("the ladder's floors use every layout (stack, zigzag, open)", () => {
    const seen = new Set<string>();
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      seen.add(game.floor.layout!);
    }
    expect(seen.size).toBe(Object.keys(LAYOUTS).length);
  });

  it('each layout keeps its block count, block widths and height', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      const place = climb(n);
      gotoPlace(place);
      const f = game.floor, layout = LAYOUTS[f.layout as Layout];
      // #1694: a floor's climb scales with its size — the layout's own count on
      // a square floor, more on a tall one, fewer on a wide one
      const size = 'path' in place ? pathById(place.path)?.size ?? 'square' : 'square';
      const count = Math.max(2, Math.round(layout.count * FLOOR_SIZES[size].h / FLOOR_SIZES.square.h));
      const blocks = [...new Set(f.platforms.filter((p) => p.block !== undefined).map((p) => p.block))];
      const span = f.platforms[0].y - f.portal.y;
      if (blocks.length !== count) bad.push(`floor ${n}: ${blocks.length} blocks`);
      // A floor is only as tall as its content (spec: specs/platforms), and a
      // block sunk into the one below (#1464, re-enabled in #1668) pulls the
      // summit down: a sunk step can leave the next summit a tile below the
      // one before it, and the first summit stands six tiles over the slab at
      // least, so a floor's span runs below the 150 this band started at.
      // The arithmetic bottoms out at three tiles; 96 clears the lowest
      // floor laid across eighty channels (112) with a tile to spare.
      // The band covers all three sizes (#1694) too: a wide floor's short
      // climb up to a tall floor's long one.
      if (span < 96 || span > 700) bad.push(`floor ${n}: span ${span}`);
      for (const b of blocks) {
        const width = new Set(f.platforms.filter((p) => p.block === b).map((p) => p.x)).size;
        if (width < layout.minW || width > layout.maxW) bad.push(`floor ${n} block ${b}: ${width} wide`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every path\'s floors are built at its declared size (#1694)', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch; // each channel lays its floors out afresh
      for (const p of PATHS) {
        const dims = FLOOR_SIZES[p.size ?? 'square'];
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          const layout = LAYOUTS[f.layout as Layout];
          const blocks = new Set(f.platforms.filter((t) => t.block !== undefined).map((t) => t.block)).size;
          const want = Math.max(2, Math.round(layout.count * dims.h / FLOOR_SIZES.square.h));
          if (f.w !== dims.w) bad.push(`${p.id} ${floor}: ${f.w} wide, not ${dims.w}`);
          if (f.h > dims.h) bad.push(`${p.id} ${floor}: ${f.h} tall, over ${dims.h}`);
          if (blocks !== want) bad.push(`${p.id} ${floor}: ${blocks} blocks, not ${want}`);
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('tall paths\' floors climb taller than wide paths\' (#1694)', () => {
    const tallest = (p: Path): number => {
      let top = 0;
      for (let floor = 1; floor <= p.floors; floor++) top = Math.max(top, generateFloor({ path: p.id, floor }).h);
      return top;
    };
    const tall = Math.min(...PATHS.filter((p) => p.size === 'tall').map(tallest));
    const wide = Math.max(...PATHS.filter((p) => p.size === 'wide').map(tallest));
    expect(tall).toBeGreaterThan(wide);
  });

  it('the tall and wide buckets are the paths the issue decided (#1694)', () => {
    const size = (id: string): string => pathById(id)?.size ?? 'square';
    for (const id of ['chapel', 'oldkeep', 'crags', 'skyreef', 'grotto'])
      expect(size(id), id).toBe('tall');
    for (const id of ['tidepools', 'clockwork', 'caverns', 'mansion'])
      expect(size(id), id).toBe('wide');
    for (const id of ['shore', 'woods', 'meadows', 'caves', 'riverbank', 'ruins', 'dreamwood'])
      expect(size(id), id).toBe('square');
  });

  it('zigzag blocks switch sides each time', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const f = game.floor;
      if (f.layout !== 'zigzag') continue;
      const blocks = [...new Set(f.platforms.filter((p) => p.block !== undefined).map((p) => p.block))];
      const onLeft = blocks.map((b) => {
        const xs = f.platforms.filter((p) => p.block === b).map((p) => p.x);
        return (Math.min(...xs) + Math.max(...xs)) / 2 < WORLD.w / 2;
      });
      for (let i = 1; i < onLeft.length; i++) if (onLeft[i] === onLeft[i - 1]) bad.push(`floor ${n}`);
    }
    expect(bad).toEqual([]);
  });

  it('climbs top off a tile with a flat tile beside it, on every path\'s floors (#1149, unconditional since #1672)', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const f = game.floor;
      for (const c of [...f.ropes, ...f.ladders]) {
        // a covered tile is not the climb's top: the mass above it is (see
        // floor.ts buryAndLift)
        const top = f.platforms.find((t) => t.block && !t.inner && t.y === c.y1 && c.x >= t.x && c.x < t.x + TILE);
        expect(top, `floor ${n} climb at x=${c.x}`).toBeTruthy();
        // a lifted climb can top out on the covering block's slope over the
        // buried tile (only a lift lands there: hangs pick flat tops) — the
        // dismount rides the ramp up to its plateau, so the beside-a-pair
        // rule below is about flat summits only
        if (top.slope) continue;
        // the block's on-screen flat summit row (what the generator picks from),
        // not just the tile the climb hangs from. Every profile's summit row
        // carries a flat pair (#1672), so this holds unconditionally.
        const row = f.platforms.filter((t) => t.block === top!.block && t.y === top!.y && !t.slope
          && t.x >= 0 && t.x + TILE <= WORLD.w);
        const hasNeighbour = row.some((t) => t !== top && Math.abs(t.x - top!.x) === TILE);
        if (!hasNeighbour) bad.push(`floor ${n}: block ${top!.block} top at x=${top!.x}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('no portal overlaps a rope or ladder, on every path\'s floors in five channels', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch; // each channel lays its floors out afresh
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const clashes = floorOverlaps(generateFloor({ path: p.id, floor }));
          if (clashes.length) bad.push(`${p.id} ${floor} (channel ${ch}): ${clashes.join(' / ')}`);
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('an up portal stands fully on its platform, on every path\'s floors in five channels (#1408)', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch;
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          for (const portal of f.portals) {
            if (portal.down) continue;
            // fully stands on its platform means it is not cut off by the top
            // of the world either (#1694: floors come in sizes, and a short one
            // leaves less room up there)
            if (portal.y - portal.h < 0)
              bad.push(`${p.id} floor ${floor} (channel ${ch}): portal cut off ${portal.h - portal.y} over the top`);
            const summit = f.platforms.filter((t) => t.y === portal.y && !t.slope && !t.ground);
            const xs = new Set(summit.map((t) => t.x));
            // the contiguous summit run under the portal's centre
            const under = summit.find((t) => portal.x >= t.x && portal.x < t.x + TILE);
            if (!under) continue; // no summit under it: a town's designed deck
            let lo = under.x, hi = under.x + TILE;
            while (xs.has(lo - TILE)) lo -= TILE;
            while (xs.has(hi)) hi += TILE;
            if (portal.x - portal.w / 2 < lo || portal.x + portal.w / 2 > hi)
              bad.push(`${p.id} floor ${floor} (channel ${ch}): portal at ${portal.x}, run ${lo}..${hi}`);
          }
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('no rope or ladder ends right where another one starts in the same column', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const climbs = [...game.floor.ropes, ...game.floor.ladders];
      for (const a of climbs) {
        for (const b of climbs) {
          if (a !== b && Math.abs(a.x - b.x) < TILE && a.y2 >= b.y1 - 1 && a.y1 < b.y1) bad.push(`floor ${n}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('every gap between platforms is 2-3 tiles of headroom, or a block sunk into the one below (#1464)', () => {
    const bad: string[] = [];
    for (const n of [1, 2, 3, 4]) {
      gotoPlace(climb(n));
      // towns are designed, with decks side by side (see towns.test's headroom check)
      if (game.floor.town) continue;
      // a town's training-dummy perch and its step stand apart, against the right wall
      const byWall = (b: number): boolean => !!game.floor.town
        && game.floor.platforms.every((p) => p.block !== b || p.x >= WORLD.w - 48);
      const blocks = new Map<number, { top: number; bot: number }>();
      for (const p of game.floor.platforms) {
        if (!p.block || byWall(p.block)) continue;
        const b = blocks.get(p.block) ?? { top: Infinity, bot: -Infinity };
        b.top = Math.min(b.top, p.y);
        b.bot = Math.max(b.bot, p.y + p.h);
        blocks.set(p.block, b);
      }
      const sorted = [...blocks.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
      sorted.forEach((b, i) => {
        const below = i === 0 ? game.floor.arrive![0].y : sorted[i - 1].top;
        const tiles = (below - b.bot) / 16;
        // 2-3 tiles of headroom — or the block is placed as "tall": sunk up to
        // 3 tiles into the block below, so the two read as one platform (#1464)
        const sunk = tiles >= -3 && tiles <= -2;
        if (!sunk && (tiles < 2 || tiles > 3)) bad.push(`floor ${n} gap ${i}: ${tiles}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('no two platform top edges share or touch a tile, on every path\'s floors in five channels (#1515, #1517)', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch; // each channel lays its floors out afresh
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          // each platform's top tiles: the tiles on its highest row (slopes
          // included). Two platforms' top edges touch when a tile of one sits
          // on the same row as a tile of the other within one tile — sharing
          // (#1515) or merely abutting (#1517 review) — joining the two edges
          // into one unbroken line. A tile of air between them keeps each top
          // edge its own. The ground slab is out: the terrain's bottom row
          // covers its top row (#1517), so its surface is buried, not a
          // competing top.
          const tops = platformGroups(f.platforms)
            .filter((g) => !g.some((t) => t.w > TILE)) // the slab
            .map((g) => {
              const minY = Math.min(...g.map((t) => t.y));
              return g.filter((t) => t.y === minY);
            });
          for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++)
            for (const a of tops[i]) for (const b of tops[j])
              if (a.y === b.y && Math.abs(a.x - b.x) <= TILE)
                bad.push(`${p.id} ${floor} (channel ${ch}): top tiles ${a.x},${a.y} and ${b.x},${b.y} share or touch`);
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('two masses never interlock: a block sinks into another only by the sanctioned merge, and no top edge is drawn across another mass\'s wall (#1643)', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch;
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          // draw order: the slab, then the blocks highest-first, then the
          // ground terrain, then the safe platform — each surface in front of
          // the mass it cuts (#1643)
          const phase = (t: Platform): number =>
            t.ground ? (t.w > TILE ? 0 : 2) : t.block !== undefined ? 1 : 3;
          for (let i = 1; i < f.platforms.length; i++)
            if (phase(f.platforms[i]) < phase(f.platforms[i - 1]))
              bad.push(`${p.id} ${floor} (channel ${ch}): draw order breaks at tile ${i}`);
          // per tile column, two blocks sharing a column cross each other's
          // bodies only by the sanctioned merge: a mass wholly inside another
          // is one mass, columns sharing only their top line are one surface
          const cols = new Map<number, { top: number; bot: number; id: number }[]>();
          for (const g of platformGroups(f.platforms).filter((q) => q.some((t) => t.block !== undefined))) {
            const per = new Map<number, { top: number; bot: number }>();
            for (const t of g) {
              const e = per.get(t.x);
              if (!e) per.set(t.x, { top: t.y, bot: t.y + t.h });
              else { e.top = Math.min(e.top, t.y); e.bot = Math.max(e.bot, t.y + t.h); }
            }
            for (const [x, e] of per) {
              const list = cols.get(x) ?? [];
              list.push({ ...e, id: g[0].block as number });
              cols.set(x, list);
            }
          }
          for (const [x, list] of cols) {
            for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
              const a = list[i], b = list[j];
              if (a.top === b.top) continue; // one shared surface line
              // one wholly inside the other in this column: one mass
              const contained = (u: typeof a, v: typeof b): boolean =>
                u.top >= v.top && u.bot <= v.bot;
              if (contained(a, b) || contained(b, a)) continue;
              const up = a.top < b.top ? a : b, lo = a.top < b.top ? b : a;
              if (up.bot - lo.top > 3 * TILE)
                bad.push(`${p.id} ${floor} (channel ${ch}): block ${up.id} hangs ${up.bot - lo.top} below block ${lo.id}'s top at column ${x} (>${3 * TILE})`);
            }
          }
          // a mass's top edge never lands in or against another mass's body
          // (#1643): a top tile drawn across a wall is the overlapping set.
          // Bodies are every tile below a group's top row; the #1515 scan
          // above owns top edges against each other. Two sanctioned contacts
          // stay, and neither is a placement that could interlock:
          //  - the ground assembly: the terrain's bottom row covers the
          //    slab's top (#1517) and the safe platform stands on the
          //    ground — one structure, not placed platforms;
          //  - the merge sink (#1464): a later block sinking into the one
          //    below puts its body against the lower's top line — the draw
          //    order keeps the lower mass in front of it, the per-column cap
          //    above bounds the sink, and the #1515 scan keeps the two top
          //    edges apart.
          const grounds = new Set(['slab', 'terrain', 'safe']);
          const groups = platformGroups(f.platforms);
          const name = (g: Platform[]): string =>
            g[0].block !== undefined ? `block${g[0].block}` : g[0].ground ? (g[0].w > TILE ? 'slab' : 'terrain') : 'safe';
          const bodies = groups.map((h) => {
            const hTop = Math.min(...h.map((t) => t.y));
            return { name: name(h), blk: h[0].block, keys: new Set(h.filter((t) => t.y !== hTop).map((t) => tileKey(t.x, t.y))) };
          });
          for (const g of groups) {
            const minY = Math.min(...g.map((t) => t.y));
            const gnd = grounds.has(name(g));
            for (const t of g.filter((q) => q.y === minY)) {
              for (const b of bodies) {
                if (b.name === name(g)) continue;
                if ((gnd && grounds.has(b.name))
                  || (!gnd && b.blk !== undefined && b.blk > (g[0].block as number))) continue;
                if ([0, -TILE, TILE].some((dx) => [0, -TILE, TILE].some((dy) => b.keys.has(tileKey(t.x + dx, t.y + dy)))))
                  bad.push(`${p.id} ${floor} (channel ${ch}): top tile ${t.x},${t.y} of ${name(g)} touches the body of ${b.name}`);
              }
            }
          }
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('no rope or ladder passes through another platform, on every path\'s floors in five channels (#1517 review)', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch;
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          for (const c of [...f.ropes, ...f.ladders]) {
            // the rows of tiles the climb crosses above its foot (the slab is out)
            const rows = new Set(f.platforms
              .filter((t) => t.w === TILE && t.x <= c.x && c.x < t.x + TILE && t.y >= c.y1 && t.y + TILE <= c.y2)
              .map((t) => t.y));
            // its own body runs unbroken down from its top: after the first
            // row of air, any more tiles belong to a platform it passes through
            let y = c.y1;
            while (rows.has(y)) y += TILE;
            const past = [...rows].filter((r) => r > y);
            if (past.length) bad.push(`${p.id} ${floor} (channel ${ch}): climb at x=${c.x} ${c.y1}-${c.y2} passes tiles at y=${past.join(',')}`);
          }
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('two blocks\' masses share tiles only by the sanctioned merge, and every covered tile reads as one mass\'s body, on every path\'s floors in five channels (#1464, #1668)', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch; // each channel lays its floors out afresh
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          // Each block's mass, per tile column: the half-open span of rows it
          // fills. A block sunk into the one below (#1464) crosses the lower
          // mass's column by the sanctioned merge and no further: the crossing
          // is the merge (sunk at most 3 tiles into the lower's top), one
          // shared surface line, or a column wholly inside the mass above —
          // part of it. Deeper, the two read as overlapping platform sets
          // rather than one extending into the other (see #1643's guard).
          const spans = new Map<number, Map<number, [number, number]>>();
          for (const t of f.platforms) {
            if (t.block === undefined) continue;
            let col = spans.get(t.block);
            if (!col) spans.set(t.block, (col = new Map()));
            for (let x = t.x; x < t.x + t.w; x += TILE) {
              const cur = col.get(x);
              col.set(x, cur ? [Math.min(cur[0], t.y), Math.max(cur[1], t.y + t.h)]
                : [t.y, t.y + t.h]);
            }
          }
          const blocks = [...spans.keys()].sort((a, b) => a - b);
          const contained = (u: [number, number], v: [number, number]): boolean =>
            u[0] >= v[0] && u[1] <= v[1];
          for (let i = 0; i < blocks.length; i++) {
            for (let j = i + 1; j < blocks.length; j++) {
              for (const [x, a] of spans.get(blocks[i])!) {
                const b = spans.get(blocks[j])!.get(x);
                if (!b) continue;
                if (a[0] === b[0]) continue; // one shared surface line
                if (contained(a, b) || contained(b, a)) continue; // one mass in this column
                const up = a[0] < b[0] ? a : b, lo = a[0] < b[0] ? b : a;
                if (up[1] - lo[0] > 3 * TILE)
                  bad.push(`${p.id} ${floor} (channel ${ch}): blocks ${blocks[i]} and ${blocks[j]} interlock in column x=${x}: ${up[1] - lo[0]} below the lower top (>${3 * TILE})`);
              }
            }
          }
          // The merge reads as one mass: every block tile another mass covers —
          // a tile with a tile directly above it — is interior, so no covered
          // top reads as a surface to stand on or fall through (physics reads
          // inner tiles as body, not surface). The merge is the only crossing,
          // so every covered tile lies in one; the marking is what keeps the
          // merged mass's surface the single line above it.
          const at = new Set(f.platforms.map((t) => tileKey(t.x, t.y)));
          for (const t of f.platforms) {
            if (t.block === undefined || t.inner) continue;
            if (at.has(tileKey(t.x, t.y - TILE)))
              bad.push(`${p.id} ${floor} (channel ${ch}): block ${t.block} tile ${t.x},${t.y} is covered from above but not inner`);
          }
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('every climb tops out on a flat, exposed tile, on every path\'s floors in five channels (#1668)', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch;
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          for (const c of [...f.ropes, ...f.ladders]) {
            const kind = f.ropes.includes(c) ? 'rope' : 'ladder';
            // the block tile the climb hangs from
            const t = f.platforms.find((q) => q.block !== undefined && q.y === c.y1 && q.x <= c.x && c.x < q.x + q.w);
            const why = (msg: string): void =>
              bad.push(`${p.id} ${floor} (channel ${ch}): ${kind} at x=${c.x} tops out ${msg}`);
            if (!t) { why(`no block tile at y=${c.y1}`); continue; }
            if (t.slope) why('on a slope tile');
            // exposed: open sky above it. A block sunk over a climb's top
            // lifts the climb onto the merged mass's surface (#1668), so no
            // mass ever covers a climb's top.
            if (f.platforms.some((q) => q.y === c.y1 - TILE && q.x <= c.x && c.x < q.x + q.w))
              why(`covered by a tile at y=${c.y1 - TILE}`);
          }
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('every climb\'s foot reaches the top edge of the platform immediately beneath, on every path\'s floors in five channels (#1668)', () => {
    const bad: string[] = [];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch;
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          for (const c of [...f.ropes, ...f.ladders]) {
            // The first walkable top strictly below the climb's top: the
            // surface of each platform tile in the climb's column, skipping
            // the tiles a mass's own body covers — a tile with one of its own
            // mass's tiles directly above is body, not a top edge. The slab
            // spans the whole floor, so a column always has a surface to find.
            let foot = Infinity;
            for (const g of platformGroups(f.platforms)) {
              const at = new Set(g.map((t) => tileKey(t.x, t.y)));
              for (const t of g) {
                if (c.x < t.x || c.x >= t.x + t.w) continue;
                if (at.has(tileKey(t.x, t.y - TILE))) continue; // own mass above: body
                const sy = surfaceYAt(t, c.x);
                if (sy > c.y1 && sy < foot) foot = sy;
              }
            }
            // A ladder's foot rests on the surface; a rope stops its seeded
            // ROPE_GAP short of it, never shorter than a tile (#1668: the foot
            // reaches the platform immediately beneath, whatever covers it).
            const rope = f.ropes.includes(c);
            const want = rope ? Math.max(c.y1 + TILE, foot - (c.gap ?? 0)) : foot;
            if (c.y2 !== want)
              bad.push(`${p.id} ${floor} (channel ${ch}): ${rope ? 'rope' : 'ladder'} at x=${c.x} ends at y=${c.y2}, the first top beneath is at y=${foot}`);
          }
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('each platform is autotiled against its own tiles only, so platforms never adjust for each other (#1515 review)', () => {
    const bad: string[] = [];
    const neighbours: [bit: number, dx: number, dy: number][] = [
      [NB.N, 0, -1], [NB.E, 1, 0], [NB.S, 0, 1], [NB.W, -1, 0],
      [NB.NE, 1, -1], [NB.SE, 1, 1], [NB.SW, -1, 1], [NB.NW, -1, -1],
    ];
    const channel = net.channel;
    for (let ch = 1; ch <= 5; ch++) {
      net.channel = ch; // each channel lays its floors out afresh
      for (const p of PATHS) {
        for (let floor = 1; floor <= p.floors; floor++) {
          const f = generateFloor({ path: p.id, floor });
          // every platform's edges are decided by its own tiles alone: no
          // platform looks at another's to set its borders, so stacked or
          // overlapping platforms keep their own outlines (#1515 review)
          const slabY = f.platforms[0].y;
          for (const g of platformGroups(f.platforms)) {
            if (g.some((t) => t.w > TILE)) continue; // the slab keeps its own pattern
            const at = new Set(g.map((t) => `${t.x},${t.y}`));
            for (const t of g) {
              if (t.slope) continue;
              // the terrain's bottom row lies inside the slab's body, so it
              // carries the slab's buried-side borders by shape, not by
              // reading another platform (see groundShape)
              if (t.ground && t.y === slabY) continue;
              const want = neighbours.reduce((nb, [bit, dx, dy]) =>
                (at.has(`${t.x + dx * TILE},${t.y + dy * TILE}`) ? nb | bit : nb), 0);
              if (t.nb !== want)
                bad.push(`${p.id} ${floor} (channel ${ch}): tile ${t.x},${t.y} nb ${t.nb} want ${want}`);
            }
          }
        }
      }
    }
    net.channel = channel;
    expect(bad).toEqual([]);
  });

  it('a rope\'s foot hangs 0-1 tiles above the surface it reaches', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      for (const c of game.floor.ropes) {
        // the surface this climb lands on: the first top beneath it — the
        // platform immediately beneath, whatever covers it (#1668, see the
        // foot invariant above); only the tiles a mass's own body covers are
        // not top edges
        let surface = ground().y;
        for (const g of platformGroups(game.floor.platforms)) {
          const at = new Set(g.map((t) => tileKey(t.x, t.y)));
          for (const t of g) {
            if (c.x < t.x || c.x >= t.x + t.w) continue;
            if (at.has(tileKey(t.x, t.y - TILE))) continue; // own mass above: body
            const sy = surfaceYAt(t, c.x);
            if (sy > c.y1 && sy < surface) surface = sy;
          }
        }
        const gap = surface - c.y2;
        if (gap < 0 || gap > 16) bad.push(`floor ${n}: foot ${c.y2}, surface ${surface}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('a jump from the ground catches a rope whose foot hangs one tile up', () => {
    arena();
    const g = ground();
    game.floor.ropes.length = 0;
    game.floor.ladders.length = 0;
    game.floor.ropes.push({ x: player.x, y1: g.y - 120, y2: g.y - P.ROPE_GAP[1] });
    setKey('up', true);
    step(2);
    expect(player.climb).toBe(null); // standing under it, it's out of reach
    setKey('c', true); // jump, still holding Up
    step(20);
    setKey('c', false);
    setKey('up', false);
    expect(player.climb).not.toBe(null);
  });
});

describe('spawn groups', () => {

  it('enemies knocked hard sideways and up stay on their own platform', () => {
    release();
    gotoPlace(climb(2));
    player.invuln = 999;
    player.x = 4;
    for (const m of game.mobs) {
      m.vx = (m.x < 160 ? -1 : 1) * 900;
      m.vy = -600;
      m.airTime = 1.1;
    }
    step(90);

    const strays = game.mobs.filter((m) => {
      const zone = m.spawn!;
      const offEdge = m.x < (zone.minX ?? 0) - 16 || m.x > (zone.maxX ?? 320) + 16;
      if (offEdge) return true;
      if (m.fly) return false;
      const standingOn = game.floor.platforms.find((p) => !p.inner && m.x >= p.x && m.x < p.x + p.w
        && Math.abs(surfaceYAt(p, m.x) - (m.y + m.h)) < 6);
      return !standingOn || standingOn.block !== zone.block;
    });
    expect(game.mobs.length).toBeGreaterThan(0);
    expect(strays.length).toBe(0);
  });
});

describe('the map', () => {
  it('enemy levels climb a path\'s range, spread over its floors', () => {
    expect(mobLevel({ path: 'shore', floor: 1 })).toBe(1);
    expect(mobLevel({ path: 'shore', floor: 2 })).toBe(5);   // a two-floor area: both ends
    expect(mobLevel({ path: 'woods', floor: 1 })).toBe(6);
    expect(mobLevel({ path: 'caves', floor: 2 })).toBe(18);  // the middle of a three-floor spread
    expect(mobLevel({ path: 'tidepools', floor: 5 })).toBe(55);
  });

  it('the world runs from Lv.1 to Lv.70', () => {
    const ends = PATHS.flatMap((p) => [mobLevel({ path: p.id, floor: 1 }), mobLevel({ path: p.id, floor: p.floors })]);
    expect(Math.min(...ends)).toBe(1); // Sunlit Shore 1
    expect(Math.max(...ends)).toBe(70); // the Haunted Mansion's and Sky Reef's last floors
  });

  it('every path\'s levels start above the paths leading into its town', () => {
    for (const p of PATHS) {
      expect(p.lvl[0]).toBeLessThanOrEqual(p.lvl[1]);
      expect(p.floors, p.name).toBeGreaterThanOrEqual(2);
      expect(p.floors, p.name).toBeLessThanOrEqual(5);
      for (const before of pathsInto(p.from)) expect(before.lvl[1]).toBeLessThan(p.lvl[0]);
    }
  });

  it('each area runs its hand-picked floor count, shortening toward the bottom', () => {
    const counts: Record<string, number> = {
      shore: 2, woods: 2, meadows: 2, caves: 3, riverbank: 3, crags: 4,
      grotto: 4, ruins: 4, dreamwood: 5, caverns: 5, tidepools: 5, clockwork: 5,
      oldkeep: 5, mansion: 5, chapel: 5, skyreef: 5,
    };
    for (const p of PATHS) expect(p.floors, p.name).toBe(counts[p.id]);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(64); // the 1-60 in 44 floors, and 20 more over the two 61-70 branches
  });

  it('a place from untrusted data clamps a floor past the path to its last', () => {
    expect(cleanPlace({ path: 'woods', floor: 4 })).toEqual({ path: 'woods', floor: 2 });
    expect(cleanPlace({ path: 'woods', floor: 2 })).toEqual({ path: 'woods', floor: 2 });
    expect(cleanPlace({ path: 'nowhere', floor: 1 })).toBeNull();
  });

  describe('tiers (a path\'s tier is its start town\'s depth + 1)', () => {
    function pathsByTier(): Map<number, typeof PATHS[number][]> {
      const tiers = new Map<number, typeof PATHS[number][]>();
      for (const p of PATHS) {
        const tier = townDepth(p.from[0]) + 1;
        if (!tiers.has(tier)) tiers.set(tier, []);
        tiers.get(tier)!.push(p);
      }
      return tiers;
    }
    const lowest = (paths: typeof PATHS[number][]): number => Math.min(...paths.map((p) => p.lvl[0]));
    const highest = (paths: typeof PATHS[number][]): number => Math.max(...paths.map((p) => p.lvl[1]));

    it('each tier starts above where the one below tops out', () => {
      const tiers = pathsByTier();
      for (let t = 2; t <= 6; t++) expect(lowest(tiers.get(t)!)).toBeGreaterThan(highest(tiers.get(t - 1)!));
    });
  });
});

describe('the world map (Esc menu MAP page)', () => {

  it('every full town has its own icon (#1558)', () => {
    const full = TOWNS.filter((t) => !t.rest && !t.gate).map((t) => t.id).sort();
    expect(Object.keys(TOWN_ICONS).sort()).toEqual(full);
  });

  it("an area's entry lists its enemies with their levels, lowest first (#1558)", () => {
    const shore = MAP.find((m) => m.id === 'shore')!;
    expect(stopMobs(shore)).toEqual(['BLUE CRAB LV.1', 'HERMIT CRAB LV.3', 'ENEMY CRAB LV.5']);
  });

  it("a town's entry lists no enemies (#1558)", () => {
    const town = MAP.find((m) => m.id === 'saltwick')!;
    expect(stopMobs(town)).toEqual([]);
  });

  it('every stop\'s description is tinyable (#1799)', () => {
    for (const s of MAP) {
      const desc = s.kind === 'town' ? townById(s.id)!.desc : pathById(s.id)!.desc;
      expect(tinyable(desc), s.id).toBe(true);
    }
  });
  beforeEach(() => {
    forgetDiscoveries();
  });

  /** The map's stop for a town or an area. */
  const stopFor = (id: string) => MAP.find((m) => m.id === id)!;
  /** The ids of the stops the map shows. */
  const shownIds = () => shownStops().map((m) => m.id);

  it('the start town sits at the bottom', () => {
    const lowest = Math.min(...MAP.map((m) => m.y0));
    expect(stopFor(START_TOWN).y0).toBe(lowest);
  });

  it('an area is a stretch of trail as long as its floors', () => {
    const caves = stopFor('caves');
    expect(caves.y1 - caves.y0).toBe(pathById('caves')!.floors * FLOOR_H);
  });

  it('an area at a seam starts where the one below it ends', () => {
    expect(stopFor('caves').y0).toBe(stopFor('meadows').y1);
  });

  it('the town an area leads to sits above it', () => {
    expect(stopFor('reedmouth').y0).toBeGreaterThan(stopFor('woods').y1);
  });

  it('every town and area is on the map', () => {
    // the event town is seasonal, off the climb, and not on the map (#1580)
    expect(MAP.length).toBe(TOWNS.filter((t) => !t.gate).length + PATHS.length);
  });

  it('a place you haven\'t been to is not shown', () => {
    gotoPlace(START);
    expect(shownIds()).toEqual([START_TOWN]);
  });

  it('setting foot in an area shows it', () => {
    gotoPlace({ path: 'shore', floor: 1 });
    expect(shownIds()).toContain('shore');
  });

  it('the stops are listed highest first', () => {
    gotoPlace(START);
    gotoPlace({ path: 'shore', floor: 1 });
    expect(shownIds()).toEqual(['shore', START_TOWN]);
  });

  it('what you\'ve found survives a fresh start', () => {
    gotoPlace({ path: 'shore', floor: 1 });
    clearSave();
    expect(pathFound('shore')).toBe(true);
  });

  it('your spot on an area climbs with its floors', () => {
    const one = hereOnMap({ path: 'caves', floor: 1 })!;
    const two = hereOnMap({ path: 'caves', floor: 2 })!;
    expect(two.y - one.y).toBe(FLOOR_H);
  });

  it('your spot in a town is the town\'s', () => {
    expect(hereOnMap({ town: 'driftwood' })!.y).toBe(stopFor('driftwood').y0);
  });

  it('the page opens with no stop picked', () => {
    gotoPlace({ path: 'shore', floor: 2 });
    openPause('map');
    expect(mapUi.sel).toBe(-1);
  });

  it('Down picks the stop you\'re at', () => {
    gotoPlace(START);
    gotoPlace({ path: 'shore', floor: 1 });
    gotoPlace(START);
    openPause('map');
    move(game.pause!, 'down');
    expect(shownStops()[mapUi.sel].id).toBe(START_TOWN);
  });
});

describe('minimap', () => {
  beforeEach(() => {
    game.view.w = 240;
    game.view.h = 180;
  });

  it('fits on screen, in the top-right corner', () => {
    const r = miniRect();
    expect(r.x).toBeGreaterThanOrEqual(240 / 2);
    expect(r.x + r.w).toBeLessThanOrEqual(240);
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.y + r.h).toBeLessThan(180 - 16);
  });

  it('fits the tallest floor', () => {
    let tallest = 0;
    for (let n = 1; n <= 20; n++) {
      gotoPlace(climb(n));
      tallest = Math.max(tallest, game.floor.h);
    }
    expect(tallest * MINI_SCALE + miniRect().y).toBeLessThan(180 - 16);
  });

  it('town NPCs show as dots (#1648)', () => {
    gotoPlace({ town: 'saltwick' }); // a town with folk in the open: a rest keeps none (#1640)
    const npcs = game.floor.npcs ?? [];
    expect(npcs.length).toBeGreaterThan(0);
    const c = runtime.ctx as { fillStyle: string; fillRect?: (x: number, y: number, w: number, h: number) => void };
    const dots: string[] = [];
    c.fillRect = (x: number, y: number) => { dots.push(`${x},${y},${c.fillStyle}`); };
    drawMinimap();
    for (const npc of npcs) {
      const [mx, my] = toMini(npc.x, npc.y);
      expect(dots).toContain(`${mx},${my},#ffffff`);
    }
  });
});

describe('floor size', () => {
  // floors are trimmed to their content: a thin ground, a little sky

  it('towns are taller than the view, so climbing to the deck moves the camera up', () => {
    release();
    gotoPlace(climb(1)); // the Harbor: one level, the shortest town
    game.view.w = 240;
    game.view.h = 180;
    expect(game.floor.h).toBeGreaterThanOrEqual(TOWN_MIN_H);

    const deck = Math.min(...game.floor.platforms.filter((p) => p.block === 1).map((p) => p.y));
    player.x = 40;
    player.y = ground().y - player.h;
    player.onGround = true;
    player.climb = null;
    const low = cameraTarget().y;
    player.y = deck - player.h;
    expect(cameraTarget().y).toBeLessThan(low);
  });
});

describe('icy ground (a property of the cold areas)', () => {
  // no live area is cold today, so these checks flag Tide Pools icy for their duration
  beforeEach(() => { pathById('tidepools')!.icy = true; });
  afterEach(() => {
    delete pathById('tidepools')!.icy;
    drops.length = 0;
    game.mobs = [];
    release();
  });

  /** How far you slide in half a second after letting go of a run. */
  function slideDistance(): number {
    player.x = 60;
    player.vx = 0;
    player.y = ground().y - player.h;
    player.onGround = true;
    setKey('right', true);
    step(20);
    release();
    const x = player.x;
    step(30);
    return player.x - x;
  }

  it('no live area is icy yet', () => {
    delete pathById('tidepools')!.icy;
    expect(PATHS.some((p) => p.icy)).toBe(false);
  });

  it('the cold areas are icy on every floor, the rest are not', () => {
    for (const path of ['tidepools']) {
      expect(isIcy({ path, floor: 1 })).toBe(true);
      expect(isIcy({ path, floor: pathById(path)!.floors })).toBe(true);
    }
    expect(isIcy({ path: 'shore', floor: 1 })).toBe(false);
    expect(isIcy({ town: 'banneret' })).toBe(false);
  });

  it('on ice your grip drops, and you slide further after letting go', () => {
    arena();
    const dry = slideDistance();
    gotoPlace({ path: 'tidepools', floor: 1 });
    expect(grip()).toBe(ICE_GRIP);
    expect(slideDistance()).toBeGreaterThan(dry * 2);
  });

  it('an icy floor pays its flat coin rate', () => {
    gotoPlace({ path: 'tidepools', floor: 1 });
    drops.length = 0;
    const m = dummy(100);
    m.level = 10;
    killMob(m);
    expect(drops[0].v).toBeGreaterThanOrEqual(coinValue(10, 0)); // the flat rate, no bonus
  });
});

describe('the world\'s top and bottom', () => {
  it('stop a big (or stacked) hop at the top', () => {
    arena(20);
    player.y = -40;
    player.vy = -100;
    player.onGround = false;
    step(1);
    expect(player.y).toBeGreaterThanOrEqual(0);
    expect(player.vy).toBe(0); // the rise ends at the ceiling, it doesn't keep sliding
  });

  it('and hold you in from below', () => {
    arena(20);
    player.y = WORLD.h;
    player.vy = 0;
    player.onGround = false;
    step(1);
    expect(player.y).toBeLessThanOrEqual(WORLD.h - player.h);
  });
});

describe('the return portal', () => {
  const here = { path: 'woods', floor: 2 };
  /** Go to woods 2 and stand in its return portal; returns the portal. */
  function standInIt() {
    gotoPlace(here);
    const back = game.floor.portals.find((q) => q.down)!;
    player.x = back.x;
    player.y = back.y - player.h;
    player.onGround = true;
    return back;
  }
  afterEach(() => {
    confirmUi.open = false;
  });

  it('every combat floor has one on the safe platform, back to the town below the path', () => {
    const back = standInIt();
    expect(back.y).toBe(game.floor.arrive![0].y);
    expect(back.to.town).toBe('saltwick');
  });

  it('stepping in asks first, and the dialog takes Enter (not the chat line)', () => {
    standInIt();
    tap('up');
    expect(confirmUi.open).toBe(true);
    expect(game.floor.place.floor).toBe(2);
    expect(windowOpen()).toBe(true);
    confirmUi.yes = false;
    tap('enter');
    expect(confirmUi.open).toBe(false);
  });

  it('saying no keeps you on the floor', () => {
    standInIt();
    tap('up');
    confirmUi.yes = false;
    tap('z');
    expect(confirmUi.open).toBe(false);
    expect(game.floor.place.floor).toBe(2);
  });

  it('saying yes takes you to the town', () => {
    standInIt();
    tap('up');
    confirmUi.yes = true;
    tap('z');
    expect(game.floor.town).toBeTruthy();
    expect(placeKey(game.floor.place)).toBe('saltwick');
  });
});

describe('the camera while running', () => {
  it('keeps her on the same screen pixel in every drawn frame once it follows her', () => {
    game.view.w = 240;
    game.view.h = 180;
    arena(1);
    player.x = 60;
    setKey('right', true);
    step(45); // run until the camera has caught up and follows her
    const screenXs = new Set<number>();
    for (let i = 0; i < 30; i++) {
      noteStep();
      step(1);
      // frames drawn between two steps, as the display does at 60-144Hz
      for (const alpha of [0.25, 0.5, 0.75, 1]) {
        drawBlended(alpha, () => { screenXs.add(Math.round(player.x) + playerNudgeX() - cameraPixel().x); });
      }
    }
    setKey('right', false);
    expect(screenXs.size).toBe(1);
  });

  it('holds the world still while she walks inside the frame and the camera rests', () => {
    game.view.w = 240;
    game.view.h = 180;
    arena(1);
    game.cam.x = 7.44; // resting between two whole pixels
    player.x = game.cam.x + 112; // just inside the camera's dead zone
    setKey('right', true);
    const camXs = new Set<number>();
    for (let i = 0; i < 6; i++) { // she walks a few px, still inside it
      noteStep();
      step(1);
      for (const alpha of [0.25, 0.5, 0.75, 1]) {
        drawBlended(alpha, () => { camXs.add(cameraPixel().x); });
      }
    }
    setKey('right', false);
    expect(camXs.size).toBe(1);
  });
});

describe('the camera on a fresh floor', () => {
  beforeEach(() => {
    game.view.w = 240;
    game.view.h = 180;
  });

  it('starts centred on the player (it used to pan in from the top-left)', () => {
    gotoPlace(climb(2));
    const want = cameraTarget();
    expect(Math.abs(game.cam.x - want.x)).toBeLessThan(1);
    expect(Math.abs(game.cam.y - want.y)).toBeLessThan(1);
    step(1);
    expect(Math.abs(game.cam.x - want.x)).toBeLessThan(1);
    expect(Math.abs(game.cam.y - want.y)).toBeLessThan(1);
  });

  it('so she starts inside the deadzone', () => {
    gotoPlace(climb(2));
    // (unless she spawned by a wall and the camera is pinned to the world's edge)
    const pinned = game.cam.x <= 0 || game.cam.x >= WORLD.w - game.view.w;
    if (!pinned) {
      expect(player.x).toBeGreaterThan(game.cam.x + game.view.w * CAM.left);
      expect(player.x).toBeLessThan(game.cam.x + game.view.w * CAM.right);
    }
    const feet = player.y + player.h;
    expect(feet).toBeGreaterThan(game.cam.y + game.view.h * CAM.top);
    expect(feet).toBeLessThan(game.cam.y + game.view.h * CAM.bottom);
  });

  it('on every floor', () => {
    const off: number[] = [];
    for (const n of [1, 3, 5, 8, 10]) {
      gotoPlace(climb(n));
      const want = cameraTarget();
      if (Math.abs(game.cam.x - want.x) > 1 || Math.abs(game.cam.y - want.y) > 1) off.push(n);
    }
    expect(off).toEqual([]);
  });
});

describe('the safe platform', () => {
  const pathFloors = Array.from({ length: 32 }, (_, i) => i + 1).filter((n) => !isTown(climb(n)));
  /** The safe platform's tiles: neither the ground slab nor part of a numbered block. */
  const safeTiles = (): Platform[] => game.floor.platforms.filter((p) => !p.ground && p.block === undefined);

  it('every combat floor raises one against a wall', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const tiles = safeTiles();
      const atWall = tiles.some((t) => t.x === 0) || tiles.some((t) => t.x + t.w === WORLD.w);
      if (!atWall) bad.push(`floor ${n}`);
    }
    expect(bad).toEqual([]);
  });

  it('it stands 2 or 3 tiles high', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const tiles = (ground().y - game.floor.arrive![0].y) / TILE;
      if (tiles < 2 || tiles > 3) bad.push(`floor ${n}: ${tiles}`);
    }
    expect(bad).toEqual([]);
  });

  it('you arrive standing on its top', () => {
    gotoPlace(climb(2));
    expect(game.floor.arrive!.includes(player.plat!)).toBe(true);
  });

  it('you arrive with your feet on its top', () => {
    gotoPlace(climb(2));
    expect(player.y + player.h).toBe(game.floor.arrive![0].y);
  });

  /** The safe platform's left and right edges on this floor. */
  const safeSpan = (): { lo: number; hi: number } => {
    const tiles = safeTiles();
    return { lo: Math.min(...tiles.map((t) => t.x)), hi: Math.max(...tiles.map((t) => t.x + t.w)) };
  };

  it('the ground\'s enemies never appear on it', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const { lo, hi } = safeSpan();
      const groundZone = game.floor.spawns.find((s) => s.y === ground().y)!;
      if (groundZone.spots!.some((s) => s.x >= lo && s.x <= hi)) bad.push(`floor ${n}`);
    }
    expect(bad).toEqual([]);
  });

  it('the ground\'s enemies patrol the whole ground, past its foot', () => {
    gotoPlace(climb(2));
    const groundZone = game.floor.spawns.find((s) => s.y === ground().y)!;
    expect(groundZone.maxX! - groundZone.minX!).toBe(WORLD.w - 48);
  });

  it('a ground enemy walking past its foot stays on the ground, not up on it', () => {
    gotoPlace(climb(2));
    game.mobs = [];
    const groundZone = game.floor.spawns.find((s) => s.y === ground().y)!;
    spawnMob(groundZone, MOB_TYPES[0], false, true);
    const mob = game.mobs[0];
    const step1 = safeTiles().reduce((a, t) => (t.y > a.y ? t : a)); // the one-tile hop at its foot
    mob.x = step1.x + step1.w / 2;
    mob.vy = -P.MOB_HOP_V; // hopping up from the ground beside it
    step(Math.ceil(1 / P.STEP));
    expect(mob.y + mob.h).toBe(ground().y);
  });

  it('the way back down, pushed off it, stands on the ground a tile past its foot on the left', () => {
    expect(groundBackX({ x: 0, w: 96 }, () => false)).toBe(96 + TILE + 20);
  });

  it('the way back down, pushed off it, stands on the ground a tile past its foot on the right', () => {
    expect(groundBackX({ x: WORLD.w - 96, w: 96 }, () => false)).toBe(WORLD.w - 96 - TILE - 20);
  });

  it('the way back down steps toward the middle until it clears a climb', () => {
    const start = 96 + TILE + 20;
    expect(groundBackX({ x: 0, w: 96 }, (x) => x === start)).toBe(start + TILE);
  });
});

describe('the continuous ground terrain', () => {
  const pathFloors = Array.from({ length: 32 }, (_, i) => i + 1).filter((n) => !isTown(climb(n)));

  /** The floor's ground: the slab plus the terrain's tiles (ground, no
   *  block). The safe platform and the blocks are not ground. */
  const grounds = (): Platform[] => game.floor.platforms.filter((p) => p.ground);

  /** The topmost ground platform over world column x (smallest y), or null. */
  const topAt = (gs: Platform[], x: number): Platform | null => {
    let best: Platform | null = null;
    for (const p of gs) if (x >= p.x && x < p.x + p.w && (!best || p.y < best.y)) best = p;
    return best;
  };

  it('the ground line changes from floor to floor', () => {
    const seen = new Set(pathFloors.map((n) => {
      gotoPlace(climb(n));
      const gs = grounds(), s = game.floor.platforms[0].y;
      return Array.from({ length: WORLD.w / TILE }, (_, i) =>
        Math.round((s - topAt(gs, i * TILE)!.y) / TILE)).join(',');
    }));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('the terrain spans the full width, every column solid from its surface down', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const gs = grounds(), slab = game.floor.platforms[0];
      const covered = (x: number, y: number): boolean =>
        gs.some((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h);
      for (let i = 0; i < WORLD.w / TILE; i++) {
        const x = i * TILE;
        const t = topAt(gs, x);
        if (!t) { bad.push(`floor ${n}: no ground at ${x}`); continue; }
        if (!gs.some((p) => p.w === TILE && x >= p.x && x < p.x + p.w))
          bad.push(`floor ${n}: no terrain tile at ${x}`);
        // solid mass from the column's topmost tile down through the slab
        for (let y = t.y; y < slab.y + slab.h; y += TILE)
          if (!covered(x, y)) { bad.push(`floor ${n}: a gap at ${x},${y}`); break; }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the surface never jumps between columns — every change of level is a slope', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const gs = grounds();
      let prev: number | null = null;
      for (let i = 0; i < WORLD.w / TILE; i++) {
        const x = i * TILE;
        const t = topAt(gs, x);
        if (!t) { bad.push(`floor ${n}: no ground at ${x}`); continue; }
        const y = surfaceYAt(t, x);
        // the steepest slope is 2:1 — eight pixels over one tile
        if (prev !== null && Math.abs(y - prev) > TILE / 2)
          bad.push(`floor ${n}: the surface jumps ${y - prev} at ${x}`);
        prev = y;
      }
    }
    expect(bad).toEqual([]);
  });

  it('the ground rolls on most floors, and a flat floor stays a valid outcome', () => {
    let rolling = 0, flat = 0;
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      if (grounds().some((p) => p.slope)) rolling++; else flat++;
    }
    expect(rolling).toBeGreaterThan(0); // the undulation happens
    expect(flat).toBeGreaterThan(0);    // ...and never stops a floor being flat
  });

  it('the terrain stays flat under the safe platform, so the first hop keeps its ground', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const gs = grounds(), slab = game.floor.platforms[0];
      const xs = game.floor.arrive!.map((t) => t.x);
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += TILE) {
        const top = topAt(gs, x);
        if (!top || top.slope || top.y !== slab.y)
          bad.push(`floor ${n}: the ground under the safe platform at ${x}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every ground slope keeps flat ground on either side, at the surface it meets', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const gs = grounds();
      const slopes = gs.filter((p) => p.slope).sort((a, b) => a.x - b.x);
      const onSlope = new Set(slopes.map((p) => p.x));
      for (const t of slopes) {
        // only the ends of a slope run meet flat ground; the inner tiles border
        // other slope tiles
        for (const [edge, nbX] of [[t.x, t.x - TILE], [t.x + TILE, t.x + TILE]] as const) {
          if (onSlope.has(nbX)) continue;
          const nb = topAt(gs, nbX);
          if (!nb || nb.slope || nb.y !== surfaceYAt(t, edge)) bad.push(`floor ${n}: slope at ${t.x}, ${edge < t.x ? 'left' : 'right'} end`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the way down stands on ground flat across its whole footprint', () => {
    const bad: string[] = [];
    let onGround = 0;
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const gs = grounds();
      const back = game.floor.portals.find((q) => q.down)!;
      if (back.y === game.floor.arrive![0].y) continue; // it stands on the safe platform
      onGround++;
      for (const dx of [-TILE, 0, TILE]) {
        const top = topAt(gs, back.x + dx);
        if (!top || top.slope || top.y !== back.y)
          bad.push(`floor ${n}: the way down at ${back.x} stands on nothing flat`);
      }
    }
    if (!onGround) bad.push('no floor\'s way down stands on the ground');
    expect(bad).toEqual([]);
  });

  it('the ground\'s enemies only stand on flat ground with flat neighbours', () => {
    const bad: string[] = [];
    for (const n of pathFloors) {
      gotoPlace(climb(n));
      const gs = grounds();
      const zone = game.floor.spawns.find((s) => s.block === undefined)!;
      if (!zone.spots!.length) { bad.push(`floor ${n}: the ground has no spots`); continue; }
      for (const spot of zone.spots!) {
        const top = topAt(gs, spot.x);
        const l = topAt(gs, spot.x - TILE), r = topAt(gs, spot.x + TILE);
        const flat = (p: Platform | null): boolean => !!p && !p.slope && p.y === top?.y;
        if (!top || top.slope || spot.y !== top.y || !flat(l) || !flat(r)) bad.push(`floor ${n}: spot at ${spot.x}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

// The world graph's related-area utility (see relatedAreas in world.ts).
describe('related areas', () => {
  it("a floor's related areas are its map neighbours, never itself", () => {
    const rel = relatedAreas({ path: 'woods', floor: 1 });
    // the areas on the other side of Saltwick Port and of Reedmouth Village
    expect(rel).toContain('Sunlit Shore');
    expect(rel).toContain('Sunny Meadows');
    expect(rel).toContain('Echoing Caves');
    expect(rel).not.toContain('Whispering Woods');
  });

  it("a town's related areas are the areas its ways lead to", () => {
    // Driftwood's only way is the Shore; its neighbour across Saltwick is the Woods
    expect(relatedAreas({ town: 'driftwood' })).toEqual(['Whispering Woods']);
  });

  it('every area has a map neighbour', () => {
    for (const p of PATHS)
      expect(relatedAreas({ path: p.id, floor: 1 }).length, p.name).toBeGreaterThan(0);
  });
});
