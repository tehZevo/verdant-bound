// The male base frame and idle, built from layers stacked back to front:
// back arm, body, head, front arm. The head is big (rows 1-14) with room for
// emotes: 2x3 eyes, a free row above the brows, a small mouth set apart below. The body is
// turned a little toward his front (our right): the arm on our left is in
// front of the body, the one on our right tucked behind it, and the scarf is
// knotted on the facing side.
import { poke, rle } from './png.mjs';
import { PAL as AB } from './ab.mjs';

// e: pupil (pure black), b: the iris's dark top, m: the mouth
export const PAL = { ...AB, e: '#000000', b: '#24497e', m: '#6a3a2a', w: '#ffffff', M: '#b8323a', u: '#f0a49a', t: '#8fd0ff', j: '#ff3a5c', G: '#7a6a9a' };

export const HEAD = [
  '20.',
  '6. 6o 8.',
  '4. 2o 6h 2o 6.',
  '3. o 2h 3i 5h o 5.',
  '2. o 2h 2i 8h o 4.',
  '. o h H 12h o 3.',
  '. o h H 6h 5s h o 3.', // fringe
  '. o h H 3h 9s o 3.', // forehead (room for raised brows)
  '. o h H h 2s 3H 2s 2H 2s o 3.', // brows
  '. o h S 4s e w 2s e w 2s o 3.', // eyes: pupil and glint...
  '. o S s S 3s b e 2s b e 2s o 3.', // ...the iris's dark top and the pupil (the ear)...
  '. o h S 4s E o 2s E o 2s o 3.', // ...the iris and its corner
  '2. o S 12s o 3.', // a row of skin between the eyes and the mouth
  '3. o S 5s 2m 3s o 4.', // mouth: a small dark line
  '4. o 2S 6s S o 5.', // chin
].map(rle);

/** The body from the scarf down, without the arms, turned left (-1),
 *  centred (0) or right (1): the scarf's knot and drape, the mantle's opening
 *  and the buckle slide while the outline stays. */
const BODY_ROWS = {
  [-1]: ['..ZRcZrrrrrRRZccQ...', '.ZRQcccCvvrRCcccQ...', '.Zr...XvvvRZvX......', '..Z...YnnynnnY......'],
  0: ['..ZRcZrrrrrrRRZcQ...', '.ZRQccccCvvrRCccQ...', '.Zr...XvvvvRZX......', '..Z...YnnnynnY......'],
  1: ['..ZRcZrrrrrrrRRZQ...', '.ZRQcccccCvvrRCcQ...', '.Zr...XvvvvvRX......', '..Z...YnnnnynY......'],
};
export const body = (turn) => [
  ...Array(15).fill('20.'),
  '3. Z 2R 8r R Z 4.', // scarf round the neck, its tail leaving on our left
  ...BODY_ROWS[turn],
  '6. X 6V X 6.',
  '6. X 6V X 6.',
  '6. 8X 6.', // hem
  '5. Y 3p Y 3p Y 6.',
  '5. Y p P p Y p P p Y 6.',
  '5. F 3f F 3f F 6.',
  '5. F 4f F 4f F 4.',
  '5. 5F . 5F 4.',
].map(rle);

/** Arms, as [x, y, rows]: bracer, forearm, round hand. The front one is
 *  outlined on both sides of the hand; the back one shows past the body. */
export const FRONT_ARM = [4, 18, ['Dp..', 'Dsp.', 'DssD', 'DSSD', '.DD.']];
export const BACK_ARM = [13, 18, ['p..', 'spD', 'ssD', 'SSD', 'DD.']];

/** Layers stacked back to front, each [x, y, rows] ('.' is clear). */
function stack(layers) {
  const out = Array.from({ length: 28 }, () => Array(20).fill('.'));
  for (const [lx, ly, rows] of layers) rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') out[ly + y][lx + x] = ch; }));
  return out.map((r) => r.join(''));
}

/** A frame with the body turned `turn`: the front arm slides with it and the
 *  back arm the other way, so the arms swing. */
const frame = (turn) => stack([[BACK_ARM[0] - turn, BACK_ARM[1], BACK_ARM[2]], [0, 0, body(turn)], [0, 0, HEAD], [FRONT_ARM[0] + turn, FRONT_ARM[1], FRONT_ARM[2]]]);

export const BASE = frame(0);
const LEFT = frame(-1), RIGHT = frame(1);

/** The scarf tail curls back on a breath of wind. */
export const sway = (g) => poke(g, [[18, 0, 'ZR.'], [19, 0, 'Z..']]);
/** Eyes shut: a dark line across the middle of each eye (the roll; the game
 *  blinks on the face's own clock, #712, so no idle frame bakes one in). */
export const blink = (g) => poke(g, [[9, 8, 'ss'], [9, 12, 'ss'], [10, 8, 'oo'], [10, 12, 'oo'], [11, 8, 'ss'], [11, 12, 'ss']]);

export const FRAMES = [LEFT, BASE, sway(RIGHT), sway(BASE), LEFT, BASE, RIGHT, BASE];
export const MS = FRAMES.map(() => 600);
export const NAME = 'Big head — idle';
