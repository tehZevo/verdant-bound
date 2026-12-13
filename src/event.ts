/* ============================================================
   THE CHRISTMAS EVENT (#1580)
   On for the whole of December (the player's local clock), off the rest of
   the year. While it runs:
   - a portal in Mossgate Village leads to Jollyville, a small festive stop
     whose Santa keeps a regular shop that also sells the event's weapons
     (the Jolly Repeaters and the Candy Canes, #1782) and a jolly hat (#1677);
   - every enemy drops a snowflake one time in three, the event's currency
     (the weapons and the hat are priced in them); run-scoped like gold;
   - three enemies wear a festive look (XMAS_LOOKS): the same enemy
     underneath (level, stats, behaviour, drops, quests), drawn and named as
     its Christmas stand-in.
   Open the page with ?xmas=1 (or ?xmas=0) to force it on (or off).
   ============================================================ */

const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('xmas') : null;

/** Forces the event on or off (null: the calendar decides). Tests set it. */
export const xmas = { force: forced === null ? null as boolean | null : forced !== '0' };

/** Is the Christmas event on: the whole of December, or forced (see xmas). */
export const christmasOn = (now: Date = new Date()): boolean => xmas.force ?? now.getMonth() === 11;

/** The event's town, and the town whose portal leads to it. */
export const XMAS_TOWN = 'jollyville', XMAS_GATE = 'mossgate';

/** The event's currency: a trophy-style drop that goes to the wallet. */
export const SNOWFLAKE = 'Snowflake';
/** One kill in this many drops a snowflake while the event runs. */
export const SNOW_RATE = 1 / 3;
/** The jolly hat's price, in snowflakes (#1677): Santa's shop sells it beside
 *  the event's weapons, and once bought it is worn for nothing all year. */
export const SNOW_HAT_PRICE = 100;

/** A piece of event gear: off the ladder, kept by name in a save. */
export interface EventGear { kind: 'weapon' | 'armor'; name: string; lvl: number; watt: number }

/** The event's weapons (#1580, #1782), sold only by Jollyville's Santa, each
 *  2 watt over the ladder's crossbow of its level. */
export const JOLLY_REPEATERS: EventGear = { kind: 'weapon', name: 'Jolly Repeaters', lvl: 60, watt: 2 };
export const CANDY_CANES: EventGear = { kind: 'weapon', name: 'Candy Canes', lvl: 30, watt: 2 };
/** What each event weapon costs, in snowflakes, by name (#1782). */
export const SNOW_PRICES: Readonly<Record<string, number>> = { 'Jolly Repeaters': 50, 'Candy Canes': 30 };
/** Pieces off the ladder that a save keeps by name (see save.ts cleanGear),
 *  in the order Santa stocks them. */
export const EVENT_GEAR: readonly EventGear[] = [JOLLY_REPEATERS, CANDY_CANES];

/** The Christmas stand-ins, by the enemy they stand in for. */
export const XMAS_LOOKS: Readonly<Record<string, string>> = {
  'Garden Snail': 'Festive Snail',
  Goooat: 'Reindeeeer',
  'Crystal Golem': 'Snowman',
};

/** The name an enemy is drawn and labelled as: its stand-in's while the event runs. */
export const mobLook = (name: string): string => (christmasOn() && XMAS_LOOKS[name]) || name;
