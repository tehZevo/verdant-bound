import { BASIC, hatFits, startHat, type Look } from './look';
import { EVENT_HAT } from './hatart';

/* ============================================================
   TOWN LOOKS
   Every town's stylist offers the basic styles and colours plus its
   own extras (a hair style or colour, and two eye colours, that suit
   the place). An extra is bought there for its gold price; once
   bought it's yours for good, on offer at every stylist and the main
   menu's LOOK. Hats work the same way (#1796): one is bought for its
   price, then worn free forever. Kept on this device.
   ============================================================ */

/** A town's extra: a hair style (for one body: `body`), a hair colour or an eye colour. */
type Extra = { k: 'style' | 'hair' | 'eyes'; i: number; price: number; body?: number };
/** Each locked hair style is its own purchase, for its own body (hers 0, his 1). */
const style = (body: number, i: number): Extra => ({ k: 'style', i, price: 5000, body });
const TWIN_TAILS = style(0, 2), TWIN_DRILLS = style(0, 3), SPIKY = style(1, 2);
const hair = (i: number): Extra => ({ k: 'hair', i: BASIC.hair! + i, price: 3000 });
/** Eye colours, by EYES index (look.ts); black (0) is basic. */
const BROWN = 1, BLUE = 2, GREEN = 3, HAZEL = 4, VIOLET = 5, RED = 6, AMBER = 7;
const eyes = (...cols: number[]): Extra[] => cols.map((i) => ({ k: 'eyes', i, price: 2000 }));

/** Each town's extras (hair colour indices count from the first non-basic colour).
 *  A hair extra is one town's own; eye colours are shared by several towns. */
export const TOWN_LOOKS: Record<string, Extra[]> = {
  'Saltwick Port': [hair(0), SPIKY, ...eyes(BLUE, HAZEL)], // auburn
  'Driftwood Rest': [hair(13), ...eyes(BROWN, HAZEL)],    // sand
  'Mossgate Village': [hair(7), ...eyes(GREEN, HAZEL)],   // moss
  'Bower Hamlet': [TWIN_TAILS, ...eyes(GREEN, BROWN)],
  'Sporehollow Camp': [hair(3), ...eyes(VIOLET, RED)],    // lavender
  'Glimmerdeep Town': [hair(12), ...eyes(BLUE, VIOLET)],  // violet
  'Treetop Rest': [...eyes(GREEN, HAZEL)],                // every hair colour is spoken for: leaf-green eyes
  'Reedmouth Village': [hair(4), ...eyes(HAZEL, GREEN)],  // mint
  'Tidewatch Outpost': [hair(2), ...eyes(BLUE, BROWN)],   // navy
  'Wrackhaven Cove': [hair(17), ...eyes(GREEN, BLUE)],    // copper
  'Stillwater Town': [hair(8), ...eyes(BLUE, GREEN)],     // sky
  'Thistledown Rest': [hair(14), ...eyes(VIOLET, GREEN)],   // rose (#1023)
  'Lantern Inn': [hair(11), ...eyes(AMBER, RED)],         // gold (#1023)
  'Emberfold Village': [hair(16), ...eyes(RED, AMBER)],   // ember
  'Highcrag Hold': [hair(21), ...eyes(BROWN, AMBER)],     // olive
  'Cloudharbor Town': [hair(9), ...eyes(BLUE, BROWN)],    // snow
  'The Toy Box': [hair(5), ...eyes(HAZEL, BROWN)],        // orange (#1023)
  'Summit Lodge': [hair(1), ...eyes(BROWN, BLUE)],        // platinum
  'Hollowmere Town': [hair(18), ...eyes(BLUE, GREEN)],    // peach
  'Bellcourt Abbey': [hair(22), ...eyes(AMBER, VIOLET)],  // plum
  'Willowmere Village': [hair(10), ...eyes(GREEN, HAZEL)],// chestnut
  'Duskmeadow Hamlet': [hair(6), ...eyes(VIOLET, RED)],   // crimson
  'Nullhaven Refuge': [hair(19), ...eyes(VIOLET, AMBER)], // void
  'Ashen Gate Fort': [hair(20), ...eyes(BROWN, RED)],     // ash
  'Banneret Keep': [TWIN_DRILLS, hair(15), ...eyes(BLUE, AMBER)], // royal blue and gold eyes
};

const STORE = 'archer-game:looks-unlocked';
let unlocked: Set<string> | null = null;
/** The unlock's stored key: a style is per body (`style:<body>:<i>`), colours are shared. */
const key = (k: keyof Look, i: number, body: number): string => (k === 'style' ? `style:${body}:${i}` : `${k}:${i}`);
function load(): Set<string> {
  if (!unlocked) {
    try { unlocked = new Set((JSON.parse(localStorage.getItem(STORE) ?? '[]') as unknown[]).filter((v): v is string => typeof v === 'string')); }
    catch { unlocked = new Set(); }
  }
  return unlocked;
}

/** Is this option basic (everyone has it)? Body, skin and outfit always are.
 *  The event hat is not (#1677): it is bought at Santa's shop for snowflakes,
 *  and only then does every stylist offer it. */
export const isBasic = (k: keyof Look, i: number): boolean =>
  !(k === 'hat' && i === EVENT_HAT) && (BASIC[k] === undefined || i < BASIC[k]!);

/** Has this player unlocked this option for this body (or is it basic)? */
export const isUnlocked = (k: keyof Look, i: number, body: number): boolean => isBasic(k, i) || load().has(key(k, i, body));

/** The town's own extra for this option on this body, if it is one. */
const townExtra = (town: string | null, k: keyof Look, i: number, body: number): Extra | undefined =>
  town ? TOWN_LOOKS[town]?.find((e) => e.k === k && e.i === i && (e.body ?? body) === body) : undefined;

/** Is this one of the town's own extras, for this body? */
export const townOffers = (town: string | null, k: keyof Look, i: number, body: number): boolean => !!townExtra(town, k, i, body);

/** What this option's town extra costs for this body (0 when it is not one). */
export const extraPrice = (town: string | null, k: keyof Look, i: number, body: number): number =>
  townExtra(town, k, i, body)?.price ?? 0;

/** Buy this option's town extra for this body: yours for good (#1796). */
export const buyExtra = (town: string | null, k: keyof Look, i: number, body: number): void => {
  const e = townExtra(town, k, i, body);
  if (e) unlockExtras([e], body);
};

/** What a stylist can give you: everything unlocked, plus the town's own
 *  extras - but never a hat your body can't wear. */
export const offeredAt = (town: string | null) => (k: keyof Look, i: number, body: number): boolean =>
  (k !== 'hat' || hatFits(i, body)) && (isUnlocked(k, i, body) || townOffers(town, k, i, body));

/** The town's extras this look wears that you haven't bought yet. */
export function unboughtExtras(town: string | null, l: Look): Extra[] {
  const out: Extra[] = [];
  for (const k of ['style', 'hair', 'eyes'] as const) {
    const e = townExtra(town, k, l[k], l.body);
    if (e && !isUnlocked(k, e.i, l.body)) out.push(e);
  }
  return out;
}

/** Buy these extras (for this body): each is yours for good. */
export function unlockExtras(extras: Extra[], body: number): void {
  const s = load();
  for (const e of extras) s.add(key(e.k, e.i, e.body ?? body));
  try { localStorage.setItem(STORE, JSON.stringify([...s])); } catch { /* no storage */ }
}

/** Mark a hat bought: every stylist offers it from now on, and it costs
 *  nothing to put on. Santa's shop takes snowflakes (#1677); a town
 *  stylist takes gold (#1796). */
export function unlockHat(n: number): void {
  load().add(key('hat', n, 0));
  try { localStorage.setItem(STORE, JSON.stringify([...load()])); } catch { /* no storage */ }
}

/** What going uncovered costs her the first time (on top of the fee); after
 *  that it's hers for good (#1510). His is free. */
export const UNCOVER_PRICE = 1_000_000;
const UNCOVERED = 'uncovered';

/** Does going uncovered still cost this body the UNCOVER_PRICE? */
export const uncoverLocked = (body: number): boolean => body === 0 && !load().has(UNCOVERED);

/** She's paid to go uncovered: it's free (bar the fee) from now on. */
export function unlockUncovered(): void {
  load().add(UNCOVERED);
  try { localStorage.setItem(STORE, JSON.stringify([...load()])); } catch { /* no storage */ }
}

/** Can this body wear hat `i` without paying again (#1796)? The hat a body
 *  starts in is its own; a bought hat is in the save (Santa's jolly hat
 *  included); going uncovered is free once she has paid the 1M. */
export const hatOwned = (i: number, body: number): boolean =>
  i === 0 ? !uncoverLocked(body) : i === startHat(body) || load().has(key('hat', i, body));

/** A hat worn from before #1796 was already paid for under the old fee flow:
 *  record it, so the stylist doesn't charge for it again. */
export function keepWornHat(body: number, hat: number): void {
  if (hat !== 0 && hat !== startHat(body)) unlockHat(hat);
}

/** Forget every unlock (tests). */
export function clearUnlocks(): void { load().clear(); try { localStorage.removeItem(STORE); } catch { /* no storage */ } }
