// Female idle candidates: the male's head and face, a pixel lower (she's 1px
// shorter), on a narrower body: slimmer shoulders, a belted waist, a flared
// hem, slim legs. Candidates differ in hair. Layers stack back to front:
// back arm, body, head, hair, front arm.
import { poke, rle } from './png.mjs';
import { HEAD, PAL } from './big.mjs';
export { PAL };

export const HEAD_F = ['.'.repeat(20), ...HEAD, ...Array(12).fill('.'.repeat(20))]; // a row lower, padded to the frame
/** Her head and hair are drawn this much lower again (2px under his in all):
 *  their rows here (HEAD_F, the hair, the lashes) are a pixel above where
 *  they land in her frame. */
export const HEAD_DY = 1;

export const BODY_ROWS = {
  [-1]: ['3. Z R c Z 3r 2R Z 2c Q 4.', '2. Z R Q 2c C v r R C 2c Q 4.', '. Z r 4. X v R Z v X 7.'],
  0: ['3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '. Z r 4. X 2v R Z X 7.'],
  1: ['3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '. Z r 4. X 3v R X 7.'],
};
export const body = (turn) => [
  ...Array(17).fill('20.'),
  '4. Z 2R 6r R Z 5.', // scarf round the neck
  ...BODY_ROWS[turn],
  '2. Z 4. Y 2n y n Y 7.', // a narrow belted waist
  '5. X 8V X 5.', // a short skirt flaring out from the belt
  '4. 12X 4.',
  '6. Y 2p Y 2p Y 7.', // slim legs
  '6. Y p P Y P p Y 7.',
  '6. F 3f F 3f F 5.',
  '6. 4F . 4F 5.',
].map(rle);

export const FRONT_ARM = [5, 20, ['Dp..', 'Dsp.', 'DssD', 'DSSD', '.DD.']];
export const BACK_ARM = [12, 20, ['p..', 'spD', 'ssD', 'SSD', 'DD.']];

// Hair is its own pair of sprites, free of the 20x28 frame: the back hair
// behind everything, the front hair (crown, bangs, a lock over the shoulder)
// over the head. She's drawn on a W x H canvas with her body at (OX, OY).
export const W = 30, H = 30, OX = 8;
export const OY = 2;
export function stack(layers) {
  const out = Array.from({ length: H }, () => Array(W).fill('.'));
  for (const [lx, ly, rows] of layers) rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const X = lx + x + OX, Y = ly + y + OY;
    if (ch !== '.' && X >= 0 && Y >= 0 && X < W && Y < H) out[Y][X] = ch;
  }));
  return out.map((r) => r.join(''));
}
export const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const sw = (r, amp = 1, k = 0.55) => Math.round(amp * Math.sin(r * k));
// Two strands on the crown, sweeping down towards her front with the bangs.
const CROWN_STRANDS = new Set(['3,5', '4,6', '5,7', '6,7', '7,8', '2,10', '3,11', '4,12', '5,12', '6,13', '7,14']);

/** A hair mask {row: [[from, to], ...]} shaded into a layer [x, y, rows]: an
 *  outline 'o' where it meets open air (not the other hair layer, her head or
 *  her body), a dark 'H' edge where it meets her face,
 *  a shine arcing over the crown, and a few wavy strands. */
const cellsOf = (mask) => new Set(Object.entries(mask).flatMap(([r, sp]) => sp.flatMap(([a, b]) => span(a, b).map((c) => `${r},${c}`))));
export function hairCel(mask, other) {
  const on = cellsOf(mask), solid = cellsOf(other);
  const fig = (r, c) => (HEAD_F[r]?.[c] ?? '.') !== '.' || (BODY0[r + HEAD_DY]?.[c] ?? '.') !== '.';
  const cells = [...on].map((k) => k.split(',').map(Number));
  const r0 = Math.min(...cells.map(([r]) => r)), r1 = Math.max(...cells.map(([r]) => r));
  const c0 = Math.min(...cells.map(([, c]) => c)), c1 = Math.max(...cells.map(([, c]) => c));
  const face = (r, c) => 'sS'.includes(HEAD_F[r]?.[c] ?? '.');
  const px = (r, c) => {
    if (!on.has(`${r},${c}`)) return '.';
    const n = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => !on.has(`${y},${x}`));
    if (n.some(([y, x]) => !solid.has(`${y},${x}`) && !fig(y, x))) return 'o';
    if (n.some(([y, x]) => face(y, x))) return 'H';
    if ((r === 1 && c >= 6 && c <= 9) || (r === 2 && c >= 3 && c <= 5) || (r === 3 && c === 2)) return 'i';
    if (r >= 2 && r <= 8 && c >= 0) return CROWN_STRANDS.has(`${r},${c}`) ? 'H' : 'h';
    return r > 8 && (c - sw(r) + 40) % 5 === 0 ? 'H' : 'h';
  };
  return [c0, r0, span(r0, r1).map((r) => span(c0, c1).map((c) => px(r, c)).join(''))];
}

// Long wavy hair down past her waist, flaring out as it falls, the ends scalloped.
function backMask({ bottom = 22, flare = 4 } = {}) {
  const m = {};
  for (const r of span(0, bottom)) m[r] = [[r < 4 ? 4 - r * 2 : -2 - Math.floor(((r - 4) * flare) / (bottom - 4)) + sw(r), 12]];
  const [L] = m[bottom][0];
  const ends = Object.fromEntries(span(L, 12).map((c) => [c, bottom - 2 + [0, 1, 2, 3, 2, 1][(c - L + 6) % 6]]));
  for (const r of span(bottom - 2, bottom + 1)) m[r] = span(L, 12).filter((c) => ends[c] >= r).map((c) => [c, c]);
  return m;
}
// Crown puffed a row above the head, bangs swept towards her front, and a
// wavy lock falling over her front shoulder.
export function frontMask({ lockTo = 18 } = {}) {
  const m = { 0: [[4, 12]], 1: [[2, 14]], 2: [[1, 15]], 3: [[0, 16]], 4: [[-1, 16]], 5: [[-1, 17]], 6: [[-1, 17]] };
  const bangs = { 7: 8, 8: 7, 9: 7, 10: 7, 11: 8, 12: 8, 13: 8, 14: 9, 15: 8, 16: 11, 17: 11 }; // last hair row per col
  for (const r of [7, 8, 9, 10, 11]) m[r] = [[-1, 6], ...Object.entries(bangs).filter(([, b]) => b >= r).map(([c]) => [+c, +c])];
  for (const r of span(12, lockTo)) {
    const x = 15 + sw(r - 12, 1, 0.7);
    m[r] = [...(m[r] ?? []), [x, x + (r < lockTo - 1 ? 3 : 2)]];
  }
  for (const r of [12, 13]) m[r].unshift([-1, 2]);
  return m;
}
// The hair swings a frame behind her body: rows from her jaw down shift by
// the previous frame's turn (half as far through the neck).
export function swing(mask, dx) {
  const out = {};
  for (const [r, spans] of Object.entries(mask)) {
    const d = r >= 15 ? dx : r >= 13 ? Math.trunc(dx / 2) : 0;
    out[r] = spans.map(([a, b]) => [a + d, b + d]);
  }
  return out;
}
/** A hair style's two layers {back, front} from the masks' options: shorter
 *  and flared further, it reads as lifted (her fall). */
export const hairPair = (b = {}, f = {}) => ({ back: hairCel(backMask(b), frontMask(f)), front: hairCel(frontMask(f), backMask(b)) });
/** The hair layers for each lag (-1, 0, 1), in frame pixels. */
const BODY0 = body(0);
export const HAIR_BACK = Object.fromEntries([-1, 0, 1].map((l) => [l, hairCel(swing(backMask(), -l), swing(frontMask(), -l))]));
export const HAIR_FRONT = Object.fromEntries([-1, 0, 1].map((l) => [l, hairCel(swing(frontMask(), -l), swing(backMask(), -l))]));

// Lashes: the eye's top row runs a pixel past its outer corner, then flicks
// up a pixel. The back brow loses its outer pixel to keep clear of the flick.
export const LASHES = [[10, 7, 'o'], [9, 6, 'o'], [9, 7, 's'], [10, 14, 'o'], [9, 15, 'o']];
export const SWAY = [[20, 1, '.ZR'], [21, 2, '.']];

/** A hair layer where it lands in her frame. */
export const lower = ([x, y, rows]) => [x, y + HEAD_DY, rows];

const frame = (turn, lag, { sway = false } = {}) => stack([
  lower(HAIR_BACK[lag]),
  [BACK_ARM[0] - turn, BACK_ARM[1], BACK_ARM[2]],
  [0, 0, sway ? poke(body(turn), SWAY) : body(turn)],
  [0, HEAD_DY, poke(HEAD_F, LASHES)],
  lower(HAIR_FRONT[lag]),
  [FRONT_ARM[0] + turn, FRONT_ARM[1], FRONT_ARM[2]],
]);

// Like his idle: turn left, centre, right (scarf swaying), centre... Each
// frame's hair lags with the turn before it. She blinks on the face's own
// clock in the game (#712), not on an idle frame.
const TURNS = [-1, 0, 1, 0, -1, 0, 1, 0];
export const FRAMES = TURNS.map((t, i) => frame(t, TURNS[(i + 7) % 8], { sway: i === 2 || i === 3 }));
export const MS = FRAMES.map(() => 600);
export const NAME = 'Female idle';
