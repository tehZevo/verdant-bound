import { afterEach, describe, expect, it } from 'vitest';
import { arena, dummy, release, step, tap } from './helpers';
import { P } from '../src/config';
import { setKey } from '../src/input';
import { game, player } from '../src/state';
import { localPose } from '../src/net';
import { archerFrameIndex, galeStretch } from '../src/archer';
import { castSince } from '../src/drawentities';

// Gale Stream: holding Z after a Double Shot streams arrows into the closest enemy.

/** Frames for a held Z's first shot to play out, so the stream starts. */
const UNTIL_STREAMING = Math.ceil(0.6 / P.STEP) + 2;

/** A Lv.60 archer with Gale Stream, holding Z until the stream is running. */
function startStream(): void {
  arena(60);
  player.ranks['gale-stream'] = true;
  setKey('double-shot', true);
  step(UNTIL_STREAMING);
}

/** Jump while streaming (which makes the dodge roll). */
function jump(): void {
  setKey('jump', true);
  step(1);
  setKey('jump', false);
}

afterEach(() => release());

describe('Gale Stream', () => {
  it('without it, holding Z fires just the one Double Shot', () => {
    arena(60);
    const m = dummy(150);
    setKey('double-shot', true);
    step(31);
    const once = m.hpMax - m.hp;
    step(30);
    expect(m.hpMax - m.hp).toBe(once);
    expect(player.rapid.on).toBe(false);
  });

  it('a held Z shot arms the stream, which starts once the shot\'s cast is over', () => {
    arena(60);
    player.ranks['gale-stream'] = true;
    dummy(150);
    setKey('double-shot', true);
    step(1);
    expect(player.rapid.armed).toBe(true);
    expect(player.rapid.on).toBe(false);
    step(UNTIL_STREAMING - 1);
    expect(player.rapid.on).toBe(true);
  });

  it('keeps hitting the closest enemy only, about GALE_RATE shots a second (1 MP each)', () => {
    arena(60);
    player.ranks['gale-stream'] = true;
    const near = dummy(150);
    const far = dummy(220);
    setKey('double-shot', true);
    step(UNTIL_STREAMING);
    const nearHp = near.hp, farHp = far.hp;
    step(Math.round(1 / P.STEP)); // one second of streaming
    expect(near.hp).toBeLessThan(nearHp);
    expect(far.hp).toBe(farHp);
  });

  it('you can walk backward while streaming, still facing (and firing) ahead', () => {
    startStream();
    dummy(player.x + 50);
    const x = player.x;
    setKey('left', true);
    step(15);
    expect(player.x).toBeLessThan(x - 10);
    expect(player.face).toBe(1);
    expect(player.rapid.on).toBe(true);
  });

  it('letting go of Z ends it', () => {
    startStream();
    setKey('double-shot', false);
    step(1);
    expect(player.rapid.on).toBe(false);
    expect(player.rapid.armed).toBe(false);
  });

  it('running out of MP ends it', () => {
    startStream();
    dummy(150);
    step(1);
    player.mp = 0;
    step(3);
    expect(player.rapid.on).toBe(false);
  });
});

describe('the one-two on every Gale shot (#1383)', () => {
  it('the stream carries the gale cast, drawn as the shoot pose', () => {
    startStream();
    dummy(150);
    step(2);
    expect(player.cast).toBe('gale');
    expect(localPose()).toBe('shoot');
  });

  it('each shot\'s clock is stretched to the full cycle and resets on the next', () => {
    startStream();
    dummy(150);
    let resets = 0, sawLastFrame = false, prev = -1;
    for (let i = 0; i < Math.round(0.5 / P.STEP); i++) {
      step(1);
      const since = castSince();
      if (since < prev) resets += 1; // the next shot's clock starts over
      prev = since;
      if (archerFrameIndex('shoot', 4, 0, since) === 3) sawLastFrame = true;
    }
    expect(resets).toBeGreaterThanOrEqual(2); // several shots went off...
    expect(sawLastFrame).toBe(true); // ...and one ran the whole one-two to its last frame
  });

  it('a shot covers exactly the four-frame cycle, at any Haste', () => {
    // A shot runs for 1/(GALE_RATE x Haste) real seconds and its cast clock
    // runs at Haste, so a shot always covers 1/GALE_RATE of clock time —
    // stretched to exactly the cycle, the frames stepping in order (#1383).
    // Sampled finer than the sim tick: four samples per frame hold.
    for (const haste of [1, 1.25, 1.5]) {
      const interval = 1 / (P.GALE_RATE * haste);
      const frames: number[] = [];
      for (let i = 0; i < 16; i++) {
        const t = (i * interval) / 16;
        frames.push(archerFrameIndex('shoot', 4, 0, galeStretch('gale', t * haste)));
      }
      expect(frames[0]).toBe(0);
      expect([...new Set(frames)].sort()).toEqual([0, 1, 2, 3]);
      for (let i = 1; i < frames.length; i++) {
        expect(frames[i]).toBeGreaterThanOrEqual(frames[i - 1]); // raise, fire, lower: no jitter
      }
    }
  });

  it('every other cast keeps the plain one-two clock', () => {
    expect(galeStretch('shoot', 0.2)).toBe(0.2);
    expect(galeStretch('barrage', 0.25)).toBe(0.25);
    expect(galeStretch(null, 0.3)).toBe(0.3);
  });
});

describe('the dodge roll (a Jump while streaming)', () => {
  it('shows the roll pose', () => {
    startStream();
    jump();
    expect(localPose()).toBe('roll');
  });

  it('is invulnerable, in its dive pose', () => {
    startStream();
    jump();
    expect(player.invuln).toBeGreaterThan(0);
    expect(player.invuln).toBeLessThanOrEqual(P.ROLL_INVULN);
    expect(player.diving).toBeTruthy();
    expect(player.rolling).toBe(true);
  });

  it('turns the stream round: it fires the other way, and you face it', () => {
    startStream();
    expect(player.rapid.face).toBe(1);
    setKey('right', true);
    jump();
    expect(player.rapid.face).toBe(-1);
    expect(player.face).toBe(-1);
  });

  it('you can\'t Glide out of it', () => {
    startStream();
    player.ranks['feather-step'] = true;
    jump();
    const mp = player.mp;
    tap('d');
    expect(player.cast !== 'jump' || player.mp === mp).toBe(true);
  });

  it('ends on its own (no rush slide or strike), and the stream keeps going', () => {
    startStream();
    const x = player.x;
    setKey('right', true);
    jump();
    setKey('right', false);
    step(30); // the hop lands
    expect(player.rolling).toBe(false);
    expect(player.diving).toBeFalsy();
    expect(player.rush.t).toBeLessThanOrEqual(0);
    expect(player.x).toBeGreaterThan(x);
    expect(player.face).toBe(-1);
    expect(player.rapid.on).toBe(true);
  });

  it('deals no damage, even rolling onto an enemy', () => {
    startStream(); // on an empty floor
    player.rapid.t = 99; // hold the stream's next shot off, so only the roll could hurt
    const m = dummy(player.x + 20);
    setKey('right', true);
    jump();
    expect(player.rolling).toBe(true);
    step(30);
    expect(m.hp).toBe(m.hpMax);
    expect(game.fx.some((f) => f.type === 'diveLand')).toBe(false);
  });

  it('lands at full speed: touchdowns keep every bit of momentum', () => {
    startStream();
    setKey('right', true);
    jump(); // the roll starts: ROLL_VX to the right
    let landed = false, before = 0;
    for (let i = 0; i < 60 && !landed; i++) {
      before = player.vx;
      step(1);
      landed = player.onGround;
    }
    expect(landed).toBe(true);
    expect(player.rolling).toBe(false);
    // the roll's touchdown keeps its speed (the air frame's 0.995 aside), to
    // skid out on — no cut on any landing any more
    expect(player.vx).toBeCloseTo(before * 0.995, 2);
    release();
  });
});

describe('which way the dodge roll goes', () => {
  /** Stream to the left, then roll holding `hold`. Returns which way you rolled
   *  (1 right, -1 left), which way the stream fires, and its shots in each tenth of a second. */
  function roll(hold: 'left' | 'right' | null): { rolled: number; fires: number; shots: number[] } {
    arena(60);
    player.ranks['gale-stream'] = true;
    setKey('left', true); // face (and shoot) left
    step(1);
    setKey('left', false);
    setKey('double-shot', true);
    step(UNTIL_STREAMING);
    const x = player.x;
    if (hold) setKey(hold, true);
    jump();
    const fires = player.rapid.face;
    const shots: number[] = [];
    for (let i = 0; i < 9; i++) {
      const mp = player.mp;
      step(3);
      shots.push(mp - player.mp);
    }
    release();
    step(20);
    return { rolled: Math.sign(player.x - x), fires, shots };
  }

  it('holding nothing, it rolls away from where you face (and keeps shooting that way)', () => {
    const r = roll(null);
    expect(r.rolled).toBe(1);
    expect(r.fires).toBe(-1);
  });

  it('holding left: roll left, shoot right', () => {
    const r = roll('left');
    expect(r.rolled).toBe(-1);
    expect(r.fires).toBe(1);
  });

  it('holding right: roll right, keep shooting left', () => {
    const r = roll('right');
    expect(r.rolled).toBe(1);
    expect(r.fires).toBe(-1);
  });

  it('the stream holds fire through the roll\'s 0.5s use, then picks up', () => {
    const { shots } = roll(null);
    expect(shots.slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(shots.slice(5).some((n) => n > 0)).toBe(true);
  });
});
