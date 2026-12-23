import { cleanEmote, clearEmotes, EMOTES, emoteReady, markEmoteFired, setEmote, type Emote } from './emotes';
import { joinRoom } from 'trystero';
import type { SendOptions, UserState } from '@trystero-p2p/core';
import { game, gainExp, player } from './state';
import { isTownId, placeKey, START_TOWN } from './world';
import { devTag } from './dev';
import { remoteKills, resetBoost, takeBatch } from './boost';
import { ingest, newTrack, Recorder, view, type GhostTrack, type Packet, type PetSample, type Pose } from './ghost';
import { cleanName, cleanRank, clearShots, myName, queueShot, rankUps, tintFor, type Rank, type RankUp, type ShotMsg } from './presence';
import { addChat, addNote, cleanChat, clearBubbles, SELF } from './chat';
import { bump, titleOf, wornTitle, wornTitleName } from './achievements';
import { cheered, cheersLeft, cheerTarget, CHEER, minutes, nextCheerMs, spendCheer } from './cheer';
import { joinParty, leaveParty, newId, PARTY, party, partyAction, partyTarget, shareOf, takeBonus, vitalsNow, weLead } from './party';
import { FEED_GAIN, feedMsg } from './feed';
import { wallet } from './economy';
import { cleanLook, myLook, watchLook, type Look } from './look';
import { chair, CHAIR_LIST, type ChairKind } from './chairs';
import { gear } from './gear';
import { HELD_XBOW } from './heldart';
import { petSample } from './pets';
import { getPlayerDeath } from './deaths';
import type { ArcherPose } from './archer';
import { FX_DUR } from './config';
import type { PartyBonus, PartyInvite, Vitals } from './types';

/** Players per channel; a full channel spills into the next one. */
export const MAX_PER_CHANNEL = 20;

/* ---------------- room ids ----------------
   A room id is five separate concerns joined into one string:
     eurekaland-<place>-<crowd><hour><dev>
   - prefix: shared by every room this game opens
   - place:  the place key (see placeKey in world.ts)
   - crowd:  a public channel (c2) or a private instance code (pABCDE);
             a private instance is one room per place, whatever the channel
   - hour:   floors only, the UTC hour you entered (-h2026112414)
   - dev:    dev sessions get their own rooms (see dev.ts) */
const APP_ID = 'tehZevo/verdant-bound';
const ROOM_PREFIX = 'eurekaland';
const crowdTag = (channel: number, code: string): string => (code ? `p${code}` : `c${channel}`);
/* Rooms by hour: peers left over from earlier sessions are left behind.
   The hour is fixed when you join a floor's room (through a portal, or
   starting play): if it turns while you're on a floor you stay put, and
   your next portal takes you into the new hour's rooms. Towns have no hour,
   so everyone passing through meets there. (The lobby, counts only, has none.) */
const hourTag = (place: string, hour: string): string => (hour && !isTownId(place) ? `-h${hour}` : '');
/** The room for a place + channel (or instance code) + hour. */
export const roomId = (place: string, channel: number, code = net.code, hour = net.hour): string =>
  `${ROOM_PREFIX}-${place}-${crowdTag(channel, code)}${hourTag(place, hour)}${devTag()}`;
/** The UTC hour stamp for a time: YYYYMMDDHH. */
export const hourStamp = (ms: number): string => new Date(ms).toISOString().slice(0, 13).replace(/[-T]/g, '');

/** The place key the hour was fixed for. */
let hourPlace = '';
/** Fix the hour for a place we're entering: a new place takes the current
 *  hour, and the same place again (rebuilt, or a channel hop) keeps it. The
 *  floor's layout is seeded with it and its room is named with it, so both
 *  must take it from here (#1333: a layout seeded with the last floor's hour
 *  put the ground at another height than everyone else's in the room).
 *  Offline (before Play, or solo) there is no room to match: no hour, so a
 *  floor keeps one layout. */
export function enterHour(place: string): void {
  if (!net.started || net.solo) { net.hour = ''; hourPlace = ''; return; }
  if (place === hourPlace && net.hour) return;
  hourPlace = place;
  net.hour = hourStamp(Date.now());
}

/* ---------------- private instances ---------------- */
/** Letters for instance codes: no I or O, which read as 1 and 0. */
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LEN = 5;

/** A fresh random 5-letter instance code. */
export function newCode(): string {
  const r = new Uint32Array(CODE_LEN);
  crypto.getRandomValues(r);
  return [...r].map((n) => CODE_ABC[n % CODE_ABC.length]).join('');
}

/** Normalise user input to a valid code, or '' if it isn't one. */
export function parseCode(s: string): string {
  const c = s.toUpperCase().replace(/[^A-Z]/g, '');
  return c.length === CODE_LEN ? c : '';
}

/** Everyone else in our room, as far as we've heard. Motion, name and look
 *  arrive separately (and a peer on an older version may never send a look),
 *  so each lives in its own map, keyed by peer id. */
export const roster = {
  /** Buffered motion for playback: a peer shows as a ghost once this arrives. */
  tracks: new Map<string, GhostTrack>(),
  /** Display names. */
  names: new Map<string, string>(),
  /** How each player looks (absent for players on older versions). */
  looks: new Map<string, Look>(),
  /** The chair each player carries, shown under them when they sit (absent: none sent). */
  chairs: new Map<string, ChairKind>(),
  /** The weapon each player holds, by name (absent for players on older versions, #1456). */
  weapons: new Map<string, string>(),
  /** The pet flying around each player (absent: they have none out). */
  pets: new Map<string, PetSample>(),
  /** Each player's level and job (absent for players on older versions). */
  ranks: new Map<string, Rank>(),
  /** Each player's worn title's name (absent: they wear none, #1588). */
  titles: new Map<string, string>(),
  /** The party each player is in, by id (absent: they're in none, #1406). */
  parties: new Map<string, string>(),
  /** When each player joined their party, wall clock (absent: no party). */
  joined: new Map<string, number>(),
  /** Each player's vitals, as their party sees them (absent: none sent). */
  vitals: new Map<string, Vitals>(),
  /** Drop a player who left (their bubbles and emotes too). */
  forget(id: string): void {
    roster.tracks.delete(id); roster.names.delete(id); roster.looks.delete(id); roster.chairs.delete(id); roster.weapons.delete(id);
    roster.pets.delete(id); roster.ranks.delete(id); roster.titles.delete(id);
    roster.parties.delete(id); roster.joined.delete(id); roster.vitals.delete(id);
    clearBubbles(id); clearEmotes(id);
  },
  /** Empty the roster when we change rooms. */
  clear(): void {
    roster.tracks.clear(); roster.names.clear(); roster.looks.clear(); roster.chairs.clear(); roster.weapons.clear();
    roster.pets.clear(); roster.ranks.clear(); roster.titles.clear();
    roster.parties.clear(); roster.joined.clear(); roster.vitals.clear();
    clearShots(); clearBubbles(); clearEmotes(); resetBoost();
  },
};
/** Players in this channel or instance, you included. */
export const playerCount = (): number => roster.tracks.size + 1;
export const net = {
  channel: 1, joined: false,
  /** The place key of the room we're in ('' before the first). */
  place: '',
  /** Private instance code ('' = public channels). */
  code: '',
  /** Nothing connects until the player starts from the main menu. */
  started: false,
  /** Why multiplayer is off, if it is ('' = fine). */
  offline: '',
  /** The player chose offline play from the main menu (#1242): a solo
   *  session even when the browser could connect - no lobby, no rooms,
   *  no ghosts, no chat. A per-session choice: never saved. */
  solo: false,
  /** The UTC hour stamp of the floor room we're in (see hourStamp). */
  hour: '',
};

type Room = ReturnType<typeof joinRoom>;

/* ---------------- lobby ----------------
   One small room shared by everyone (menu or playing): each player posts
   the public place + channel they're on, so the menu can show how busy
   each channel is. Nobody appears as a ghost here; it's counts only. */
/** (dev sessions get their own lobby, see dev.ts) */
const lobbyId = (): string => 'eurekaland-lobby' + devTag();
export const LOBBY_MAX = 100;
interface At { p: string; c: number }
let lobby: Room | null = null;
let lobbyAt: UserState<At> | null = null;
let posted = '';

/* The two things a browser needs for multiplayer, each checked once.
   Trystero signs identities with WebCrypto (secure pages only) and talks to
   peers over WebRTC (some Firefox builds ship it off). */
const hasWebCrypto = (): boolean => typeof globalThis.crypto?.subtle?.generateKey === 'function';
/** Firefox's WebRTC lives under both names; some builds only define one. */
const hasWebRTC = (): boolean =>
  typeof RTCPeerConnection !== 'undefined' ||
  typeof (globalThis as { mozRTCPeerConnection?: unknown }).mozRTCPeerConnection !== 'undefined';

/** True when the browser can actually connect; on false, net.offline says
 *  why and the menu shows "local only" instead of the channel picker. */
export function canConnect(): boolean {
  const why = hasWebCrypto() ? (hasWebRTC() ? '' : 'NO WEBRTC') : 'NEEDS HTTPS'; // console/netStatus text
  if (!why) return true;
  if (!net.offline) console.warn('[net] multiplayer is off:', why);
  net.offline = why;
  return false;
}

export function joinLobby(): void {
  if (lobby || net.solo || !canConnect()) return;
  try {
    lobby = joinRoom({ appId: APP_ID, maxUsers: LOBBY_MAX, identity: 'none' }, lobbyId());
    lobbyAt = lobby.makeUserState<At>('at', { p: '', c: 0 });
    lobby.onError((err) => console.warn('[net] lobby error:', err.code, err.message, err));
    lobby.onPeerJoin((ctx) => log('lobby peer joined', ctx.userId.slice(0, 8)));
    log('joined the lobby');
  } catch (e) { console.warn('[net] lobby failed', e); lobby = null; lobbyAt = null; }
}

/** Leave the lobby room (switching to a solo session, #1242). */
function leaveLobby(): void {
  lobby?.leave();
  lobby = null; lobbyAt = null; posted = '';
}

/** The main menu's online/offline choice (#1242): solo plays the session
 *  alone - the lobby is left, rooms are never joined (see sync) - and a
 *  session back online rejoins the lobby. Never saved: per session. */
export function setSolo(on: boolean): void {
  net.solo = on;
  if (on) leaveLobby(); else joinLobby();
}

/** Players on each public channel of a place (by key), as the lobby reports them. */
export function lobbyCounts(place: string): Map<number, number> {
  const m = new Map<number, number>();
  for (const v of Object.values(lobbyAt?.getAll() ?? {})) {
    if (!v || v.p !== place || !(v.c > 0) || v.c > 99) continue;
    m.set(v.c, (m.get(v.c) ?? 0) + 1);
  }
  return m;
}

/** Post where we are (public channels only; a private instance posts nothing). */
function postLobby(): void {
  const at: At = net.started && !net.code ? { p: net.place, c: net.channel } : { p: '', c: 0 };
  const key = `${at.p}:${at.c}`;
  if (key !== posted && lobbyAt) { posted = key; lobbyAt.set(at); }
}
/** Our side of a name tag: set once, and again whenever your look, chair,
 *  level, job, title, weapon or party changes. `v` is the level and `j` the
 *  job number (#1340); `t` the id of the title we wear, if any (#1588);
 *  `p` the party we're in and `y` when we joined it (#1406). */
interface Who { n: string; l?: Look; c?: ChairKind | null; v?: number; j?: number; t?: string; w?: string; p?: string; y?: number }
/** Our name tag as it stands now. */
const whoNow = (): Who => ({ n: myName(), l: myLook(), c: chair.kind, v: player.level, j: player.job.job, t: wornTitle() || undefined, w: gear.weapon?.name, p: party.id || undefined, y: party.id ? party.since : undefined });
/** What our name tag last carried of the things that change in play (chair,
 *  level, job, title, weapon, party): it is sent again when any of them changes. */
const whoKey = (): string => `${chair.kind}:${player.level}:${player.job.job}:${wornTitle()}:${gear.weapon?.name}:${party.id}:${party.since}`;
let sentWho = '';
/** What we can send to the room. */
interface Sends {
  /** kill counts, in batches; each peer's waves speed up (see boost.ts) */
  kills: number;
  /** every released shot is its own message, so back-to-back shots all show */
  shot: ShotMsg;
  /** a chat line (see chat.ts) */
  chat: string;
  /** an index into EMOTES (see emotes.ts) */
  emote: number;
  /** a cheer, sent only to the player cheered (see cheer.ts) */
  cheer: 1;
  /** a party invite, sent only to the player invited (see party.ts) */
  invite: PartyInvite;
  /** our party's queued EXP and gold, in one batched message (see party.ts) */
  bonus: PartyBonus;
}
/** The live connection to our current room. */
interface Link {
  room: Room;
  /** Our motion, in Trystero's signed per-user store: we own it, peers read it. */
  pos: UserState<Packet>;
  /** Our name and look, in their own store, so they don't ride every motion packet. */
  who: UserState<Who>;
  send: { [K in keyof Sends]: (v: Sends[K], o?: SendOptions) => Promise<void> };
}
let link: Link | null = null;
const rec = new Recorder();

/** Network log lines go to the console, prefixed so they're easy to filter. */
const log = (...a: unknown[]): void => { if (typeof console !== 'undefined') console.info('[net]', ...a); };

function receive(id: string, p: Packet): void {
  let tr = roster.tracks.get(id);
  if (!tr) { roster.tracks.set(id, (tr = newTrack())); log('first position from', id.slice(0, 8)); }
  ingest(tr, p, performance.now());
  if (p.n) roster.names.set(id, cleanName(p.n));
  if (p.pet) roster.pets.set(id, p.pet); else roster.pets.delete(id);
  if (p.vit) roster.vitals.set(id, p.vit); else roster.vitals.delete(id);
}

function meet(id: string, val: Who): void {
  roster.names.set(id, cleanName(val.n));
  // their worn title, if they wear one and we know it (#1588)
  const title = val.t ? titleOf(val.t) : '';
  if (title) roster.titles.set(id, title); else roster.titles.delete(id);
  if (val.l) roster.looks.set(id, cleanLook(val.l)); else roster.looks.delete(id);
  if (val.c && CHAIR_LIST.includes(val.c)) roster.chairs.set(id, val.c); else roster.chairs.delete(id);
  if (typeof val.w === 'string' && Object.keys(HELD_XBOW).includes(val.w)) roster.weapons.set(id, val.w); else roster.weapons.delete(id);
  // their party, if they're in one (#1406)
  const pid = typeof val.p === 'string' ? val.p.slice(0, PARTY.ID_LEN) : '';
  if (pid) { roster.parties.set(id, pid); roster.joined.set(id, Number(val.y) || 0); }
  else { roster.parties.delete(id); roster.joined.delete(id); }
  const rank = cleanRank(val.v, val.j);
  if (!rank) { roster.ranks.delete(id); return; }
  for (const type of rankUps(roster.ranks.get(id), rank)) flourish(id, type);
  roster.ranks.set(id, rank);
}

/** Play a peer's level-up or job-up pillar on their ghost (it follows them, see drawGhosts). */
function flourish(id: string, type: RankUp): void {
  const tr = roster.tracks.get(id);
  const g = tr ? view(tr, performance.now()) : null;
  if (!g) return;
  game.fx.push({ type, x: g.x, y: g.y + 24, t: FX_DUR[type], ghost: id });
}

/** Send to the room, if anyone's there to hear it. */
function toRoom<K extends keyof Sends>(kind: K, v: Sends[K]): void {
  if (net.started && roster.tracks.size) link?.send[kind](v).catch(() => {});
}

/** The two user states: our motion and our name tag, mirrored into the roster. */
function makeStates(room: Room): Pick<Link, 'pos' | 'who'> {
  const pos = room.makeUserState<Packet>('pos', { t: Math.round(performance.now()), f: player.face, s: [[0, Math.round(player.x), Math.round(player.y), 0, 0, 0]] });
  pos.onChange((val, meta) => {
    if (meta.self) return;
    if (meta.removed || !val) roster.tracks.delete(meta.userId);
    else receive(meta.userId, val);
  });
  const who = room.makeUserState<Who>('who', whoNow());
  sentWho = whoKey();
  who.onChange((val, meta) => {
    if (meta.self) return;
    if (meta.removed || !val) {
      roster.names.delete(meta.userId); roster.looks.delete(meta.userId); roster.chairs.delete(meta.userId); roster.weapons.delete(meta.userId); roster.ranks.delete(meta.userId); roster.titles.delete(meta.userId);
      roster.parties.delete(meta.userId); roster.joined.delete(meta.userId); roster.vitals.delete(meta.userId);
    }
    else meet(meta.userId, val);
  });
  watchLook((l) => who.set({ ...whoNow(), l }));
  return { pos, who };
}

/** The actions, each wired to what it does when a peer sends it. */
function makeSends(room: Room): Link['send'] {
  const kills = room.makeAction<number>('kills');
  kills.onMessage((n) => remoteKills(n));
  const shot = room.makeAction<ShotMsg>('shot');
  shot.onMessage((s, ctx) => queueShot(roster.tracks.get(ctx.userId), s, performance.now()));
  const chat = room.makeAction<string>('chat');
  chat.onMessage((s, ctx) =>
    addChat(ctx.userId, chatName(roster.names.get(ctx.userId) ?? '?', roster.titles.get(ctx.userId)), cleanChat(s), tintFor(ctx.userId), performance.now()));
  const emote = room.makeAction<number>('emote');
  emote.onMessage((n, ctx) => { const k = cleanEmote(n); if (k) setEmote(ctx.userId, k, performance.now()); });
  const cheer = room.makeAction<1>('cheer');
  cheer.onMessage((_, ctx) => gotCheer(roster.names.get(ctx.userId) ?? '?'));
  const invite = room.makeAction<PartyInvite>('invite');
  invite.onMessage((v, ctx) => gotPartyInvite(roster.names.get(ctx.userId) ?? '?', v));
  const bonus = room.makeAction<PartyBonus>('bonus');
  bonus.onMessage((v) => gotBonus(v));
  return { kills: kills.send, shot: shot.send, chat: chat.send, emote: emote.send, cheer: cheer.send, invite: invite.send, bonus: bonus.send };
}

function connect(channel: number): void {
  link?.room.leave();
  roster.clear();
  net.channel = channel;
  // the hour the floor was built with (see enterHour)
  const here = placeKey(game.floor.place);
  enterHour(here);
  net.place = here;
  // identity: 'none' gives each tab its own userId; the default persists one
  // per browser, so two tabs in a profile would share a slot and overwrite
  // each other's positions.
  const room = joinRoom({ appId: APP_ID, maxUsers: MAX_PER_CHANNEL, identity: 'none' }, roomId(net.place, channel));
  log('joining', roomId(net.place, channel));
  const l: Link = { room, ...makeStates(room), send: makeSends(room) };
  link = l;
  // A full room (we joined it empty) means everyone is in it: hop to the next.
  // (Private instances have nowhere to spill to: the 21st player just sees nobody.)
  room.onError((err) => {
    console.warn('[net] room error:', err.code, err.message, err);
    if (err.code === 'room-full' && !net.code && !Object.keys(room.getPeers()).length) connect(channel + 1);
  });
  room.onPeerJoin((ctx) => {
    const got = l.pos.getAll()[ctx.userId];
    log('peer joined', ctx.userId.slice(0, 8), 'has position:', !!got);
    if (got) receive(ctx.userId, got);
    const w = l.who.getAll()[ctx.userId];
    if (w?.n) meet(ctx.userId, w);
  });
  room.onPeerLeave((ctx) => { log('peer left', ctx.userId.slice(0, 8)); roster.forget(ctx.userId); });
  net.joined = true;
}

/** A player's name as chat shows it: their worn title ahead of it, if they
 *  wear one (#1588). */
const chatName = (name: string, title: string | undefined): string => (title ? `${title} ${name}` : name);

/** Say something: it shows in our own log and bubble, and goes to the room. */
export function say(raw: string): void {
  const pt = partyTarget(raw);
  if (pt !== null) { partyCommand(pt); return; }
  const who = cheerTarget(raw);
  if (who !== null) { cheerPlayer(who); return; }
  const text = cleanChat(raw);
  if (!text) return;
  addChat(SELF, chatName(myName(), wornTitleName()), text, '#ffffff', performance.now());
  toRoom('chat', text);
}

const CHEER_COL = '#ffb3e6';
const note = (text: string): void => addNote(cleanChat(text), CHEER_COL, performance.now());

/** The peer in our room going by `name`: an exact match, else the only one it starts. */
export function peerNamed(name: string): string | null {
  const want = cleanName(name);
  if (!want) return null;
  const all = [...roster.names.entries()].filter(([id]) => roster.tracks.has(id));
  const exact = all.find(([, n]) => n === want);
  if (exact) return exact[0];
  const starts = all.filter(([, n]) => n.startsWith(want));
  return starts.length === 1 ? starts[0][0] : null;
}

/** `/cheer <name>`: spend a cheer on a player in our channel. */
export function cheerPlayer(name: string): void {
  if (!name) { note(`/CHEER <PLAYER>: +${CHEER.EXP * 100}% EXP FOR THEM · ${cheersLeft()} LEFT`); return; }
  const id = peerNamed(name);
  if (!id) { note(`NO PLAYER ${cleanName(name) || name} HERE`); return; }
  if (!spendCheer()) { note(`NO CHEERS LEFT · NEXT IN ${minutes(nextCheerMs())}`); return; }
  link?.send.cheer(1, { target: id }).catch(() => {});
  note(`YOU CHEERED ${roster.names.get(id)}! ${cheersLeft()} LEFT`);
}

/** A peer cheered us. */
export function gotCheer(by: string): void {
  cheered(cleanName(by) || '?');
  note(`${cleanName(by) || '?'} CHEERED YOU! +${CHEER.EXP * 100}% EXP FOR ${minutes(CHEER.BUFF_MS)}`);
}

/* ---------------- parties (#1406) ---------------- */

/** The other players in our party, as far as we've heard: their ids and the
 *  times they joined. Only members we can see count - a member in another
 *  room is invisible until we meet them again. */
function partyMembers(): { id: string; since: number }[] {
  if (!party.id) return [];
  const out: { id: string; since: number }[] = [];
  for (const [id, pid] of roster.parties) {
    if (pid === party.id && roster.tracks.has(id)) out.push({ id, since: roster.joined.get(id) ?? 0 });
  }
  return out;
}

/** Our party's size, us included. */
export const partyCount = (): number => 1 + partyMembers().length;

/** `/party ...`: invite the named player, leave, or show the usage. Never
 *  said aloud (see say). */
function partyCommand(arg: string): void {
  const act = partyAction(arg);
  if (!act) { note('PARTY INVITE <PLAYER> · PARTY LEAVE'); return; }
  if (act.what === 'leave') { partyLeave(); return; }
  partyInvite(act.name ?? '');
}

/** `/party invite <name>`: pull a player in our channel into our party.
 *  Only the leader can invite; a solo player's invite forms a new party
 *  they lead. The invitee accepts whoever invites (see gotPartyInvite). */
export function partyInvite(name: string): void {
  if (!name) { note('PARTY INVITE <PLAYER> · PARTY LEAVE'); return; }
  const id = peerNamed(name);
  if (!id) { note(`NO PLAYER ${cleanName(name) || name} HERE`); return; }
  if (party.id && !weLead(partyMembers().map((m) => m.since), party.since)) { note('ONLY THE PARTY LEADER CAN INVITE'); return; }
  if (partyCount() >= PARTY.MAX) { note(`PARTY IS FULL - ${PARTY.MAX} MEMBERS`); return; }
  if (!party.id) { party.id = newId(); party.since = Date.now(); }
  link?.send.invite({ id: party.id, y: party.since }, { target: id }).catch(() => {});
  note(`YOU INVITED ${roster.names.get(id)}!`);
}

/** `/party leave`: step out of the party. */
export function partyLeave(): void {
  if (!party.id) { note('YOU ARE NOT IN A PARTY'); return; }
  leaveParty();
  note('YOU LEFT THE PARTY');
}

/** A peer invited us to their party: join it. Their join time keeps them
 *  ahead of ours, so the leader stays the leader (see party.ts). */
export function gotPartyInvite(by: string, inv: PartyInvite): void {
  const id = typeof inv?.id === 'string' ? inv.id.slice(0, PARTY.ID_LEN) : '';
  if (!id) return;
  joinParty(id, Number(inv.y) || 0);
  note(`${cleanName(by) || '?'} INVITED YOU TO A PARTY`);
}

/** A party member's batched kill EXP and gold: each of us earns 10% of it
 *  (see party.ts). The message is room-scoped like every one, so members
 *  in other rooms earn nothing from it. */
export function gotBonus(msg: PartyBonus): void {
  if (!party.id || msg?.p !== party.id) return;
  const { x, g } = shareOf(msg.x, msg.g);
  if (x > 0) { feedMsg(`+${x} EXP`, { col: FEED_GAIN, low: true }); gainExp(x); }
  if (g > 0) { wallet.coins += g; bump('coins', g); feedMsg(`+${g} Gold`, { col: FEED_GAIN, low: true }); }
}

/** Tell the channel we released a shot (muzzle at x,y; tracer len px). */
export function netShot(x: number, y: number, face: number, len: number, n = 1): void {
  toRoom('shot', { t: Math.round(performance.now()), x: Math.round(x), y: Math.round(y), f: face, l: Math.round(len), n });
}

/** Show an emote over your head, and to the room. Any emote locks every
 *  F-key until EMOTE_CD_MS after it fires (#1719). */
export function netEmote(kind: Emote): void {
  const now = performance.now();
  if (!emoteReady(now)) return;
  markEmoteFired(now);
  setEmote(SELF, kind, now);
  toRoom('emote', EMOTES.indexOf(kind));
}

/** A snapshot of the connection, for the console: `archer.netStatus()`. */
export function netStatus(): Record<string, unknown> {
  return {
    started: net.started, offline: net.offline, room: link ? roomId(net.place, net.channel) : null,
    connectedPeers: link ? Object.keys(link.room.getPeers()).length : 0,
    ghosts: roster.tracks.size, names: [...roster.names.values()],
    party: party.id || null, partySize: party.id ? partyCount() : 0,
    lobbyPeers: lobby ? Object.keys(lobby.getPeers()).length : 0,
    lobbyCounts: Object.fromEntries(lobbyCounts(net.place || START_TOWN)),
  };
}

/** The pose the archer is drawn in: an active skill animation wins over movement. */
export function localPose(): ArcherPose {
  if (chair.sitting) return 'sit';
  if (player.rolling) return 'roll';
  if (player.diving) return 'dive';
  // the dive's coil holds the plunge pose; its landing roll slides like a rush
  if (player.cast === 'dive' && player.castT > 0) return player.onGround ? 'rush' : 'dive';
  // Cyclone Sweep's whirl (Trefoil Tempest's vanish has no pose: peers see the shot)
  if (player.skillPose === 'spin' && player.castT > 0) return 'spin';
  if (player.cast === 'rush') return 'rush';
  // Rising Arrows' volley aims the shot up at the sky
  if (player.cast === 'shoot' && player.skillPose === 'aimUp') return 'shootUp';
  // the Crystal Tide / Ember Rain / Skyward Assault casts show the shoot pose
  // too, and so do the Gale Stream's per-shot cast and Bolt Flurry's volley cast
  if (player.cast === 'shoot' || player.cast === 'barrage' || player.cast === 'gale' || player.cast === 'flurry') return 'shoot';
  return player.animState;
}

/** The pose peers should see: down (#1339) from the moment she's knocked out
 *  until she revives, else the pose she's drawn in. */
export const netPose = (): Pose => (getPlayerDeath() || player.hp <= 0 ? 'dead' : localPose());

/** Record our motion; call every frame. Sends a few samples per packet, ~3x a second (see ghost.ts). */
export function sync(): void {
  // changing floors moves us to that floor's rooms, keeping the channel number
  if (!net.started || net.solo || !canConnect()) return;
  if (!link || placeKey(game.floor.place) !== net.place) connect(net.channel);
  postLobby();
  if (link && whoKey() !== sentWho) { sentWho = whoKey(); link.who.set(whoNow()); }
  const p = rec.tick(performance.now(), player.x, player.y, player.vx, player.vy, netPose(), player.face, myName(), petSample(), party.id ? vitalsNow() : undefined);
  if (p) link?.pos.set(p);
  const k = takeBatch(performance.now());
  if (k) toRoom('kills', k);
  // our party's queued kill EXP and gold go out in one batched message
  const b = takeBonus(performance.now());
  if (b && party.id) toRoom('bonus', { p: party.id, x: b.x, g: b.g });
}
