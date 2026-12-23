import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, CRAB, dummy, ground, learn, release, SNAIL, step, stockFervor } from './helpers';
import { MOB_TYPES, P } from '../src/config';
import { capAdd, HIT_IFRAMES, hurtPlayer } from '../src/boss';
import { clearGear, equip, gearFor, unequip, wear } from '../src/gear';
import { critChance, critMult, critOverflow, damage, evasion, HIT_FLOAT_VY, KNOCKBACK, KNOCK_DUR, MISS_IFRAMES, missChance, shotMissChance } from '../src/combat';
import { recalcStats } from '../src/progress';
import { gotoPlace, LEVEL_SPAN, LV_1_DMG, LV_100_DMG, spawnMob } from '../src/state';
import { START } from '../src/world';
import { cast } from '../src/skills';
import { applyStatus } from '../src/status';
import { shotBox } from '../src/skillfx';
import { useTime } from '../src/castrules';
import { BLINK_STEP, HIT_ALPHA, invulnAlpha } from '../src/drawentities';
import { dev } from '../src/dev';
import { sfx } from '../src/audio';
import { game, player } from '../src/state';
import type { DamageOpts, Mob } from '../src/types';

describe('regen', () => {

  it('restores no HP within 5 seconds of attacking', () => {
    arena();
    player.hp = 50;
    player.regenT = 0;
    step(Math.round(5.1 / P.STEP)); // a regen tick has just happened...
    const hp = player.hp;
    cast('double-shot'); // ...then attack: the next tick, 5s on, is inside the combat window
    step(Math.round(5.1 / P.STEP));
    expect(player.hp).toBe(hp);
  });

  it('stops while the pause menu is open', () => {
    arena();
    player.hp = 50;
    game.pause = { page: 'stats', row: 0 };
    const timer = player.regenT;
    step(30);
    expect(player.regenT).toBe(timer);
    game.pause = null;
  });
});

describe('misses', () => {
  /** Make every random roll come out as `r` (0 to 1) until the test ends. */
  const rollsAre = (r: number): void => { vi.spyOn(Math, 'random').mockReturnValue(r); };
  afterEach(() => { vi.restoreAllMocks(); });

  it('never happen at an even match', () => {
    expect(missChance(10, 10)).toBe(0);
  });

  it('are 5% for a target one level above the attacker', () => {
    expect(missChance(10, 11)).toBe(0.05);
  });

  it('are 10% for a target two levels above the attacker', () => {
    expect(missChance(10, 12)).toBe(0.1);
  });

  it('never happen against a target below the attacker', () => {
    expect(missChance(10, 8)).toBe(0);
  });

  it('cap at 90% for a target 20 levels above the attacker (#1521)', () => {
    expect(missChance(1, 21)).toBe(0.9);
  });

  it('stay at the cap for a target more than 20 levels above', () => {
    expect(missChance(1, 100)).toBe(0.9);
  });

  it('apply to your shots', () => {
    arena(10);
    const m = dummy(140);
    /** Shoot once with rolls of `r`: did it land? */
    const lands = (r: number): boolean => {
      m.hp = 1e6;
      rollsAre(r);
      damage(m, 1);
      step(1); // the hit lands on its own beat
      vi.restoreAllMocks();
      return m.hp < 1e6;
    };

    m.level = 10; // an even match: a fresh character's shots still glance 10% of the time (#1028)
    expect(lands(0.05)).toBe(false);
    expect(lands(0.15)).toBe(true);

    m.level = 12; // two above: a 10% miss
    expect(lands(0.05)).toBe(false);
    expect(lands(0.15)).toBe(true);

    m.level = 40; // 30 above: the gap caps at 90%, so only a low roll misses
    expect(lands(0.85)).toBe(false);
    expect(lands(0.95)).toBe(true);
  });

  it('still wake the enemy up', () => {
    arena(10);
    const m = dummy(140);
    m.level = 40;
    rollsAre(0.01);
    damage(m, 1);
    expect(m.hp).toBe(1e6);
    expect(m.aggro).toBe(true);
  });

  it('play no hit sound', () => {
    arena(10);
    const m = dummy(140);
    m.level = 40;
    rollsAre(0.01);
    const thwack = vi.spyOn(sfx, 'mobHit');
    damage(m, 1);
    step(1);
    expect(thwack).not.toHaveBeenCalled();
  });

  it('apply to enemies touching you, and a miss gives you quiet i-frames', () => {
    arena(20);
    player.invuln = 0;
    rollsAre(0.05);
    expect(hurtPlayer(10, 0, 18)).toBe(false); // two levels below you (10%) plus your evasion (10%)
    expect(player.hp).toBe(player.hpMax);
    expect(player.invuln).toBeGreaterThan(0.9);
    expect(player.invulnQuiet).toBe(true); // no flashing
    expect(hurtPlayer(10, 0, 18)).toBe(false); // still invulnerable
  });


  it('never happen when the enemy is above your level', () => {
    arena(20);
    player.invuln = 0;
    rollsAre(0.15);
    expect(hurtPlayer(10, 0, 22)).toBe(true);
    expect(player.hp).toBe(player.hpMax - 6); // the starting tabard takes 4 off the hit
  });

  it('evasion is 1% per point of DEX, capped at 70% (#1301)', () => {
    expect(evasion(10)).toBeCloseTo(0.1);
    expect(evasion(70)).toBeCloseTo(0.7);
    expect(evasion(100)).toBeCloseTo(0.7);
  });

  it('mobs miss you more the higher your DEX, on top of the level gap (#1301)', () => {
    arena(10);
    player.invuln = 0;
    player.dex = 70; // 70% evasion
    rollsAre(0.5);
    expect(hurtPlayer(10, 0, 10)).toBe(false); // an even match, but 70% beats the roll
    player.invuln = 0;
    player.dex = 10; // back to the starting 10%
    expect(hurtPlayer(10, 0, 10)).toBe(true); // 10% loses to the roll: it lands
  });

  it('cap the stacked miss and evasion roll at 90% (#1521)', () => {
    arena(10);
    player.invuln = 0;
    player.dex = 70; // 70% evasion on top of a 45% level gap: 115% would be certain
    rollsAre(0.95);
    expect(hurtPlayer(10, 0, 1)).toBe(true); // capped: one hit in ten lands
  });
});

describe('WIS accuracy (#1028)', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('glance off an even match 10% of the time, fresh', () => {
    expect(shotMissChance(10, 10, 0)).toBeCloseTo(0.1, 9);
  });

  it('glance off a lower-level target the same 10%', () => {
    expect(shotMissChance(20, 10, 0)).toBeCloseTo(0.1, 9);
  });

  it('buy 5% accuracy a point: one point halves the glance, two wipe it', () => {
    expect(shotMissChance(10, 10, 1)).toBeCloseTo(0.05, 9);
    expect(shotMissChance(10, 10, 2)).toBe(0);
  });

  it('counter the level gap 1:1: invested points wipe levels one for one', () => {
    expect(shotMissChance(10, 14, 2)).toBeCloseTo(0.1, 9); // a four-level gap minus two points
    expect(shotMissChance(10, 20, 10)).toBe(0); // ten points wipe a ten-level gap
  });

  it('cap at 90% like every other miss roll, the points counting before the cap (#1521)', () => {
    expect(shotMissChance(10, 30, 0)).toBe(0.9);
    expect(shotMissChance(10, 40, 10)).toBe(0.9);
  });

  it('land every shot once the WIS is invested, however low the roll', () => {
    arena(10);
    player.stats.wis = 2;
    recalcStats();
    const m = dummy(140);
    m.level = 10; // an even match: two points bought the last of its glance away
    vi.spyOn(Math, 'random').mockReturnValue(0.01); // under any nonzero miss rate it would miss
    damage(m, 1);
    step(1);
    expect(m.hp).toBeLessThan(1e6);
  });

  it('spare the training dummy: it never glances, whatever the roll', () => {
    arena(10);
    const m = dummy(140);
    m.training = true;
    game.dmgNums.length = 0;
    vi.spyOn(Math, 'random').mockReturnValue(0.01); // under any nonzero miss rate it would miss
    damage(m, 1);
    step(1);
    expect(m.dps?.dmg).toBeGreaterThan(0); // the hit lands on the meter; the dummy's hp shrugs back to full
    expect(game.dmgNums.some((n) => n.txt === 'MISS')).toBe(false);
  });
});

describe('knockback', () => {
  it('tops your speed up to its own, no further', () => {
    expect(capAdd(50, P.HIT_PUSH)).toBe(P.HIT_PUSH);
    expect(capAdd(0, P.HIT_PUSH)).toBe(P.HIT_PUSH);
  });

  it('adds nothing if you are already going faster that way', () => {
    expect(capAdd(200, P.HIT_PUSH)).toBe(200);
    expect(capAdd(-200, -P.HIT_HOP)).toBe(-200);
  });

  it('still pushes against your momentum', () => {
    expect(capAdd(-50, P.HIT_PUSH)).toBe(P.HIT_PUSH - 50);
  });

  it('a hit from behind while running fast keeps your run speed', () => {
    arena(30);
    clearGear();
    player.invuln = 0;
    player.dex = 0; // no evasion: the dodge is not what's under test
    player.vx = 300;
    player.vy = 0;
    hurtPlayer(1, player.x - 20, 200);
    expect(player.vx).toBe(300);
    expect(player.vy).toBe(-P.HIT_HOP);
  });

  it('a Q keeps your footing for its whole move: the slide and the toss after it', () => {
    arena(30);
    clearGear();
    player.invuln = 0;
    cast('rush-toss');
    player.vx = 0; // the slide's own speed is not what's under test
    player.vy = 0;
    step(1); // mid-slide
    hurtPlayer(1, player.x - 20, 200);
    expect(player.vy).toBe(0); // no hop...
    expect(player.onGround).toBe(true); // ...and she stays on the ground
    player.invuln = 0;
    step(Math.round(useTime('rush-toss') / P.STEP)); // the toss has landed; this is the move's last 0.2s
    hurtPlayer(1, player.x - 20, 200);
    expect(player.vy).toBe(0);
    expect(player.onGround).toBe(true);
  });

  it('the Blitz build and the Dive\'s plunge do the same', () => {
    arena(30);
    clearGear();
    player.invuln = 0;
    player.ranks['electric-blitz'] = true;
    cast('electric-blitz');
    player.vy = 0;
    step(1); // she stands while the bolt builds
    hurtPlayer(1, player.x - 20, 200);
    expect(player.vy).toBe(0);
    player.invuln = 0;
    cast('talon-dive');
    player.vy = 0;
    step(1); // the coil, before the plunge takes over
    hurtPlayer(1, player.x - 20, 200);
    expect(player.vy).toBe(0);
  });

  it('the Aqua Barrier bubble holds your footing: hits still land, but never bump you (#1641)', () => {
    learn(30, 'fervor', 'aqua-barrier');
    clearGear();
    player.invuln = 0;
    player.dex = 0; // no evasion: the dodge is not what's under test
    stockFervor(11); // above the 10-stack threshold: the bubble is up
    player.vx = 0;
    player.vy = 0;
    const hp = player.hp;
    expect(hurtPlayer(1, player.x - 20, 200)).toBe(true); // it still lands...
    expect(player.hp).toBeLessThan(hp); // ...and still hurts
    expect(player.vx).toBe(0); // no push back...
    expect(player.vy).toBe(0); // ...and no hop off the ground
    expect(player.onGround).toBe(true); // she keeps her footing
  });
});

describe('1 damage mode (dev)', () => {
  afterEach(() => { dev.oneDamage = false; });

  it('shows a number for a hit you deal — the setting is the only off switch', () => {
    arena(10);
    const m = dummy(150);
    dev.oneDamage = true;
    game.dmgNums.length = 0;
    damage(m, 1);
    step(1); // the hit lands on its own beat
    expect(game.dmgNums.length).toBe(1);
    expect(game.dmgNums[0].v).toBe(1); // it reads the mode's damage
  });
});

describe('damage numbers', () => {
  // multi-hit damage numbers stack, one every NUM_GAP (1/8 s)
  function hitFourTimes(): Mob {
    arena(10);
    const m = dummy(150);
    game.dmgNums.length = 0;
    for (let i = 0; i < 4; i++) damage(m, 1, { more: i < 3 });
    return m;
  }


  it('a 4-hit attack plays 4 hit sounds, one as each number appears', () => {
    arena(10);
    const m = dummy(150);
    const thwack = vi.spyOn(sfx, 'mobHit');
    game.dmgNums.length = 0;
    damage(m, 1, { hits: 4 });
    step(1);
    const afterFirst = thwack.mock.calls.length;
    step(Math.ceil(0.5 / P.STEP));
    const afterAll = thwack.mock.calls.length;
    vi.restoreAllMocks();
    expect(afterFirst).toBe(1);
    expect(game.dmgNums.length).toBe(4);
    expect(afterAll).toBe(4);
  });

  it('after a pause, a new stack starts at the bottom, right away', () => {
    const m = hitFourTimes();
    step(Math.ceil(0.15 / P.STEP) + 120);
    game.dmgNums.length = 0;
    damage(m, 1);
    step(1); // the hit lands on its own beat
    expect(game.dmgNums[0].delay).toBe(0);
    // it rises a fraction of a pixel in the frame it appears, hence the tolerance
    expect(game.dmgNums[0].y).toBeCloseTo(m.y - 8, 0);
  });

  describe('a long stack', () => {
    // each cast owns its stack, and stacks have no height cap
    function twelveHitsThenANewCast(): Mob {
      arena(10);
      const m = dummy(150);
      game.dmgNums.length = 0;
      player.face = 1;
      for (let i = 0; i < 12; i++) damage(m, 1, { more: true, first: i === 0 });
      damage(m, 1, { more: true, first: true });
      step(1); // every cast's hits land on their own beat
      return m;
    }

    it('a new cast starts its own stack at the bottom, right away, while the last is still open', () => {
      const m = twelveHitsThenANewCast();
      const fresh = game.dmgNums[12];
      expect(fresh.y).toBeCloseTo(m.y - 8, 0); // it rises a fraction in its own frame
      expect(fresh.delay).toBe(0);
    });

  });
});

describe('knockback', () => {
  // A cast that lands an enemy into hitstun knocks it back half a tile — slid
  // away slowly over KNOCK_DUR instead of snapping, with no drift back toward
  // the player. A cast that lands inside the running stun neither refreshes
  // it nor moves the enemy, and the hits within one cast don't move it twice.
  // Bosses shrug it off.
  it('the cast that connects slides the enemy half a tile back, slowly', () => {
    arena(10);
    const m = dummy(150);
    const x0 = m.x;
    damage(m, 1);
    step(1); // the hit lands on its own beat: the knockback is armed
    expect(m.knock).toBe(KNOCKBACK); // the whole push is queued...
    expect(m.x).toBe(x0); // ...and hasn't moved it yet — no snap
    step(3); // part of the slide
    expect(m.x).toBeGreaterThan(x0); // it is moving back...
    expect(Math.abs(m.x - x0)).toBeLessThan(KNOCKBACK); // ...but not all at once
    step(Math.ceil(KNOCK_DUR / P.STEP)); // the slide runs its course
    expect(m.x).toBeCloseTo(x0 + KNOCKBACK, 6); // half a tile back, to the pixel
    expect(m.knock ?? 0).toBe(0);
  });

  it('a cast that lands inside the stun neither knocks nor refreshes', () => {
    arena(10);
    const m = dummy(150);
    damage(m, 1);
    step(1); // the hit lands: the push is armed, its slide starts next beat
    expect(m.knock).toBe(KNOCKBACK);
    damage(m, 1); // a second cast while the stun still runs
    step(1); // its hit lands inside the stun: no new push, the slide just runs on
    expect(m.knock ?? 0).toBeLessThan(KNOCKBACK);
    const hurtBefore = m.hurt!;
    step(2);
    expect(m.hurt!).toBeLessThan(hurtBefore); // ...and the stun was never refreshed
  });

  it('a multi-hit cast knocks it back once, not once per hit', () => {
    arena(10);
    const m = dummy(150);
    damage(m, 1, { hits: 4 });
    step(1); // the cast's first hit lands: the push is armed
    expect(m.knock).toBe(KNOCKBACK);
    step(3); // its slide runs, and the cast's second hit lands mid-slide
    expect(m.knock!).toBeLessThan(KNOCKBACK); // ...without re-arming the push
  });

  it('an enemy in the air takes no knockback, only the pop', () => {
    arena(10);
    const m = dummy(150);
    m.y = ground().y - 200;
    m.airTime = Infinity;
    const x0 = m.x;
    damage(m, 1);
    step(Math.ceil(KNOCK_DUR / P.STEP) + 2);
    expect(m.knock ?? 0).toBe(0);
    expect(m.x).toBe(x0);
  });

  it('bosses shrug it off', () => {
    arena(10);
    const m = dummy(150);
    m.boss = { act: 'windCharge', t: 5, cd: 5, air: false } as never; // winding up: stands still
    const x0 = m.x;
    damage(m, 1);
    step(1);
    expect(m.x).toBe(x0);
  });
});

describe('a midair cast', () => {
  // A cast's hits land one per NUM_GAP, so an airborne enemy takes a pop from
  // each of them rather than one for the whole cast (see damage and applyHit).
  it('a four-hit volley pops a launched enemy once per hit', () => {
    arena(10);
    const m = dummy(150);
    // launched, and well clear of the floor: it stays up until it lands (mobai)
    m.y = ground().y - 200;
    m.airTime = Infinity;
    m.vy = 0;
    damage(m, 1, { hits: 4 });
    const pops: number[] = [];
    for (let f = 1; f <= 20; f++) {
      step(1);
      // a pop is an exact assignment (vy = HIT_FLOAT_VY); gravity moves it off
      // that value on every frame in between, so this counts the pops
      if (m.vy === HIT_FLOAT_VY) pops.push(f);
    }
    expect(pops.length).toBe(4); // one per hit, on four separate frames
    expect(pops[3] - pops[0]).toBeGreaterThan(10); // spread over the cast's beats
    expect(m.airTime).toBeGreaterThan(0); // and it's still up there
  });
});

describe('getting hit (bumps you up and back, away from the enemy)', () => {
  function touchAnEnemy(): { x: number; hp: number } {
    arena(1, 120);
    player.invuln = 0;
    const m = dummy(player.x + 8);
    m.dmg = 1;    m.atkCd = 0;
    m.aggro = true;
    const before = { x: player.x, hp: player.hp };
    step(1);
    return before;
  }
  afterEach(() => {
    game.mobs.length = 0;
    player.invuln = 999;
  });

  it('touching an enemy hurts you, and bumps you up and back', () => {
    const before = touchAnEnemy();
    expect(player.hp).toBeLessThan(before.hp);
    expect(player.onGround).toBe(false);
    expect(player.vy).toBeLessThan(0);
    expect(player.vx).toBeLessThan(0); // away from the enemy, on your right
  });

  it('it is only a little bump: you land a little way back', () => {
    const before = touchAnEnemy();
    let peak = 0;
    for (let i = 0; i < 30 && !player.onGround; i++) {
      step(1);
      peak = Math.max(peak, ground().y - (player.y + player.h));
    }
    expect(player.onGround).toBe(true);
    expect(peak).toBeGreaterThan(3);
    expect(peak).toBeLessThan(16);
    expect(before.x - player.x).toBeGreaterThan(8);
    expect(before.x - player.x).toBeLessThan(50);
  });

  it('hit from behind, you are pushed the other way', () => {
    arena(1, 120);
    player.invuln = 0;
    player.dex = 0; // no evasion: the dodge is not what's under test
    hurtPlayer(1, player.x - 10, player.level);
    expect(player.vx).toBeGreaterThan(0);
  });

  it('a hit from no particular place (a status tick) does not move you', () => {
    arena(1, 120);
    player.invuln = 0;
    hurtPlayer(1);
    expect(player.vx).toBe(0);
    expect(player.onGround).toBe(true);
  });
});

describe('damage growth (attack is the weapon watt × DEX)', () => {
  /** A Garden Snail spawned where you are; returns its damage. */
  function enemyDamage(type = SNAIL): number {
    game.mobs.length = 0;
    spawnMob({ x: 100, y: ground().y, types: [type.n] } as never, type);
    return game.mobs[0].dmg;
  }
  afterEach(() => gotoPlace(START));

  it('a Lv.1 archer starts at 50 attack: a 5-watt bow × 10 DEX', () => {
    arena(1);
    expect(player.war).toBeCloseTo(50, 9);
    // the bow's watt is the level term: the Lv.20 Bolters are worth ~8.89
    player.level = 20; // the Lv.20 goes on at its own level (#1629)
    equip(gearFor('weapon', 20));
    wear(0); // they want 10 VIT, the start, and go on from the grid
    unequip('offhand'); // one hand bare: a lone weapon reads its full watt (#901)
    expect(player.war).toBeCloseTo(8.89 * 10, 0);
  });

  it('a Lv.1 enemy hits for 50-100% of its base damage', () => {
    arena(1);
    const max = LV_1_DMG * (CRAB.dmg / 3);
    const dmg = enemyDamage(CRAB);
    expect(dmg).toBeGreaterThanOrEqual(Math.round(max * 0.5));
    expect(dmg).toBeLessThanOrEqual(Math.round(max));
  });

  it('a higher-floor enemy hits for 50-100% of its own level\'s damage', () => {
    arena(1);
    gotoPlace({ path: 'woods', floor: 2 });
    const growth = (LV_100_DMG / LV_1_DMG) ** ((SNAIL.lvl - 1) / LEVEL_SPAN);
    const max = LV_1_DMG * growth * (SNAIL.dmg / 3);
    const dmg = enemyDamage();
    expect(dmg).toBeGreaterThanOrEqual(Math.round(max * 0.5));
    expect(dmg).toBeLessThanOrEqual(Math.round(max));
  });
});

describe('LUK (2% crit chance a point, capped at 100%, the rest goes to crit damage)', () => {
  beforeEach(() => {
    arena(20);
    player.stats.wis = 0;
    recalcStats();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    player.stats.wis = 0;
    recalcStats();
  });

  it('crits start at 15%, and each point adds 2%', () => {
    expect(critChance()).toBeCloseTo(0.15, 9);
    player.stats.wis = 10;
    expect(critChance()).toBeCloseTo(0.35, 9);
  });

  it('the base 15% counts toward the cap, so 43 points fills it', () => {
    player.stats.wis = 43;
    expect(critChance()).toBe(1);
  });

  it('crits hit for 2x below the cap', () => {
    player.stats.wis = 10;
    expect(critMult()).toBe(2);
  });

  it('48 LUK is 11% past the cap', () => {
    player.stats.wis = 48;
    expect(critOverflow()).toBeCloseTo(0.11, 9);
  });

  it('crit chance past the cap turns into crit damage: 48 LUK crits for 2.11x', () => {
    player.stats.wis = 48;
    expect(critMult()).toBeCloseTo(2.11, 9);
  });

  it('Fervor adds 1% crit chance a stack', () => {
    player.fervor = 4;
    expect(critChance()).toBeCloseTo(0.19, 9);
    player.fervor = 0;
  });

  it('Fervor stacks feed crit damage past the cap too: 43 LUK and 6 stacks crit for 2.07x', () => {
    player.stats.wis = 43;
    player.fervor = 6;
    expect(critMult()).toBeCloseTo(2.07, 9);
    player.fervor = 0;
  });

  it('a crit lands that multiplier: 60 LUK is 35% past the cap, so 2 + 0.35 = 2.35', () => {
    const m = dummy(140);
    m.level = 20;
    // the same roll for both hits: under 15% it is no crit at 0 LUK; at 60 LUK every hit crits
    vi.spyOn(Math, 'random').mockReturnValue(0.2);
    player.stats.wis = 0;
    damage(m, 1);
    step(1); // the hit lands on its own beat
    const plain = 1e6 - m.hp;
    player.stats.wis = 60;
    m.hp = 1e6;
    damage(m, 1);
    step(1);
    const crit = 1e6 - m.hp;
    expect(crit / plain).toBeGreaterThan(2.35 * 0.99);
    expect(crit / plain).toBeLessThan(2.35 * 1.01);
  });
});

describe('the stun bonus (Crystal Tide and Electric Blitz, #1355)', () => {
  afterEach(() => vi.restoreAllMocks());

  /** The damage one hit deals with every roll fixed: it connects (a 0.2 roll
   *  beats the 10% glance an even match leaves, #1028), does not crit, and
   *  rolls the same variance each time, so two hits differ only by the bonus
   *  under test. */
  const oneHit = (m: Mob, opts: DamageOpts = {}): number => {
    m.hp = 1e6;
    vi.spyOn(Math, 'random').mockReturnValue(0.2); // lands and does not crit
    damage(m, 100, opts);
    step(1); // the hit lands on its own beat
    vi.restoreAllMocks();
    return 1e6 - m.hp;
  };

  it('a stunned enemy takes 30% more from a skill that carries the bonus', () => {
    arena(10);
    const m = dummy(140);
    m.level = 10; // an even match: a 0.2 roll beats its 10% glance
    m.stun = 5;   // stunned well past the hit's beat
    const plain = oneHit(m);
    const bonus = oneHit(m, { stunBonus: true });
    expect(bonus / plain).toBeCloseTo(1.3, 1);
  });

  it('the bonus needs the stun: an unstunned enemy takes the same either way', () => {
    arena(10);
    const m = dummy(140);
    m.level = 10;
    m.stun = 0;
    const plain = oneHit(m);
    const bonus = oneHit(m, { stunBonus: true });
    expect(bonus).toBe(plain);
  });
});

describe('the burn bonus (Bolt Flurry pays off Ember Rain, #1385)', () => {
  afterEach(() => vi.restoreAllMocks());

  /** The damage one hit deals with every roll fixed, as the stun bonus's. */
  const oneHit = (m: Mob, opts: DamageOpts = {}): number => {
    m.hp = 1e6;
    vi.spyOn(Math, 'random').mockReturnValue(0.2); // lands and does not crit
    damage(m, 100, opts);
    step(1); // the hit lands on its own beat
    vi.restoreAllMocks();
    return 1e6 - m.hp;
  };

  it('a burning enemy takes 30% more from a skill that carries the bonus', () => {
    arena(10);
    const m = dummy(140);
    m.level = 10; // an even match: a 0.2 roll beats its 10% glance
    applyStatus(m, 'burn', { dur: 5 });
    const plain = oneHit(m);
    const bonus = oneHit(m, { burnBonus: true });
    expect(bonus / plain).toBeCloseTo(1.3, 1);
  });

  it('the bonus needs the burn: an unburnt enemy takes the same either way', () => {
    arena(10);
    const m = dummy(140);
    m.level = 10;
    const plain = oneHit(m);
    const bonus = oneHit(m, { burnBonus: true });
    expect(bonus).toBe(plain);
  });
});

describe('a miss against you', () => {
  afterEach(() => vi.restoreAllMocks());

  function missAHighLevelEnemy(): void {
    arena(20);
    player.invuln = 0;
    player.invulnQuiet = false;
    game.dmgNums.length = 0;
    const m = dummy(140);
    m.level = 35; // 15 levels above you: a sure miss
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    damage(m, 1);
    step(1); // the miss lands on its own beat
  }


  it('grants a few i-frames without the flashing sprite, ticking down like a hit\'s', () => {
    missAHighLevelEnemy();
    expect(player.invuln).toBeGreaterThan(0);
    expect(player.invuln).toBeLessThanOrEqual(MISS_IFRAMES);
    expect(player.invulnQuiet).toBe(true);
    step(1);
    expect(player.invuln).toBeLessThan(MISS_IFRAMES);
  });
});

describe('the enemy you are hitting (the HUD names it)', () => {
  beforeEach(() => arena(1));

  it('is the closest one the Z slot reaches, the same one its volley takes', () => {
    const near = dummy(140), far = dummy(170);
    expect(shotBox()).toEqual([near]); // the bar under the mob reads this mob
    expect(shotBox(2)).toEqual([near, far]); // and a multi-target shot takes them nearest first
  });

  it('is nobody once they are past the shot\'s reach', () => {
    dummy(100 + P.SHOT_REACH + 10);
    expect(shotBox()).toEqual([]);
  });

  it('is the only one whose bar carries its name', () => {
    const near = dummy(140), far = dummy(170);
    near.barT = far.barT = 1; // both bars are showing
    expect(near.name).toBe('Garden Snail');
    expect(shotBox(1)).toEqual([near]); // and only this bar draws it
  });
});

// How she looks while a hit's i-frames run out (see src/drawentities.ts).
describe('the invulnerability blink', () => {
  beforeEach(() => {
    release();
    arena();
    player.invulnQuiet = false;
  });

  it('steps between see-through and opaque every eighth of a second', () => {
    player.invuln = HIT_IFRAMES;
    expect(invulnAlpha()).toBe(HIT_ALPHA); // it starts see-through
    player.invuln = HIT_IFRAMES - BLINK_STEP;
    expect(invulnAlpha()).toBe(1); // an eighth of a second on, opaque
    player.invuln = HIT_IFRAMES - BLINK_STEP * 2;
    expect(invulnAlpha()).toBe(HIT_ALPHA); // and back again the next
    player.invuln = BLINK_STEP / 2;
    expect(invulnAlpha()).toBe(HIT_ALPHA); // ...and it keeps going to the end
  });

  it('is not a blink at all for a dodged attack', () => {
    player.invuln = HIT_IFRAMES;
    player.invulnQuiet = true;
    expect(invulnAlpha()).toBe(1);
  });
});
