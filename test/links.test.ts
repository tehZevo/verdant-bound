import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dummy, learn, linksOpen, release, step, stockFervor, tap } from './helpers';
import { appliedDamage, bubbleUp, critChance } from '../src/combat';
import { useTime } from '../src/castrules';
import { P, SKILLS } from '../src/config';
import { PLAYER_DEATH_T } from '../src/deaths';
import { setKey } from '../src/input';
import { linkable, linkHeld } from '../src/links';
import { CASTS } from '../src/skillcasts';
import { game, player } from '../src/state';
import { applyStatus } from '../src/status';
import type { SkillKey } from '../src/types';

// A link: a skill pressed while another's animation plays is kept (buffered)
// and fires the moment that animation ends, skipping its recovery.

/** Step until a buffered press has fired (or 30 frames pass). */
function untilQueuedFires(): number {
  let frames = 0;
  while (player.casting.queued && frames < 30) {
    step(1);
    frames++;
  }
  return frames;
}

/** Jump and be in the air (8 frames up). */
function jump(frames = 8): void {
  tap('c');
  step(frames);
}

/** Rush Toss, then Skyward Assault off it, a few frames into its hover. */
function intoAssaultHover(): void {
  tap('q');
  linksOpen();
  tap('w');
  step(3);
}

afterEach(() => release());

describe('every active skill has a cast', () => {
  it('(no skill is missing one)', () => {
    const missing = (Object.keys(SKILLS) as SkillKey[]).filter((k) => !SKILLS[k].passive && !CASTS[k]);
    expect(missing).toEqual([]);
  });
});

describe('links read off the cast you are in, and nothing else', () => {
  beforeEach(() => { learn(20, 'trefoil-tempest'); stockFervor(); });

  it('no cast, no links', () => {
    expect(player.linkFrom).toBe(null);
    expect(linkable('talon-dive')).toBe(false);
  });

  it('a cast is what links read off', () => {
    tap('r');
    expect(player.linkFrom).toBe('trefoil-tempest');
    expect(linkable('talon-dive')).toBe(true);
  });

  it('once the cast ends, a press is a normal cast', () => {
    tap('r');
    step(40); // the storm and its recovery are over
    expect(player.linkFrom).toBe(null);
  });

  it('a respawn starts with no links', () => {
    tap('r');
    player.hp = 0;
    step(1 + Math.ceil(PLAYER_DEATH_T / P.STEP));
    tap('z'); // revive
    expect(player.linkFrom).toBe(null);
  });
});

describe('buffering', () => {
  it('a buffered skill fires the way you hold when it fires, not when you pressed it', () => {
    learn(20, 'rush-toss');
    dummy(150);
    setKey('left', true);
    tap('q');
    step(1); // the first rush slides left...
    setKey('left', false);
    setKey('right', true);
    tap('q'); // ...and the next is buffered while Right is held
    untilQueuedFires(); // the first rush ends and the buffered one fires
    step(1); // ...and starts moving
    expect(player.face).toBe(1);
    expect(player.vx).toBeGreaterThan(0);
  });
  it('a skill buffered during a Feather Step follows the direction you turn to', () => {
    learn(20, 'feather-step');
    jump();
    setKey('left', true);
    tap('d'); // the glide starts, facing left...
    step(1); // ...and is mid-use
    tap('z'); // ...so the shot is buffered, facing left
    setKey('left', false);
    setKey('right', true); // and she turns round while it waits
    untilQueuedFires(); // the glide ends and the buffered shot fires
    expect(player.face).toBe(1);
  });
  it('a skill pressed during a recovery fires the way you hold, not the stale facing', () => {
    learn(20, 'double-shot', 'rush-toss');
    dummy(150);
    player.face = 1;
    tap('z'); // a shot to the right...
    while (player.casting.useT > 0) step(1); // ...into its recovery
    expect(player.casting.recoverT).toBeGreaterThan(0);
    setKey('left', true);
    step(1);
    expect(player.face).toBe(1); // holding Left doesn't turn her during the recovery
    tap('q'); // but the rush it links into goes left
    step(1);
    expect(player.face).toBe(-1);
    expect(player.vx).toBeLessThan(0);
  });
});

describe("the rush's toss phase", () => {
  /** Frames of Rush Toss's slide (its use time). */
  const slideFrames = (): number => Math.round(useTime('rush-toss') / P.STEP);
  /** Frames of the toss that follows it. */
  const tossFrames = (): number => Math.round(P.TOSS_T / P.STEP);

  it('the slide is the use time, the toss is its own 0.2s, then the move ends', () => {
    learn(20, 'rush-toss', 'rising-arrows');
    const m = dummy(130);
    tap('q'); // the frame the cast starts
    expect(player.casting.useT).toBeCloseTo(useTime('rush-toss') + P.TOSS_T - P.STEP, 9);
    step(slideFrames() - 3); // mid-slide
    expect(m.airTime).toBe(0); // nothing is launched during the slide
    step(3); // ...and the slide's use time ends
    expect(m.airTime).toBeGreaterThan(0); // the toss lands here
    expect(player.castT).toBeGreaterThan(0); // and its animation plays on
    tap('w'); // Rising Arrows, pressed during the toss
    expect(player.casting.queued).toBe('rising-arrows');
    expect(player.castT).toBeGreaterThan(0); // it waits out the rest of the toss
    linksOpen();
    step(1); // the buffered press fires on the frame after the cast ends
    expect(player.casting.queued).toBe(null); // and fires as the move ends
    expect(player.casting.key).toBe('rising-arrows');
  });

  it('a buffered link fires 0.2s after the toss, not along with it', () => {
    learn(20, 'rush-toss', 'rising-arrows');
    const m = dummy(130);
    tap('q');
    setKey('rising-arrows', true); // buffered during the slide
    step(1);
    setKey('rising-arrows', false);
    expect(player.casting.queued).toBe('rising-arrows');
    step(slideFrames() - 1); // just past the slide's use time
    expect(m.airTime).toBeGreaterThan(0); // the toss lands there...
    expect(player.casting.queued).toBe('rising-arrows'); // ...and the link is still buffered
    linksOpen();
    step(1);
    expect(player.casting.key).toBe('rising-arrows'); // so it fires once the toss is done
  });

  it('a link off the toss keeps the rush\'s direction, wherever you hold', () => {
    learn(20, 'rush-toss', 'rising-arrows');
    player.face = -1; // the rush goes left
    dummy(130);
    tap('q');
    setKey('rising-arrows', true); // buffered, with Right held
    setKey('right', true);
    step(1);
    setKey('rising-arrows', false);
    linksOpen();
    step(1); // the buffered press fires as the move ends
    expect(player.casting.key).toBe('rising-arrows');
    expect(player.face).toBe(-1); // the volley goes the way the rush travelled
  });

  it('the rush hits for its advertised damage and the toss adds one hit at 100%', () => {
    learn(20, 'rush-toss');
    player.war = 100; // a round attack stat: the scoop is this × the skill's row
    const m = dummy(130); // one the slide runs into and picks up
    vi.spyOn(Math, 'random').mockReturnValue(1); // no crit, full variance (the 0.7-1 roll tops out at 1)
    const hit = Math.round(appliedDamage(SKILLS['rush-toss'].dmg / 100)); // the scoop: 80% of your attack
    const toss = Math.round(appliedDamage(1)); // the toss: 100% of your attack, one hit, whatever the row says (#1387)
    tap('q'); // the frame the cast starts
    step(slideFrames() - 3); // mid-slide: the scoop has landed
    expect(m.hp).toBe(1e6 - hit);
    step(3); // the slide's use time ends, and the toss strikes
    expect(m.hp).toBe(1e6 - hit - toss); // one hit on top, at the uniform 100%
    vi.restoreAllMocks();
  });

  it('an empty slide still plays the full toss', () => {
    learn(20, 'rush-toss');
    tap('q'); // nothing in range to carry
    step(slideFrames()); // the slide's use time is done
    expect(player.castT).toBeGreaterThan(0); // the toss is still playing
    step(tossFrames());
    expect(player.castT).toBeLessThanOrEqual(0); // and the move is over with the toss
  });

  it('turning mid-slide leaves the carry and its toss on the charge\'s side', () => {
    learn(20, 'rush-toss');
    player.face = -1; // the slide goes the way you're facing
    const m = dummy(player.x - 30); // one the slide runs into and picks up
    tap('q'); // the frame the cast starts
    step(slideFrames() - 4); // mid-slide
    setKey('right', true); // turned round, with the slide still running
    step(1);
    expect(player.face).toBe(-1); // the slide keeps its direction...
    expect(m.x).toBeLessThan(player.x); // ...and so does the carried enemy riding it
    step(3); // the slide's use time ends, and its toss lands
    expect(m.airTime).toBeGreaterThan(0); // tossed, on the side the rush was travelling
    expect(m.x).toBeLessThan(player.x);
  });
});

describe('Electric Blitz', () => {
  beforeEach(() => {
    learn(20, 'rush-toss', 'electric-blitz', 'talon-dive');
    player.blitz.charges = P.BLITZ_MAX;
    dummy(150);
  });

  it('a second blitz pressed during the first (with a charge banked) fires as soon as it clears', () => {
    tap('q');
    expect(linkable('electric-blitz')).toBe(true);
    tap('q'); // pressed mid-animation: buffered, not dropped
    expect(player.casting.queued).toBe('rush-toss');
    untilQueuedFires(); // fires as the first blitz's use time ends
    expect(player.blitz.charges).toBe(P.BLITZ_MAX - 2);
    expect(player.cast).toBe('rush');
    expect(player.linkFrom).toBe('electric-blitz'); // links now read off the chained blitz
    expect(player.castT).toBeGreaterThan(0.3);
  });

  it('Talon Dive links into it once the landing rush\'s use time ends', () => {
    jump();
    tap('q');
    step(10); // the windup and the plunge, as the landing rush starts
    expect(linkable('electric-blitz')).toBe(true);
    expect(linkHeld('electric-blitz')).toBe(true);
    linksOpen();
    expect(linkHeld('electric-blitz')).toBe(false);
    const charges = player.blitz.charges;
    tap('q');
    step(1);
    expect(player.blitz.charges).toBe(charges - 1);
    expect(player.cast).toBe('rush');
  });
});

describe('Talon Dive into Crystal Tide', () => {
  it('E pressed mid-dive queues Crystal Tide, which fires once the dive lands', () => {
    learn(20, 'rush-toss', 'talon-dive', 'crystal-tide', 'ember-rain');
    jump();
    tap('q');
    step(4); // still in the air, coiling or plunging
    expect(player.onGround).toBe(false);
    tap('e');
    expect(player.casting.queued).toBe('crystal-tide');
    untilQueuedFires();
    expect(player.onGround).toBe(true);
    expect(player.casting.key).toBe('crystal-tide');
    expect(player.linkFrom).toBe('crystal-tide');
  });
});

describe('the link cooldown shave', () => {
  it('a link off a Dive shaves the Q.air slot the Dive actually cools on', () => {
    learn(20, 'rush-toss', 'talon-dive', 'crystal-tide', 'ember-rain');
    dummy(150);
    jump();
    tap('q');
    expect(player.cd['rush-toss.air']).toBe(2); // the Dive's timer lives on Q.air...
    step(4);
    tap('e'); // Crystal Tide links off the dive, once it lands
    untilQueuedFires();
    // The link shaves a second off that slot (not off a 'talon-dive' one, which
    // nothing reads), so the combo brings the Dive back early.
    expect(player.cd['rush-toss.air']).toBeLessThan(1); // and it shaves this one
  });

  it('a linked Feather Step leaves the cooldowns whole', () => {
    learn(20, 'feather-step');
    jump();
    tap('d');
    step(1); // the first step is mid-use, so a second one links off it
    player.cd['rush-toss.air'] = 5; // a launcher for the link to shave
    tap('d');
    untilQueuedFires();
    // Feather Step is exempt from the shave, so the launcher comes back whole.
    expect(player.cd['rush-toss.air']).toBeGreaterThan(4);
  });

  it('a link shaves a second off Trefoil Tempest\'s cooldown', () => {
    learn(20, 'trefoil-tempest', 'double-shot');
    dummy(150);
    stockFervor();
    tap('r'); // the storm starts, with its cooldown
    step(6); // mid-cast, while the link is still open...
    player.cd['trefoil-tempest'] = 5; // ...a known remainder for the link to shave
    tap('z'); // Double Shot links off the storm
    untilQueuedFires();
    // The shave cuts into the remainder, so the combo brings the storm back early.
    expect(player.cd['trefoil-tempest']).toBeLessThan(4);
  });
});

describe('a chained Q carries instead of tossing', () => {
  /** Rush Toss into a buffered Electric Blitz, with the enemy just ahead. */
  function rushIntoBlitz(): ReturnType<typeof dummy> {
    learn(20, 'rush-toss', 'electric-blitz');
    player.blitz.charges = P.BLITZ_MAX;
    const m = dummy(130);
    tap('q');
    tap('q'); // buffered: the blitz chains off the rush
    return m;
  }

  it('the first rush does not toss the enemy', () => {
    const m = rushIntoBlitz();
    untilQueuedFires();
    expect(m.airTime).toBe(0);
  });

  it('the chained rush carries the enemy on', () => {
    const m = rushIntoBlitz();
    untilQueuedFires();
    const carried = player.rush.carry.map((c) => c.m);
    expect(carried).toContain(m);
  });

  it('the chained rush hits the carried enemy', () => {
    const m = rushIntoBlitz();
    step(5); // the first rush is mid-slide, its scoop already landed
    const hp = m.hp;
    untilQueuedFires();
    expect(m.hp).toBeLessThan(hp);
  });

  it('the chained rush fires as the first slide ends, skipping the toss wait', () => {
    rushIntoBlitz();
    const frames = untilQueuedFires();
    expect(frames).toBeLessThanOrEqual(Math.ceil(useTime('electric-blitz') / P.STEP) + 1);
  });

  it('when the chain ends with nothing, the last rush tosses', () => {
    const m = rushIntoBlitz();
    untilQueuedFires();
    linksOpen();
    step(1);
    expect(m.airTime).toBeGreaterThan(0);
  });

  it('ending the chain into Skyward Assault tosses first', () => {
    learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault');
    const m = dummy(130);
    tap('q');
    tap('w'); // buffered: the Assault links off the rush
    untilQueuedFires();
    expect(m.airTime).toBeGreaterThan(0);
  });
});

describe('aerial links', () => {
  it('Ember Rain links into Cyclone Sweep: W pressed mid-volley fires as the volley ends', () => {
    learn(20, 'feather-step', 'crystal-tide', 'ember-rain', 'cyclone-sweep');
    dummy(100);
    jump(4);
    tap('e');
    expect(linkable('cyclone-sweep')).toBe(true);
    expect(player.casting.useT).toBeGreaterThan(0);
    tap('w');
    expect(player.casting.queued).toBe('rising-arrows');
    const frames = untilQueuedFires();
    expect(player.cast).toBe('shoot');
    expect(Math.abs(frames * P.STEP - useTime('ember-rain'))).toBeLessThan(0.07);
  });

  it('a whiffed Ember Rain still links (linking needs no hit)', () => {
    learn(20, 'crystal-tide', 'ember-rain');
    jump();
    tap('e');
    expect(linkable('cyclone-sweep')).toBe(true);
  });

  it('Cyclone Sweep links into Glide', () => {
    learn(20, 'feather-step', 'rising-arrows', 'cyclone-sweep');
    dummy(150);
    jump();
    tap('w');
    step(13);
    expect(linkable('feather-step')).toBe(true);
    tap('d');
    untilQueuedFires();
    expect(player.cast).toBe('jump');
    expect(player.casting.useT).toBeGreaterThan(0);
  });

  it('a Glide linked off Cyclone Sweep goes the way you hold', () => {
    learn(20, 'feather-step', 'cyclone-sweep');
    jump();
    tap('w');
    step(13); // the sweep is still going, and she faces right
    setKey('left', true);
    tap('d'); // the Glide is linked off it, facing left
    untilQueuedFires();
    expect(player.face).toBe(-1);
    expect(player.vx).toBeLessThan(0); // and the tumble carries her left
  });

  it('Cyclone Sweep links into Ember Rain', () => {
    learn(20, 'rising-arrows', 'cyclone-sweep', 'crystal-tide', 'ember-rain');
    dummy(100);
    jump();
    tap('w');
    step(13);
    expect(linkable('ember-rain')).toBe(true);
    tap('e');
    untilQueuedFires();
    expect(player.cast).toBe('barrage');
    expect(player.linkFrom).toBe('ember-rain');
  });

  it('Cyclone Sweep links into Talon Dive', () => {
    learn(20, 'rush-toss', 'rising-arrows', 'cyclone-sweep', 'talon-dive');
    dummy(100);
    jump();
    tap('w');
    step(13);
    expect(linkable('talon-dive')).toBe(true);
    tap('q');
    untilQueuedFires();
    expect(player.cast).toBe('dive');
    expect(player.linkFrom).toBe('talon-dive');
  });

  it('a plain jump\'s Cyclone Sweep (no link) fires as usual', () => {
    learn(20, 'rising-arrows', 'cyclone-sweep');
    jump(10);
    expect(player.cast).toBe(null);
    expect(player.linkFrom).toBe(null);
    tap('w');
    step(2);
    expect(player.cast).toBe('shoot');
  });
});

describe('Skyward Assault', () => {
  it('with it learned, W in the air is still Cyclone Sweep, which hits below and doesn\'t hover', () => {
    learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'cyclone-sweep');
    const m = dummy(140);
    jump();
    tap('w');
    expect(player.cast).toBe('shoot');
    expect(player.skillPose).toBe('spin');
    expect(player.cd['rising-arrows.air']).toBeGreaterThan(0);
    expect(player.hang.t).toBe(0);
    expect(m.hp).toBeLessThan(1e6);
    step(40);
    expect(player.onGround).toBe(true);
  });

  describe('off its hover', () => {
    it('Glide links off it, firing as the hover ends', () => {
      learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'feather-step');
      dummy(130);
      intoAssaultHover();
      expect(player.hang.t).toBeGreaterThan(0);
      expect(player.onGround).toBe(false);
      tap('d');
      expect(linkable('feather-step')).toBe(true);
      expect(player.linkFrom).toBe('skyward-assault');
      const hoverFrames = untilQueuedFires();
      expect(hoverFrames).toBeGreaterThanOrEqual(0);
      expect(player.cast).toBe('jump');
      expect(player.casting.useT).toBeGreaterThan(0);
    });

    it('Bolt Flurry linked off it brings you back down, like Double Shot', () => {
      learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'bolt-flurry');
      dummy(130);
      intoAssaultHover();
      tap('z');
      const hoverY = player.y;
      while (player.hang.t > 0) step(1);
      step(1);
      expect(player.linkFrom).toBe('bolt-flurry');
      step(40);
      expect(player.onGround).toBe(true);
      expect(player.y).toBeGreaterThan(hoverY);
    });

    it('Ember Rain waits out the whole hover, then fires', () => {
      learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'ember-rain');
      dummy(130);
      intoAssaultHover();
      tap('e');
      expect(player.hang.t).toBeGreaterThan(0);
      expect(player.casting.queued).not.toBe(null);
      let hoverFrames = 0;
      while (player.hang.t > 0 && hoverFrames < 60) {
        step(1);
        hoverFrames++;
      }
      step(1);
      expect(hoverFrames * P.STEP).toBeLessThan(useTime('skyward-assault'));
      expect(player.cast).toBe('barrage');
      expect(player.linkFrom).toBe('ember-rain');
    });

    it('Talon Dive waits out the whole hover, then fires', () => {
      learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'talon-dive');
      dummy(130);
      intoAssaultHover();
      expect(linkable('talon-dive')).toBe(true);
      expect(linkHeld('talon-dive')).toBe(true);
      tap('q');
      expect(player.casting.queued).not.toBe(null);
      let hoverFrames = 0;
      while (player.hang.t > 0 && hoverFrames < 60) {
        step(1);
        hoverFrames++;
      }
      step(1);
      expect(hoverFrames * P.STEP).toBeLessThan(useTime('skyward-assault'));
      expect(player.cast).toBe('dive');
      expect(player.linkFrom).toBe('talon-dive');
    });

    it('Cyclone Sweep fires out of the hover with no extra lag, ending it and stacking Fervor', () => {
      learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'cyclone-sweep', 'fervor');
      const m = dummy(130);
      tap('q');
      step(21); // the slide's use time and its toss (0.7s in all)
      tap('w');
      step(4); // mid-leap: the hover is live
      expect(player.hang.t).toBeGreaterThan(0);
      expect(player.cast).toBe('barrage');
      expect(linkable('cyclone-sweep')).toBe(true);
      expect(linkHeld('cyclone-sweep')).toBe(true);
      const fervor = player.fervor;
      tap('w');
      expect(player.casting.queued).not.toBe(null);
      let hoverFrames = 0;
      while (player.hang.t > 0 && hoverFrames < 60) {
        step(1);
        hoverFrames++;
      }
      step(12); // the sweep's four hits stagger out
      expect(player.cast).toBe('shoot');
      expect(player.linkFrom).toBe('cyclone-sweep');
      expect(m.hp).toBeLessThan(1e6);
      expect(player.hang.t).toBeLessThanOrEqual(0);
      expect(player.fervor).toBe(fervor + 1);
    });

    it('a W pressed during the assault\'s own leap is buffered, and fires once the hover ends', () => {
      learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'cyclone-sweep');
      dummy(130);
      tap('q');
      linksOpen();
      tap('w');
      expect(player.cast).toBe('barrage');
      expect(player.castT).toBeGreaterThan(0);
      tap('w');
      expect(player.casting.queued).not.toBe(null);
      let hoverFrames = 0;
      while (player.hang.t > 0 && hoverFrames < 60) {
        step(1);
        hoverFrames++;
      }
      step(1);
      expect(player.cast).toBe('shoot');
      expect(player.casting.queued).toBe(null);
    });
  });
});

describe('Trefoil Tempest', () => {
  it('links into Talon Dive, which fires out of the storm as it ends', () => {
    learn(20, 'trefoil-tempest', 'rush-toss', 'talon-dive');
    stockFervor();
    jump(7); // airborne, where Q is the Talon Dive
    tap('r');
    expect(linkable('talon-dive')).toBe(true);
    expect(player.cast).toBe('shoot');
    const mp = player.mp;
    tap('q');
    untilQueuedFires();
    expect(player.cast).toBe('dive');
    expect(player.mp).toBeLessThan(mp);
  });

  it('links into the Q slot only, not the whole aerial kit', () => {
    learn(20, 'trefoil-tempest');
    stockFervor();
    tap('r');
    expect(linkable('talon-dive')).toBe(true);
    expect(linkable('rising-arrows')).toBe(false);
  });

  it('a Rising Arrows after it isn\'t a link (the storm is no launcher), so it builds no Fervor', () => {
    learn(20, 'trefoil-tempest', 'fervor');
    stockFervor();
    tap('r');
    tap('w');
    step(1);
    expect(player.cast).toBe('shoot');
    expect(player.fervor).toBe(0);
  });
});

describe('more links', () => {
  it('Talon Dive and Cyclone Sweep link into Trefoil Tempest', () => {
    expect(SKILLS['talon-dive'].linksInto).toContain('trefoil-tempest');
    expect(SKILLS['cyclone-sweep'].linksInto).toContain('trefoil-tempest');
  });

  it('a Trefoil Tempest linked off the Assault hover spends 10 Fervor, and the link adds one back', () => {
    learn(20, 'rush-toss', 'skyward-assault', 'trefoil-tempest', 'fervor');
    dummy(130);
    intoAssaultHover();
    stockFervor();
    tap('r');
    untilQueuedFires(); // fires as the hover ends
    expect(player.cast).toBe('shoot');
    expect(player.fervor).toBe(1);
  });
});

describe('Fervor', () => {
  it('builds no stacks until the passive is learned', () => {
    learn(20, 'rush-toss', 'skyward-assault');
    dummy(130);
    intoAssaultHover();
    expect(player.fervor).toBe(0);
  });

  it('a link adds one stack', () => {
    learn(20, 'rush-toss', 'skyward-assault', 'fervor');
    dummy(130);
    intoAssaultHover();
    step(20); // the Assault's strikes land
    expect(player.fervor).toBe(1);
  });

  it('a link that touches no enemy adds no stack', () => {
    learn(20, 'rush-toss', 'skyward-assault', 'fervor');
    intoAssaultHover();
    expect(player.cast).toBe('barrage'); // the Assault did fire as a link
    step(20); // the Assault's strikes have all landed (on nothing)
    expect(player.fervor).toBe(0);
  });

  it('stops at 20 stacks', () => {
    learn(20, 'rush-toss', 'skyward-assault', 'fervor');
    dummy(130);
    stockFervor(20);
    intoAssaultHover();
    expect(player.fervor).toBe(20);
  });

  it('stops at 30 stacks with Eye of the Storm', () => {
    learn(60, 'rush-toss', 'skyward-assault', 'fervor', 'eye-of-the-storm');
    dummy(130);
    stockFervor(30);
    intoAssaultHover();
    expect(player.fervor).toBe(30);
  });

  it('each stack adds 1% crit chance', () => {
    learn(20, 'fervor');
    stockFervor(10);
    expect(critChance()).toBeCloseTo(0.15 + 0.1, 9);
  });

  it('keeps every stack until 10s after the last link', () => {
    learn(20, 'fervor');
    stockFervor(12);
    step(Math.floor(P.FERVOR_T / P.STEP) - 2);
    expect(player.fervor).toBe(12);
  });

  it('loses every stack 10s after the last link', () => {
    learn(20, 'fervor');
    stockFervor(12);
    step(Math.ceil(P.FERVOR_T / P.STEP) + 1);
    expect(player.fervor).toBe(0);
  });

  it('Aqua Barrier is up above 10 stacks', () => {
    learn(20, 'fervor', 'aqua-barrier');
    stockFervor(11);
    expect(bubbleUp()).toBe(true);
  });

  it('Aqua Barrier is down at 10 stacks', () => {
    learn(20, 'fervor', 'aqua-barrier');
    stockFervor(10);
    expect(bubbleUp()).toBe(false);
  });

  it('with Kindling, a link on a burning enemy adds two stacks', () => {
    learn(20, 'rush-toss', 'skyward-assault', 'fervor', 'kindling');
    applyStatus(dummy(130), 'burn');
    intoAssaultHover();
    step(20); // the Assault's strikes land
    expect(player.fervor).toBe(2);
  });

  it('with Kindling, a link on an enemy that isn\'t burning adds one stack', () => {
    learn(20, 'rush-toss', 'skyward-assault', 'fervor', 'kindling');
    dummy(130);
    intoAssaultHover();
    step(20); // the Assault's strikes land
    expect(player.fervor).toBe(1);
  });

  it('a Glide pressed mid-sweep is buffered, and fires as the sweep ends', () => {
    learn(20, 'feather-step', 'rising-arrows', 'cyclone-sweep');
    const m = dummy(150);
    jump();
    tap('w');
    expect(player.cast).toBe('shoot');
    expect(m.hp).toBeLessThan(1e6); // the sweep hits on the cast
    expect(player.castT).toBeGreaterThan(useTime('cyclone-sweep') - 0.4); // and poses for its whole animation
    tap('d');
    expect(player.casting.queued).toBe('feather-step');
    const frames = untilQueuedFires();
    expect(Math.abs(frames * P.STEP - useTime('cyclone-sweep'))).toBeLessThan(0.1);
    expect(player.cast).toBe('jump');
  });

  it('Glide links into Talon Dive, which fires as the Glide ends', () => {
    learn(20, 'rush-toss', 'talon-dive');
    jump(4);
    tap('d');
    expect(player.linkFrom).toBe('feather-step');
    expect(linkable('talon-dive')).toBe(true);
    tap('q');
    let fired = -1;
    for (let i = 0; i < 30 && fired < 0; i++) {
      step(1);
      if (player.cast === 'dive') fired = i;
    }
    expect(fired).toBeGreaterThanOrEqual(0);
    expect(fired).toBeLessThan(16);
    expect(player.linkFrom).toBe('talon-dive');
  });
});

describe('Talon Dive off a Skyward Assault hover', () => {
  /** Q W Q from the ground, with a real (non-dummy) enemy that can be carried. */
  function diveThroughLaunched(): { start: number; end: number } {
    learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'talon-dive', 'twin-echoes');
    const m = dummy(130);
    m.training = false; // the dummy is bolted down: a real enemy rides the carry
    m.range = 2000; // a wide platform, so its edge doesn't stop the carry
    intoAssaultHover();
    tap('q');
    while (player.cast !== 'dive') step(1);
    const start = m.x;
    step(15); // the plunge, the roll and its toss
    return { start, end: m.x };
  }

  it('carries the launched enemy forward, even with Twin Echoes doubling the rake', () => {
    const { start, end } = diveThroughLaunched();
    expect(end - start).toBeGreaterThan(40);
  });
});

describe('Talon Dive carrying a launched group', () => {
  it('brings every launched enemy it rakes down with it, not just the closest', () => {
    learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'talon-dive');
    const a = dummy(130);
    const b = dummy(140);
    for (const m of [a, b]) { m.training = false; m.range = 2000; }
    intoAssaultHover();
    tap('q');
    while (player.cast !== 'dive') step(1);
    while (!player.diving) step(1); // the coil ends: the plunge starts
    const aStart = a.x;
    const bStart = b.x;
    step(2); // still mid-plunge, before the landing roll could scoop anyone up
    expect(a.x - aStart).toBeGreaterThan(4);
    expect(b.x - bStart).toBeGreaterThan(4);
  });
});

describe('the Q toss plays only into W, or into nothing', () => {
  /** Rush Toss into a real enemy; `link` is pressed mid-slide, if given. */
  function tossInto(link?: string): number {
    learn(20, 'rush-toss', 'rising-arrows', 'double-shot', 'crystal-tide');
    const m = dummy(130);
    m.training = false;
    tap('q');
    if (link) tap(link);
    step(Math.ceil(useTime('rush-toss') / P.STEP) + 1);
    return m.airTime;
  }

  it('launches with no link', () => {
    expect(tossInto()).toBeGreaterThan(0);
  });

  it('launches into a W link', () => {
    expect(tossInto('w')).toBeGreaterThan(0);
  });

  it('stays grounded into a Z link', () => {
    expect(tossInto('z')).toBe(0);
  });

  it('stays grounded into an E link', () => {
    expect(tossInto('e')).toBe(0);
  });

  it('a Z link plays no toss spike', () => {
    tossInto('z');
    expect(game.fx.some((f) => f.type === 'rush')).toBe(false);
  });

  it('a Z link fires as the slide ends, skipping the toss\'s 0.2s', () => {
    learn(20, 'rush-toss', 'double-shot');
    dummy(130);
    tap('q');
    tap('z');
    let frames = 0;
    while (player.casting.key === 'rush-toss' && frames < 60) {
      step(1);
      frames++;
    }
    expect(frames * P.STEP).toBeLessThan(useTime('rush-toss') + P.STEP);
  });
});

describe('Talon Dive pulls the enemies it carries to the ground', () => {
  it('a carried enemy is on the ground as soon as you land', () => {
    learn(20, 'rush-toss', 'rising-arrows', 'skyward-assault', 'talon-dive');
    const m = dummy(130);
    m.training = false;
    m.range = 2000;
    intoAssaultHover();
    tap('q');
    while (player.cast !== 'dive') step(1);
    while (!player.diving) step(1);
    while (player.diving) step(1);
    expect(m.airTime).toBe(0);
  });
});
