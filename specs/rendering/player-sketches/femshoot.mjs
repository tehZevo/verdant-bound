// Her shot and spin, as his (shoot.mjs) on her body: her raised arms sit two
// rows lower and a pixel further in at each shoulder, and her lowered ones
// hang as on her idle. Her hair trails a pixel behind on the second shot and
// settles after.
import { poke } from './png.mjs';
import { BACK_ARM, body, FRONT_ARM, HAIR_BACK, HAIR_FRONT, HEAD_DY, HEAD_F, LASHES, lower, OX, PAL, stack, SWAY, W, H } from './fem.mjs';
import { arm, DOWN, SHOT as HIS, SHOT_UP as HIS_UP, SPIN as HIS_SPIN } from './shoot.mjs';
export { PAL, OX, W, H };
export { OY } from './fem.mjs';

/** His arm [x, y, len] moved onto her shoulders. */
const hers = (a, dx) => (a === DOWN ? DOWN : [a[0] + dx, a[1] + 2, ...a.slice(2)]);

// Her spin legs below the skirt: the knees pulled up ahead, the boots tucked under them.
const TUCK = [
  '......YppppppY......',
  '......YYYYYYFffF....',
  '...........FffffF...',
  '...........FFFFF....',
];

// `lag` as her idle's: 1 trails the hair a pixel behind her
/** His frame on her body, her hair at `lag`. */
const onHer = ({ back, front, flare }, lag) => ({ back: hers(back, -1), front: hers(front, 1), flare, lag });
export const SHOT = HIS.map((f, i) => onHer(f, i === 1 ? 1 : 0));
export const SPIN = [{ ...onHer(HIS_SPIN[0], 0), legs: TUCK }];
/** Rising Arrows' cast, aimed up (as his). */
export const SHOT_UP = HIS_UP.map((f, i) => onHer(f, i === 1 ? 1 : 0));

/** A frame's layers, as his: the body from the scarf down, the arms, the
 *  fists, and her hair (front and back) at its lag. */
export function layers({ back, front, flare, lag, legs }) {
  const turn = 1;
  let b = body(turn);
  if (flare) b = poke(b, SWAY);
  if (legs) b = [...b.slice(0, 24), ...legs];
  const bk = arm(back, false, [BACK_ARM[0] - turn, BACK_ARM[1], BACK_ARM[2]], [13 - turn, 23]);
  const fr = arm(front, true, [FRONT_ARM[0] + turn, FRONT_ARM[1], FRONT_ARM[2]], [6 + turn, 23]);
  return { body: [0, 17, b.slice(17)], back: bk.cel, front: fr.cel, hands: [bk.hand, fr.hand], xbow: [bk.xbow, fr.xbow], lag };
}
const draw = (o) => {
  const l = layers(o);
  return stack([lower(HAIR_BACK[l.lag]), l.back, l.body, [0, HEAD_DY, poke(HEAD_F, LASHES)], lower(HAIR_FRONT[l.lag]), l.front]);
};
export const FRAMES = [...SHOT, ...SPIN, ...SHOT_UP].map(draw);
export const MS = [75, 75, 75, 300, 600, 75, 75, 75, 300]; // as his
export const NAME = 'Shoot, spin (female)';
