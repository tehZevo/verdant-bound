import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, climb, dummy, ground, step } from './helpers';
import { P } from '../src/config';
import { killMob } from '../src/combat';
import { boost, BOOST, remoteKills, resetBoost, takeBatch, waveRate } from '../src/boost';
import { canConnect, net, netPose, parseCode, roomId, setSolo, sync } from '../src/net';
import { game, gotoPlace, player, SPAWN_SPREAD } from '../src/state';
import { SELF } from '../src/chat';
import { cleanEmote, clearEmotes, EMOTE_MS, emoteFor, setEmote } from '../src/emotes';
import { setKey } from '../src/input';
import { clearPlayerDeath, setPlayerDeath } from '../src/deaths';
import { ingest, INTERP_MS, newTrack, Recorder, SEND_MS, view, type GhostView, type Packet } from '../src/ghost';
import { cleanName, cleanRank, clearShots, deathAge, dueShots, ghostFx, NAME_MAX, queueShot, randomName, rankUps, SHOT_GAP, tagFor, tintFor } from '../src/presence';
import { drawPlayer } from '../src/drawentities';
import { runtime } from '../src/runtime';

describe('ghosts (other players)', () => {
  // A sender walks right at 60 px/s for 2s at 60 fps, jumping for the second
  // half. Its clock runs 5s ahead of ours, and packets take 80ms to arrive.
  const LATENCY = 80;
  function sendTwoSeconds(): { packets: Packet[]; track: ReturnType<typeof newTrack> } {
    const recorder = new Recorder(), track = newTrack(), packets: Packet[] = [];
    for (let frame = 0; frame <= 120; frame++) {
      const t = frame * (1000 / 60);
      const packet = recorder.tick(t + 5000, 100 + t * 0.06, 200, 60, 0, frame > 60 ? 'jump' : 'walk', 1);
      if (packet) {
        packets.push(packet);
        ingest(track, packet, t + LATENCY);
      }
    }
    return { packets, track };
  }

  it('send a few packets a second, each carrying several samples', () => {
    const { packets } = sendTwoSeconds();
    const perSecond = packets.length / 2;
    expect(perSecond).toBeGreaterThanOrEqual(3);
    expect(perSecond).toBeLessThanOrEqual(4);
    expect(packets.slice(1).every((p) => p.s.length >= 2)).toBe(true);
    expect(SEND_MS).toBeGreaterThan(100); // fewer than 10 a second
  });

  it('play back where the sender was, delayed by the interpolation time plus latency', () => {
    const { track } = sendTwoSeconds();
    const wantX = 100 + (1500 - INTERP_MS - LATENCY) * 0.06;
    expect(Math.abs(view(track, 1500)!.x - wantX)).toBeLessThan(3);
  });

  it('move smoothly between samples, with no jumps', () => {
    const { track } = sendTwoSeconds();
    const xs = [0, 1, 2, 3, 4].map((i) => view(track, 1400 + i * 16)!.x);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]).toBeGreaterThan(xs[i - 1]);
      expect(xs[i] - xs[i - 1]).toBeLessThan(2);
    }
  });

  it('carry the sender\'s pet, at its own spot, on the packet', () => {
    const recorder = new Recorder();
    // the pet flies off to a coin pile, so its position isn't the owner's
    const p = recorder.tick(1000, 300, 200, 0, 0, 'walk', 1, 'OWL', { k: 1, x: 340, y: 180, f: 1 })!;
    expect(p.n).toBe('OWL');
    expect(p.pet).toEqual({ k: 1, x: 340, y: 180, f: 1 });
    // no pet out: the packet simply has none
    expect(recorder.tick(1400, 300, 200, 0, 0, 'walk', 1, 'OWL')!.pet).toBeUndefined();
  });

  it('play the sender\'s pet back as smoothly as the sender (#1337)', () => {
    // the pet flies right at 120 px/s for 2s at 60 fps, its owner standing still
    const recorder = new Recorder(), track = newTrack();
    for (let frame = 0; frame <= 120; frame++) {
      const t = frame * (1000 / 60);
      const packet = recorder.tick(t, 300, 200, 0, 0, 'idle', 1, 'OWL', { k: 1, x: Math.round(100 + t * 0.12), y: 180, f: 1 });
      if (packet) ingest(track, packet, t);
    }
    const xs = [0, 1, 2, 3, 4].map((i) => view(track, 1400 + i * 16)!.pet!.x);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]).toBeGreaterThan(xs[i - 1]);
      expect(xs[i] - xs[i - 1]).toBeLessThan(3);
    }
  });

  it('show the sender as down from their knockout until they revive (#1339)', () => {
    arena();
    expect(netPose()).not.toBe('dead');
    setPlayerDeath(player.x, player.y + player.h);
    expect(netPose()).toBe('dead');
    // the death has played and the dialog is up: still down until revived
    clearPlayerDeath();
    player.hp = 0;
    expect(netPose()).toBe('dead');
    player.hp = player.hpMax;
    expect(netPose()).not.toBe('dead');
  });

  it('play a downed ghost\'s death from when they went down, and start over once they\'re up (#1339)', () => {
    const track = newTrack();
    const down = (since: number): GhostView => ({ x: 0, y: 0, face: 1, pose: 'dead', since });
    const up: GhostView = { x: 0, y: 0, face: 1, pose: 'idle', since: 0 };
    expect(deathAge(track, down(0.2), 1000)).toBeCloseTo(0.2);
    // the track's buffer forgets the oldest dead samples: the age keeps counting
    expect(deathAge(track, down(0.1), 2000)).toBeCloseTo(1.2);
    expect(deathAge(track, up, 3000)).toBe(0);
    expect(deathAge(track, down(0), 4000)).toBe(0);
  });

});

describe('private instances', () => {

  it('typed codes are cleaned up, and the wrong length is rejected', () => {
    expect(parseCode(' abc-de ')).toBe('ABCDE');
    expect(parseCode('ABCD')).toBe('');
    expect(parseCode('ABCDEF')).toBe('');
  });

  it('public rooms are per place and channel', () => {
    expect(roomId('woods-3', 2, '', '')).toBe('eurekaland-woods-3-c2');
  });

  it('a private instance is one room per place, whatever the channel', () => {
    expect(roomId('woods-3', 2, 'ABCDE', '')).toBe('eurekaland-woods-3-pABCDE');
    expect(roomId('woods-3', 7, 'ABCDE')).toBe(roomId('woods-3', 2, 'ABCDE'));
  });

  it('the network stays offline until the menu starts the game', () => {
    expect(net.started).toBe(false);
  });
});

describe('shared spawn boost', () => {
  beforeEach(() => {
    arena(1);
    resetBoost();
  });

  it('local kills are batched up for sending', () => {
    killMob(dummy(150, 1));
    expect(takeBatch(0)).toBe(1);
    expect(takeBatch(10)).toBe(0); // the batch was emptied
  });

  it('kills from other players speed up waves', () => {
    remoteKills(2);
    expect(waveRate()).toBeCloseTo(1 + 2 * BOOST.PER_KILL, 9);
  });

  it('junk is ignored, and the boost itself is capped', () => {
    remoteKills('junk');
    expect(boost.level).toBe(0);
    remoteKills(999);
    remoteKills(999);
    expect(boost.level).toBe(BOOST.MAX);
  });

  it('a full boost brings the next wave in about half the time, then wears off', () => {
    game.floor.spawns = [{ x: 150, y: ground().y, types: ['Garden Snail'], cap: 9 } as never];
    remoteKills(999);
    remoteKills(999); // two full batches: the boost is maxed
    game.mobs = [];
    game.waveT = 0;
    step(Math.ceil((P.WAVE_EVERY / 2 + 0.5) / P.STEP));
    expect(game.mobs.length).toBeGreaterThan(0);

    step(Math.ceil(30 / P.STEP));
    expect(boost.level).toBe(0);
    expect(waveRate()).toBe(1);
  });
});

describe('presence', () => {

  it('names from other players are cleaned up', () => {
    expect(cleanName('  hi there!!<b> ')).toBe('HITHEREB');
    expect(cleanName(null)).toBe('');
    expect(cleanName('x'.repeat(40)).length).toBe(NAME_MAX);
  });

  it('a peer\'s level and job are checked; junk or a missing one is dropped (#1340)', () => {
    expect(cleanRank(12, 2)).toEqual({ lv: 12, j: 2 });
    expect(cleanRank(undefined, undefined)).toBeNull();
    expect(cleanRank(101, 2)).toBeNull();
    expect(cleanRank(12, 9)).toBeNull();
    expect(cleanRank(1.5, 1)).toBeNull();
  });

  it('a peer\'s level-up and job advance play their pillars; meeting them plays none (#1340)', () => {
    expect(rankUps(undefined, { lv: 30, j: 3 })).toEqual([]);
    expect(rankUps({ lv: 9, j: 1 }, { lv: 10, j: 1 })).toEqual(['levelUp']);
    expect(rankUps({ lv: 10, j: 1 }, { lv: 10, j: 2 })).toEqual(['jobUp']);
    expect(rankUps({ lv: 10, j: 2 }, { lv: 10, j: 2 })).toEqual([]);
  });

  it('a peer\'s name tag leads with their level, like a mob\'s label (#1340)', () => {
    expect(tagFor('SWIFTFOX', { lv: 12, j: 2 })).toBe('LV.12 SWIFTFOX');
    expect(tagFor('SWIFTFOX', undefined)).toBe('SWIFTFOX');
  });

  it('your own name tag draws under your feet, even while your sprite is hidden (#1598)', () => {
    const c = runtime.ctx as { fillRect?: (x: number, y: number, w: number, h: number) => void };
    const ys: number[] = [];
    c.fillRect = (_x: number, y: number) => { ys.push(y); };
    player.y = 100;
    player.hang.t = 5; // Skyward Assault's hover: the sprite is hidden for its whole length
    drawPlayer();
    player.hang.t = 0;
    expect(ys.length).toBeGreaterThan(0); // the tag drew at all
    expect(Math.min(...ys)).toBe(Math.round(player.y + player.h) + 2); // under the feet...
    expect(Math.max(...ys)).toBe(Math.round(player.y + player.h) + 7); // ...and no taller than the tag and its shadow
  });




});

describe('ghost shots', () => {
  // each shot arrives as a message and shows once the ghost's playback reaches it
  const shot = (t: number, arrows?: number) => ({ t, x: 80, y: 40, f: 1, l: 64, n: arrows });
  const tracers = (now: number): number => dueShots(now).filter((f) => f.type === 'tracer').length;
  let track: ReturnType<typeof newTrack>;

  beforeEach(() => {
    clearShots();
    track = newTrack();
    track.offset = 1000; // their clock runs 1000ms behind ours
  });




  it('bad or flooding shot messages are capped', () => {
    queueShot(track, { t: NaN, x: 0, y: 0, f: 1, l: 1 } as never, 0);
    for (let i = 0; i < 100; i++) queueShot(undefined, { t: 0, x: 0, y: 0, f: 1, l: 1 }, 0);
    expect(dueShots(1e9).length).toBeLessThanOrEqual(80);
  });
});

describe('when multiplayer is unavailable', () => {
  const fakePeerConnection = function () {};

  beforeEach(() => {
    vi.stubGlobal('RTCPeerConnection', fakePeerConnection);
    net.offline = '';
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    net.offline = '';
  });

  it('with WebCrypto and WebRTC, multiplayer can connect', () => {
    expect(canConnect()).toBe(true);
    expect(net.offline).toBe('');
  });

  it('without WebCrypto (a plain HTTP page) it stays off, and says why', () => {
    vi.stubGlobal('crypto', {});
    expect(canConnect()).toBe(false);
    expect(net.offline).toContain('HTTPS');
  });

  it('WebRTC under its Firefox name (mozRTCPeerConnection) counts', () => {
    vi.stubGlobal('RTCPeerConnection', undefined);
    vi.stubGlobal('mozRTCPeerConnection', fakePeerConnection);
    expect(canConnect()).toBe(true);
    expect(net.offline).toBe('');
  });

  it('without WebRTC (e.g. turned off in Firefox) you play alone, without a crash', () => {
    vi.stubGlobal('RTCPeerConnection', undefined);
    expect(canConnect()).toBe(false);
    expect(net.offline).toContain('WEBRTC');
  });
});

// The main menu's online/offline choice (#1242): a session chosen offline
// plays solo even when the browser could connect - the lobby is left and
// no room is ever joined, so there are no ghosts, no chat and no kills.
describe('a solo session (#1242)', () => {
  beforeEach(() => {
    vi.stubGlobal('RTCPeerConnection', function () {});
    net.offline = '';
    net.solo = false;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    net.offline = '';
    net.solo = false;
    net.started = false;
    net.place = '';
  });

  it('solo never joins a room, even when the browser could connect', () => {
    expect(canConnect()).toBe(true);
    arena(1);
    net.started = true;
    setSolo(true);
    sync();
    sync();
    expect(net.place).toBe(''); // connect() never ran
  });

  it('going back online connects again from the next sync', () => {
    arena(1);
    net.started = true;
    setSolo(true);
    sync();
    expect(net.place).toBe('');
    setSolo(false);
    sync();
    expect(net.place).not.toBe('');
  });
});


describe('rooms by the hour', () => {
  // floors carry the UTC hour you entered them; towns never do; the layout
  // is seeded with that hour, so each hour's rooms are built afresh

  it('floor rooms are tagged with it, public or private', () => {
    expect(roomId('shore-2', 2, '', '2026112414')).toBe('eurekaland-shore-2-c2-h2026112414');
    expect(roomId('shore-2', 1, 'ABCDE', '2026112414').endsWith('-pABCDE-h2026112414')).toBe(true);
  });

  it('towns have no hour tag, and neither does a floor with no hour yet', () => {
    expect(roomId('driftwood', 1, '', '2026112414')).toBe('eurekaland-driftwood-c1');
    expect(roomId('shore-2', 1, '', '')).toBe('eurekaland-shore-2-c1');
  });

  describe('a floor\'s hour, fixed on entering it', () => {
    const layout = (): string => JSON.stringify(game.floor.platforms.map((p) => [p.x, p.y]));
    const at = (h: number, m: number): void => { vi.setSystemTime(Date.UTC(2026, 10, 24, h, m)); };
    beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); net.started = true; });
    afterEach(() => { vi.useRealTimers(); net.started = false; net.hour = ''; });

    it('a floor\'s layout is built afresh each hour, and is the same for everyone in it', () => {
      at(14, 10);
      gotoPlace(climb(2));
      gotoPlace(climb(3));
      const first = layout();
      gotoPlace(climb(3));
      expect(layout()).toBe(first); // the same hour, the same rooms
      at(15, 10);
      gotoPlace(climb(2));
      gotoPlace(climb(3));
      expect(layout()).not.toBe(first);
    });

    it('a player arriving from the last hour\'s floor builds the layout everyone else in the room has (#1333)', () => {
      at(14, 59);
      gotoPlace(climb(2));
      at(15, 1);
      gotoPlace(climb(3)); // through the portal, into the new hour
      expect(net.hour).toBe('2026112415');
      const traveller = layout();
      // someone starting fresh on that floor in the same hour
      net.hour = '';
      gotoPlace(climb(3));
      expect(layout()).toBe(traveller);
    });

    it('offline (before Play, or solo) a floor has no hour, and keeps one layout', () => {
      net.started = false;
      at(14, 10);
      gotoPlace(climb(3));
      expect(net.hour).toBe('');
      const first = layout();
      at(15, 10);
      gotoPlace(climb(2));
      gotoPlace(climb(3));
      expect(layout()).toBe(first);
    });
  });
});
