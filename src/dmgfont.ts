import { newGrid, type Grid } from './grid';

/* ============================================================
   DAMAGE NUMBERS
   A chunky bubble-letter font drawn at its natural size (never scaled):
   wide, round letters with rounded corners and 1px slit holes, each one
   bobbed up or down 1px at random and laid 1px over the one before it,
   each with its own dark outline, so a number reads as one solid blob
   (easy to read even when a stack of them overlaps). Each letter is lit
   on top and shaded underneath, in the number's own colour.
   ============================================================ */

/** The fill of each glyph, '#' on in the number's colour, 'o' on in orange
 *  and 'y' in yellow (8 rows; widths vary). */
const GLYPHS: Record<string, string[]> = {
  0: ['..###..', '.#####.', '###.###', '###.###', '###.###', '###.###', '.#####.', '..###..'],
  1: ['.###.', '####.', '####.', '.###.', '.###.', '.###.', '#####', '.###.'],
  2: ['..###..', '.#####.', '###.###', '...###.', '..###..', '.###...', '#######', '.#####.'],
  3: ['.#####.', '#######', '....###', '..####.', '....###', '###.###', '.#####.', '..###..'],
  4: ['.##.###', '###.###', '###.###', '#######', '.######', '....###', '....###', '....##.'],
  5: ['######.', '###....', '######.', '#######', '....###', '###.###', '.#####.', '..###..'],
  6: ['..####.', '.###...', '######.', '#######', '###.###', '###.###', '.#####.', '..###..'],
  7: ['######.', '#######', '....###', '...###.', '..###..', '.###...', '.###...', '.##....'],
  8: ['..###..', '.#####.', '###.###', '.#####.', '###.###', '###.###', '.#####.', '..###..'],
  9: ['..###..', '.#####.', '###.###', '###.###', '.######', '....###', '..####.', '..###..'],
  M: ['.##...##.', '####.####', '#########', '###.#.###', '###...###', '###...###', '###...###', '.##...##.'],
  I: ['.###.', '#####', '.###.', '.###.', '.###.', '.###.', '#####', '.###.'],
  S: ['..####.', '.######', '###....', '.#####.', '..#####', '....###', '######.', '.####..'],
  // the bang ahead of a crit: a comic-style starburst, hot from the inside
  // out: a yellow core, an orange ring, and eight rays in the number's colour
  '✸': ['#...#...#', '.#.###.#.', '..#oyo#..', '##oyyyo##', '..#oyo#..', '.#.###.#.', '#...#...#', '.........'],
};

/** Glyph height (fill), and the whole number's height with its outline and
 *  the 1px room each letter has to bob up or down. */
export const DMG_GLYPH_H = 8, DMG_H = DMG_GLYPH_H + 3;
const OUTLINE: [number, number, number] = [0x14, 0x10, 0x18];
/** The fixed tones a glyph can use besides the number's own colour. */
const TONES: Record<string, string> = { o: '#ff9a3c', y: '#ffe14d' };

/** A damage number's text: a crit leads with a bang, a starburst (✸1234). */
export const dmgLabel = (v: number, crit: boolean): string => (crit ? '✸' : '') + v;

/** Can this string be drawn in the bubble font? */
export const bubbleable = (s: string): boolean => [...s].every((ch) => GLYPHS[ch]);

/** How far each letter overlaps the one before it, in pixels. */
const TUCK = 1;

/** Width of a string in the bubble font, outline included. */
export const bubbleWidth = (s: string): number => [...s].reduce((w, ch) => w + GLYPHS[ch][0].length + 1 - TUCK, 1 + TUCK);

const rgb = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a: [number, number, number], b: number, k: number): [number, number, number] =>
  [Math.round(a[0] + (b - a[0]) * k), Math.round(a[1] + (b - a[1]) * k), Math.round(a[2] + (b - a[2]) * k)];

/** A string in the bubble font, in colour `col` ('#rrggbb'). */
export function bubbleText(s: string, col: string): Grid {
  const g = newGrid(bubbleWidth(s), DMG_H);
  const put = (x: number, y: number, c: [number, number, number]): void => {
    const i = (y * g.w + x) * 4;
    g.px[i] = c[0]; g.px[i + 1] = c[1]; g.px[i + 2] = c[2]; g.px[i + 3] = 255;
  };
  // where each letter sits: TUCK px over the one before it, and 0 or 1px
  // low at random, so the number looks hand-placed
  const letters: { rows: string[]; x0: number; y0: number }[] = [];
  let x0 = 1;
  for (const ch of s) {
    const rows = GLYPHS[ch];
    letters.push({ rows, x0, y0: Math.random() < 0.5 ? 1 : 2 });
    x0 += rows[0].length + 1 - TUCK;
  }
  // first letter first, so each letter (and its outline) sits on top of the one before
  for (const { rows, x0, y0 } of letters) {
    const w = rows[0].length, h = rows.length;
    const at = (x: number, y: number): string => (x >= 0 && y >= 0 && x < w && y < h ? rows[y][x] : '.');
    const on = (x: number, y: number): boolean => at(x, y) !== '.';
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (on(x, y)) {
        // lit along the top of each stroke, shaded along the bottom
        const c = at(x, y), base = rgb(c === '#' ? col : TONES[c]);
        put(x0 + x, y0 + y, !on(x, y - 1) ? mix(base, 255, 0.45) : !on(x, y + 1) ? mix(base, 0, 0.35) : base);
        continue;
      }
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (on(x + dx, y + dy)) { near = true; break; }
      if (near) put(x0 + x, y0 + y, OUTLINE);
    }
  }
  return g;
}
