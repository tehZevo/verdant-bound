import { afterEach, describe, expect, it, vi } from 'vitest';
import { climb, dummy, ground, launched, learn, linksOpen, release, SNAIL, step, stockFervor, tap } from './helpers';
import { P, SKILLS, WORLD } from '../src/config';
import { setKey } from '../src/input';
import { linkable, linkHeld } from '../src/links';
import type { Mob, SkillKey } from '../src/types';
import { atkSpeed, cdSlot, delayTime, tossTime, useTime } from '../src/castrules';
import { activeSkill, recalcStats, skillStats, shotCount } from '../src/progress';
import { cast } from '../src/skills';
import { game, gotoPlace, player, spawnMob } from '../src/state';
import { surfaceYAt } from '../src/surface';
import { applyStatus, hasStatus } from '../src/status';
import { appliedDamage } from '../src/combat';
import { echoPose, castSince } from '../src/drawentities';
import { localPose } from '../src/net';
import { archerFrameIndex, pairFold } from '../src/archer';
import { BAKED_FX } from '../src/baked';
import { windArrows } from '../src/windarrows';
import { LAYER_W } from '../src/layered';

// The kit: the four keys' skills, their upgrades, and how they chain.

describe('Double Shot (Z)', () => {
  it('draws the bow, then hits every enemy in range twice', () => {
    learn(SNAIL.lvl); // at the snails' level, so none of your arrows miss
    const far = dummy(190), near = dummy(130), mid = dummy(160);
    game.dmgNums.length = 0;
    tap('z');
    expect(near.hp).toBe(1e6); // nothing lands during the draw
    expect(mid.hp).toBe(1e6);

    step(Math.ceil((P.Z_WINDUP + 0.2) / P.STEP) + 4); // the draw, the flight, and the second hit's beat
    // one arrow per target, each carrying its own two arrows and their numbers
    const hit = [near, mid, far].filter((m) => m.hp < 1e6).length;
    expect(hit).toBe(3);
    expect(game.dmgNums.length).toBe(skillStats('double-shot').hits * hit);
    expect(1e6 - near.hp).toBeGreaterThan(0);
    expect(1e6 - mid.hp).toBeGreaterThan(0);
    expect(far.hp).toBeLessThan(1e6);
    expect(player.castTotal).toBeCloseTo(useTime('double-shot'), 9); // the animation lasts its use time
  });

  it('the arrow flies to its target, so the hit lands when the bolt arrives', () => {
    learn(1);
    const m = dummy(160);
    game.shots.length = 0;
    game.dmgNums.length = 0;
    tap('z');
    step(Math.ceil(P.Z_WINDUP / P.STEP)); // the release frame
    expect(game.shots.length).toBe(1); // one arrow for the one target
    expect(m.hp).toBe(1e6); // ...in the air, so nothing has landed yet
    step(Math.ceil(0.1 / P.STEP)); // the bolt covers the 52px to the snail
    expect(game.shots.length).toBe(0);
    expect(m.hp).toBeLessThan(1e6);
  });

  it('flies as heavy bolts, and Quick Shot as a single arrow', () => {
    const firstShot = (): string | undefined => {
      dummy(160);
      game.shots.length = 0;
      tap('z');
      step(Math.ceil(P.Z_WINDUP / P.STEP)); // the release frame
      return game.shots[0]?.sprite;
    };
    learn(1);
    expect(firstShot()).toBe('strike');
    learn(1);
    player.ranks['double-shot'] = false;
    expect(firstShot()).toBe('arrow');
  });

  it('pays the 1.3x burn bonus against a burning enemy, like Bolt Flurry (#1446)', () => {
    learn(SNAIL.lvl);
    /** Step until no cast, queued press or arrow is still in flight. */
    const settle = (): void => {
      for (let i = 0; i < 240
        && (player.casting.useT > 0 || player.casting.recoverT > 0 || player.casting.queued || game.shots.length > 0); i++) step(1);
    };
    // the cast's damage with every roll fixed, burning or not (the burn's own
    // ticks stay out: it expires before the last beat and never reaches one)
    const castDamage = (burn: boolean): number => {
      settle(); // the previous cast is fully done: nothing of it leaks into this one
      const m = dummy(160);
      if (burn) applyStatus(m, 'burn', { dur: 0.9 });
      vi.spyOn(Math, 'random').mockReturnValue(0.2); // lands and does not crit
      tap('z');
      step(Math.ceil((P.Z_WINDUP + 0.2) / P.STEP) + 4); // the draw and the flight
      vi.restoreAllMocks();
      const dealt = 1e6 - m.hp;
      settle(); // the cast's recovery ends inside this test, not the next one's
      return dealt;
    };
    const plain = castDamage(false);
    const bonus = castDamage(true);
    expect(plain).toBeGreaterThan(0);
    expect(bonus / plain).toBeCloseTo(1.3, 1);
  });

  it('looses its 2 strikes one after another, not side by side', () => {
    learn(1);
    dummy(160);
    game.shots.length = 0;
    tap('z');
    step(Math.ceil(P.Z_WINDUP / P.STEP)); // the release frame
    expect(game.shots.length).toBe(1); // only the first strike so far
    const bolts = new Set(game.shots);
    for (let i = 0; i < Math.ceil(0.5 / P.STEP); i++) {
      step(1);
      for (const shot of game.shots) bolts.add(shot);
    }
    expect(bolts.size).toBe(2);
  });

  it('the base shot costs no MP and its upgrade costs 5', () => {
    expect(SKILLS['quick-shot'].mp).toBe(0);
    expect(SKILLS['double-shot'].mp).toBe(5);
  });

  it('still fires its volley at nothing', () => {
    learn(1);
    game.fx.length = 0;
    game.shots.length = 0;
    tap('z');
    step(Math.ceil(P.Z_WINDUP / P.STEP)); // the release
    // a whiff is a single arrow flying out across the range, not a volley
    expect(game.shots.length).toBe(1);
    expect(game.shots[0].t).toBeGreaterThan(0); // and it has the range to fly
    expect(game.fx.some((f) => f.type === 'shotLaunch')).toBe(true);
  });

  it('a whiff flies only as far as the shot can hit', () => {
    learn(1);
    game.shots.length = 0;
    tap('z');
    step(Math.ceil(P.Z_WINDUP / P.STEP)); // the release
    const arrow = game.shots[0];
    const end = arrow.x + arrow.vx * arrow.t;
    expect(end - player.x).toBeCloseTo(P.SHOT_REACH, 0);
  });
});

describe('cast timing', () => {
  it('recovery only starts counting down once the use animation ends', () => {
    learn(20, 'double-shot');
    dummy(150);
    cast('double-shot');
    const use = useTime('double-shot'), delay = delayTime('double-shot');
    expect(player.casting.useT).toBeCloseTo(use, 9);
    expect(player.casting.recoverT).toBeCloseTo(delay, 9);

    step(Math.floor((use - 0.1) / P.STEP)); // most of the use time
    expect(player.casting.useT).toBeGreaterThan(0);
    expect(player.casting.recoverT).toBeCloseTo(delay, 9);

    step(Math.ceil((use + delay) / P.STEP));
    expect(player.casting.useT).toBeLessThanOrEqual(0);
    expect(player.casting.recoverT).toBeLessThanOrEqual(0);
  });

  it('the Q rush ends in its own recovery, which outlasts the slide', () => {
    learn(20, 'rush-toss');
    dummy(150);
    const recovery = delayTime('rush-toss');
    expect(recovery).toBeLessThanOrEqual(0.6 + 1e-9);
    cast('rush-toss');
    expect(player.casting.recoverT).toBe(recovery);
    expect(player.casting.useT).toBeGreaterThan(0);
  });

  it('Electric Blitz carries the same recovery, and Haste makes it 20% shorter', () => {
    learn(20, 'electric-blitz');
    expect(delayTime('electric-blitz')).toBe(delayTime('rush-toss'));
    player.ranks['haste'] = true;
    expect(delayTime('electric-blitz')).toBeCloseTo(0.5 / 1.2, 6);
  });
});

describe('Rush Toss (Q)', () => {
  it('slides forward pushing enemies along, hits each once, and strikes once nothing chains off it', () => {
    learn(1, 'rush-toss');
    const m = dummy(130);
    const x0 = player.x;
    tap('q');
    const scooped = m.hp < 1e6;
    let launchedDuringSlide = false, pushed = false, hits = 0, hp = m.hp, mobX = m.x;
    const midSlide = Math.round(useTime('rush-toss') / P.STEP) - 1; // every frame of the slide but its last, where the strike lands
    for (let i = 0; i < midSlide && player.rush.t > 0; i++) {
      step(1);
      if (m.hp < hp) { hits++; hp = m.hp; }
      if (m.airTime > 0 && player.rush.t > 0) launchedDuringSlide = true;
      if (m.x > mobX + 1) pushed = true;
      mobX = m.x;
    }
    expect(player.x - x0).toBeGreaterThan(30);
    expect(pushed).toBe(true);
    expect(m.x).toBeGreaterThan(130);
    expect(launchedDuringSlide).toBe(false);
    expect(scooped).toBe(true);
    expect(hits).toBe(0); // the scoop hit it once, as it was picked up

    linksOpen();
    step(1);
    expect(m.hp).toBeLessThan(1e6);
    expect(m.airTime).toBeGreaterThan(0);
  });

  it('covers its full distance even while pushing an enemy', () => {
    learn(1, 'rush-toss');
    dummy(player.x + 20);
    const x0 = player.x;
    tap('q');
    step(3); // mid-slide, pushing the enemy
    expect(player.rush.t).toBeGreaterThan(0);

    step(20);
    expect(player.rush.t).toBe(0);
    expect(player.x - x0).toBeGreaterThanOrEqual(P.RUSH_DIST - 4);
  });

  it('stops at the edge of a platform instead of sliding off', () => {
    learn(1, 'rush-toss');
    const g = ground(), width = g.w;
    g.w = 140;
    player.x = 120;
    tap('q');
    step(14);
    const x = player.x, onGround = player.onGround;
    g.w = width;
    expect(onGround).toBe(true);
    expect(x).toBeLessThanOrEqual(140);
  });

  it('scoops up an enemy just behind you', () => {
    learn(1, 'rush-toss');
    const behind = dummy(95);
    player.x = 100;
    tap('q');
    step(14);
    expect(behind.hp).toBeLessThan(1e6);
    expect(behind.x).toBeGreaterThan(100);
  });

  it('a carried enemy is always left standing on its own platform', () => {
    let runs = 0;
    const bad: string[] = [];
    for (let k = 0; k < 4; k++) {
      for (const face of [1, -1] as const) {
        release();
        gotoPlace(climb(2));
        const m = game.mobs.filter((x) => !x.fly && !x.training)[k];
        if (!m) continue;
        player.invuln = 1e9;
        player.mp = 999;
        player.ranks['rush-toss'] = true;
        player.cd['rush-toss'] = 0;
        player.casting.useT = 0;
        // stand just beside the enemy, facing it
        player.x = m.x - face * 14;
        player.y = m.y + m.h - player.h;
        player.vy = 0;
        player.face = face;
        player.onGround = true;
        player.climb = null;
        step(1);
        if (!player.onGround) continue;

        runs++;
        tap('q');
        step(60);
        if (!game.mobs.includes(m)) continue; // killed
        const home = game.floor.platforms.filter((p) => !p.inner && p.block === m.spawn?.block && m.x >= p.x && m.x < p.x + p.w);
        const standing = home.some((p) => Math.abs(surfaceYAt(p, m.x) - (m.y + m.h)) < 3);
        if (!standing) bad.push(`enemy ${k}, facing ${face}`);
      }
    }
    expect(runs).toBeGreaterThan(2);
    expect(bad).toEqual([]);
  });

  it('an enemy the slide would kill rides along alive, then dies when the carry ends', () => {
    learn(20, 'rush-toss');
    const m = dummy(player.x + 24);
    m.hp = 1;
    const x0 = m.x;
    tap('q');
    let framesCarriedAlive = 0;
    for (let i = 0; i < 40 && (player.rush.t > 0 || i < 2); i++) {
      step(1);
      if (game.mobs.includes(m) && player.rush.carry.some((c) => c.m === m)) framesCarriedAlive++;
    }
    const moved = m.x - x0;
    step(30);
    expect(framesCarriedAlive).toBeGreaterThan(2);
    expect(moved).toBeGreaterThan(10);
    expect(game.mobs).not.toContain(m);
  });

  it(`an enemy you carry can't hurt you, even held right against you`, () => {
    learn(20, 'rush-toss');
    spawnMob({ x: player.x + 24, y: ground().y, types: [SNAIL.name] } as never, SNAIL);
    const m = game.mobs[game.mobs.length - 1];
    m.hp = m.hpMax = 1e9;
    setKey('rush-toss', true); // hold Q: keep carrying it
    step(1);                   // the rush lifts it, and its bite lands
    const hp = player.hp;      // from here on, it's carried and harmless
    let framesCarried = 0;
    const slideFrames = Math.round(useTime('rush-toss') / P.STEP);
    for (let i = 0; i < slideFrames; i++) { // the length of the carry
      m.atkCd = 0; // always ready to bite,
      player.invuln = 0; // and you're never between hits
      step(1);
      if (player.rush.carry.some((c) => c.m === m)) framesCarried++;
    }
    expect(framesCarried).toBeGreaterThan(slideFrames / 2);
    expect(player.hp).toBe(hp);
  });

  it('an enemy a little behind you is pulled round to ride in front', () => {
    learn(20, 'rush-toss');
    player.face = 1;
    const m = dummy(player.x - 32); // a gap behind your back, not touching
    tap('q');
    step(3);
    expect(player.rush.carry.some((c) => c.m === m)).toBe(true);
    expect(m.x).toBeGreaterThan(player.x);
  });

  it('stops at the map edge instead of pushing into it', () => {
    learn(20, 'rush-toss');
    player.x = WORLD.w - 30;
    dummy(WORLD.w - 14);
    tap('q');
    step(Math.ceil(useTime('rush-toss') / P.STEP));
    expect(player.vx).toBe(0);
  });
});

describe('Electric Blitz (the Q upgrade)', () => {
  const SLIDE_FRAMES = 22; // the whole slide, from the cast to the strike at its end

  it('replaces Rush Toss on Q and starts with two charges', () => {
    learn(20, 'electric-blitz');
    expect(activeSkill('rush-toss').id).toBe('electric-blitz');
    expect(player.blitz.charges).toBe(P.BLITZ_MAX);
    expect(P.BLITZ_MAX).toBe(2);
    expect(P.BLITZ_CHARGE_T).toBe(4);
  });

  it('spends a charge per use, and does nothing with none left', () => {
    learn(20, 'electric-blitz');
    const m = dummy(140);
    tap('q');
    step(SLIDE_FRAMES);
    expect(player.blitz.charges).toBe(1);
    expect(m.hp).toBeLessThan(1e6);

    step(10);
    tap('q');
    step(SLIDE_FRAMES);
    expect(player.blitz.charges).toBe(0);

    tap('q');
    step(1);
    expect(player.rush.t).toBe(0);
    expect(player.readyT['rush-toss']).toBe(0); // no ready flash: nothing came off cooldown
  });

  it('stands still while the bolt builds, then is fired the blitz\'s distance along it', () => {
    learn(20, 'electric-blitz');
    const x0 = player.x;
    tap('q');
    step(Math.floor(P.BLITZ_BUILD * 30) - 2); // still building
    expect(player.x).toBe(x0);
    expect(player.rush.t).toBe(0);
    step(SLIDE_FRAMES);
    expect(player.x - x0).toBeGreaterThanOrEqual(P.BLITZ_DIST - 4);
  });

  it('the bolt builds for 0.1s before she is launched (#1553)', () => {
    expect(P.BLITZ_BUILD).toBe(0.1);
  });

  it('goes the way you faced when you pressed Q, not the way you hold during the build', () => {
    learn(20, 'electric-blitz');
    player.x = 300; // room to run left (the arena starts at 100, and the blitz is 128px)
    player.face = -1;
    const x0 = player.x;
    tap('q');
    setKey('right', true);
    step(Math.floor(P.BLITZ_BUILD * 30) - 2); // still building, and locked facing left
    expect(player.face).toBe(-1);
    expect(player.rush.t).toBe(0);
    setKey('right', false); // let go, so the walk that follows isn't measured too
    step(SLIDE_FRAMES);
    expect(x0 - player.x).toBeGreaterThanOrEqual(P.BLITZ_DIST - 4);
  });

  it('recharges one charge every 4 seconds, flashing the icon', () => {
    learn(20, 'electric-blitz');
    player.blitz.charges = 0;
    player.blitz.t = 0;
    for (let i = 0; i < P.BLITZ_CHARGE_T * 30 + 2 && player.blitz.charges === 0; i++) step(1);
    expect(player.blitz.charges).toBe(1);
    expect(player.readyT['rush-toss']).toBeGreaterThan(0);
  });

  it('a linked skill fills the recharging charge at once', () => {
    learn(20, 'electric-blitz', 'rising-arrows');
    player.blitz.charges = 1;
    player.blitz.t = 3;
    player.linkFrom = 'rush-toss';
    player.casting.useT = 0;
    cast('rising-arrows');
    expect(player.blitz.t).toBe(4);
  });

  it('strikes the enemy it carries', () => {
    learn(20, 'electric-blitz');
    const m = dummy(140);
    tap('q');
    step(24); // the slide ends and both strikes land
    expect(m.hp).toBeLessThan(1e6);
  });

  it('keeps the carried enemy in front of you at the map edge', () => {
    learn(20, 'electric-blitz');
    player.x = WORLD.w - 30;
    const m = dummy(WORLD.w - 14);
    tap('q');
    step(Math.ceil(useTime('electric-blitz') / P.STEP));
    expect(m.x).toBeGreaterThan(player.x);
  });

  it('climbs a 2:1 ramp instead of stopping at its foot', () => {
    learn(60, 'electric-blitz');
    gotoPlace(climb(2));
    game.mobs = [];
    game.floor.spawns = [];
    // a ramp's low end, with a flat tile of the same block at its foot
    const tiles = game.floor.platforms;
    const footOf = (r: typeof tiles[number]): typeof tiles[number] | undefined => tiles.find((q) =>
      !q.slope && !q.inner && q.block === r.block
      && (r.dir === 1 ? q.x + q.w === r.x : q.x === r.x + r.w)
      && Math.abs(surfaceYAt(q, q.x + q.w / 2) - surfaceYAt(r, r.dir === 1 ? r.x : r.x + r.w)) < 1);
    const ramp = tiles.find((p) => p.slope && (p.run ?? 2) === 2 && p.part === 0 && footOf(p))!;
    const foot = footOf(ramp)!;
    const dir = ramp.dir!;
    // stand on the flat foot, just short of the ramp, facing up it
    player.x = dir === 1 ? ramp.x - 6 : ramp.x + ramp.w + 6;
    player.y = surfaceYAt(foot, player.x) - player.h;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.face = dir;
    step(2);
    const feet = player.y + player.h;
    tap('q');
    step(Math.ceil(useTime('electric-blitz') / P.STEP));
    expect(feet - (player.y + player.h)).toBeGreaterThan(8);
  });
});

describe('Bolt Flurry (the Z upgrade)', () => {
  /** Every damage number shown over the next second. */
  function numbersOverASecond(): Set<{ x: number }> {
    const seen = new Set<{ x: number }>();
    for (let i = 0; i < 60; i++) {
      step(1);
      for (const d of game.dmgNums) seen.add(d);
    }
    return seen;
  }

  it('fires a burst at the enemy ahead', () => {
    learn(30, 'bolt-flurry');
    const m = dummy(140);
    tap('z');
    step(10);
    expect(m.hp).toBeLessThan(1e6);
    expect(player.face).toBe(1);
  });

  it('lands its 4 hits on every target, not split between them', () => {
    learn(70, 'bolt-flurry');
    const a = dummy(150), b = dummy(170);
    game.dmgNums.length = 0;
    tap('z');
    const seen = [...numbersOverASecond()];
    // numbers fan out sideways, so count each by the enemy it's nearest
    const nearA = seen.filter((d) => Math.abs(d.x - a.x) < Math.abs(d.x - b.x)).length;
    expect(nearA).toBe(4);
    expect(seen.length - nearA).toBe(4);
  });

  it('looses 4 separate bolts one after another, Twin Echoes or not', () => {
    learn(70, 'bolt-flurry', 'twin-echoes');
    dummy(200); // far enough to watch each bolt fly (they start clear of her body, #1309)
    game.shots.length = 0;
    tap('z');
    step(1);
    expect(game.shots.length).toBe(1); // only the first strike so far
    const bolts = new Set(game.shots);
    for (let i = 0; i < Math.ceil(0.5 / P.STEP); i++) {
      step(1);
      for (const shot of game.shots) bolts.add(shot);
    }
    expect(bolts.size).toBe(4);
  });

  it('a bolt\'s trail starts at her front edge, not from behind her body (#1309)', () => {
    learn(70, 'bolt-flurry');
    dummy(200);
    game.shots.length = 0;
    tap('z');
    step(1);
    const [bolt] = game.shots;
    const tail = bolt.x - BAKED_FX.stunBolt.x; // she faces right; the trail runs back from the tip
    expect(tail).toBeGreaterThanOrEqual(player.x + LAYER_W / 2);
  });

  it('the cast carries the flurry name, drawn as the shoot pose (#1379)', () => {
    learn(70, 'bolt-flurry');
    dummy(150);
    tap('z');
    step(1);
    expect(player.cast).toBe('flurry');
    expect(localPose()).toBe('shoot');
  });

  it('the one-two restarts on the third strike: it plays once per pair (#1379)', () => {
    learn(70, 'bolt-flurry');
    dummy(150);
    setKey('z', true); // the cast starts on this tick: sample it from its first
    step(1);
    setKey('z', false);
    const frames: number[] = [archerFrameIndex('shoot', 4, 0, castSince())];
    for (let i = 0; i < Math.ceil(0.5 / P.STEP); i++) {
      step(1);
      if (player.cast === 'flurry') frames.push(archerFrameIndex('shoot', 4, 0, castSince()));
    }
    expect(frames[0]).toBe(0); // the first one-two starts raised
    const restart = frames.indexOf(0, 1);
    expect(restart).toBeGreaterThan(0); // the third strike starts it over...
    expect(frames.slice(1, restart).some((f) => f > 0)).toBe(true); // ...after the first played out
    expect(Math.max(...frames.slice(restart))).toBeGreaterThanOrEqual(2); // ...and the second plays too
  });

  it('the fold compresses each pair window into the full one-two (#1379)', () => {
    const pair = 0.25;
    const frames: number[] = [];
    for (let i = 0; i < 16; i++) {
      frames.push(archerFrameIndex('shoot', 4, 0, pairFold((i * pair) / 16, pair)));
    }
    expect(frames[0]).toBe(0);
    expect([...new Set(frames)].sort()).toEqual([0, 1, 2, 3]); // the whole cycle per pair
    for (let i = 1; i < frames.length; i++) {
      expect(frames[i]).toBeGreaterThanOrEqual(frames[i - 1]); // raise, fire, lower: no jitter
    }
    expect(pairFold(pair, pair)).toBe(0); // the third strike restarts it
    expect(pairFold(2 * pair + 0.1, pair)).toBe(2 * pair + 0.1); // past the volley: held to the end
  });
});

describe('Rising Arrows and Skyward Assault (W)', () => {
  it('volleys the enemy Rush Toss launched, mid-air', () => {
    const m = launched(12, 'rising-arrows');
    step(6);
    expect(m.airTime).toBeGreaterThan(0); // still airborne from the toss
    const hp = m.hp;
    tap('w');
    step(20);
    expect(m.hp).toBeLessThan(hp);
  });

  it('draws its volley with the shot aimed up at the sky (#1299)', () => {
    launched(12, 'rising-arrows');
    step(6);
    tap('w');
    step(1);
    expect(localPose()).toBe('shootUp');
  });

  it('a plain shot after it is aimed level again (#1299)', () => {
    launched(12, 'rising-arrows');
    step(6);
    tap('w');
    step(60);
    tap('z');
    step(1);
    expect(localPose()).toBe('shoot');
  });

  it('only volleys airborne enemies, so one back on the ground is left alone', () => {
    const m = launched(12, 'rising-arrows');
    step(30); // the tossed enemy comes down
    expect(m.airTime).toBe(0);
    const hp = m.hp;
    tap('w');
    step(20);
    expect(m.hp).toBe(hp);
  });

  it('reaches about 8 tiles up, no further', () => {
    const m = launched(12, 'rising-arrows');
    step(6);
    // at the top of the launch arc the enemy's feet sit ~130px above the
    // ground; a mob lifted past that band is out of the volley
    m.y = ground().y - m.h - 150;
    const hp = m.hp;
    tap('w');
    step(20);
    expect(m.hp).toBe(hp);
  });

  it('only works right after a Rush Toss, once per toss', () => {
    learn(12, 'rising-arrows');
    const m = dummy(125);
    const mp = player.mp;
    tap('w');
    expect(player.mp).toBe(mp); // nothing without a Rush Toss
    expect(m.hp).toBe(1e6);

    tap('q');
    linksOpen();
    step(12);
    const hp = m.hp;
    tap('w');
    step(20);
    expect(m.hp).toBeLessThan(hp);

    step(15);
    player.cd['rising-arrows'] = 0;
    const hpAfter = m.hp;
    tap('w');
    step(20);
    expect(m.hp).toBe(hpAfter); // not again until the next Rush Toss
  });

  describe('Quick Toss (#1625): a ground W with no rush throws its own toss', () => {
    it('launches the enemy ahead', () => {
      learn(30, 'rush-toss', 'rising-arrows', 'quick-toss');
      const m = dummy(125);
      tap('w');
      expect(m.airTime).toBeGreaterThan(0);
    });

    it('fires Rising Arrows', () => {
      learn(30, 'rush-toss', 'rising-arrows', 'quick-toss');
      dummy(125);
      tap('w');
      expect(player.casting.key).toBe('rising-arrows');
    });

    it('volleys the enemy it tossed', () => {
      learn(30, 'rush-toss', 'rising-arrows', 'quick-toss');
      const m = dummy(125);
      const tossAtMost = appliedDamage(1); // the toss alone: one hit at 100%, before the 0.7-1 roll
      tap('w');
      expect(1e6 - m.hp).toBeGreaterThan(tossAtMost);
    });

    it('fires Skyward Assault too, once it replaces Rising Arrows', () => {
      learn(30, 'rush-toss', 'rising-arrows', 'skyward-assault', 'quick-toss');
      dummy(125);
      tap('w');
      expect(player.casting.key).toBe('skyward-assault');
    });

    it('does nothing in the air: W there is still Cyclone Sweep', () => {
      learn(30, 'rush-toss', 'rising-arrows', 'quick-toss');
      const m = dummy(125);
      tap('c');
      step(8);
      tap('w');
      expect(m.airTime).toBe(0);
    });

    it('needs Rush Toss to learn', () => {
      expect(SKILLS['quick-toss'].requires).toBe('rush-toss');
    });

    it('is a 3rd job skill', () => {
      expect(SKILLS['quick-toss'].job).toBe(3);
    });
  });

  it('carries no cooldown: the next Rush Toss can fire the Volley again at once', () => {
    launched(20, 'skyward-assault');
    tap('w');
    expect(player.cast).toBe('barrage');
    expect(player.cd['rising-arrows']).toBe(0);

    while (!player.onGround) step(1); // back on the ground, so Q is Rush Toss again
    step(60); // Rush Toss's 3s cooldown runs out
    tap('q');
    linksOpen();
    tap('w');
    expect(player.cast).toBe('barrage');
    expect(player.cd['rising-arrows']).toBe(0);
  });

  it('upgraded, slashes up as she leaps, bangs on enemies in the air, then slashes back down', () => {
    launched(20, 'skyward-assault');
    step(4); // up the launch arc, where the Assault catches it
    game.fx = [];

    tap('w');
    const order: string[] = []; // each effect type, in the order it first appears
    let bangs = 0;
    for (let i = 0; i < 46; i++) {
      const bangsBefore = game.fx.filter((f) => f.type === 'assaultStrike').length;
      if (i > 0) step();
      for (const f of game.fx) if (!order.includes(f.type)) order.push(f.type);
      bangs += Math.max(0, game.fx.filter((f) => f.type === 'assaultStrike').length - bangsBefore);
    }

    expect(order).toContain('assaultRise');
    expect(bangs).toBeGreaterThanOrEqual(2);
    expect(order.indexOf('assaultDrop')).toBeGreaterThan(order.indexOf('assaultStrike'));
    expect(order).not.toContain('assaultBang'); // enemies get the smaller strike, not the full bang
  });

  it('bangs full size in the air ahead when a strike finds nobody', () => {
    learn(20, 'skyward-assault');
    tap('q'); // no enemy anywhere this time
    step(12);
    game.fx = [];

    tap('w');
    const seen = new Set<string>();
    for (let i = 0; i < 46; i++) { step(); for (const f of game.fx) seen.add(f.type); }

    expect(seen.has('assaultBang')).toBe(true);
    expect(seen.has('assaultStrike')).toBe(false);
  });

  it('warps straight up a fixed height, hits, hovers its use time, then lands', () => {
    const m = launched(20, 'skyward-assault');
    const x = player.x, y = player.y, hp = m.hp;

    tap('w');
    expect(player.x).toBe(x);
    expect(y - player.y).toBeCloseTo(P.BARRAGE_UP, 0);

    let hoverFrames = 0;
    for (let i = 0; i < 45; i++) {
      const before = player.y;
      step();
      if (player.y === before && !player.onGround) hoverFrames++;
    }
    expect(hoverFrames).toBeGreaterThanOrEqual(16);
    expect(hoverFrames).toBeLessThanOrEqual(20);
    expect(player.onGround).toBe(true);
    expect(m.hp).toBeLessThan(hp);
  });

  it('after the Assault, links read off the Assault, so a second one waits for a fresh Rush Toss', () => {
    launched(20, 'skyward-assault');
    expect(linkable('skyward-assault')).toBe(true);

    tap('w');
    expect(player.cast).toBe('barrage');
    expect(player.hang.t).toBeGreaterThan(0);
    expect(player.linkFrom).toBe('skyward-assault');
    expect(linkable('skyward-assault')).toBe(false);

    player.hang.t = 0; player.cast = null; player.castT = 0; player.casting.useT = 0;
    tap('w');
    expect(player.cast).not.toBe('barrage');
  });

  it('Z during a Rush Toss casts Double Shot instead', () => {
    const m = launched(12, 'rising-arrows');
    step(30); // let the tossed enemy land: the box is a short band around her
    const hp = m.hp;
    tap('z');
    step(15);
    expect(m.hp).toBeLessThan(hp);
    expect(player.linkFrom).toBe('double-shot');
  });
});

describe('Cyclone Sweep (W in the air)', () => {
  it('hits the enemies around you without launching them', () => {
    learn(20, 'cyclone-sweep');
    const m = dummy(140);
    tap('c');
    step(8);
    const hp = m.hp;
    tap('w');
    step(4);
    expect(m.hp).toBeLessThan(hp);
    expect(m.airTime).toBe(0);
  });

  it('holds its spot, dropping the momentum from a run or jump', () => {
    learn(30, 'cyclone-sweep');
    tap('c');
    step(6);
    player.vx = 180;
    player.vy = -60;
    tap('w');
    expect(player.vx).toBe(0);
    expect(player.vy).toBeGreaterThan(-60); // gravity picks back up next frame
    const x = player.x;
    step(6);
    expect(Math.abs(player.x - x)).toBeLessThan(1);
  });
});

describe('Talon Dive (Q in the air)', () => {
/** In the air, 30px above the ground, ready to dive at the dummy ahead. */
function airborne(at = 160): Mob {
  learn(20, 'talon-dive');
  const m = dummy(at);
  player.y -= 30;
  player.onGround = false;
  player.vy = 0;
  return m;
}

  /** A dummy hanging in the air just ahead of you, the way a launch leaves it. */
  function hangingDummy(): ReturnType<typeof dummy> {
    const m = dummy(player.x + 30);
    m.y -= 50;
    m.airTime = Infinity;
    player.y -= 50;
    player.onGround = false;
    player.vy = 0;
    return m;
  }

  it('plunges you down and forward, then lands and rolls into the ground rush', () => {
    learn(20, 'talon-dive');
    tap('c'); // jump
    step(6);
    const y = player.y;
    tap('q');
    step(5); // past the windup
    expect(player.y).toBeGreaterThan(y + 4);
    expect(player.vx).not.toBe(0);

    step(24);
    expect(player.onGround).toBe(true);
    expect(player.diving).toBeFalsy();
  });

  it('the landing roll keeps its full glide, and the toss lands when it ends', () => {
    learn(20, 'talon-dive');
    const m = dummy(160);
    tap('c'); // jump
    step(6);
    tap('q');
    let landed = false;
    for (let i = 0; i < 60 && !landed; i++) { step(1); landed = player.onGround && !player.diving; }
    expect(landed).toBe(true);
    // The roll glides the dive's use time instead of the cast's leftovers;
    // one step has ticked it by now, and the cast was stretched to cover the
    // roll plus its toss.
    expect(player.rush.t).toBeCloseTo(useTime('talon-dive') - P.STEP, 6);
    expect(player.casting.useT).toBeGreaterThanOrEqual(tossTime());
    // The roll glides to its end, and the strike lands on that frame — no
    // earlier (the rake's beats land mid-roll, while rush.t is still ahead).
    let struck = false;
    for (let i = 0; i < 30 && !struck; i++) {
      const hp = m.hp;
      step(1);
      struck = player.rush.t <= 0 && m.hp < hp;
    }
    expect(struck).toBe(true);
  });

  it('the landing roll keeps the way it dived, even with a follow-up held the other way', () => {
    learn(20, 'talon-dive');
    dummy(160);
    tap('c'); // jump
    step(6);
    tap('q'); // dive right
    step(3); // past the windup, mid-plunge
    setKey('left', true); // hold the opposite way
    tap('z'); // a shot chained off the dive
    let landed = false;
    for (let i = 0; i < 30 && !landed; i++) { step(1); landed = player.onGround && !player.diving; }
    expect(landed).toBe(true);
    const x = player.x;
    step(3);
    expect(player.x).toBeGreaterThan(x); // the landing roll still rolls the way it dived
    release();
  });

  it('the plunge keeps the way the dive was aimed, even with a follow-up held the other way through the coil', () => {
    learn(20, 'talon-dive');
    dummy(160);
    tap('c'); // jump
    step(6);
    tap('q'); // dive right
    setKey('left', true); // hold the opposite way while she coils
    tap('z'); // a shot buffered during the coil re-aims the facing while it waits
    let plunged = false;
    for (let i = 0; i < 10 && !plunged; i++) { step(1); if (player.diving) plunged = true; }
    expect(plunged).toBe(true);
    expect(player.vx).toBeGreaterThan(0); // the plunge leaves the way the dive was aimed
    let landed = false;
    for (let i = 0; i < 30 && !landed; i++) { step(1); landed = player.onGround && !player.diving; }
    expect(landed).toBe(true);
    const x = player.x;
    step(3);
    expect(player.x).toBeGreaterThan(x); // the landing roll keeps the way it dived
    release();
  });

  it('a ground rush chained off the landing roll is still free to turn around', () => {
    learn(20, 'talon-dive');
    dummy(160);
    tap('c'); // jump
    step(6);
    tap('q'); // dive right
    for (let i = 0; i < 30 && !(player.onGround && !player.diving); i++) step(1); // landed, rolling out
    setKey('left', true); // hold the opposite way
    tap('q'); // Rush Toss, chained off the dive
    let i = 0;
    while (player.casting.key !== 'rush-toss' && i++ < 30) step(1);
    expect(player.casting.key).toBe('rush-toss');
    expect(player.vx).toBeLessThan(0); // the chain turns around: it slides the way the stick points
    release();
  });

  it('hangs frozen through its coil, then plunges down and forward at 45 degrees', () => {
    learn(20, 'talon-dive');
    tap('c');
    step(6);
    player.vx = 180;
    player.vy = -60;
    tap('q');
    expect(player.vx).toBe(0);
    expect(player.vy).toBeGreaterThan(-60);
    expect(player.diving).toBeFalsy();
    step(2); // the 0.1s coil is the first three frames
    expect(player.diving).toBeFalsy();
    expect(player.vx).toBe(0);
    step(2);
    expect(player.diving).toBeTruthy();
    expect(player.vx).toBeGreaterThan(100);
    expect(player.vy).toBeGreaterThan(100);
  });

  it('starts the rush on the very frame it lands, and the rush strikes and opens the links', () => {
    const m = airborne();
    tap('q');
    let landedFrame = -1, rushFrame = -1;
    for (let i = 0; i < 30 && rushFrame < 0; i++) {
      step(1);
      if (landedFrame < 0 && player.onGround) landedFrame = i;
      if (player.onGround && player.rush.t > 0) rushFrame = i;
    }
    expect(landedFrame).toBeGreaterThanOrEqual(0);
    expect(rushFrame).toBe(landedFrame);

    linksOpen();
    expect(m.hp).toBeLessThan(1e6);
    expect(player.linkFrom).toBe('talon-dive');
    expect(linkable('rising-arrows')).toBe(true);
    expect(linkHeld('rising-arrows')).toBe(false);
  });

  it('from high up, runs out in the air after its distance and just drops, with no roll or strike', () => {
    const m = airborne();
    // High above the highest block, so the plunge has open air under it on any
    // floor layout (#1668 changed Beach 1's blocks): it runs out of its
    // distance in the air and just drops.
    const top = Math.min(...game.floor.platforms.filter((p) => p.block !== undefined).map((p) => p.y));
    player.y = top - player.h - 110;
    tap('q');
    let diveEndedInAir = false;
    for (let i = 0; i < 60 && !player.onGround; i++) {
      step(1);
      if (!player.diving) diveEndedInAir = true;
    }
    let rolled = false;
    for (let i = 0; i < 20; i++) {
      step(1);
      if (player.rush.t > 0) rolled = true;
    }
    expect(diveEndedInAir).toBe(true);
    expect(Math.abs(player.diveDist - P.DIVE_DIST)).toBeLessThan(24);
    expect(rolled).toBe(false);
    expect(m.hp).toBe(1e6);
    expect(m.airTime).toBeLessThanOrEqual(0);
  });

  it('brings the airborne enemy it rakes down to the floor with you', () => {
    learn(20, 'talon-dive');
    const m = hangingDummy();
    tap('q');
    for (let i = 0; i < 40 && !player.onGround; i++) step(1);
    step(1); // (not long after: the roll's toss soon launches it again)
    expect(m.y + m.h).toBe(ground().y);
  });

  it('rolls the enemy it brought down along in front of you, for the toss', () => {
    learn(20, 'talon-dive');
    const m = hangingDummy();
    tap('q');
    for (let i = 0; i < 40 && !player.onGround; i++) step(1);
    step(5);
    expect(m.x).toBeGreaterThan(player.x);
  });

  it('leaves an enemy the rake kills where it was struck', () => {
    learn(20, 'talon-dive');
    const m = hangingDummy();
    m.hp = 1;
    tap('q');
    for (let i = 0; i < 40 && !player.onGround; i++) step(1);
    expect(game.mobs).not.toContain(m);
    expect(m.y + m.h).toBeLessThan(ground().y - 30); // not dragged down to the floor
  });

  it('measures its height from the platform under you, not the ground slab', () => {
    learn(20, 'talon-dive');
    const deck = { x: player.x - 40, y: ground().y - 140, w: 80, h: 16 };
    game.floor.platforms.push(deck);
    // just off the deck's surface: airborne, but only ~6px above it
    player.y = deck.y - player.h - 6;
    player.onGround = false;
    player.vy = 0;
    tap('q');
    expect(player.cast).not.toBe('dive'); // too low over the deck to dive
    player.y = deck.y - player.h - 24; // a jump's peak above the deck
    tap('q');
    expect(player.cast).toBe('dive');
  });

  it('its follow-ups fire off the landing, and a Z pressed mid-plunge waits out the roll', () => {
    learn(20, 'talon-dive');
    dummy(150);
    tap('c');
    step(8);
    tap('q');
    expect(linkable('rising-arrows')).toBe(true);
    expect(linkHeld('rising-arrows')).toBe(true); // held until the landing

    step(4);
    tap('z');
    expect(player.casting.queued).toBe('quick-shot');
    let rolled = false, firedWhileRolling = false;
    for (let i = 0; i < 40 && player.casting.queued; i++) {
      step(1);
      if (player.onGround && player.rush.t > 0) rolled = true;
      if (player.cast === 'shoot' && player.rush.t > 0) firedWhileRolling = true;
    }
    expect(rolled).toBe(true);
    expect(firedWhileRolling).toBe(false);
    expect(player.cast).toBe('shoot');
  });
});

describe('Crystal Tide (E) and Ember Rain (E in the air)', () => {
  it('strikes the enemies in front as its wave reaches them', () => {
    learn(10, 'crystal-tide');
    const ahead = dummy(140), behind = dummy(60);
    tap('e');
    expect(ahead.hp).toBe(1e6); // the wave hasn't reached it yet

    step(Math.ceil(0.3 / P.STEP));
    expect(ahead.hp).toBeLessThan(1e6);
    expect(behind.hp).toBe(1e6);
    expect(player.cd['crystal-tide']).toBeGreaterThan(4); // a long cooldown
  });

  it('keeps you on the ground and stops your run', () => {
    learn(20, 'crystal-tide');
    player.vx = 200;
    const feet = player.y, x = player.x;
    tap('e');
    step(Math.ceil(useTime('crystal-tide') / P.STEP));
    expect(player.y).toBe(feet);
    expect(Math.abs(player.x - x)).toBeLessThan(1);
  });

  it('hops you up as Ember Rain without freezing you, and hits only the enemy beneath', () => {
    learn(10, 'ember-rain');
    const under = dummy(100), beside = dummy(100 + P.PLUNGE_W); // well outside the column
    tap('c');
    step(8);
    const top = player.y;
    player.vx = 40;
    tap('e');
    step(1);
    expect(top - player.y).toBeGreaterThan(4); // a clear hop...
    expect(top - player.y).toBeLessThan(20);
    expect(player.vy).toBeLessThan(0);

    step(10);
    expect(player.vy).toBeGreaterThan(0); // ...then you fall, still moving
    expect(player.vx).not.toBe(0);

    step(4);
    expect(under.hp).toBeLessThan(1e6);
    expect(beside.hp).toBe(1e6);

    step(30);
    expect(player.onGround).toBe(true);
  });

  it('sets the enemy beneath it burning, and the burn lasts its own time and ticks at its own rate', () => {
    learn(10, 'ember-rain');
    const under = dummy(100);
    tap('c');
    step(8);
    tap('e');
    step(1);
    expect(hasStatus(under, 'burn')).toBe(true);
    const burn = under.effects!.find((e) => e.kind === 'burn')!;
    expect(burn.t).toBeGreaterThan(P.EMBER_BURN_DUR - 0.1);
    expect(burn.dot).toBe(P.EMBER_BURN_DOT);
  });

  it('halves the direct bolts against an already-burning enemy, a first cast stays full (#1470)', () => {
    learn(10, 'ember-rain');
    /** Step until no cast or queued press is still running. */
    const settle = (): void => {
      for (let i = 0; i < 240
        && (player.casting.useT > 0 || player.casting.recoverT > 0 || player.casting.queued); i++) step(1);
    };
    // One cast's direct damage with every roll fixed (it lands and does not
    // crit), on a fresh enemy whether or not it is already burning. The burn's
    // own ticks stay out of the window: its first tick is a second away.
    const castDamage = (burn: boolean): number => {
      settle(); // the previous cast is fully done: nothing of it leaks into this one
      const under = dummy(100);
      if (burn) applyStatus(under, 'burn', { dur: 5 });
      // in the air over the dummy — high enough for the air form, low enough
      // for the column to reach the ground
      player.y = ground().y - player.h - 40;
      player.onGround = false;
      player.vy = 0;
      vi.spyOn(Math, 'random').mockReturnValue(0.2); // lands and does not crit
      tap('e');
      step(15); // the cast and the bolts' beats
      vi.restoreAllMocks();
      settle(); // the cast's recovery ends inside this test, not the next one's
      return 1e6 - under.hp;
    };
    const fresh = castDamage(false);
    const smouldering = castDamage(true);
    expect(fresh).toBeGreaterThan(0);
    expect(smouldering / fresh).toBeCloseTo(0.5, 1);
  });

  it('Ember Rain states its half damage vs burning (#1470)', () => {
    expect(SKILLS['ember-rain'].desc).toContain('half damage vs burning');
  });

  it('strikes 6 enemies stacked in the column, sparing the 7th', () => {
    learn(30, 'ember-rain');
    player.y = ground().y - player.h - 160; // in open air, over the first block
    player.onGround = false;
    player.x = 140;
    // one column of seven, all well inside the reach, so the target cap is the
    // only thing deciding who is hit (the sort takes them nearest-below first)
    const stack = Array.from({ length: 7 }, (_, i) => {
      const m = dummy(140);
      m.y = player.y + player.h + 10 + i;
      return m;
    });
    tap('e');
    step(6);
    expect(stack.filter((m) => m.hp < 1e6).length).toBe(6);
  });

  it('the two forms cool down separately, and the bar shows the form you are in', () => {
    learn(10, 'crystal-tide', 'ember-rain');
    tap('e');
    step(6);
    expect(player.cd['crystal-tide']).toBeGreaterThan(4);
    expect(player.cdMax['crystal-tide']).toBe(P.TIDE_CD);
    expect(player.cd['crystal-tide.air']).toBe(0);

    // jump: in the air, Ember Rain fires despite the leap's cooldown
    player.casting.useT = 0;
    player.casting.recoverT = 0;
    tap('c');
    step(8);
    const y = player.y;
    tap('e');
    step(1);
    expect(player.y).toBeLessThan(y);
    expect(player.cast).toBe('barrage');
    expect(cdSlot('crystal-tide')).toBe('crystal-tide.air');
    expect(cdSlot('crystal-tide', false)).toBe('crystal-tide');
  });
});

describe('Trefoil Tempest (R)', () => {
  const STORM_FRAMES = Math.ceil((0.7 + 6 * 0.1) / P.STEP); // all 6 hits land

  it('hits every enemy caught in the sweep, spending 10 Fervor', () => {
    learn(25, 'trefoil-tempest');
    const a = dummy(130), b = dummy(170);
    stockFervor(12);
    tap('r');
    expect(player.fervor).toBe(2);
    step(STORM_FRAMES);
    expect(a.hp).toBeLessThan(1e6);
    expect(b.hp).toBeLessThan(1e6);
  });

  it('starts a 10s cooldown when it fires', () => {
    learn(25, 'trefoil-tempest');
    dummy(130);
    stockFervor();
    tap('r');
    expect(player.cd['trefoil-tempest']).toBe(P.TEMPEST_CD);
    step(Math.ceil(P.TEMPEST_CD / P.STEP) + 1); // the full cooldown runs out...
    expect(player.cd['trefoil-tempest']).toBe(0); // ...and the storm is ready again
  });

  it('does nothing with fewer than 10 Fervor', () => {
    learn(25, 'trefoil-tempest');
    stockFervor(9);
    tap('r');
    expect(player.cast).toBe(null);
  });

  it('crits with the Fervor it had before spending it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.26); // a 26% roll
    const stormDamage = (stacks: number): number => {
      learn(25, 'trefoil-tempest');
      const m = dummy(130);
      stockFervor(stacks);
      tap('r');
      step(STORM_FRAMES);
      return 1e6 - m.hp;
    };
    const at10 = stormDamage(10); // 25% crit chance: the 26% roll misses
    const at12 = stormDamage(12); // 27% crits, though only 2 stacks (2%) are left after spending
    vi.restoreAllMocks();
    expect(at12 / at10).toBeCloseTo(2, 1); // ~2x: each hit's number rounds, so the ratio wobbles a little
  });

  it('locks you in place, invulnerable for the whole cast, which ends with the storm', () => {
    learn(20, 'trefoil-tempest');
    dummy(140);
    stockFervor();
    player.invuln = 0;
    tap('r');
    expect(player.cast).toBe('shoot');
    expect(player.casting.useT).toBeGreaterThan(0);
    expect(player.invuln).toBeGreaterThanOrEqual(player.castT - 1e-9);
    step(43); // the 1.4s storm plays out
    expect(player.invuln).toBeLessThanOrEqual(0);
  });

  it('in midair it pins you completely (no falling, no drift), then you fall', () => {
    learn(20, 'trefoil-tempest');
    stockFervor();
    tap('c');
    step(7); // near the jump's top
    tap('r');
    expect(player.casting.freeze).toBeTruthy();
    expect(player.vy).toBe(0);
    const y = player.y;
    step(10); // half the storm
    expect(player.y).toBe(y);
    expect(player.vy).toBe(0);
    step(11); // the rest of the 0.7s cast
    expect(player.casting.freeze).toBeFalsy();
    expect(player.y).toBeGreaterThan(y);
  });
});

describe('the stunned bonus in the descs', () => {
  it('Electric Blitz and Crystal Tide state their +30% vs stunned (#1549)', () => {
    expect(SKILLS['electric-blitz'].desc).toContain('+30% vs stunned');
    expect(SKILLS['crystal-tide'].desc).toContain('+30% vs stunned');
  });
});

describe('the 4th job\'s MP costs', () => {
  it('come down across the board (#1548)', () => {
    const costs = (['bolt-flurry', 'electric-blitz', 'cyclone-sweep', 'crystal-tide', 'trefoil-tempest'] as SkillKey[])
      .map((k) => SKILLS[k].mp);
    expect(costs).toEqual([80, 120, 200, 160, 260]);
  });
});

describe('Overdraw (passive)', () => {
  it('Rush Toss hits 20% harder', () => {
    learn(30);
    const plain = skillStats('rush-toss').dmg;
    player.ranks['overdraw'] = true;
    expect(skillStats('rush-toss').dmg).toBeCloseTo(plain * 1.2, 9);
  });

  it('leaves Double Shot\'s damage alone', () => {
    learn(30, 'double-shot');
    const plain = skillStats('double-shot').dmg;
    player.ranks['overdraw'] = true;
    expect(skillStats('double-shot').dmg).toBe(plain);
  });

  it('Rush Toss cools down 2s slower', () => {
    learn(30, 'overdraw');
    dummy(130);
    cast('rush-toss');
    expect(player.cd['rush-toss']).toBe(SKILLS['rush-toss'].cd + 2);
  });

  it('an Electric Blitz charge takes 2s longer to refill', () => {
    learn(60, 'electric-blitz', 'overdraw');
    player.blitz.charges = 0;
    player.blitz.t = 0;
    step(Math.ceil(P.BLITZ_CHARGE_T / P.STEP) + 1); // the plain recharge time
    expect(player.blitz.charges).toBe(0);
  });

  it('a Blitz cast leaves no slot cooldown, so banked charges chain (#1169)', () => {
    learn(60, 'electric-blitz', 'overdraw');
    dummy(130);
    cast('electric-blitz');
    expect(player.cd['electric-blitz']).toBe(0); // charges are its only cooldown
    expect(player.blitz.charges).toBe(P.BLITZ_MAX - 1);
    step(Math.ceil((useTime('electric-blitz') + delayTime('electric-blitz')) / P.STEP) + 1); // the cast finishes
    cast('electric-blitz'); // the second chains off the bank, not off a cooldown
    expect(player.blitz.charges).toBe(P.BLITZ_MAX - 2);
  });
});

describe('Haste (passive)', () => {
  afterEach(() => { player.ranks['haste'] = false; });

  it('makes use times 20% shorter, leaving cooldowns alone', () => {
    learn(25, 'trefoil-tempest');
    dummy(130);
    const castFresh = (key: 'double-shot' | 'trefoil-tempest'): void => {
      player.casting.useT = 0;
      player.casting.recoverT = 0;
      player.cd['trefoil-tempest'] = 0;
      cast(key);
    };

    castFresh('double-shot');
    const shotUse = player.casting.useT;
    expect(shotUse).toBeGreaterThan(0.1);
    expect(player.cd['double-shot']).toBe(0); // Double Shot is paced by its use time alone
    castFresh('trefoil-tempest');
    const tempestUse = player.casting.useT, tempestCd = player.cd['trefoil-tempest'];

    player.ranks['haste'] = true;
    castFresh('trefoil-tempest');
    expect(player.casting.useT).toBeCloseTo(tempestUse / 1.2, 6);
    expect(player.cd['trefoil-tempest']).toBe(tempestCd);
    castFresh('double-shot');
    expect(player.casting.useT).toBeCloseTo(shotUse / 1.2, 6);
  });

  it('speeds up the whole attack, not just its length', () => {
    learn(1);
    dummy(160);
    /** Frames after pressing Z until the arrow leaves the bow. */
    const framesToRelease = (): number => {
      game.shots.length = 0;
      tap('z');
      let frames = 0;
      while (game.shots.length === 0 && frames < 30) { step(1); frames++; }
      return frames;
    };
    const plain = framesToRelease();
    expect(atkSpeed()).toBeCloseTo(1, 9);

    player.ranks['haste'] = true;
    expect(atkSpeed()).toBeCloseTo(1.2, 9);
    step(30);
    expect(framesToRelease()).toBeLessThan(plain);
    expect(tossTime()).toBeCloseTo(P.TOSS_T / 1.2, 9);
  });
});

describe('Glide and Acrobatics (bought with SP, not given)', () => {
  /** Hang on the first rope or ladder, just above its foot. */
  function hangOnRope(): void {
    const c = [...game.floor.ropes, ...game.floor.ladders][0];
    player.climb = c;
    player.x = c.x;
    player.y = c.y2 - player.h - 1;
    player.onGround = false;
    player.vx = 0;
    player.vy = 0;
  }
  afterEach(() => release());

  it('you can turn round mid-Glide, and the tumble keeps its momentum', () => {
    learn(20, 'feather-step');
    player.face = 1;
    tap('c');
    step(8);
    tap('d');
    step(1);
    expect(player.casting.key).toBe('feather-step');
    expect(player.casting.useT).toBeGreaterThan(0);
    expect(player.vx).toBeGreaterThan(0);
    setKey('left', true);
    step(1);
    setKey('left', false);
    expect(player.face).toBe(1); // the tumble keeps the direction it launched in
    expect(player.vx).toBeGreaterThan(0);
    expect(player.onGround).toBe(false);
  });

  it('a Feather Step is a pure move: it does not start combat (#1434)', () => {
    learn(20, 'feather-step');
    tap('c');
    step(8);
    tap('d');
    expect(player.casting.key).toBe('feather-step');
    expect(player.combatT).toBe(0); // the combat timer stays down: no regen block, no sitting block
    while (player.casting.useT > 0 || player.casting.recoverT > 0) step(1);
    tap('z'); // a damaging skill still starts combat
    expect(player.combatT).toBeGreaterThan(0);
  });

  it('a rope you fly past on the way up takes over from the Glide', () => {
    learn(1, 'feather-step');
    const g = ground();
    game.floor.ropes.length = 0;
    game.floor.ladders.length = 0;
    game.floor.ropes.push({ x: player.x, y1: g.y - 90, y2: g.y });
    player.y = g.y - player.h - 10;
    player.onGround = false;
    player.vx = 0;
    player.vy = -60;
    tap('d');
    expect(player.cast).toBe('jump');
    expect(player.casting.useT).toBeGreaterThan(0);

    setKey('up', true);
    player.x = game.floor.ropes[0].x;
    step(1);
    expect(player.climb).not.toBe(null); // grabbed mid-Glide
    expect(player.casting.useT).toBe(0); // which ends the Glide
    expect(player.casting.key).toBe(null);

    const y = player.y;
    step(8);
    setKey('up', false);
    expect(player.climb).not.toBe(null);
    expect(player.y).toBeLessThan(y - 10); // and Up keeps climbing
  });

  it('Acrobatics rushes you up the rope, trailing green rising streaks', () => {
    learn(10, 'acrobatics');
    hangOnRope();
    setKey('up', true);
    tap('c');
    expect(player.climbRush).toBeTruthy();
    expect(game.fx.some((f) => f.type === 'climbRise')).toBe(true);
  });

  it('without it, Up + Jump on a rope does not rush', () => {
    learn(10);
    player.ranks['acrobatics'] = false;
    hangOnRope();
    setKey('up', true);
    tap('c');
    expect(player.climbRush).toBeFalsy();
  });

  it('the rush pops you off the top high enough for Talon Dive', () => {
    learn(30, 'acrobatics', 'talon-dive');
    hangOnRope();
    setKey('up', true);
    tap('c');
    for (let i = 0; i < 120 && (player.climb || player.vy >= 0); i++) step(1); // up the rope, then off the top
    setKey('up', false);
    for (let i = 0; i < 60 && player.vy < 0; i++) step(1); // rise to the pop's peak
    game.fx.length = 0;
    tap('q');
    expect(game.fx.some((f) => f.type === 'diveWindup')).toBe(true);
  });

  it('Acrobatics does not speed up a plain climb (it only gives the rush)', () => {
    const climbOneFrame = (acrobatics: boolean): number => {
      learn(10, acrobatics ? 'acrobatics' : 'feather-step');
      hangOnRope();
      const y = player.y;
      setKey('up', true);
      step(1);
      setKey('up', false);
      return y - player.y;
    };
    expect(climbOneFrame(true)).toBeCloseTo(climbOneFrame(false), 2);
  });
});

describe('the Twin Echoes shadow', () => {
  afterEach(() => release());

  it('stays hidden out of combat', () => {
    learn(20, 'twin-echoes');
    player.combatT = 0;
    expect(echoPose()).toBeNull();
  });

  it('mirrors a rush instead of striking the shoot pose', () => {
    learn(1, 'twin-echoes', 'rush-toss');
    tap('q');
    step(2);
    expect(player.cast).toBe('rush');
    expect(echoPose()).toBe('rush');
  });

  it('steps out of Cyclone Sweep\'s whirl', () => {
    learn(20, 'twin-echoes');
    player.combatT = P.COMBAT_TIME;
    player.skillPose = 'spin';
    player.castT = 0.3;
    expect(echoPose()).toBeNull();
  });
});

describe('Twin Echoes\' shadow arrows', () => {
  afterEach(() => vi.restoreAllMocks());

  /** Fire a full Double Shot (with the shadow) at one enemy; returns its damage numbers. */
  function volley() {
    learn(20, 'twin-echoes');
    const m = dummy(140);
    player.x = m.x - 40;
    game.dmgNums.length = 0;
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // no crits or misses
    tap('z');
    step(Math.ceil((P.Z_WINDUP + 0.4) / P.STEP));
    return game.dmgNums.filter((d) => d.txt !== 'MISS');
  }

  it('the base arrow\'s shadow hits as hard as the base arrow', () => {
    const nums = volley();
    expect(nums.length).toBeGreaterThan(1); // the base arrow and its shadow
    for (const d of nums) expect(Math.abs(d.v - nums[0].v)).toBeLessThanOrEqual(1);
  });

  it('on the launcher, the scoop lands its hits as a stack of two numbers and launches once', () => {
    learn(1, 'twin-echoes');
    const m = dummy(130);
    game.dmgNums.length = 0;
    tap('q');
    step(6); // mid-slide, well before the toss
    expect(game.dmgNums.filter((d) => d.txt !== 'MISS').length).toBe(2); // 1 rush hit x 2 for the Echo

    let launches = 0, air = m.airTime;
    for (let i = 0; i < 40; i++) {
      step(1);
      if (m.airTime > air) launches++; // a launch resets its air time
      air = m.airTime;
    }
    expect(launches).toBe(1);
  });

  it('on the aerial, the rake rakes once per shot, so the Echo doubles the hits', () => {
    learn(20, 'talon-dive', 'twin-echoes');
    dummy(160);
    player.y -= 30;
    player.onGround = false;
    player.vy = 0;
    game.dmgNums.length = 0;
    tap('q');
    step(7); // the rake's two hits, one per beat, and the rush's scoop: the toss hasn't landed yet
    expect(game.dmgNums.length).toBe(3); // 1 hit x 2 for the Echo, plus the rush's
  });
});

describe('Wind Arrows (passive)', () => {
  afterEach(() => vi.restoreAllMocks());

  /** Learn Wind Arrows (and any other skills), with every roll high: no crits or misses. */
  function windReady(...skills: SkillKey[]): void {
    learn(SNAIL.lvl, 'wind-arrows', ...skills);
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
  }

  /** Every damage number shown over the next second. */
  function numbersOverASecond(): Set<{ x: number }> {
    const seen = new Set<{ x: number }>();
    for (let i = 0; i < 60; i++) {
      step(1);
      for (const d of game.dmgNums) seen.add(d);
    }
    return seen;
  }

  /** How much one wind arrow takes off a fresh enemy. */
  function windArrowHit(): number {
    game.mobs.length = 0;
    const m = dummy(140);
    windArrows(1);
    step(60);
    return 1e6 - m.hp;
  }

  it('a wind arrow hits harder with more WIS (#1306)', () => {
    windReady();
    const before = windArrowHit();
    player.stats.wis += 10;
    recalcStats();
    expect(windArrowHit()).toBeGreaterThan(before);
  });

  it('a wind arrow hits no harder with more DEX (#1306)', () => {
    windReady();
    const before = windArrowHit();
    player.stats.dex += 10;
    recalcStats();
    expect(windArrowHit()).toBe(before);
  });

  it('a Double Shot that lands summons one wind arrow', () => {
    windReady();
    dummy(140);
    game.dmgNums.length = 0;
    tap('z');
    const seen = numbersOverASecond();
    expect(seen.size).toBe(skillStats('double-shot').hits + 1);
  });

  it('the wind arrow flies as its own sprite', () => {
    windReady();
    dummy(140);
    tap('z');
    let wind = false;
    for (let i = 0; i < 60; i++) {
      step(1);
      if (game.shots.some((s) => s.sprite === 'wind')) wind = true;
    }
    expect(wind).toBe(true);
  });

  it('the wind arrow fades in and homes to its target (#1401)', () => {
    windReady();
    const m = dummy(140);
    windArrows(1);
    const wind = game.shots.find((s) => s.sprite === 'wind');
    expect(wind).toBeDefined();
    expect(wind!.fade).toBe(P.WIND_FADE);
    expect(wind!.homeY!()).toBe(m.y + m.h / 2);
  });

  it("one proc's arrows pick distinct enemies while the pool allows (#1401)", () => {
    windReady('twin-echoes');
    dummy(100);
    dummy(140);
    windArrows(1);
    const winds = game.shots.filter((s) => s.sprite === 'wind');
    expect(winds.length).toBe(2); // one per archer
    // distinct targets fly distinct distances, so distinct flight times
    expect(new Set(winds.map((s) => s.t.toFixed(3))).size).toBe(2);
  });

  it('with fewer enemies than arrows, the arrows cycle the pool (#1401)', () => {
    windReady('twin-echoes');
    const only = dummy(120);
    windArrows(1);
    const winds = game.shots.filter((s) => s.sprite === 'wind');
    expect(winds.length).toBe(2);
    expect(new Set(winds.map((s) => s.t.toFixed(3))).size).toBe(1); // both on the one enemy
    expect(only.hp).toBe(1e6); // nothing has landed yet
  });

  it('a shot at nothing summons nothing', () => {
    windReady();
    tap('z');
    step(60);
    expect(game.dmgNums.length).toBe(0);
  });

  it('can strike an enemy past the Double Shot\'s reach', () => {
    windReady();
    // spawned first, so it is the pool's first pick when the rolls are fixed
    const far = dummy(100 + P.SHOT_REACH + 30);
    dummy(140);
    tap('z');
    step(60);
    expect(far.hp).toBeLessThan(1e6);
  });

  it('a Bolt Flurry that lands summons one too', () => {
    windReady('bolt-flurry');
    dummy(140);
    game.dmgNums.length = 0;
    tap('z');
    const seen = numbersOverASecond();
    expect(seen.size).toBe(skillStats('bolt-flurry').hits + 1);
  });

  it('with Twin Echoes, the shadow\'s arrow summons its own', () => {
    windReady('twin-echoes');
    dummy(140);
    game.dmgNums.length = 0;
    tap('z');
    const seen = numbersOverASecond();
    expect(seen.size).toBe(shotCount(skillStats('double-shot')) + 2);
  });
});

describe('Queued presses', () => {
  it('Z pressed mid-rush waits, then fires the moment the slide ends', () => {
    learn(20);
    player.ranks['rising-arrows'] = false;
    dummy(200);
    tap('q');
    step(2);
    tap('z');
    expect(player.casting.queued).toBe('quick-shot');
    expect(player.cast).toBe('rush');

    let firedAfter = -1;
    for (let i = 0; i < 30 && firedAfter < 0; i++) {
      step(1);
      if (player.cast === 'shoot') firedAfter = i;
    }
    expect(firedAfter).toBeGreaterThanOrEqual(0);
    expect(player.rush.t).toBeLessThanOrEqual(0);
  });

  it('Z pressed during a rush fires as its use time ends', () => {
    learn(20);
    player.ranks['rising-arrows'] = false;
    tap('q');
    step(1);
    tap('z');
    expect(player.cast).toBe('rush');
    linksOpen();
    step(1);
    expect(player.cast).toBe('shoot');
  });

  it('the Z chained off a rush ends its links, and a second Z is a fresh shot', () => {
    learn(20);
    player.ranks['rising-arrows'] = false;
    dummy(200);
    tap('q');
    for (let i = 0; i < 30 && (player.rush.t > 0 || player.cast === 'rush'); i++) step(1);
    tap('z');
    step(1);
    expect(player.linkFrom).toBe('double-shot');
    expect(player.cast).toBe('shoot');
    tap('z');
    expect(player.cast).toBe('shoot');
  });
});

describe('Jump is movement, not a skill', () => {
  it('a jump pressed during a skill\'s use time is dropped, not buffered', () => {
    learn(20);
    dummy(150);
    tap('z');
    expect(player.casting.useT).toBeGreaterThan(0);
    tap('c');
    expect(player.onGround).toBe(true);
    expect(player.casting.queued).toBe(null);
    while (player.casting.useT > 0) step(1);
    step(14);
    expect(player.onGround).toBe(true);
  });

  it('once movement is free, it jumps on the press', () => {
    learn(20);
    dummy(150);
    tap('z');
    while (player.casting.useT > 0) step(1);
    step(14); // and its recovery
    tap('c');
    expect(player.onGround).toBe(false);
    expect(player.vy).toBeLessThan(0);
  });
});

describe('holding both directions is no direction', () => {
  it('you stop walking instead of moving either way', () => {
    learn(20);
    setKey('right', true);
    step(10); // up to speed to the right
    expect(player.vx).toBeGreaterThan(0);
    setKey('left', true); // both now: no direction
    step(10);
    expect(player.vx).toBeCloseTo(0, 2);
    release();
  });

  it('a jump adds no boost either way', () => {
    learn(20);
    setKey('left', true);
    setKey('right', true);
    setKey('c', true);
    step(1);
    expect(player.onGround).toBe(false);
    expect(player.vx).toBeCloseTo(0, 2);
    release();
  });

  it('pressing the second direction doesn\'t turn you around', () => {
    learn(20);
    setKey('left', true);
    step(3); // facing (and walking) left
    expect(player.face).toBe(-1);
    setKey('right', true); // the second direction: no turn
    step(3);
    expect(player.face).toBe(-1);
    release();
  });

  it('a jump with both directions doesn\'t turn you either', () => {
    learn(20);
    setKey('left', true);
    step(2);
    expect(player.face).toBe(-1);
    setKey('right', true);
    setKey('c', true);
    step(1);
    expect(player.onGround).toBe(false);
    expect(player.face).toBe(-1);
    release();
  });
});

describe('slow jumps get a boost', () => {
  it('holding no direction adds no boost', () => {
    learn(20);
    player.vx = 0; player.face = 1;
    tap('c');
    expect(player.onGround).toBe(false);
    expect(player.vx).toBeCloseTo(0, 2);
  });

  it('the boost goes the way a held direction, not the facing', () => {
    learn(20);
    player.vx = 0; player.face = 1;
    setKey('left', true);
    setKey('c', true);
    step(1);
    expect(player.vx).toBeCloseTo(-P.JUMP_H * 0.995, 2);
    release();
  });

  it('a jump at the cap speed keeps all of its momentum', () => {
    learn(20);
    player.vx = P.JUMP_H; // at the cap already: the boost has nothing left to give
    setKey('right', true);
    tap('c');
    expect(player.onGround).toBe(false);
    expect(player.vx).toBeCloseTo(P.JUMP_H * 0.995, 2);
    release();
  });
});

describe('landing keeps momentum, locks Jump', () => {
  it('a jump\'s touchdown keeps all of its horizontal speed', () => {
    learn(20);
    setKey('right', true); // a run-jump to the right: momentum carries through the air
    tap('c');
    expect(player.onGround).toBe(false);
    let landed = false, before = 0;
    for (let i = 0; i < 120 && !landed; i++) {
      before = player.vx;
      step(1);
      landed = player.onGround;
    }
    expect(landed).toBe(true);
    // the landing frame still steers in the air (the 0.995 a frame), and the
    // touchdown takes no cut at all
    expect(player.vx).toBeCloseTo(before * 0.995, 2);
    release();
  });

  it('Jump is refused until P.JUMP_DELAY has passed on the ground', () => {
    learn(20);
    tap('c'); // jump from a standing start
    let landed = false;
    for (let i = 0; i < 120 && !landed; i++) {
      step(1);
      landed = player.onGround;
    }
    expect(landed).toBe(true);
    // holding Jump through the lockout does not re-jump...
    setKey('jump', true);
    const lockout = Math.ceil(P.JUMP_DELAY / P.STEP); // the lockout in 30Hz steps
    step(lockout - 1); // ...for the first two...
    expect(player.onGround).toBe(true);
    // ...and the held press fires exactly when the lockout expires
    step(1);
    expect(player.onGround).toBe(false);
    expect(player.vy).toBeLessThan(0);
    release();
  });
});

describe('Launch flashes (#1402)', () => {
  /** Every launch flash of this kind shown over the next second. */
  function flashesOverASecond(type: string): number {
    const seen = new Set<object>();
    for (let i = 0; i < Math.ceil(1 / P.STEP); i++) {
      step(1);
      for (const f of game.fx) if (f.type === type) seen.add(f);
    }
    return seen.size;
  }

  it('Double Shot flashes 2 shots out of her repeaters', () => {
    learn(1);
    dummy(140);
    game.fx.length = 0;
    tap('z');
    expect(flashesOverASecond('shotLaunch')).toBe(2);
  });

  it('Double Shot still flashes 2 shots with Twin Echoes', () => {
    learn(70, 'double-shot', 'twin-echoes');
    dummy(140);
    game.fx.length = 0;
    tap('z');
    expect(flashesOverASecond('shotLaunch')).toBe(2);
  });

  it('Bolt Flurry flashes 4 shots, Twin Echoes or not', () => {
    learn(70, 'bolt-flurry', 'twin-echoes');
    dummy(140);
    game.fx.length = 0;
    tap('z');
    expect(flashesOverASecond('boltLaunch')).toBe(4);
  });

  it('a launch flash rides her muzzle as she moves', () => {
    learn(70, 'bolt-flurry');
    dummy(140);
    game.fx.length = 0;
    tap('z');
    step(1);
    const flash = game.fx.find((f) => f.type === 'boltLaunch');
    const before = flash!.x;
    player.x += 10;
    step(1);
    expect(flash!.x).toBe(before + 10);
  });

  it('a launched bolt homes toward its target\'s height', () => {
    learn(70, 'bolt-flurry');
    const m = dummy(200);
    game.shots.length = 0;
    tap('z');
    step(1);
    m.y -= 30; // the target jumps above her muzzle mid-flight
    const bolt = game.shots[0];
    const startY = bolt.y;
    step(3);
    expect(bolt.y).toBeLessThan(startY);
  });
});
