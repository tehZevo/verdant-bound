// The hair styles (#689, #933): each body with its own set.
//
//   | # | Him    | Her         |
//   | 1 | Short  | Long wavy   |
//   | 2 | Shaggy | Ponytail    |
//   | 3 | Spiky  | Twin tails  |
//   | 4 |        | Twin drills |
//
// His hair sits on his head the same in every pose, so each style is a front
// view (over the head, head pixels as big.mjs) and a back-of-head view for the
// climb (as climb.mjs). Hers moves with her: each style is drawn for every
// state her poses put it in (back and front layers, in her sketch's rows as
// fem.mjs): trailing a frame behind her turn (lag -1, 0, 1), lifted on the
// fall and dive (two waves), tucked short (the roll and prone), and from
// behind for the climb. Short and Long wavy are the ones already drawn (in
// big.mjs, climb.mjs, fem.mjs and femclimb.mjs); the rest are drawn here as
// masks, shaded the same way: an outline against the air, a dark edge
// against the face, a shine over the crown and a few strands.
// `node render.mjs hair` shows every style.
import { poke } from './png.mjs';
import { BASE, PAL } from './big.mjs';
import { HAIR_REAR as SHORT_REAR, HEAD_REAR, mirror } from './climb.mjs';
import { HAIR_REAR as LONG_REAR } from './femclimb.mjs';
import {
  BACK_ARM, body, FRONT_ARM, frontMask, HAIR_BACK, HAIR_FRONT, hairCel, hairPair, HEAD_DY, HEAD_F, LASHES, lower, span, sw,
} from './fem.mjs';
export { PAL };

/* ---------------- shading ---------------- */

/** Spans {row: [[from, to], ...]} as a set of 'row,col' cells. */
const cellsOf = (mask) => new Set(Object.entries(mask).flatMap(([r, sp]) => sp.flatMap(([a, b]) => span(a, b).map((c) => `${r},${c}`))));

/** A mask shaded into a cel [x, y, rows] over a head (rows of letters, '.'
 *  clear): an outline where it meets the air, a dark edge where it meets
 *  bare skin, the shine and strand cells given, hair elsewhere. */
function shade(mask, head, { shine = [], strands = [] } = {}) {
  const on = cellsOf(mask);
  const fig = (r, c) => (head[r]?.[c] ?? '.') !== '.';
  const skin = (r, c) => 'sS'.includes(head[r]?.[c] ?? '.');
  const marked = (list) => new Set(list.flatMap(([r, a, b = a]) => span(a, b).map((c) => `${r},${c}`)));
  const lit = marked(shine), dark = marked(strands);
  const cells = [...on].map((k) => k.split(',').map(Number));
  const r0 = Math.min(...cells.map(([r]) => r)), r1 = Math.max(...cells.map(([r]) => r));
  const c0 = Math.min(...cells.map(([, c]) => c)), c1 = Math.max(...cells.map(([, c]) => c));
  const px = (r, c) => {
    const k = `${r},${c}`;
    if (!on.has(k)) return '.';
    const n = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => !on.has(`${y},${x}`));
    if (n.some(([y, x]) => !fig(y, x))) return 'o';
    if (n.some(([y, x]) => skin(y, x))) return 'H';
    return lit.has(k) ? 'i' : dark.has(k) ? 'H' : 'h';
  };
  return [c0, r0, span(r0, r1).map((r) => span(c0, c1).map((c) => px(r, c)).join(''))];
}

/** Spans from a list of [row, from, to] (a row may repeat). */
const spans = (list) => {
  const m = {};
  for (const [r, a, b = a] of list) (m[r] ??= []).push([a, b]);
  return m;
};

/* ---------------- his ----------------
   Head pixels, as big.mjs: his head and face from the idle, the hair taken
   off (what the game's HEAD and face cels stack to). */
const HAIRS = 'hHi';
const HEAD_M = BASE.slice(0, 15).map((r) => r.replace(/[hHi]/g, 's'));
/** Short, as drawn in big.mjs: the hair letters of its head (not the brows,
 *  row 8 from column 5, which are the face's). */
const SHORT = [2, 2, BASE.slice(2, 12).map((r, j) => [...r.slice(2, 16)].map((ch, i) => (HAIRS.includes(ch) && !(j === 6 && i >= 3) ? ch : '.')).join(''))];

/** Shaggy: messy, medium length, a pixel proud of the head all round; uneven
 *  locks over the brow, a sideburn by the cheek, and the back hanging over
 *  the ear to the jaw in ragged ends. */
const SHAGGY = shade(spans([
  [0, 5, 7], [0, 9, 12],
  [1, 3, 14], [2, 2, 15], [3, 1, 16], [4, 0, 17], [5, 0, 17], [6, 0, 17],
  [7, 0, 6], [7, 9, 11], [7, 14, 17],
  [8, 0, 5], [8, 10], [8, 15, 17],
  [9, 0, 4], [9, 16, 17],
  [10, 0, 4], [10, 16, 17],
  [11, 0, 4],
  [12, 0, 1], [12, 3, 4],
  [13, 0], [13, 3],
]), HEAD_M, {
  shine: [[1, 6, 8], [2, 4, 6], [3, 3]],
  strands: [[4, 9], [5, 8], [5, 13], [6, 12], [5, 3], [6, 3], [7, 3], [8, 3], [9, 2], [10, 2], [11, 2]],
});

/** Spiky: short at the sides like Short, the crown standing up in spikes
 *  that lean back. */
const SPIKY = shade(spans([
  [-2, 4], [-2, 9],
  [-1, 3, 5], [-1, 8, 10], [-1, 14],
  [0, 2, 6], [0, 7, 11], [0, 13, 15],
  [1, 1, 16], [2, 0, 16], [3, 1, 15], [4, 2, 15], [5, 2, 15],
  [6, 2, 9], [6, 15],
  [7, 2, 5], [7, 9],
  [8, 2, 3], [9, 2], [11, 2],
]), HEAD_M, {
  shine: [[1, 5, 7], [2, 3, 5]],
  strands: [[0, 6], [1, 11], [2, 7], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3]],
});

/* His back-of-head views, head pixels as climb.mjs. */
const REAR_M = HEAD_REAR[2];
const SHAGGY_REAR = shade(spans([
  [0, 5, 7], [0, 9, 12],
  [1, 3, 14], [2, 2, 15], [3, 1, 16],
  ...span(4, 8).map((r) => [r, 0, 17]), [9, -1, 18], [10, -1, 18], [11, 0, 17], [12, 0, 17],
  [13, 1, 2], [13, 4, 6], [13, 8, 9], [13, 11, 13], [13, 15, 16],
]), REAR_M, {
  shine: [[1, 7, 9], [2, 5, 8], [3, 4, 6]],
  strands: [[5, 4], [6, 4], [7, 9], [8, 9], [9, 3], [10, 3], [11, 3], [9, 13], [10, 14], [11, 14], [12, 9]],
});
const SPIKY_REAR = shade(spans([
  [-2, 8],
  [-1, 3], [-1, 7, 9], [-1, 13],
  [0, 2, 4], [0, 6, 10], [0, 12, 14],
  [1, 2, 15], [2, 1, 16], [3, 0, 17],
  ...span(4, 8).map((r) => [r, 1, 16]), [9, 2, 15], [10, 2, 15], [11, 2, 15],
  [12, 3, 4], [12, 7, 8], [12, 11, 12],
]), REAR_M, {
  shine: [[1, 6, 9], [2, 5, 7]],
  strands: [[0, 8], [1, 3], [1, 13], [4, 8], [5, 8], [9, 5], [10, 5], [9, 11], [10, 11]],
});

/** His styles: the front view (over his head, head pixels) and the back of
 *  the head for the climb. */
export const MALE = [
  { name: 'SHORT', front: SHORT, rear: SHORT_REAR },
  { name: 'SHAGGY', front: SHAGGY, rear: SHAGGY_REAR },
  { name: 'SPIKY', front: SPIKY, rear: SPIKY_REAR },
];

/* ---------------- hers ----------------
   Her sketch's rows (fem.mjs: HEAD_F, a row above where they land). The
   states her poses put the hair in: */
export const HAIR_KEYS = ['lag-1', 'lag0', 'lag1', 'lift0', 'lift1', 'tuck', 'prone'];

/** Her crown and bangs (Long wavy's, without the lock over her shoulder),
 *  the back of it pulled in to `back` from row 7 to `to`. */
function crown({ back = -1, to = 11 } = {}) {
  const m = frontMask();
  for (const r of span(12, 30)) delete m[r];
  for (const r of span(7, 11)) {
    if (r > to) m[r] = m[r].filter(([a]) => a > 6);
    else m[r] = [[back, 6], ...m[r].slice(1)];
  }
  return m;
}
/** Two masks as one. */
const join = (a, b) => {
  const m = {};
  for (const src of [a, b]) for (const [r, sp] of Object.entries(src)) (m[r] ??= []).push(...sp);
  return m;
};
/** A tail as spans {row: [[from, to]]}: its rows' [from, to], the first at row `top`. */
const tail = (top, rows) => Object.fromEntries(rows.map(([a, b], i) => [top + i, [[a, b]]]));
/** A tail swung `dx` from row `from` down. */
const swungFrom = (mask, dx, from) => Object.fromEntries(Object.entries(mask).map(([r, sp]) => [r, sp.map(([a, b]) => (+r >= from ? [a + dx, b + dx] : [a, b]))]));
/** A pair of layers {back, front} from the masks. */
const pair = (back, front) => ({ back: hairCel(back, front), front: hairCel(front, back) });
/** A cel with the given [row, col] cells (sketch rows) darkened to the
 *  outline, where the hair is tied. */
const tie = ([x, y, rows], cells) => [x, y, rows.map((r, j) => [...r].map((ch, i) => (ch !== '.' && cells.some(([cr, cc]) => cr === y + j && cc === x + i) ? 'o' : ch)).join(''))];
const tied = ({ back, front }, cells) => ({ back: tie(back, cells), front: tie(front, cells) });

/** Ponytail: the crown and bangs, the sides drawn back off the ear to a tie
 *  high on the back of her head, the tail hanging from it behind her and
 *  swinging (the tip further than the root). Lifted, it flicks out level
 *  behind her; tucked, it hangs short. */
const PONY_CROWN = crown({ back: 0, to: 9 });
const PONY_TAIL = [[-1, 0], [-3, 0], [-4, 0], [-5, -1], [-6, -1], [-6, -1], [-6, -1], [-6, -1], [-6, -2], [-6, -2], [-6, -2], [-5, -2], [-5, -2], [-5, -3], [-4, -3]];
const PONY_TIE = [[5, -1], [6, -1]];
const ponyHang = (dx) => swungFrom(swungFrom(tail(3, PONY_TAIL), dx, 10), dx, 14);
const PONY_LIFT = [
  tail(1, [[-5, -3], [-7, -1], [-8, 0], [-8, 0], [-7, -1], [-5, -2]]),
  tail(2, [[-6, -2], [-8, 0], [-8, 0], [-8, -1], [-8, -4], [-8, -7]]),
];
const PONY_TUCK = tail(3, [[-1, 0], [-3, 0], [-4, 0], [-5, -1], [-6, -1], [-6, -1], [-6, -2], [-5, -2], [-5, -3]]);
const ponyPair = (back) => tied(pair(back, PONY_CROWN), PONY_TIE);
const PONYTAIL = {
  'lag-1': ponyPair(ponyHang(1)), lag0: ponyPair(ponyHang(0)), lag1: ponyPair(ponyHang(-1)),
  lift0: ponyPair(PONY_LIFT[0]), lift1: ponyPair(PONY_LIFT[1]), tuck: ponyPair(PONY_TUCK),
};

/** Twin tails: the crown and bangs, a tail tied at each side of her head:
 *  the far one hangs behind her, the near one over her front shoulder (where
 *  Long wavy's lock falls). They swing, lift out either side, and tuck
 *  short, as the ponytail. */
const TWIN_CROWN = crown({ back: 0, to: 9 });
const NEAR_TAIL = [[16, 18], [16, 19], [16, 20], [16, 21], [16, 21], [16, 21], [16, 21], [17, 21], [17, 21], [17, 21], [17, 20], [18, 20], [18, 19]];
const FAR_TAIL = NEAR_TAIL.map(([a, b]) => [15 - b, 15 - a]);
const twinHang = (dx, len = NEAR_TAIL.length) => ({
  back: swungFrom(tail(6, FAR_TAIL.slice(0, len)), dx, 13),
  front: join(TWIN_CROWN, swungFrom(tail(6, NEAR_TAIL.slice(0, len)), dx, 13)),
});
const NEAR_LIFT = [
  tail(2, [[20, 22], [18, 23], [16, 23], [16, 23], [16, 22], [16, 19]]),
  tail(3, [[19, 22], [17, 23], [16, 23], [16, 23], [16, 23], [20, 23]]),
];
const twinLift = (wave) => {
  const near = NEAR_LIFT[wave];
  const far = Object.fromEntries(Object.entries(near).map(([r, sp]) => [r, sp.map(([a, b]) => [15 - b, 15 - a])]));
  return { back: far, front: join(TWIN_CROWN, near) };
};
const TWIN_TIE = [[8, 16], [8, 17], [8, 18], [8, 19], [8, 20], [8, -1], [8, -2], [8, -3], [8, -4], [8, -5]];
const twinPair = ({ back, front }) => tied(pair(back, front), TWIN_TIE);
const TWIN_TAILS = {
  'lag-1': twinPair(twinHang(1)), lag0: twinPair(twinHang(0)), lag1: twinPair(twinHang(-1)),
  lift0: twinPair(twinLift(0)), lift1: twinPair(twinLift(1)), tuck: twinPair(twinHang(0, 8)),
};

/** Twin drills: the crown and bangs, the sides gathered high on either side
 *  of her head into two tight ringlets, one each side as twin tails (the far
 *  one behind her, the near one over her front shoulder). Each drill is three
 *  coils, pinched between them, tapering to a point; the coils are shaded
 *  as a spiral (a lit top, a dark underside). Heavier than tails, they only
 *  bob out a little on the fall, and tuck to two coils. */
const DRILL_TOP = 5;
const NEAR_DRILL = [[16, 17], [16, 18], [16, 19], [16, 21], [16, 22], [16, 22], [17, 21], [16, 21], [16, 21], [17, 20], [17, 21], [17, 20], [18, 19], [18, 18]];
/** Each drill row's part of a coil, from its top: the gather and tie, then
 *  three coils (lit top, body, dark underside) with a crease between. */
const DRILL_ROWS = ['', '', '', 'top', 'mid', 'low', 'crease', 'top', 'low', 'crease', 'top', 'low', 'tip', 'tip'];
const farOf = (mask) => Object.fromEntries(Object.entries(mask).map(([r, sp]) => [r, sp.map(([a, b]) => [15 - b, 15 - a])]));
const drill = (dx, len = NEAR_DRILL.length, top = DRILL_TOP) => swungFrom(tail(top, NEAR_DRILL.slice(0, len)), dx, top + 6);
/** The coil shading, over the drill's own cells below the tie: the coil's top
 *  row lit on its inner side, the pinch dark, the underside shadowed. */
function spiral([x, y, rows], mask, top) {
  const on = cellsOf(mask);
  const shadeAt = (part, c, [a, b]) => {
    if (part === 'top') return c === a + 1 || c === a + 2 ? 'i' : 'h';
    if (part === 'mid') return c === b - 1 ? 'H' : 'h';
    if (part === 'low') return c === a + 1 || c >= b - 1 ? 'H' : 'h';
    if (part === 'crease') return 'H';
    return 'h';
  };
  return [x, y, rows.map((row, j) => [...row].map((ch, i) => {
    const r = y + j, c = x + i, part = DRILL_ROWS[r - top];
    if (ch === 'o' || ch === '.' || !part || !on.has(`${r},${c}`)) return ch;
    return shadeAt(part, c, mask[r].find(([a, b]) => a <= c && c <= b));
  }).join(''))];
}
const DRILL_TIE = [[DRILL_TOP + 2, 16], [DRILL_TOP + 2, 17], [DRILL_TOP + 2, 18], [DRILL_TOP + 2, 19], [DRILL_TOP + 2, -1], [DRILL_TOP + 2, -2], [DRILL_TOP + 2, -3], [DRILL_TOP + 2, -4]];
const drillPair = (near, top = DRILL_TOP) => {
  const far = farOf(near);
  const { back, front } = tied(pair(far, join(TWIN_CROWN, near)), DRILL_TIE.map(([r, c]) => [r - DRILL_TOP + top, c]));
  return { back: spiral(back, far, top), front: spiral(front, near, top) };
};
const TWIN_DRILLS = {
  'lag-1': drillPair(drill(1)), lag0: drillPair(drill(0)), lag1: drillPair(drill(-1)),
  lift0: drillPair(drill(1, NEAR_DRILL.length, DRILL_TOP - 1), DRILL_TOP - 1), lift1: drillPair(drill(2, NEAR_DRILL.length, DRILL_TOP - 2), DRILL_TOP - 2),
  tuck: drillPair(drill(0, 10)),
};

/** Long wavy, as drawn in fem.mjs (the lifted and tucked as its poses draw it). */
const LONG = {
  'lag-1': { back: HAIR_BACK[-1], front: HAIR_FRONT[-1] },
  lag0: { back: HAIR_BACK[0], front: HAIR_FRONT[0] },
  lag1: { back: HAIR_BACK[1], front: HAIR_FRONT[1] },
  lift0: hairPair({ bottom: 15, flare: 5 }, { lockTo: 15 }),
  lift1: hairPair({ bottom: 16, flare: 6 }, { lockTo: 16 }),
  tuck: hairPair({ bottom: 15, flare: 5 }, { lockTo: 14 }),
};

/* Her back-of-head views (head pixels, as femclimb.mjs). */
const REAR_F = HEAD_REAR[2];
const REAR_CROWN = [[0, 5, 12], [1, 3, 14], [2, 2, 15], [3, 1, 16], ...span(4, 9).map((r) => [r, 0, 17])];
const PONY_REAR = shade(spans([
  ...REAR_CROWN, [10, 1, 16], [11, 2, 15], [12, 3, 14],
  // the tie and the tail down her back
  [13, 6, 11], [14, 6, 11], ...span(15, 20).map((r) => [r, 6 + (r > 18 ? 1 : 0), 11 - (r > 18 ? 1 : 0)]), [21, 8, 9],
]), REAR_F, {
  shine: [[1, 6, 9], [2, 4, 6], [3, 3]],
  strands: [[5, 8], [6, 8], [7, 8], [8, 9], [9, 9], [10, 8], [11, 9], [13, 7, 10], [16, 8], [17, 9], [18, 8], [19, 9]],
});
const TWIN_REAR = shade(spans([
  ...REAR_CROWN, [10, 0, 17], [11, 1, 16], [12, 2, 15],
  // a tail from each side, hanging past her shoulders
  ...span(6, 19).map((r) => [r, -3 + (r > 16 ? 1 : 0), 1]), [20, -1, 0],
  ...span(6, 19).map((r) => [r, 16, 20 - (r > 16 ? 1 : 0)]), [20, 17, 18],
]), REAR_F, {
  shine: [[1, 6, 9], [2, 4, 6], [3, 3]],
  strands: [[5, 8], [6, 8], [7, 9], [8, 9], [9, 8], [10, 8], [11, 9], ...span(9, 18).map((r) => [r, r % 4 < 2 ? -1 : 0]), ...span(9, 18).map((r) => [r, r % 4 < 2 ? 18 : 17])],
});

const REAR_DRILL_TOP = 4;
const REAR_NEAR = swungFrom(tail(REAR_DRILL_TOP, NEAR_DRILL), 0, 0);
const REAR_DRILLS = join(REAR_NEAR, Object.fromEntries(Object.entries(REAR_NEAR).map(([r, sp]) => [r, sp.map(([a, b]) => [17 - b, 17 - a])])));
const DRILL_REAR = spiral(shade(join(spans([...REAR_CROWN, [10, 1, 16], [11, 2, 15], [12, 3, 14]]), REAR_DRILLS), REAR_F, {
  shine: [[1, 6, 9], [2, 4, 6], [3, 3]],
  strands: [[5, 8], [6, 8], [7, 9], [8, 9], [9, 8], [10, 8], [11, 9]],
}), REAR_DRILLS, REAR_DRILL_TOP);

/** Her styles: each state's back and front layers (her sketch's rows), and
 *  the back of the head for the climb (head pixels; the second step mirrors it). */
/** Prone (femprone.mjs), her hair is tucked as on the roll, but she lies on
 *  the ground: its ends stop at the ground line, no row further under the
 *  head's top than this (the frame's last row, with her head where prone
 *  puts it: #1560). */
const PRONE_FLOOR = 15;
const onGround = ([x, y, rows]) => [x, y, rows.slice(0, Math.max(0, PRONE_FLOOR - y + 1))];
const withProne = (style) => ({
  ...style,
  prone: { ...(style.tuck.back ? { back: onGround(style.tuck.back) } : {}), front: onGround(style.tuck.front) },
});
export const FEMALE = [
  { name: 'LONG', ...LONG, rear: LONG_REAR },
  { name: 'PONYTAIL', ...PONYTAIL, rear: PONY_REAR },
  { name: 'TWIN TAILS', ...TWIN_TAILS, rear: TWIN_REAR },
  { name: 'TWIN DRILLS', ...TWIN_DRILLS, rear: DRILL_REAR },
].map(withProne);

/* ---------------- preview ----------------
   Each style on its body standing, from behind, and (hers) on the fall. */
export const W = 34, H = 34, OX = 10, OY = 4;
function stackAt(layers) {
  const out = Array.from({ length: H }, () => Array(W).fill('.'));
  for (const [lx, ly, rows] of layers) rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const X = lx + x + OX, Y = ly + y + OY;
    if (ch !== '.' && X >= 0 && Y >= 0 && X < W && Y < H) out[Y][X] = ch;
  }));
  return out.map((r) => r.join(''));
}
const MBODY = BASE.map((r, y) => (y < 15 ? '.'.repeat(20) : r));
const male = (s) => [
  stackAt([[0, 0, MBODY], [0, 0, HEAD_M], s.front]),
  stackAt([[0, 0, MBODY], HEAD_REAR, s.rear]),
];
const fbody = poke(body(0), []);
const femFig = (hair) => stackAt([
  lower(hair.back), [BACK_ARM[0], BACK_ARM[1], BACK_ARM[2]], [0, 0, fbody], [0, HEAD_DY, poke(HEAD_F, LASHES)], lower(hair.front), [FRONT_ARM[0], FRONT_ARM[1], FRONT_ARM[2]],
]);
const down = ([x, y, rows]) => [x, y + 2, rows];
const female = (s) => [femFig(s.lag0), femFig(s.lag1), femFig(s.lift0), femFig(s.tuck), stackAt([[0, 0, fbody], down(HEAD_REAR), down(s.rear)]), stackAt([[0, 0, fbody], down(HEAD_REAR), down(mirror(s.rear))])];
export const FRAMES = [...MALE.flatMap(male), ...FEMALE.flatMap(female)];
export const MS = FRAMES.map(() => 700);
export const NAME = 'Hair styles';
