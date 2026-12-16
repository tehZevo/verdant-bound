import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { arena, climb, dummy, release, step, tap } from './helpers';
import { BOSS, bossAlive, cyclones, minions, quakes, summon } from '../src/boss';
import { mobShots } from '../src/mobattack';
import { CHASE_OVERSHOOT } from '../src/chase';
import { killMob } from '../src/combat';
import { barrageTargets } from '../src/skills';
import { AREA_MOBS, P, TILE, WORLD } from '../src/config';
import { flatGroundTop, groundTopAt } from '../src/floor';
import { game, gotoPlace, mobBounds, mobDmg, mobHp, player } from '../src/state';
import type { Mob, Platform } from '../src/types';
import { isPathEnd, PATHS, pathById, samePlace, START, areaOf } from '../src/world';
import { apply, snapshot } from '../src/save';
import { surfaceYAt } from '../src/surface';

/** How many floors up the first area's last floor (its boss floor) is. */
function firstBossFloor(): number {
  let n = 1;
  while (!isPathEnd(climb(n))) n++;
  return n;
}

const BOSS_N = firstBossFloor();

describe('where bosses are', () => {
  beforeEach(() => release());

  it('none before an area\'s last floor, and none in a town', () => {
    gotoPlace(climb(BOSS_N - 1));
    expect(game.mobs.some((m) => m.boss)).toBe(false);
    gotoPlace(START);
    expect(game.mobs.some((m) => m.boss)).toBe(false);
  });

  it('an area\'s last floor has exactly one', () => {
    gotoPlace(climb(BOSS_N));
    expect(game.mobs.filter((m) => m.boss).length).toBe(1);
  });

  it('is already standing there when you arrive, with no rise-in', () => {
    gotoPlace(climb(BOSS_N));
    expect(bossAlive()!.fadeIn).toBeUndefined();
  });

  it('starts on the terrain\'s surface at his column, not sunk into a hill (#1651)', () => {
    let raised = 0;
    for (let n = 1; n <= 12; n++) {
      const place = climb(n);
      if (!isPathEnd(place)) continue;
      gotoPlace(place);
      const b = bossAlive()!;
      const top = groundTopAt(game.floor.platforms.filter((p) => p.ground), b.x);
      expect(top).not.toBeNull();
      expect(b.y + b.h).toBe(top!.y); // his feet on the surface under him, wherever the terrain is
      if (top!.y < game.floor.platforms[0].y) raised++; // ground raised above the slab here
    }
    expect(raised).toBeGreaterThan(0); // a floor where the old flat-slab start would bury him
  });

  it('the boss is one of the area\'s enemies, grown huge and much tougher', () => {
    gotoPlace(climb(BOSS_N));
    const boss = bossAlive()!;
    expect(boss.w).toBe(boss.type.w * BOSS.SCALE);
    expect(boss.h).toBe(boss.type.h * BOSS.SCALE);
    expect(boss.hpMax).toBe(mobHp(boss.type, boss.level, BOSS.HP));
    expect(boss.fly).toBeFalsy();
  });

  it('the boss rolls its hit for a random 50-100% of its max, like a mob', () => {
    gotoPlace(climb(BOSS_N));
    const boss = bossAlive()!;
    const max = mobDmg(boss.type, boss.level, BOSS.DMG);
    expect(boss.dmg).toBeGreaterThanOrEqual(Math.round(max * 0.5) - 1);
    expect(boss.dmg).toBeLessThanOrEqual(max);
  });

  it('stays beaten when you leave the area and come back', () => {
    gotoPlace(climb(BOSS_N));
    killMob(bossAlive()!);
    expect(bossAlive()).toBeUndefined();
    gotoPlace(climb(BOSS_N - 1));
    expect(game.bossesBeaten).toEqual([areaOf(climb(BOSS_N))]);
    gotoPlace(climb(BOSS_N));
    expect(bossAlive()).toBeUndefined();
    // and the save carries it
    apply(snapshot());
    expect(game.bossesBeaten).toEqual([areaOf(climb(BOSS_N))]);
  });
});

describe('a boss fight', () => {
  let boss: Mob;
  let ground: Platform;

  /** Stand on the ground at x, able to be hurt. */
  function standAt(x: number): void {
    player.x = x;
    player.y = ground.y - player.h;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    player.plat = ground;
    player.climb = null;
    player.invuln = 0;
  }

  function tryTheWayUp(): void {
    const up = game.floor.portals.find((q) => !q.down)!;
    standAt(up.x);
    player.y = up.y - player.h;
    tap('up'); // the summit portal opens its warp list...
    tap('z'); // ...and the row on top is the way up
  }

  /** Put the boss at x on the ground, starting the given move. */
  function bossAt(x: number, act: string, t = 0): void {
    boss.x = x;
    boss.y = ground.y - boss.h;
    boss.vx = 0;
    boss.vy = 0;
    boss.fadeIn = 0; // placed here, not fading in
    boss.boss = { act, t, cd: 9, air: false } as never;
  }

  /** Step until the boss's move is over, with only the boss on the floor. */
  function untilBossWalks(eachFrame = (): void => {}): void {
    for (let i = 0; i < 300 && boss.boss!.act !== 'walk'; i++) {
      game.mobs.splice(0, game.mobs.length, boss);
      step(1);
      eachFrame();
    }
  }

  beforeEach(() => {
    release();
    gotoPlace(climb(BOSS_N));
    boss = bossAlive()!;
    ground = game.floor.platforms[0];
    player.hpMax = 1e7;
    player.hp = 1e7;
  });
  afterEach(() => arena(1));

  it('the way up is sealed while the boss stands', () => {
    tryTheWayUp();
    expect(samePlace(game.floor.place, climb(BOSS_N))).toBe(true);
    expect(bossAlive()).toBe(boss);
  });

  it('beating the boss opens the way up', () => {
    killMob(boss);
    expect(bossAlive()).toBeFalsy();
    tryTheWayUp();
    expect(samePlace(game.floor.place, climb(BOSS_N + 1))).toBe(true);
  });

  it('shrugs off stuns and launches', () => {
    boss.stun = 2;
    boss.airTime = 1;
    step(1);
    expect(boss.stun).toBe(0);
    expect(boss.airTime).toBe(0);
  });

  it('counts as airborne to the aerial kit, without leaving the ground', () => {
    bossAt(WORLD.w / 2, 'walk');
    standAt(WORLD.w / 2); // the volley's box is centred on your feet: stand on it
    expect(barrageTargets()).toContain(boss);
    step(1);
    expect(boss.airTime).toBe(0); // it's never actually launched
    expect(boss.y + boss.h).toBe(ground.y);
    expect(barrageTargets()).toContain(boss);
  });

  it('far from you, it winds up a charge, then rushes at you', () => {
    bossAt(WORLD.w * 0.75, 'walk');
    boss.boss!.cd = 0;
    standAt(40);
    step(1);
    expect(boss.boss!.act).toBe('windCharge');
    step(Math.ceil(BOSS.WIND / P.STEP) + 2);
    expect(boss.boss!.act).toBe('charge');
    expect(boss.vx).toBeLessThan(-boss.spd * 2);
  });

  describe('slams', () => {
    /** The damage a slam does to a player standing dx from the boss. */
    function slamDamage(dx: number, bossX = WORLD.w / 2): number {
      bossAt(bossX, 'windSlam', 0.01);
      standAt(bossX + dx);
      quakes.length = 0;
      const before = player.hp;
      untilBossWalks(() => {
        standAt(bossX + dx);
        player.invuln = 0;
      });
      return before - player.hp;
    }

    it('the shockwave hurts a player on the ground nearby', () => {
      expect(slamDamage(boss.w / 2 + 40)).toBeGreaterThan(0);
      expect(quakes.length).toBe(1);
    });

    it('but not one well out of reach (it leaps toward you)', () => {
      expect(slamDamage(WORLD.w - 60, 30)).toBe(0);
    });

    describe('with a wide platform above the ground', () => {
      // floors are built from single tiles, so add one wide platform for these tests
      let deck: Platform;
      const deckMiddle = (): number => deck.x + deck.w / 2;

      beforeEach(() => {
        deck = { x: WORLD.w / 2 - 30, y: ground.y - 48, w: 60, h: 16 };
        game.floor.platforms.push(deck);
      });

      function standOnDeck(): void {
        standAt(deckMiddle());
        player.y = deck.y - player.h;
        player.plat = deck;
        player.invuln = 1;
      }
      function bossOnDeck(): void {
        bossAt(deckMiddle(), 'walk');
        boss.y = deck.y - boss.h;
        step(2);
      }

      it('the boss can stand on it with you', () => {
        standOnDeck();
        bossOnDeck();
        expect(Math.abs(boss.y + boss.h - deck.y)).toBeLessThan(1);
      });

      it('a slam from the ground lands on the platform you stand on', () => {
        standOnDeck();
        bossOnDeck();
        bossAt(deckMiddle(), 'windSlam', 0.01);
        untilBossWalks(() => { player.invuln = 1; });
        expect(boss.boss!.act).toBe('walk');
        expect(Math.abs(boss.y + boss.h - deck.y)).toBeLessThan(1);
      });

      it('a slam from the platform jumps down to you below', () => {
        const below = deck.x + deck.w + 20;
        standAt(below);
        bossOnDeck();
        boss.boss = { act: 'windSlam', t: 0.01, cd: 9, air: false } as never;
        untilBossWalks(() => {
          standAt(below);
          player.invuln = 1;
        });
        expect(boss.boss!.act).toBe('walk');
        expect(boss.boss!.dropTo).toBeFalsy();
        expect(Math.abs(boss.y + boss.h - ground.y)).toBeLessThan(1);
      });
    });
  });

  describe('summons (harder bosses call in their area\'s enemies)', () => {
    const others = (): Mob[] => game.mobs.filter((m) => !m.boss);

    beforeEach(() => {
      game.mobs.splice(0, game.mobs.length, boss);
      player.invuln = 99;
    });

    /** Stand the boss where a full summon spread fits: flat ground three spots
     *  each side of him, on the ground's surface there (#1651: the summons
     *  land on flat spots only, so a spread needs room on both sides). */
    function standWhereTheSpreadFits(): void {
      const grounds = game.floor.platforms.filter((p) => p.ground);
      const flatsLeft = (from: number): number => {
        let n = 0;
        for (let x = from; x >= 0 && n < 3; x -= TILE) if (flatGroundTop(grounds, x) !== null) n++;
        return n;
      };
      const flatsRight = (from: number): number => {
        let n = 0;
        for (let x = from; x < WORLD.w && n < 3; x += TILE) if (flatGroundTop(grounds, x) !== null) n++;
        return n;
      };
      for (let x = 24; x <= WORLD.w - 24; x += TILE) {
        if (flatGroundTop(grounds, x) === null) continue;
        if (flatsLeft(x - TILE) < 3 || flatsRight(x + TILE) < 3) continue;
        bossAt(x, 'walk');
        boss.y = flatGroundTop(grounds, x)! - boss.h; // on the terrain's surface, not the slab below a hill (#1651)
        return;
      }
      bossAt(300, 'walk'); // a floor with no room anywhere: nowhere to spread
    }

    it('an easy boss never summons', () => {
      boss.level = BOSS.SUMMON_LVL - 1;
      boss.boss = { act: 'walk', t: 0, cd: 0, air: false };
      step(Math.ceil((BOSS.WIND + 0.2) / P.STEP));
      expect(others().length).toBe(0);
      expect(boss.boss.act).not.toBe('windSummon');
    });

    it('a harder boss winds up and calls in angry, plain (not elite) enemies', () => {
      boss.level = BOSS.SUMMON_LVL;
      boss.boss = { act: 'walk', t: 0, cd: 0, air: false, summonCd: 0 };
      step(1);
      expect(boss.boss.act).toBe('windSummon');
      step(Math.ceil((BOSS.WIND + 0.1) / P.STEP));
      const called = others();
      expect(called.length).toBe(BOSS.SUMMON_N);
      for (const m of called) {
        expect(m.elite).toBeFalsy();
        expect(m.aggro).toBe(true);
        expect(m.spawn).toBe(boss.boss.pack);
      }
    });

    it('a full call lands three on the boss\'s left', () => {
      standWhereTheSpreadFits();
      summon(boss);
      const centre = boss.x + boss.w / 2;
      expect(minions(boss).filter((m) => m.x + m.w / 2 < centre).length).toBe(3);
    });

    it('a full call lands three on the boss\'s right', () => {
      standWhereTheSpreadFits();
      summon(boss);
      const centre = boss.x + boss.w / 2;
      expect(minions(boss).filter((m) => m.x + m.w / 2 > centre).length).toBe(3);
    });

    it('the pack spreads out: no two land on the same spot', () => {
      standWhereTheSpreadFits();
      summon(boss);
      expect(new Set(minions(boss).map((m) => m.x)).size).toBe(BOSS.SUMMON_N);
    });

    it('summons land on the surface of the ground they spawn on, not the slab below a hill (#1651)', () => {
      // a raised flat column with three flat spots each side — room for a full
      // spread on ground that rises above the slab
      const raisedRoom = (): number => {
        const grounds = game.floor.platforms.filter((p) => p.ground);
        const slabY = game.floor.platforms[0].y;
        const flats = (from: number, dir: number): number => {
          let n = 0;
          for (let x = from; x >= 0 && x < WORLD.w && n < 3; x += dir * TILE)
            if (flatGroundTop(grounds, x) !== null) n++;
          return n;
        };
        for (let x = 24; x <= WORLD.w - 24; x += TILE) {
          const y = flatGroundTop(grounds, x);
          if (y === null || y >= slabY) continue;
          if (flats(x - TILE, -1) < 3 || flats(x + TILE, 1) < 3) continue;
          return x;
        }
        return -1;
      };
      for (let n = 1; n <= 12; n++) {
        const place = climb(n);
        if (!isPathEnd(place)) continue;
        gotoPlace(place);
        const b = bossAlive()!;
        const x = raisedRoom();
        if (x < 0) continue;
        // the boss calls for help from the raised ground...
        const grounds = game.floor.platforms.filter((p) => p.ground);
        b.x = x;
        b.y = flatGroundTop(grounds, x)! - b.h;
        b.fadeIn = 0;
        player.invuln = 99;
        summon(b);
        const called = minions(b);
        expect(called.length).toBe(BOSS.SUMMON_N);
        let onTheHill = 0;
        for (const m of called) {
          const top = groundTopAt(grounds, m.x);
          expect(m.y + m.h).toBe(top ? top.y : game.floor.platforms[0].y); // it stands on the surface under it
          if (m.y + m.h < game.floor.platforms[0].y) onTheHill++;
        }
        expect(onTheHill).toBeGreaterThan(0); // ...and the call really does land on the hill
        return;
      }
      expect.fail('no boss floor carries raised ground with room to spread on');
    });

    it('a boss on the safe platform calls in summons that stand on it (#1651)', () => {
      // a flat top of the safe platform with flat tops either side, for the
      // boss to stand on and the summons to land on
      const flatTopAt = (safe: Platform[], x: number): number | null => {
        const t = safe.find((q) => q.x === x && !q.slope && !q.inner);
        if (!t) return null;
        const side = (xx: number): boolean =>
          safe.some((q) => q.x === xx && !q.slope && !q.inner && q.y === t.y);
        return side(x - TILE) && side(x + TILE) ? t.y : null;
      };
      for (let n = 1; n <= 12; n++) {
        const place = climb(n);
        if (!isPathEnd(place)) continue;
        gotoPlace(place);
        const b = bossAlive()!;
        const safe = game.floor.platforms.filter((p) => !p.ground && p.block === undefined);
        let x = -1, top = 0;
        for (let q = 0; q < WORLD.w; q += TILE) {
          const y = flatTopAt(safe, q);
          if (y !== null) { x = q; top = y; break; }
        }
        if (x < 0) continue;
        b.x = x;
        b.y = top - b.h;
        b.fadeIn = 0;
        player.x = x + b.w / 2; // you are up there with it: the summons keep near you
        player.y = top - player.h;
        player.onGround = true;
        player.invuln = 99;
        summon(b);
        const onSafe = minions(b).filter((m) => m.y + m.h === top && flatTopAt(safe, m.x) === top);
        expect(onSafe.length).toBeGreaterThan(0); // the call lands on the safe platform...
        step(5);
        for (const m of onSafe) expect(m.y + m.h).toBe(top); // ...and they stand on it, not fall through
        return;
      }
      expect.fail('no boss floor has a safe platform flat enough to summon on');
    });

    it('the hardest bosses summon elites', () => {
      boss.level = BOSS.ELITE_LVL;
      summon(boss);
      expect(minions(boss).length).toBe(BOSS.SUMMON_N);
      for (const m of minions(boss)) expect(m.elite).toBe(true);
    });
  });
});

describe('a boss turning round', () => {
  /** A walking boss at x=100, heading right, with you at `px`; one step on. */
  function walkingBossWith(px: number): Mob {
    arena(20);
    const boss = dummy(100);
    boss.boss = { act: 'walk', t: 0, cd: 99, air: false };
    boss.dir = 1;
    boss.spd = 40;
    player.x = px;
    step(1);
    return boss;
  }

  it('keeps sweeping on when you step just past it, like the regular enemies', () => {
    const boss = walkingBossWith(100 - CHASE_OVERSHOOT / 2); // behind it, but short of its overshoot
    expect(boss.dir).toBe(1);
  });

  it('turns round once it has run its overshoot past you', () => {
    const boss = walkingBossWith(100 - CHASE_OVERSHOOT * 2); // its sweep's goal is already behind it
    expect(boss.dir).toBe(-1);
  });

  it('pinned at its platform\'s end with you beyond it, it commits to the edge instead of flip-flopping', () => {
    arena(20);
    const boss = dummy(100);
    boss.boss = { act: 'walk', t: 0, cd: 99, air: false };
    boss.dir = 1;
    boss.spd = 40;
    const hi = mobBounds(boss)[1];
    boss.x = hi - 0.5; // pressed against the platform's end
    player.x = hi + 60; // and you are beyond it
    for (let i = 0; i < 30; i++) {
      step(1);
      expect(boss.dir).toBe(1); // it stays committed, not flipping every frame
    }
    player.x = hi - 60; // you step back onto the platform
    step(1);
    expect(boss.dir).toBe(-1); // it turns and comes at you
  });
});

describe('a boss carried by a rush', () => {
  it('rides up a ramp on its surface, rather than sinking into it', () => {
    arena(20);
    // a ramp's low end, with a flat tile of the same block at its foot
    const tiles = game.floor.platforms;
    const footOf = (r: Platform): Platform | undefined => tiles.find((q) =>
      !q.slope && !q.inner && q.block === r.block
      && (r.dir === 1 ? q.x + q.w === r.x : q.x === r.x + r.w)
      && Math.abs(surfaceYAt(q, q.x + q.w / 2) - surfaceYAt(r, r.dir === 1 ? r.x : r.x + r.w)) < 1);
    const ramp = tiles.find((p) => p.slope && p.part === 0 && footOf(p))!;
    const dir = ramp.dir!;
    const foot = surfaceYAt(footOf(ramp)!, ramp.x);
    /** The top of the ramp's block under x. */
    const blockTop = (x: number): number => Math.min(...tiles
      .filter((q) => q.block === ramp.block && !q.inner && q.x <= x && x < q.x + q.w)
      .map((q) => surfaceYAt(q, x)));
    // you at the foot, facing up the ramp; the boss just ahead of you
    player.x = dir === 1 ? ramp.x - 6 : ramp.x + ramp.w + 6;
    player.y = foot - player.h;
    player.face = dir;
    const boss = dummy(player.x + dir * 30);
    boss.boss = { act: 'walk', t: 0, cd: 99, air: false };
    boss.spawn = { x: boss.x, y: foot, types: [], minX: 24, maxX: WORLD.w - 24 };
    boss.w *= BOSS.SCALE;
    boss.h *= BOSS.SCALE;
    boss.y = foot - boss.h;
    boss.range = WORLD.w;
    tap('q');
    let sunk = 0;
    while (player.rush.t > 0) {
      step(1);
      sunk = Math.max(sunk, boss.y + boss.h - blockTop(boss.x));
    }
    expect(sunk).toBeLessThan(1);
  });

  it('left hovering over foreign ground, it hovers on that ground, not the world floor (#1674)', () => {
    arena(20);
    const plat = game.floor.platforms.find((p) => p.block !== undefined && !p.slope && !p.inner
      && Math.abs(p.x - player.x) > 150)!;
    const boss = dummy(player.x + 40);
    boss.boss = { act: 'walk', t: 0, cd: 99, air: false };
    boss.home = plat.x; boss.range = WORLD.w;
    boss.w *= BOSS.SCALE; boss.h *= BOSS.SCALE;
    boss.fly = true; // what a carried flyer does: its hover floor keeps it in the fight
    // sunk a couple of px into the foreign block, as a carry across a step leaves it
    boss.x = plat.x + 8; boss.y = plat.y - boss.h + 2; boss.vx = 0; boss.vy = 0; boss.airTime = 0;
    player.x = boss.x; player.y = plat.y - player.h; player.onGround = true;
    step(1);
    expect(boss.y).toBe(plat.y - boss.h);
  });
});

describe('the boss\'s ground', () => {
  it('every boss starts clear of the safe platform', () => {
    const bad: string[] = [];
    for (const p of PATHS) {
      gotoPlace({ path: p.id, floor: p.floors });
      const boss = bossAlive();
      if (!boss) continue;
      const safeTiles = game.floor.platforms.filter((t) => !t.ground && t.block === undefined);
      if (safeTiles.some((t) => boss.x < t.x + t.w && boss.x + boss.w > t.x)) bad.push(p.id);
    }
    expect(bad).toEqual([]);
  });

  it('the safe platform is no safe zone: every boss may walk under and over it', () => {
    const walledOff: string[] = [];
    for (const p of PATHS) {
      gotoPlace({ path: p.id, floor: p.floors });
      const boss = bossAlive();
      if (!boss) continue;
      const [lo, hi] = mobBounds(boss);
      const safeTiles = game.floor.platforms.filter((t) => !t.ground && t.block === undefined);
      // the platform's open end, away from the wall it stands against
      const x0 = Math.min(...safeTiles.map((t) => t.x)), x1 = Math.max(...safeTiles.map((t) => t.x + t.w));
      const openEnd = x0 === 0 ? x1 : x0;
      if (openEnd < lo || openEnd > hi) walledOff.push(p.id);
    }
    expect(walledOff).toEqual([]);
  });
});

/** Stand on the ground at x, able to be hurt. */
function standOn(ground: Platform, x: number): void {
  player.x = x;
  player.y = ground.y - player.h;
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
  player.plat = ground;
  player.climb = null;
  player.invuln = 0;
}

/** Put a boss at x on the ground, alone on the floor, starting the given move. */
function bossOn(ground: Platform, boss: Mob, x: number, act: string, t = 0): void {
  game.mobs.splice(0, game.mobs.length, boss);
  boss.x = x;
  boss.y = ground.y - boss.h;
  boss.vx = 0;
  boss.vy = 0;
  boss.fadeIn = 0;
  boss.boss = { act, t, cd: 9, air: false } as never;
}

/** Go to the top floor of a path and return its boss, the floor made flat
 *  ground everywhere (so the boss and you stand at the same height), you too
 *  tough to fall, and nothing in flight. */
function bossFloor(path: string): { boss: Mob; ground: Platform } {
  arena(1);
  gotoPlace({ path, floor: pathById(path)!.floors });
  const boss = bossAlive()!;
  const ground = game.floor.platforms[0];
  game.floor.platforms = [ground];
  player.hpMax = 1e7;
  player.hp = 1e7;
  mobShots.length = 0;
  return { boss, ground };
}

describe('the Craggy Mountains boss: a Giant Hawk (#942)', () => {
  let hawk: Mob;
  let ground: Platform;

  const standAt = (x: number): void => standOn(ground, x);
  const hawkAt = (x: number, act: string, t = 0): void => bossOn(ground, hawk, x, act, t);

  beforeEach(() => {
    ({ boss: hawk, ground } = bossFloor('crags'));
  });
  afterEach(() => arena(1));

  it('is a Hawk', () => {
    expect(hawk.type.n).toBe('Hawk');
  });

  it('is Lv.30, the top of the area\'s band', () => {
    expect(hawk.level).toBe(30);
  });

  it('fields only as the boss, not among the area\'s own enemies (#1647)', () => {
    expect(AREA_MOBS['Craggy Mountains']).not.toContain('Hawk');
  });

  it('fights on the ground', () => {
    expect(hawk.fly).toBe(false);
  });

  it('summons, as a Lv.30 boss', () => {
    expect(hawk.boss!.summonCd).toBeDefined();
  });

  it('never slams, even close in', () => {
    const picks = new Set<string>();
    for (let i = 0; i < 20; i++) {
      hawkAt(300, 'walk');
      standAt(320);
      step(1);
      picks.add(hawk.boss!.act);
    }
    expect(picks.has('windSlam')).toBe(false);
  });

  it('close in, it mixes up a cyclone and a wing beat', () => {
    const picks = new Set<string>();
    for (let i = 0; i < 20; i++) {
      hawkAt(300, 'walk');
      hawk.boss!.cd = 0;
      standAt(320);
      step(1);
      picks.add(hawk.boss!.act);
    }
    expect([...picks].sort()).toEqual(['windCyclone', 'windWingbeat']);
  });

  describe('its cyclone', () => {
    /** The hawk finishes winding up a cyclone with you standing at x. */
    function cycloneAt(x: number): void {
      hawkAt(100, 'windCyclone', 0.001);
      standAt(x);
      player.invuln = 99; // nothing lands before the test says so
      step(1);
    }

    it('drops where you stand', () => {
      cycloneAt(300);
      expect(cyclones.length).toBe(1);
      expect(cyclones[0].x).toBe(300);
    });

    it('does no harm while it forms (the telegraph)', () => {
      cycloneAt(300);
      player.invuln = 0;
      const before = player.hp;
      step(Math.floor((BOSS.CYCLONE_FORM * 0.8) / P.STEP));
      expect(player.hp).toBe(before);
    });

    it('once formed, hurts you standing in it', () => {
      cycloneAt(300);
      step(Math.ceil(BOSS.CYCLONE_FORM / P.STEP));
      standAt(300);
      const before = player.hp;
      step(1);
      expect(player.hp).toBeLessThan(before);
    });

    it('knocks you out of it, as a plain hit does', () => {
      cycloneAt(300);
      step(Math.ceil(BOSS.CYCLONE_FORM / P.STEP));
      standAt(305);
      step(1);
      expect(player.vx).toBeGreaterThan(0);
    });

    it('leaves you alone a step outside it', () => {
      cycloneAt(300);
      step(Math.ceil(BOSS.CYCLONE_FORM / P.STEP));
      standAt(300 + BOSS.CYCLONE_R + player.w + 4);
      const before = player.hp;
      step(1);
      expect(player.hp).toBe(before);
    });

    it('blows out after a few seconds', () => {
      cycloneAt(300);
      const first = cyclones[0];
      step(Math.ceil((BOSS.CYCLONE_FORM + BOSS.CYCLONE_LIFE) / P.STEP) + 1);
      expect(cyclones).not.toContain(first);
    });
  });

  describe('its wing beat', () => {
    /** The hawk finishes winding up a wing beat at x=100, you at x. */
    function wingBeatAt(x: number): void {
      hawkAt(100, 'windWingbeat', 0.001);
      standAt(x);
      player.invuln = 99;
      step(1);
    }

    it('sends a gust your way', () => {
      wingBeatAt(250);
      const gust = mobShots.find((s) => s.kind === 'gust')!;
      expect(gust.vx).toBeGreaterThan(0);
    });

    it('flies level along the ground', () => {
      wingBeatAt(250);
      const gust = mobShots.find((s) => s.kind === 'gust')!;
      expect(gust.vy).toBe(0);
    });

    it('hurts you standing in its way', () => {
      wingBeatAt(250);
      player.invuln = 0;
      const before = player.hp;
      for (let i = 0; i < 120 && mobShots.length; i++) {
        standAt(250);
        player.invuln = player.hp < before ? player.invuln : 0;
        step(1);
      }
      expect(player.hp).toBeLessThan(before);
    });

    it('flies low enough to jump over', () => {
      wingBeatAt(250);
      const gust = mobShots.find((s) => s.kind === 'gust')!;
      expect(gust.y).toBeGreaterThan(ground.y - player.h / 2);
    });
  });
});

describe('the Clockwork Spire boss: a Giant Clockwork Golem (#1481)', () => {
  let golem: Mob;
  let ground: Platform;

  const standAt = (x: number): void => standOn(ground, x);
  const golemAt = (x: number, act: string, t = 0): void => bossOn(ground, golem, x, act, t);

  beforeEach(() => {
    ({ boss: golem, ground } = bossFloor('clockwork'));
  });
  afterEach(() => arena(1));

  it('is a Clockwork Golem', () => {
    expect(golem.type.n).toBe('Clockwork Golem');
  });

  it('is Lv.60, the top of the area\'s band', () => {
    expect(golem.level).toBe(60);
  });

  it('fields only as the boss, not among the area\'s own enemies', () => {
    expect(AREA_MOBS['Clockwork Spire']).not.toContain('Clockwork Golem');
  });

  it('calls in elites, as a Lv.60 boss', () => {
    expect(golem.level).toBeGreaterThanOrEqual(BOSS.ELITE_LVL);
  });

  it('close in, it mixes up a slam and a gear shot', () => {
    const picks = new Set<string>();
    for (let i = 0; i < 20; i++) {
      golemAt(300, 'walk');
      golem.boss!.cd = 0;
      standAt(320);
      step(1);
      picks.add(golem.boss!.act);
    }
    expect([...picks].sort()).toEqual(['windGearshot', 'windSlam']);
  });

  it('far off, it mixes up a charge and a gear shot', () => {
    const picks = new Set<string>();
    for (let i = 0; i < 20; i++) {
      golemAt(100, 'walk');
      golem.boss!.cd = 0;
      standAt(100 + BOSS.FAR + 60);
      step(1);
      picks.add(golem.boss!.act);
    }
    expect([...picks].sort()).toEqual(['windCharge', 'windGearshot']);
  });

  describe('its gear shot', () => {
    /** The golem finishes winding up a gear shot at x=100, you at x. */
    function gearShotAt(x: number): void {
      golemAt(100, 'windGearshot', 0.001);
      standAt(x);
      player.invuln = 99;
      step(1);
    }

    /** Fire a gear at you standing at x, then let it roll, calling `each`
     *  every step; true if it hurt you. */
    function rollAt(x: number, each: () => void = () => {}): boolean {
      gearShotAt(x);
      player.invuln = 0;
      const before = player.hp;
      for (let i = 0; i < 240 && mobShots.length && player.hp === before; i++) {
        each();
        step(1);
      }
      return player.hp < before;
    }

    it('winds up longer than its other moves (the big telegraph)', () => {
      expect(BOSS.GEAR_WIND).toBeGreaterThan(BOSS.WIND);
    });

    it('winds up for the whole of that time', () => {
      golemAt(300, 'walk');
      golem.boss!.cd = 0;
      golem.boss!.last = 'slam'; // so close in, its fresh move is the gear shot
      standAt(320);
      step(1);
      expect(golem.boss!.t).toBe(BOSS.GEAR_WIND);
    });

    it('rolls a gear your way', () => {
      gearShotAt(250);
      const gear = mobShots.find((s) => s.kind === 'gear')!;
      expect(gear.vx).toBeGreaterThan(0);
    });

    it('rolls level along the ground', () => {
      gearShotAt(250);
      const gear = mobShots.find((s) => s.kind === 'gear')!;
      expect(gear.vy).toBe(0);
    });

    it('rolls on the ground, its bottom at the golem\'s feet', () => {
      gearShotAt(250);
      const gear = mobShots.find((s) => s.kind === 'gear')!;
      expect(gear.y + BOSS.GEAR_R).toBe(ground.y);
    });

    it('is slower than the Hawk\'s gust', () => {
      expect(BOSS.GEAR_SPEED).toBeLessThan(BOSS.GUST_SPEED);
    });

    it('hurts you standing in its way', () => {
      expect(rollAt(250)).toBe(true);
    });

    it('can be jumped: a jump in time clears it', () => {
      // try jumping as the gear comes in from each distance; one of them clears it
      let cleared = false;
      for (let lead = 4; lead <= 60 && !cleared; lead += 4) {
        let jumped = false;
        const hit = rollAt(250, () => {
          const gear = mobShots[0];
          if (!jumped && gear && player.x - gear.x <= lead + player.w / 2 + BOSS.GEAR_R) {
            jumped = true;
            player.vy = -P.JUMP_V;
            player.onGround = false;
          }
        });
        cleared = jumped && !hit;
      }
      expect(cleared).toBe(true);
    });
  });
});
