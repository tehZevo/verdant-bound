// His shot and spin, a crossbow in each fist (the bows are drawn in the
// game, not here). The shot is a one-two (#1182): the front crossbow comes
// up and fires, the back one joins it and fires, then the front one drops,
// then the back one, each lowered arm hanging as on the idle with its
// crossbow at 45°. The scarf tail kicks up on the two shots. The spin tucks
// the knees up, both arms held out.
import { BACK_ARM, body, FRONT_ARM, HEAD, PAL, sway } from './big.mjs';
export { PAL };

function stack(layers) {
  const out = Array.from({ length: 28 }, () => Array(20).fill('.'));
  for (const [lx, ly, rows] of layers) rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch !== '.' && x + lx >= 0 && x + lx < 20 && y + ly >= 0 && y + ly < 28) out[ly + y][lx + x] = ch;
  }));
  return out.map((r) => r.join(''));
}

/** An arm held out toward the target (our right), `len` px from the elbow
 *  (or, tucked behind the body, the shoulder) to the knuckles: the bare
 *  forearm, a 3px bracer at the wrist, and a round fist, its fingers curled
 *  under. `elbow` rounds the arm's back end (the front arm's, over the body). */
export function reach(len, elbow = false) {
  const a = len - 6 - (elbow ? 1 : 0); // bare forearm
  const end = elbow ? ['.', 'D', 'D', '.', '.'] : ['', '', '', '', ''];
  return [
    end[0] + 'D'.repeat(a) + 'YYY' + 'DD.',
    end[1] + 's'.repeat(a) + 'ppp' + 'ssD',
    end[2] + 'S'.repeat(a) + 'PPP' + 'SsD',
    end[3] + 'D'.repeat(a) + 'YYY' + 'SSD',
    end[4] + '.'.repeat(a + 3) + 'DD.',
  ];
}

/** An arm lowered (DOWN): hanging as on the idle turned toward the target,
 *  its crossbow at 45°. `x` is where the idle's arm hangs at that turn. */
export const DOWN = null;
/** One arm's layer, fist and crossbow angle: raised ([x, y, len], held out
 *  level), or lowered, hung at `hang` = [x, y, rows] with its fist at `hand`. */
export const arm = (a, front, hang, hand) => (a === DOWN
  ? { cel: hang, hand, xbow: 'd45' }
  : { cel: [a[0], a[1], reach(a[2], front)], hand: fist(a), xbow: 'level' });

/** A frame's layers: the body (turned toward the target) from the scarf
 *  down, and each arm as [x, y, rows]: the back one behind the body, the
 *  front one across the chest. `hands` are the fists and `xbow` each one's
 *  crossbow angle (back, front). */
export function layers({ back, front, turn = 1, flare = false, legs }) {
  let b = body(turn);
  if (flare) b = sway(b);
  if (legs) b = [...b.slice(0, 23), ...legs];
  const bk = arm(back, false, [BACK_ARM[0] - turn, BACK_ARM[1], BACK_ARM[2]], [14 - turn, 21]);
  const fr = arm(front, true, [FRONT_ARM[0] + turn, FRONT_ARM[1], FRONT_ARM[2]], [5 + turn, 21]);
  return { body: [0, 15, b.slice(15)], back: bk.cel, front: fr.cel, hands: [bk.hand, fr.hand], xbow: [bk.xbow, fr.xbow] };
}
/** Where an arm [x, y, len]'s fist is, in frame pixels. */
export const fist = ([x, y, len]) => [x + len - 2, y + 2];

const draw = (o) => { const l = layers(o); return stack([l.back, l.body, [0, 0, HEAD], l.front]); };

// [x, y, len] of each raised arm, held out toward the target; DOWN lowered
const BACK_UP = [13, 16, 7], FRONT_UP = [4, 18, 10];
export const SHOT = [
  { back: DOWN, front: FRONT_UP }, // the first raised
  { back: BACK_UP, front: FRONT_UP, flare: true }, // both raised
  { back: BACK_UP, front: DOWN, flare: true }, // the first lowered
  { back: DOWN, front: DOWN }, // both lowered
];

// The spin (Cyclone Sweep, either side of its whirl): the knees pulled up
// ahead, the boots tucked under them, the arms held out as on the follow-through.
const TUCK = [
  '.....YppppppppY.....',
  '.....YpPPPPPPpY.....',
  '......YYYYYYFffF....',
  '...........FffffF...',
  '...........FFFFF....',
];
export const SPIN = [{ back: BACK_UP, front: FRONT_UP, flare: true, legs: TUCK }];

export const FRAMES = [...SHOT, ...SPIN].map(draw);
export const MS = [75, 75, 75, 300, 600];
export const NAME = 'Shoot, spin (male)';
