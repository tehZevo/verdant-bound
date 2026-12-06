// His climb (ropes and ladders), seen from behind: no face, the back of his
// head and hair, the mantle over his shoulders with the scarf tail down his
// back, one arm reaching high and the other pulling down, the legs stepping
// up opposite. Both arms are behind the body (#1173): only what reaches past
// the head and shoulders shows. Two steps, the second the first mirrored, as today's sprite.
// Drawn on a canvas a little wider than the frame (OX), as the reaching arms
// pass the frame's sides.
import { rle } from './png.mjs';
import { PAL } from './big.mjs';
export { PAL };

/** The back of his head (head pixels), centred: skin and the outline, the
 *  ears poking out either side and the nape below the hair. */
const REAR = [
  '20.',
  '6. 6o 8.',
  '4. 2o 6h 2o 6.',
  '3. o 3h 3i 4h o 5.',
  '2. o 2h 3i 7h o 4.',
  '. o 2h 2i 10h o 3.',
  '. o 2h i 11h o 3.',
  '. o 14h o 3.',
  '. o 14h o 3.',
  'o S 14h S o 2.', // ears
  'o S 2h H 8h H 2h S o 2.',
  '. o h H 10h H h o 3.',
  '2. o H h H 6h H h H o 4.',
  '3. o S H s H 2s H s H S o 5.', // hair tips over the nape
  '4. o 2S 4s 2S o 6.', // neck
].map(rle);
const HAIRS = 'hHi';
/** The head layer: the rear with its hair turned to skin. */
export const HEAD_REAR = [0, 0, REAR.map((r) => r.replace(/[hHi]/g, 's'))];
/** His hair seen from behind (Short; hair.mjs draws the other styles). */
export const HAIR_REAR = [0, 0, REAR.map((r) => [...r].map((ch) => (HAIRS.includes(ch) ? ch : '.')).join(''))];

/** The body from the scarf down, from behind, on the first step: the mantle
 *  over his shoulders, the scarf tail hanging down his back, the near leg
 *  (our left) raised to the next rung. */
const BODY = [
  '3. Z R 8r R Z 5.', // scarf round the back of the neck
  '2. Q 3c C 3c r Z 3c Q 4.', // the mantle over the shoulders, the scarf tail down his back
  '. Q 4c C 3c r R Z 3c Q 3.',
  '. Q 3c C 4c r R Z 2c C Q 3.',
  '. 9Q Z r Z 4Q 3.',
  '5. Y 5n Z Y 7.', // belt, the tail's tip
  '5. X 6V X 7.',
  '5. 8X 7.', // hem
  '4. Y 3p 2Y 3p Y 6.',
  '4. Y p P p 2Y p P p Y 6.',
  '4. F 3f F Y p P p Y 6.', // the raised boot's heel
  '4. 5F F 3f F 6.',
  '9. 5F 6.',
].map(rle);
/** The arms: the near one (our left) reaching high, its hand by his ear, the
 *  far one pulled down, its hand by his jaw. Hand, bracer, forearm and the
 *  mantle's sleeve to the shoulder. */
const HIGH = [-1, 7, ['.DD.', 'DssD', 'DSsD', 'YppY', 'YpPY', 'DssD', 'DsSD', 'QccQ', 'QcCQ'].map(rle)];
const LOW = [15, 11, ['.DD.', 'DssD', 'DsSD', 'YppY', 'YPpY', 'QccQ'].map(rle)];

/** A cel [x, y, rows] mirrored across the body's centre (between columns 8
 *  and 9 of the frame). */
export const mirror = ([x, y, rows]) => [17 - (x + rows[0].length - 1), y, rows.map((r) => [...r].reverse().join(''))];
/** A hand point mirrored the same way. */
const mirrorAt = ([x, y]) => [17 - x, y];
/** Two cels as one. */
export function merge(a, b) {
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
  const w = Math.max(a[0] + a[2][0].length, b[0] + b[2][0].length) - x, h = Math.max(a[1] + a[2].length, b[1] + b[2].length) - y;
  const out = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [cx, cy, rows] of [a, b]) rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') out[cy - y + j][cx - x + i] = ch; }));
  return [x, y, out.map((r) => r.join(''))];
}
/** An empty layer: nothing in front. */
export const NONE = [0, 0, ['.']];

// both arms behind the body, so only their reach past the silhouette shows;
// the hands (back, front, as the other poses') are the low one and the high one
const STEP = { body: [0, 15, BODY], back: merge(LOW, HIGH), front: NONE, hands: [[16, 12], [0, 8]] };
export const CLIMB = [STEP, {
  body: mirror(STEP.body), back: mirror(STEP.back), front: NONE, hands: STEP.hands.map(mirrorAt),
}];

export const W = 22, H = 28, OX = 2, OY = 0;
export function stackWide(layers) {
  const out = Array.from({ length: H }, () => Array(W).fill('.'));
  for (const [lx, ly, rows] of layers) rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const X = lx + x + OX, Y = ly + y + OY;
    if (ch !== '.' && X >= 0 && Y >= 0 && X < W && Y < H) out[Y][X] = ch;
  }));
  return out.map((r) => r.join(''));
}
export const FRAMES = CLIMB.map(({ body, back, front }) => stackWide([back, body, HEAD_REAR, HAIR_REAR, front]));
export const MS = [250, 250]; // a step every 8px climbed; 250ms at today's climbing speed
export const NAME = 'Climb (male)';
