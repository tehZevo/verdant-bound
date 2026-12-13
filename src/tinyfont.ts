/* ============================================================
   TINY FONT
   A compact 5x5 pixel font for the HUD's HP / MP / EXP bars and level
   line, where the 5x7 font is too tall for the bars. Only the characters
   those readouts use (digits, K/M, '.', '%', the bar labels and LV).
   ============================================================ */

/** Each glyph's rows, '#' on; 5 rows, widths vary ('.' is one wide). The whole
 *  alphabet is here so mob names ("LV.3 BLUE CRAB") read on the HUD, plus the
 *  punctuation the message feed's sentences and the world labels' need. */
const GLYPHS: Record<string, string[]> = {
  0: ['.###.', '#..##', '#.#.#', '##..#', '.###.'],
  1: ['.##..', '#.#..', '..#..', '..#..', '#####'],
  2: ['####.', '....#', '.###.', '#....', '#####'],
  3: ['####.', '....#', '.###.', '....#', '####.'],
  4: ['#..#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '####.'],
  6: ['.###.', '#....', '####.', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '..#..'],
  8: ['.###.', '#...#', '.###.', '#...#', '.###.'],
  9: ['.###.', '#...#', '.####', '....#', '.###.'],
  A: ['.###.', '#...#', '#####', '#...#', '#...#'],
  B: ['####.', '#...#', '####.', '#...#', '####.'],
  C: ['.###.', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '####.', '#....', '#####'],
  F: ['#####', '#....', '####.', '#....', '#....'],
  G: ['.###.', '#....', '#.###', '#...#', '.###.'],
  H: ['#...#', '#...#', '#####', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '#####'],
  J: ['....#', '....#', '....#', '#...#', '.###.'],
  K: ['#...#', '#..#.', '###..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '####.', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#..#.', '.##.#'], // the O's ring, its bottom-right corner a tail crossing out
  R: ['####.', '#...#', '####.', '#..#.', '#...#'],
  S: ['.####', '#....', '.###.', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..'],
  Z: ['#####', '...#.', '..#..', '.#...', '#####'],
  '-': ['.....', '.....', '#####', '.....', '.....'],
  '—': ['.......', '.......', '#######', '.......', '.......'], // the em dash, longer than the hyphen
  "'": ['..#..', '..#..', '.....', '.....', '.....'],
  '%': ['##..#', '##.#.', '..#..', '.#.##', '#..##'],
  ':': ['.....', '..#..', '.....', '..#..', '.....'],
  '!': ['..#..', '..#..', '..#..', '.....', '..#..'],
  ',': ['.....', '.....', '.....', '..#..', '.#...'],
  '+': ['.....', '..#..', '.###.', '..#..', '.....'],
  '/': ['....#', '...#.', '..#..', '.#...', '#....'],
  '<': ['...#.', '..#..', '.#...', '..#..', '...#.'],
  '>': ['.#...', '..#..', '...#.', '..#..', '.#...'],
  '(': ['..##.', '.#...', '.#...', '.#...', '..##.'],
  ')': ['.##..', '...#.', '...#.', '...#.', '.##..'],
  '?': ['.###.', '#...#', '..##.', '.....', '..#..'],
  '.': ['.', '.', '.', '.', '#'],
  ' ': ['..', '..', '..', '..', '..'],
  '*': ['..#..', '#.#.#', '.###.', '#.#.#', '..#..'],
  '·': ['.', '.', '#', '.', '.'],
};

export const TINY_H = 5;
const GAP = 1;

/** Whether the tiny font can draw every character of a string. */
export const tinyable = (s: string): boolean => [...s.toUpperCase()].every((ch) => GLYPHS[ch]);

/** Width of a string in the tiny font, in pixels. */
export function tinyWidth(s: string): number {
  const known = [...s.toUpperCase()].filter((ch) => GLYPHS[ch]);
  return Math.max(0, known.reduce((w, ch) => w + GLYPHS[ch][0].length + GAP, 0) - GAP);
}

/** Draw a string in the tiny font with its top at y (characters it lacks are skipped). */
export function tinyText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, align: 'left' | 'center' | 'right' = 'left'): void {
  const total = tinyWidth(s);
  let ox = Math.round(align === 'right' ? x - total : align === 'center' ? x - total / 2 : x);
  y = Math.round(y);
  ctx.fillStyle = color;
  for (const ch of s.toUpperCase()) {
    const g = GLYPHS[ch];
    if (!g) continue;
    g.forEach((row, gy) => [...row].forEach((px, gx) => { if (px === '#') ctx.fillRect(ox + gx, y + gy, 1, 1); }));
    ox += g[0].length + GAP;
  }
}

/** A world label's backdrop (#1614): a 50%-opacity black rectangle with
 *  1px-rounded corners (each corner pixel cut, like the HP bar's frame),
 *  standing in for the labels' old 1px shadow so names read on any art.
 *  (x, y, w, h) is the box itself; callers pad the text's box by a pixel. */
export function labelBackdrop(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#000';
  ctx.fillRect(x + 1, y, w - 2, h);
  ctx.fillRect(x, y + 1, w, h - 2);
  ctx.globalAlpha = 1;
}

/** Greedy word wrap of a string to lines at most `w` px wide in the tiny font. */
export function tinyWrap(s: string, w: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of s.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && tinyWidth(next) > w) { out.push(cur); cur = word; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
