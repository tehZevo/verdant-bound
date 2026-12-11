// His sit and prone. Sitting (on a chair or a town bench), the thighs rest
// level on the seat and the shins hang off its front edge, his hands in his
// lap: one still frame, the crossbows put away (#1172). Prone (holding Down on the ground) he lies flat on his belly, his head
// propped up on his fists at the front, his legs out behind. Prone reaches
// past the frame, so both are drawn on a wider canvas (OX, OY).
import { rle } from './png.mjs';
import { BACK_ARM, body, FRONT_ARM, HEAD, PAL } from './big.mjs';
import { swingArm } from './walk.mjs';
export { PAL };

/* ---- sit ----
   The frame's bottom four rows hang below the seat (chairs lift the archer
   by the seat's height less four), so the thighs end on row 23. */
const SIT_LEGS = [ // rows 22-27: the hem over the lap, a thigh out level, the shin and boot hanging
  '......XXXXXXXXYYYY..',
  '.....YppppppppppppY.',
  '.....YYYYYYYYYYpppY.',
  '.............FfffF..',
  '.............FffffF.',
  '.............FFFFFF.',
];
/** The body from the scarf to the belt, then the lap and legs. */
const sitBody = () => [0, 15, [...body(0).slice(15, 22), ...SIT_LEGS]];
// the hands forward, resting on the thigh
const SIT_SWING = 3;
export const SIT = [{
  body: sitBody(), head: [0, 0],
  back: swingArm(BACK_ARM, SIT_SWING), front: swingArm(FRONT_ARM, SIT_SWING),
  hands: [[14 + SIT_SWING, 21], [5 + SIT_SWING, 21]],
}];

/* ---- prone ----
   On his belly, flat on the ground: the mantle over his back, the belt and trousers behind,
   the boots at the far end, toes down. The head lies on the ground at the
   front, nothing propped up, and the arms lie folded flat on the ground
   ahead of it, elbows forward, fists closed by the chin (#1560). */
const PRONE_BODY = [-8, 19, [ // rows 19-27, from x -8
  '...............ZrrZ.....',
  '.........QQQQQQZRrZ.....',
  '.......QQcccccccQZZ.....',
  '.F...QQccccccCcccQ......',
  'FfFYYQcccccccCCcccQ.....',
  'FfFpYYQQQQQQQQQQQQQX....',
  'FfFppppPYnnynnXvvvvvX...',
  'FfFppppPPPPPPPXVVVVVX...',
  'FFF.FFFFYYYYYYYXXXXXXXXXXXXX', // the belly flat on the ground, level with the boots, the outline running on under the chin (the head's last row is the chin itself)
]];
const rows = ([x, y, r]) => [x, y, r.map(rle)];
// Each arm folded flat on the ground ahead of the face, elbow forward: the
// upper arm along the ground out to the elbow, the forearm folded back on
// top of it, the closed fist resting by the chin.
const FOLDED = [
  '.DD.....',
  'DssDYYY.', // the fist, and the forearm's bracer folded back over...
  'DSSDpppY',
  'XDDvvvvX', // ...the shirt sleeve along the ground
  'XXXXXXX.',
];
const PRONE_ARMS = {
  back: [22, 22, FOLDED.map((r) => r.replace(/s/g, 'S').replace(/p/g, 'P').replace(/v/g, 'V'))], // the far arm, in shade, a pixel further on
  front: [20, 23, FOLDED],
};
export const PRONE = { body: PRONE_BODY, back: PRONE_ARMS.back, front: PRONE_ARMS.front, head: [5, 13], hands: [[23, 23], [21, 24]] };

/** Drawn on a canvas wide enough for prone: the frame's top-left at (OX, OY). */
export const W = 36, H = 28, OX = 8, OY = 0;
export function stackWide(layers) {
  const out = Array.from({ length: H }, () => Array(W).fill('.'));
  for (const [lx, ly, rows] of layers) rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const X = lx + x + OX, Y = ly + y + OY;
    if (ch !== '.' && X >= 0 && Y >= 0 && X < W && Y < H) out[Y][X] = ch;
  }));
  return out.map((r) => r.join(''));
}
const draw = ({ body: b, back, front, head }) => stackWide([back, b, [...head, HEAD], front]);
export const FRAMES = [...SIT, PRONE].map(draw);
export const MS = [1000, 1000]; // the sit holds one frame
export const NAME = 'Sit, prone (male)';
