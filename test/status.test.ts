import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { arena, climb, dummy, ground, release, step } from './helpers';
import { damage } from '../src/combat';
import { MOB_TYPES, P } from '../src/config';
import { setKey } from '../src/input';
import { game, gotoPlace, player } from '../src/state';
import { applyStatus, CHILL_SLOW, hasStatus, mobDotHit, mobStatus, slowFactor, STATUS, updateStatus } from '../src/status';

const type = (n: string) => MOB_TYPES.find((m) => m.n === n)!;

describe('status effects', () => {
  beforeEach(() => {
    arena();
    player.invuln = 0;
    player.hp = player.hpMax = 1000;
  });
  afterEach(() => {
    player.effects.length = 0;
    game.mobs = [];
    release();
  });

  describe('poison', () => {
    it('is one effect, and a second dose only refreshes it', () => {
      applyStatus(player, 'poison');
      applyStatus(player, 'poison');
      expect(player.effects.length).toBe(1);
      expect(player.effects[0].t).toBe(STATUS.poison.dur); // the full 10s again
    });

    it('ticks each second for the hit its dose carries', () => {
      applyStatus(player, 'poison', { hit: 7 });
      updateStatus(player, 1.01);
      expect(1000 - player.hp).toBe(7);
    });

    it('a mob\'s dose ticks for 10% of its attack', () => {
      const m = dummy(100);
      m.dmg = 250;
      expect(mobDotHit(m)).toBe(25);
    });

    it('a weak mob\'s dose still ticks for at least 1', () => {
      const m = dummy(100);
      m.dmg = 3;
      expect(mobDotHit(m)).toBe(1);
    });

    it('a dose with its own rate ticks at that rate on an enemy', () => {
      const m = dummy(100);
      m.training = false;
      const hp = m.hp;
      applyStatus(m, 'poison', { dot: 1 });
      updateStatus(m, 1.01, m);
      expect(hp - m.hp).toBe(Math.max(1, Math.round(player.war)));
    });

    it('never takes you below 1 HP', () => {
      applyStatus(player, 'poison', { hit: 50 });
      player.hp = 2;
      updateStatus(player, 1.01);
      expect(player.hp).toBe(1);
    });

    it('wears off', () => {
      applyStatus(player, 'poison');
      updateStatus(player, STATUS.poison.dur + 1.01);
      expect(player.effects.length).toBe(0);
    });
  });

  describe('chill', () => {
    function walkSpeedAfterHalfASecond(): number {
      player.x = 100;
      player.vx = 0;
      player.y = ground().y - player.h;
      player.onGround = true;
      setKey('right', true);
      step(30);
      release();
      return player.vx;
    }

    it('slows you down', () => {
      applyStatus(player, 'chill');
      expect(slowFactor(player)).toBe(CHILL_SLOW);
    });

    it('a chilled walk is slower', () => {
      const free = walkSpeedAfterHalfASecond();
      applyStatus(player, 'chill');
      const chilled = walkSpeedAfterHalfASecond();
      expect(chilled).toBeGreaterThan(0);
      expect(chilled).toBeLessThan(free * 0.9);
    });
  });

  it('a floor mixes the mobs that carry an element with the ones that don\'t', () => {
    gotoPlace({ path: 'grotto', floor: 1 });
    // the Grotto's spores and toadstools poison; its mushrooms and ruins are plain
    expect(mobStatus(type('Spore Puff'))).toBe('poison');
    expect(mobStatus(type('Toadstool'))).toBe('poison');
    expect(mobStatus(type('Mushling'))).toBeUndefined();
    expect(mobStatus(type('Ruin Guardian'))).toBeUndefined();
  });

  it('a third of the roster names an element the game knows', () => {
    const withOne = MOB_TYPES.filter((m) => m.status);
    expect(withOne.length).toBe(17);
    expect(withOne.filter((m) => !STATUS[m.status!]).map((m) => m.n)).toEqual([]);
  });

  it('burn hurts an enemy each second, and can finish it', () => {
    const m = dummy(200, 30);
    applyStatus(m, 'burn');
    player.war = 100;
    game.mobs = [m];
    step(Math.ceil(1.05 / P.STEP));
    expect(game.mobs).not.toContain(m);
  });

  it('your hits don\'t inflict the area\'s element (enemies\' contact hits do)', () => {
    gotoPlace({ path: 'riverbank', floor: 1 });
    game.mobs = [];
    game.floor.spawns = [];
    const m = dummy(200);
    for (let i = 0; i < 40; i++) damage(m, 0.01);
    expect(m.effects?.length ?? 0).toBe(0);
  });

  it('your effects clear on a new floor', () => {
    applyStatus(player, 'burn');
    gotoPlace(climb(1));
    expect(player.effects.length).toBe(0);
  });
});
