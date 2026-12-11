import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   PET HATS
   The hats the pet keeper sells (pet.hat: 0 is none, then these in
   order): the archer's stylist set, scaled down to pet size, so each
   reads as a shape rather than a detail. Each is authored facing right
   and sits with the middle of its bottom row on the pet's head spot
   (petart.ts: petHatSpot), so one hat fits every pet. Baked to PNG with
   the rest of the scenery (artsheets.ts: pethat/<n>).
   ============================================================ */

export interface PetHatDef { name: string; pal: Record<string, string>; rows: string[]; /** An event hat (#1677): the keeper sells it in December only. */ event?: boolean }

const OUT = '#1b2235';

/** What every pet hat costs, once (#1132): a pricier treat than an archer's hat. */
export const PET_HAT_PRICE = 2000;

export const PET_HATS: PetHatDef[] = [
  { name: 'STRAW HAT', pal: { y: '#e8c870', Y: '#c8a048', r: '#c8443a' }, rows: [
    '..oooo..',
    '.oyyyyo.',
    '.orrrro.',
    'oyyyyyyo',
    '.oooooo.',
  ] },
  { name: 'CAP', pal: { b: '#3a6ad0', B: '#284a98', w: '#ffffff' }, rows: [
    '.oooo...',
    'obbwbo..',
    'oBbbbBBo',
    '.oooooo.',
  ] },
  { name: 'TOP HAT', pal: { k: '#2a2d3a', K: '#45495a', r: '#a8303a' }, rows: [
    '.oooo.',
    '.oKko.',
    '.oKko.',
    '.orro.',
    'oKkkko',
    '.oooo.',
  ] },
  { name: 'WIZARD HAT', pal: { b: '#4a4ab8', B: '#34348a', y: '#ffd166' }, rows: [
    'oo.....',
    '.oBo...',
    '..oBbo.',
    '.oBbybo',
    'oyyyyyo',
    '.ooooo.',
  ] },
  { name: 'CROWN', pal: { y: '#ffd166', Y: '#c9952f', r: '#e0405a' }, rows: [
    '.o.o.o.',
    'oyoyoyo',
    'oyyryyo',
    'oYYYYYo',
    '.ooooo.',
  ] },
  // The jolly hat (#1677): a Santa hat of red and white, its tip flopped over
  // with a snow-white pom. December only (see pets.ts), then yours for good.
  { name: 'JOLLY HAT', event: true, pal: { r: '#d8303a', R: '#a02028', w: '#ffffff' }, rows: [
    '.....oo.',
    '....owwo',
    '...orrro',
    '.oRRRRRo',
    '.owwwwwo',
    '.oooooo.',
  ] },
];

/** Pet hat `n` (1 = the first in PET_HATS) as pixels. */
export function petHatGrid(n: number): Grid {
  const h = PET_HATS[n - 1], all: Record<string, string> = { o: OUT, ...h.pal };
  const g = newGrid(h.rows[0].length, h.rows.length);
  h.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (all[ch]) fillRect(g, x, y, 1, 1, all[ch]); }));
  return g;
}
