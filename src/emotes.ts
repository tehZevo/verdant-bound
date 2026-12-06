/* ============================================================
   EMOTES
   F1-F7 each show a face for a few seconds, and everyone in the room
   sees it on your ghost (sent as its own message, like a shot). It's
   drawn on the archer's own face (layered.ts). A hit makes you flinch,
   held as long as any emote.
   Between emotes the face blinks on its own clock, in every pose: once
   every few seconds, at a moment each player's id picks, so a room of
   archers never blinks in sync.
   ============================================================ */

import { hashStr, seeded } from './rng';

export const EMOTES = ['flinch', 'smile', 'unamused', 'cry', 'angry', 'surprised', 'ugh'] as const;
export type Emote = typeof EMOTES[number];

/** How long an emote stays up, ms. */
export const EMOTE_MS = 3000;

/** Each player's current emote (SELF for you, peer ids for the others). */
export const emotes = new Map<string, { kind: Emote; at: number; ms: number }>();

/** Clean an emote index from the network (anything else is ignored). */
export const cleanEmote = (v: unknown): Emote | null =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < EMOTES.length ? EMOTES[v as number] : null;

export function setEmote(id: string, kind: Emote, now: number, ms = EMOTE_MS): void { emotes.set(id, { kind, at: now, ms }); }

/** The emote showing over a player right now (null once it has run out). */
export function emoteFor(id: string, now: number): Emote | null {
  const e = emotes.get(id);
  if (!e) return null;
  if (now - e.at > e.ms) { emotes.delete(id); return null; }
  return e.kind;
}

/** The blink clock: each BLINK_EVERY ms holds one blink, BLINK_MS long,
 *  starting somewhere in its middle (so two blinks are never too close). */
export const BLINK_EVERY = 4000, BLINK_MS = 150;
const BLINK_EARLIEST = 1000, BLINK_LATEST = 3000;

/** Whether a player's eyes are shut for a blink at `now` (ms). */
export function blinking(id: string, now: number): boolean {
  const slot = Math.floor(now / BLINK_EVERY);
  const start = BLINK_EARLIEST + seeded(hashStr(id) ^ slot)() * (BLINK_LATEST - BLINK_EARLIEST);
  const into = now - slot * BLINK_EVERY - start;
  return into >= 0 && into < BLINK_MS;
}

/** Forget one player's emote (they left), or everyone's (we changed rooms). */
export function clearEmotes(id?: string): void { if (id === undefined) emotes.clear(); else emotes.delete(id); }
