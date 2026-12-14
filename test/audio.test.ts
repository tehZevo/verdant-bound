import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { arena } from './helpers';
import { player } from '../src/state';
import { HIT_DIST, HIT_FLOOR, spatial } from '../src/audio';
import index from '../assets/music/music.json';
import { sourceHash } from '../scripts/soundfonts';
import { AREA_TRACK, BOSS_TRACK, PLACE_TRACKS, TITLE_TRACK, TOWN_TRACK, trackFor } from '../src/musicmap';
import { isTownId, pathById } from '../src/world';

// Music is only re-rendered by hand (npm run bake:music -- <track>), so the
// first block catches a MIDI that was edited without re-rendering its track.
describe('baked music', () => {
  for (const [track, info] of Object.entries(index.tracks)) {
    it(`${track} is a looping track rendered from its current MIDI`, () => {
      expect(info.loopEnd).toBeGreaterThan(info.loopStart);
      expect(sourceHash(new Uint8Array(readFileSync(`assets/music/${track}.mid`)))).toBe(info.source);
    });
  }
});

// Which track a place plays (see src/musicmap.ts).
describe('music by place', () => {
  const TOWN = { place: { town: 'saltwick' }, title: false, boss: false };
  const FLOOR = { place: { path: 'shore', floor: 1 }, title: false, boss: false };

  const PLAYS: [string, Parameters<typeof trackFor>[0], string][] = [
    ['the title screen', { place: { town: 'saltwick' }, title: true, boss: false }, TITLE_TRACK],
    ['a town with no track of its own', TOWN, TOWN_TRACK],
    ['an area floor with no track of its own', FLOOR, AREA_TRACK],
    ['a boss floor while its boss stands', { place: { path: 'shore', floor: 2 }, title: false, boss: true }, BOSS_TRACK],
    // once the boss falls, the floor's own track takes over
    ['a boss floor once its boss is defeated', { place: { path: 'shore', floor: 2 }, title: false, boss: false }, AREA_TRACK],
    ['a Haunted Mansion floor', { place: { path: 'mansion', floor: 1 }, title: false, boss: false }, 'ghost-ballroom'],
    ['the Haunted Mansion boss floor while its boss stands', { place: { path: 'mansion', floor: 5 }, title: false, boss: true }, BOSS_TRACK],
  ];

  it('plays the theme, the town track, the area track, or the boss track', () => {
    for (const [what, place, track] of PLAYS) expect(trackFor(place)).toBe(track);
  });

  it('points every place at a track that is baked', () => {
    expect(Object.values(PLACE_TRACKS).filter((t) => !(t in index.tracks))).toEqual([]);
    expect(Object.keys(PLACE_TRACKS).filter((id) => !isTownId(id) && !pathById(id))).toEqual([]);
  });
});

// Where a hit lands in the stereo field (see audio.ts's spatial).
describe('a hit\'s place in the mix', () => {
  beforeEach(() => {
    arena(1);
    player.x = 100; player.y = 200; player.h = 30; // its feet are at y 230
  });

  it('is full volume, dead centre, at your feet', () => {
    expect(spatial({ x: 100, y: 230 }, 1)).toEqual({ vol: 1, pan: 0 });
  });

  it('fades with distance and pans to the side the enemy is on', () => {
    const half = spatial({ x: 100 + HIT_DIST / 2, y: 230 }, 1);
    expect(half.vol).toBeCloseTo(0.5);
    expect(half.pan).toBeCloseTo(0.5); // out to the right, so to the right ear
    const far = spatial({ x: 100 - HIT_DIST * 2, y: 230 }, 1);
    expect(far.vol).toBe(HIT_FLOOR); // and never quieter than the floor
    expect(far.pan).toBe(-1); // and past the falloff range, it's fully panned
  });
});
