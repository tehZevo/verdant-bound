import index from '../assets/music/music.json';
import { loadGroup } from './loading';
import ghostBallroom from '../assets/music/ghost-ballroom.opus';
import skyward from '../assets/music/skyward.opus';
import stormTalon from '../assets/music/storm-talon.opus';
import town from '../assets/music/town.opus';
import { audioContext } from './synth';
import { settings, VOLUME_MAX } from './settings';

/* ============================================================
   MUSIC
   The background music: tracks baked by `npm run bake:music`
   (assets/music, see scripts/bakemusic.ts), inlined as data URLs.
   Each is an intro that plays once, then a loop between its loop
   points. Changing track fades the old one out, then the new one in.
   Which track plays where is in musicmap.ts.
   ============================================================ */

export type TrackName = keyof typeof index.tracks;

const URLS: Record<TrackName, string> = { 'ghost-ballroom': ghostBallroom, skyward, 'storm-talon': stormTalon, town };

/** Seconds to fade out the old track, and to fade the new one in. */
export const FADE_OUT = 0.8, FADE_IN = 1.2;
/** Music sits under the effects: full volume is this loud. */
const LEVEL = 0.5;

const decoded = new Map<TrackName, Promise<AudioBuffer>>();
function buffer(a: AudioContext, t: TrackName): Promise<AudioBuffer> {
  let p = decoded.get(t);
  if (!p) {
    p = fetch(URLS[t]).then((r) => r.arrayBuffer()).then((b) => a.decodeAudioData(b));
    decoded.set(t, p);
  }
  return p;
}

interface Playing { track: TrackName; src: AudioBufferSourceNode | null; gain: GainNode }
let now: Playing | null = null;
let wanted: TrackName | null = null;
let level = -1;

const volume = (): number => LEVEL * settings.music / VOLUME_MAX;

/** Stop a track: fade it out, then let it go. */
function fadeOut(a: AudioContext, p: Playing): void {
  const g = p.gain.gain, t = a.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + FADE_OUT);
  p.src?.stop(t + FADE_OUT + 0.05);
}

/** Start a track, fading in, once it's decoded (unless something else is wanted by then). */
function start(a: AudioContext, track: TrackName, after: number): void {
  const gain = a.createGain();
  gain.gain.value = 0;
  gain.connect(a.destination);
  const p: Playing = { track, src: null, gain };
  now = p;
  void buffer(a, track).then((buf) => {
    if (now !== p) return; // moved on while decoding
    const src = a.createBufferSource(), info = index.tracks[track];
    src.buffer = buf;
    src.loop = true; src.loopStart = info.loopStart; src.loopEnd = info.loopEnd;
    src.connect(gain);
    // after the old track's fade (if one is fading), so they never overlap
    const t = a.currentTime + after;
    src.start(t);
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(volume(), t + FADE_IN);
    level = volume();
    p.src = src;
  });
}

/** Ask for a track (or silence, null); call every frame. Switches with a
 *  fade, and follows the music volume setting. */
export function playMusic(track: TrackName | null): void {
  wanted = settings.music > 0 ? track : null;
  const a = audioContext();
  if (!a) return;
  if (a.state === 'suspended') return; // waits for a key or click (autoplay rules)
  if ((now?.track ?? null) !== wanted) {
    const fading = now !== null;
    if (now) fadeOut(a, now);
    now = null;
    if (wanted) start(a, wanted, fading ? FADE_OUT : 0);
    return;
  }
  // the volume setting changed: follow it
  if (now?.src && level !== volume()) {
    level = volume();
    now.gain.gain.setTargetAtTime(level, a.currentTime, 0.05);
  }
}

/** Decode every track at boot (a suspended context still decodes). The
 *  decode runs alongside the other groups without gating the loading screen,
 *  so the menu appears while the tracks (about 870 KB each) are still coming in;
 *  playMusic() starts it with its FADE_IN once the decode settles. */
export function loadMusic(): void {
  const a = audioContext();
  if (!a) return;
  loadGroup('music', (Object.keys(URLS) as TrackName[]).map((t) => buffer(a, t)), true);
}

/** Browsers start audio suspended until the page is interacted with. */
export function bindMusicUnlock(): void {
  const resume = (): void => {
    const a = audioContext();
    if (!a) return;
    void a.resume();
    // decode ahead, so the first fade-in isn't held up decoding
    for (const t of Object.keys(URLS) as TrackName[]) void buffer(a, t);
  };
  for (const ev of ['keydown', 'pointerdown', 'touchstart']) window.addEventListener(ev, resume, { passive: true });
}
