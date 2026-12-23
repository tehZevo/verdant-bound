/* ============================================================
   PARTIES
   `/party invite <player>` pulls a player in your channel into your
   party (#1406). From then on each member's vitals ride their motion
   packets to the rest of the party (drawn over their ghosts, see
   drawentities.ts), and a member's kill EXP and gold pickups earn the
   others a 10% share, sent as one batched bonus message. Leadership is
   derived, never assigned: the member whose join time is earliest leads,
   and only the leader can invite (a solo player's invite forms a new
   party they lead). A party is per session: never saved, and it survives
   room changes - only leaving or reloading ends it.
   No networking imports: net.ts sends and receives, combat.ts and
   economy.ts queue what their kills and pickups earned.
   ============================================================ */

import { player } from './state';
import type { Vitals } from './types';

export const PARTY = {
  MAX: 8,             // members per party
  SHARE: 0.1,         // a member's kill EXP / gold pays the others 10%
  X_CAP: 1_000_000,   // EXP a received bonus may carry
  G_CAP: 10_000_000,  // gold a received bonus may carry
  ID_LEN: 32,         // received party ids are capped
  SEND_MS: 1000,      // queued bonuses go out at most once a second
};

/** Our party, if any: `id` is the shared random identifier every member
 *  carries, `since` the wall-clock time we joined. The earliest join
 *  leads. Per session only: never saved. */
export const party = { id: '', since: 0 };

/** The EXP and gold our kills and pickups have earned, sent to the party
 *  in one batched message (see takeBonus). */
const bonus = { exp: 0, gold: 0, lastSend: -Infinity };

/** A fresh random party id: short enough to ride every motion packet,
 *  random enough that two parties almost never share one. */
export function newId(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)];
  return s;
}

/** The argument after `/party` in a chat line ('' if none), or null if the
 *  line isn't a party command. */
export function partyTarget(line: string): string | null {
  const m = /^\/party(?:\s+(.*))?$/i.exec(line.trim());
  return m ? (m[1] ?? '').trim() : null;
}

/** What a `/party` argument asks for: invite the named player, or leave.
 *  Null when it's neither, which shows the usage note. */
export function partyAction(arg: string): { what: 'invite' | 'leave'; name?: string } | null {
  const invite = /^invite\s+(.+)$/i.exec(arg.trim());
  if (invite) return { what: 'invite', name: (invite[1] ?? '').trim() };
  if (/^leave$/i.test(arg.trim())) return { what: 'leave' };
  return null;
}

/** The join time an invitee takes from a leader's: always after the
 *  leader's, even if the two clocks disagree. */
const joinedAt = (leaderSince: number, now: number = Date.now()): number =>
  Math.max(now, leaderSince + 1);

/** Join the party `id`, its leader having joined at `leaderSince`. A
 *  re-invite to the party we're already in changes nothing; an invite to
 *  another party replaces ours. */
export function joinParty(id: string, leaderSince: number, now: number = Date.now()): void {
  const clean = id.slice(0, PARTY.ID_LEN);
  if (!clean || party.id === clean) return;
  party.id = clean;
  party.since = joinedAt(leaderSince, now);
}

/** Leave the party, dropping anything still queued for it. */
export function leaveParty(): void {
  party.id = '';
  party.since = 0;
  bonus.exp = 0; bonus.gold = 0; bonus.lastSend = -Infinity;
}

/** Whether we lead: no visible member joined strictly earlier (a tie is
 *  ours). `joins` are the other members' join times. */
export const weLead = (joins: number[], our: number): boolean => joins.every((s) => s >= our);

/** A member's kill earned EXP: queue it for the party. */
export function queueKillExp(exp: number): void {
  if (!party.id || !(exp > 0)) return;
  bonus.exp += exp;
}

/** A member picked up gold: queue it for the party. */
export function queueGold(gold: number): void {
  if (!party.id || !(gold > 0)) return;
  bonus.gold += gold;
}

/** The queued EXP and gold to send now (and reset them), or null if
 *  nothing is due: one message per batch, at most once a second (see
 *  boost.ts's takeBatch). */
export function takeBonus(now: number): { x: number; g: number } | null {
  if ((!bonus.exp && !bonus.gold) || now - bonus.lastSend < PARTY.SEND_MS) return null;
  bonus.lastSend = now;
  const x = bonus.exp, g = bonus.gold;
  bonus.exp = 0; bonus.gold = 0;
  return { x, g };
}

/** The EXP and gold a received bonus pays us: 10% of each, clamped so one
 *  flooded or glitched peer can't hand us a fortune. */
export function shareOf(x: unknown, g: unknown): { x: number; g: number } {
  const cx = Math.max(0, Math.min(PARTY.X_CAP, Math.floor(Number(x) || 0)));
  const cg = Math.max(0, Math.min(PARTY.G_CAP, Math.floor(Number(g) || 0)));
  return { x: Math.round(cx * PARTY.SHARE), g: Math.round(cg * PARTY.SHARE) };
}

/** Our vitals right now: what our party's ghosts draw over us. */
export function vitalsNow(): Vitals {
  return {
    h: Math.round(player.hp), hm: Math.round(player.hpMax),
    m: Math.round(player.mp), mm: Math.round(player.mpMax),
    st: player.effects.map((e) => e.kind),
  };
}