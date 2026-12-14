import type { TrackName } from './music';
import { isPathEnd, isTown, type Place } from './world';

/* ============================================================
   MUSIC BY PLACE
   Which track plays where (see specs/audio/spec.md). Places point at
   tracks through one table, so a map rework only edits the table,
   and several places may share a track. A place with no entry plays
   the shared fallback for its kind (towns the town theme, area
   floors the main theme), so there's never silence for want of a
   track. Every boss floor plays the boss track while the boss
   stands; once it's defeated, the floor's own track fades in.
   ============================================================ */

/** The main theme: the title screen. */
export const TITLE_TRACK: TrackName = 'skyward';
/** A town with no entry of its own. */
export const TOWN_TRACK: TrackName = 'town';
/** An area floor with no entry of its own. */
export const AREA_TRACK: TrackName = 'skyward';
/** Every boss floor while its boss stands. */
export const BOSS_TRACK: TrackName = 'storm-talon';

/** Town ids and path ids to their own tracks. */
export const PLACE_TRACKS: Readonly<Record<string, TrackName>> = {
  mansion: 'ghost-ballroom',
};

/** The track for a place, or for the title screen. */
export function trackFor(at: { place: Place; title: boolean; boss: boolean }): TrackName {
  if (at.title) return TITLE_TRACK;
  const { place } = at;
  if (at.boss && isPathEnd(place)) return BOSS_TRACK;
  if (isTown(place)) return PLACE_TRACKS[place.town] ?? TOWN_TRACK;
  return PLACE_TRACKS[place.path] ?? AREA_TRACK;
}
