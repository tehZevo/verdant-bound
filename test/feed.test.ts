import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { arena, dummy, ground } from './helpers';
import {
  FEED_FADE_MS, FEED_KEEP_MS, FEED_LINES, FEED_LIFE_MS, feed, feedAlpha, feedLines, feedMsg } from '../src/feed';
import { killMob } from '../src/combat';
import { COIN_LIFE, drops, pickUp } from '../src/economy';
import { gearDrops, gearFor, takeGear, type GearDrop } from '../src/gear';
import { loadCheer } from '../src/cheer';
import { gotoPlace, player } from '../src/state';
import { chat } from '../src/chat';
import { pathById } from '../src/world';

/* The bottom-left feed: the game's one-line notes to you, drawn on the
   canvas in place of the old DOM log. Five lines tall, newest at the
   bottom, each one solid for 2s: the low-priority lines (gold, EXP and
   non-gear items) are gone at 3s, the rest at 5s. */

beforeEach(() => {
  arena();
  loadCheer(null);
  feed.length = 0; drops.length = 0; gearDrops.length = 0;
});
afterEach(() => { feed.length = 0; });

describe('the message feed', () => {
  it('stacks five lines newest-last, and a sixth pushes the oldest off at once', () => {
    for (let i = 1; i <= FEED_LINES; i++) feedMsg(`LINE ${i}`);
    expect(feed.map((l) => l.text)).toEqual(['LINE 1', 'LINE 2', 'LINE 3', 'LINE 4', 'LINE 5']);
    feedMsg('LINE 6');
    expect(feed.map((l) => l.text)).toEqual(['LINE 2', 'LINE 3', 'LINE 4', 'LINE 5', 'LINE 6']);
  });

  it('pushes the low-priority line off first when the feed is full', () => {
    for (let i = 1; i <= 4; i++) feedMsg(`LINE ${i}`);
    feedMsg('+7 Gold', { low: true });
    feedMsg('LINE 5'); // the gold line goes before the older plain ones
    expect(feed.map((l) => l.text)).toEqual(['LINE 1', 'LINE 2', 'LINE 3', 'LINE 4', 'LINE 5']);
  });

  it('keeps a plain line solid for 2s and gone at 5s, a low-priority one at 3s', () => {
    feedMsg('Reached Level 2');
    const kept = feed.at(-1)!;
    expect(feedAlpha(kept, kept.at)).toBe(1);
    expect(feedAlpha(kept, kept.at + FEED_FADE_MS)).toBeCloseTo(1, 5);
    expect(feedAlpha(kept, kept.at + (FEED_FADE_MS + FEED_KEEP_MS) / 2)).toBeCloseTo(0.5, 1);
    expect(feedAlpha(kept, kept.at + FEED_KEEP_MS)).toBeCloseTo(0, 10); // at carries performance.now()'s fraction: the boundary lands on an epsilon, not an exact 0
    expect(feedLines(kept.at + FEED_KEEP_MS + 1)).toHaveLength(0);

    feedMsg('+7 Gold', { low: true });
    const low = feed.at(-1)!;
    expect(feedAlpha(low, low.at + (FEED_FADE_MS + FEED_LIFE_MS) / 2)).toBeCloseTo(0.5, 1);
    expect(feedAlpha(low, low.at + FEED_LIFE_MS)).toBeCloseTo(0, 10);
    expect(feedLines(low.at + FEED_LIFE_MS + 1)).toHaveLength(0);
  });

  it('puts world notices in the feed, not the chat log', () => {
    pathById('tidepools')!.icy = true;
    const chatLines = chat.log.length;
    gotoPlace({ path: 'tidepools', floor: 1 });
    expect(feed.at(-1)!.text).toBe('The ground here is icy: mind your footing.');
    expect(chat.log).toHaveLength(chatLines);
    delete pathById('tidepools')!.icy;
  });

  it('reports what a kill pays out, the gold you scoop up, and what you bag', () => {
    player.exp = 0; player.expNext = 1e9; // so the kill can't also level you up
    const mob = dummy(200); // far enough ahead that its pile can't be scooped up with the test's own
    killMob(mob);
    expect(feed.at(-1)!.text).toBe(`+${mob.exp} EXP`);
    expect(feed.at(-1)!.low).toBe(true); // what a kill pays out stays short

    drops.push({ x: player.x, y: ground().y, vy: 0, v: 7, t: COIN_LIFE, landed: true });
    expect(pickUp()).toBe(7);
    expect(feed.at(-1)!.text).toBe('+7 Gold');
    expect(feed.at(-1)!.low).toBe(true);

    // loot is named the way the gold is, with its count when it's a stack
    const pile: GearDrop = {
      item: { what: 'trophy', trophy: 'Blue Shell', count: 3 },
      x: player.x, y: ground().y - 4, vy: 0, landed: true, t: COIN_LIFE,
    };
    takeGear(pile);
    expect(feed.at(-1)!.text).toBe('+Blue Shell x3');
    expect(feed.at(-1)!.low).toBe(true); // a non-gear item stays short too

    // gear is the kept kind
    const weapon = gearFor('weapon', 1);
    const piece: GearDrop = {
      item: { what: 'gear', gear: weapon },
      x: player.x, y: ground().y - 4, vy: 0, landed: true, t: COIN_LIFE,
    };
    takeGear(piece);
    expect(feed.at(-1)!.text).toBe(`+${weapon.name}`);
    expect(feed.at(-1)!.low).toBe(false);
  });
});
