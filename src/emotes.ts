/* ============================================================
   EMOTES
   F1-F8 each show a face for a few seconds, and everyone in the room
   sees it on your ghost (sent as its own message, like a shot). It's
   drawn on the archer's own face (layered.ts). A hit makes you flinch,
   held as long as any emote. Any emote locks every F-key for EMOTE_CD_MS
   after it fires (#1719).
   Between emotes the face blinks on its own: each blink is followed by the
   next 2-6s later (drawn per blink), sometimes with a quick double after it,
   at moments each player's id picks, so a room of archers never blinks in sync.
   ============================================================ */

import { hashStr, seeded } from './rng';

export const EMOTES = ['flinch', 'smile', 'unamused', 'cry', 'angry', 'surprised', 'ugh', 'hearts'] as const;
export type Emote = typeof EMOTES[number];

/** How long an emote stays up, ms. */
export const EMOTE_MS = 3000;

/** After any emote fires, every F-key emote is locked this long (#1719), ms. */
export const EMOTE_CD_MS = 3000;

/** When the last emote fired (ms); -Infinity until the first one. */
let emoteFiredAt = -Infinity;

/** Whether an F-key emote can fire at `now` (#1719): after any emote fires,
 *  every F-key (the same one included) is locked until EMOTE_CD_MS later. */
export function emoteReady(now: number): boolean { return now - emoteFiredAt >= EMOTE_CD_MS; }

/** Record that an emote fired at `now` (#1719). */
export function markEmoteFired(now: number): void { emoteFiredAt = now; }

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

/** The blink clock (#1344): each blink is followed by the next one 2-6s
 *  later, the gap drawn independently for every blink; sometimes a blink is
 *  followed by a quick second one (a double) instead. Each player's rolls
 *  come from their own id, so a room of archers never blinks in sync. */
export const BLINK_GAP_MIN = 2000, BLINK_GAP_MAX = 6000, BLINK_MS = 150;
/** How often a blink is followed by a quick second blink. */
const BLINK_DOUBLE = 0.15;
/** A double's second blink opens this long after the first closes, ms. */
const BLINK_DOUBLE_GAP = 150;

/** One of a player's per-blink rolls: fixed by their id and the roll number,
 *  so the schedule is the same everywhere their face is drawn. */
const blinkRoll = (id: string, n: number): number => seeded(hashStr(id) ^ (n + 1))();

/** A player's blink plan: the next blink's start, its index in the sequence,
 *  and the last `now` it was advanced to (a clock that goes backwards — a
 *  test's, say — rebuilds the plan from the start). */
interface BlinkPlan { at: number; idx: number; seen: number }
const blinkPlans = new Map<string, BlinkPlan>();

/** The blink after `plan`: a quick second one when the roll says double,
 *  otherwise the next one 2-6s out, the gap drawn for this blink. */
function nextBlink(id: string, plan: BlinkPlan): BlinkPlan {
  const idx = plan.idx + 1;
  const quick = blinkRoll(id, idx + 1) < BLINK_DOUBLE;
  const gap = quick ? BLINK_MS + BLINK_DOUBLE_GAP
    : BLINK_GAP_MIN + blinkRoll(id, idx + 100001) * (BLINK_GAP_MAX - BLINK_GAP_MIN);
  return { at: plan.at + gap, idx, seen: plan.seen };
}

/** Whether a player's eyes are shut for a blink at `now` (ms). */
export function blinking(id: string, now: number): boolean {
  let plan = blinkPlans.get(id);
  if (!plan || now < plan.seen) plan = { at: blinkRoll(id, 0) * BLINK_GAP_MAX, idx: 0, seen: -1 };
  while (plan.at + BLINK_MS <= now) plan = nextBlink(id, plan); // the blink is over: plan the next
  plan.seen = now;
  blinkPlans.set(id, plan);
  return now >= plan.at && now < plan.at + BLINK_MS;
}

/** Forget one player's emote (they left), or everyone's (we changed rooms). */
export function clearEmotes(id?: string): void {
  if (id === undefined) { emotes.clear(); blinkPlans.clear(); }
  else emotes.delete(id);
}
