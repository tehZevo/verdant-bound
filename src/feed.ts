import { clamp } from './util';

/* ============================================================
   MESSAGE FEED
   The game's one-line notes to you: what you just bagged, the EXP a
   kill paid out, the gold you scooped up, the boss calling for help.
   They stack in the bottom-left corner, newest at the bottom, five at
   a time. A line is solid for 2s, then fades out over its remaining
   seconds: the low-priority lines (gold, EXP and non-gear items) are
   gone at 3s, the rest at 5s. A new line pushes the rest up, and the
   oldest low-priority line is the one pushed off first.
   (This is what the messages get drawn on, in place of the DOM panel.)
   ============================================================ */

/** Lines on screen at once. */
export const FEED_LINES = 5;
/** A line starts fading here... */
export const FEED_FADE_MS = 2000;
/** ...and a low-priority line (gold, EXP, non-gear items) is gone here:
 *  it stays short and is pushed off first when the feed is full. */
export const FEED_LIFE_MS = 3000;
/** Plain notes and gear pickups are kept longer: gone here. */
export const FEED_KEEP_MS = 5000;
/** Plain notes are written in the HUD's text colour. */
export const FEED_COL = '#dbe6f5';
/** What you earn (gold, EXP) wears the HUD's gold. */
export const FEED_GAIN = '#ffd166';
/** ...and what you pick up wears a blue that reads against the dark. */
export const FEED_ITEM = '#8ec5ff';

/** One line: what it says and the colour it's written in, when it arrived,
 *  and whether it is one of the low-priority ones. */
export interface FeedLine { text: string; col: string; at: number; low: boolean }

export const feed: FeedLine[] = [];

/** Put a line at the bottom of the feed, pushing the rest up. The feed
 *  holds FEED_LINES lines: the oldest low-priority one is pushed off
 *  first, so the kept lines outlast the earn lines. */
export function feedMsg(text: string, opts: { col?: string; low?: boolean } = {}): void {
  feed.push({ text, col: opts.col ?? FEED_COL, at: performance.now(), low: opts.low ?? false });
  while (feed.length > FEED_LINES) {
    const i = feed.findIndex((l) => l.low);
    feed.splice(i < 0 ? 0 : i, 1);
  }
}

/** How opaque a line is right now: solid for its first 2s, then fading
 *  out until it is gone — at 3s for a low-priority line, 5s for a kept one. */
export const feedAlpha = (l: FeedLine, now = performance.now()): number => {
  const life = l.low ? FEED_LIFE_MS : FEED_KEEP_MS;
  return clamp(1 - (now - l.at - FEED_FADE_MS) / (life - FEED_FADE_MS), 0, 1);
};

/** The lines on screen, oldest first. Fully faded ones go as they're read. */
export function feedLines(now = performance.now()): FeedLine[] {
  while (feed.length && feedAlpha(feed[0], now) <= 0) feed.shift();
  return feed;
}
