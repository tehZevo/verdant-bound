import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   GIFT BOX ART (#1783)
   Santa's jolly gift box: a red box under a wider lid, tied with a gold
   ribbon and a bow. A bare 10x10 glyph like the other item icons, drawn
   in the shop's 12x12 icon cell. Baked to PNG with the rest of the
   scenery (artsheets.ts: misc/gift).
     o outline   h red highlight   r red   R red shade
     g ribbon    G ribbon shade
   ============================================================ */

const GIFT = [
  '.oo....oo.',
  'oggo..oggo',
  'oooGggGooo',
  'ohrrgGrrRo',
  'oRRRgGRRRo',
  '.ohrgGrRo.',
  '.orrgGrRo.',
  '.orrgGrRo.',
  '.oRRgGRRo.',
  '.oooooooo.',
];

const PAL: Record<string, string> = {
  o: '#0d1424',
  h: '#ff9a8a',
  r: '#e8463a',
  R: '#a8242a',
  g: '#ffd166',
  G: '#c89a2a',
};

/** The gift box's icon. */
export function giftGrid(): Grid {
  const g = newGrid(GIFT[0].length, GIFT.length);
  GIFT.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) fillRect(g, x, y, 1, 1, PAL[ch]); }));
  return g;
}
