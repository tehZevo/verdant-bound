/* ============================================================
   THE CHRISTMAS EVENT (#1580)
   On for the whole of December (the player's local clock), off the rest of
   the year. While it runs:
   - a portal in Mossgate Village leads to Jollyville, a small festive stop
     whose Santa keeps a regular shop that also sells the Candy Canes and a
     jolly hat (#1677);
   - every enemy drops a snowflake one time in three, the event's currency
     (the Candy Canes cost SNOW_PRICE of them); run-scoped like gold;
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
/** The Candy Canes' price, in snowflakes (#1677: cut from 100 to 50). */
export const SNOW_PRICE = 50;
/** The jolly hat's price, in snowflakes (#1677): Santa's shop sells it beside
 *  the Candy Canes, and once bought it is worn for nothing all year. */
export const SNOW_HAT_PRICE = 100;

/** The event's weapon (#1580): a Lv.60 pair, the Auroras' equal, sold only by
 *  Jollyville's Santa for SNOW_PRICE snowflakes. */
export const CANDY_CANES = { kind: 'weapon', name: 'Candy Canes', lvl: 60 } as const;
/** Pieces off the ladder that a save keeps by name (see save.ts cleanGear). */
export const EVENT_GEAR: readonly { kind: 'weapon' | 'armor'; name: string; lvl: number }[] = [CANDY_CANES];

/** The Christmas stand-ins, by the enemy they stand in for. */
export const XMAS_LOOKS: Readonly<Record<string, string>> = {
  'Garden Snail': 'Festive Snail',
  Goooat: 'Reindeeeer',
  'Crystal Golem': 'Snowman',
};

/** The name an enemy is drawn and labelled as: its stand-in's while the event runs. */
export const mobLook = (name: string): string => (christmasOn() && XMAS_LOOKS[name]) || name;
