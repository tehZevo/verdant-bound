// Her sit and prone, as his (prone.mjs) on her body. Sitting, her skirt
// drapes over her lap and her legs show only below it; her hair hangs as at
// rest. One still frame, as his. Prone, her body is his (the
// mantle over her back) and her hair falls short behind her head onto it.
import { poke } from './png.mjs';
import { BACK_ARM, body, FRONT_ARM, HEAD_DY, HEAD_F, LASHES, PAL } from './fem.mjs';
import { FEMALE } from './hair.mjs';
import { swingArm } from './walk.mjs';
import { PRONE as HIS_PRONE, stackWide, W, H, OX, OY } from './prone.mjs';
export { PAL, W, H, OX, OY };

/* ---- sit ---- */
const SIT_LEGS = [ // rows 22-27: the skirt over her lap, a thigh out level past it, the shin and boot hanging
  '.....XVVVVVVVVXYYY..',
  '....XXXXXXXXXXXpppY.',
  '..............YpppY.',
  '..............FfffF.',
  '..............FffffF',
  '..............FFFFFF',
];
const sitBody = () => [0, 17, [...body(0).slice(17, 22), ...SIT_LEGS]];
const SIT_SWING = 3;
export const SIT = [{
  body: sitBody(), head: [0, 0],
  back: swingArm(BACK_ARM, SIT_SWING), front: swingArm(FRONT_ARM, SIT_SWING),
  hands: [[13 + SIT_SWING, 23], [6 + SIT_SWING, 23]],
  hair: 'lag0',
}];

/* ---- prone ---- her head where his is (hers sit 2px under his: HEAD_DY + 1) */
export const PRONE = { ...HIS_PRONE, head: [HIS_PRONE.head[0], HIS_PRONE.head[1] - 2], hair: 'prone' }; // tucked, its ends on the ground (hair.mjs)

const withHead = ([x, y, rows], [dx, dy]) => [x + dx, y + HEAD_DY + dy, rows];
const draw = ({ body: b, back, front, head, hair: key }) => { const hair = FEMALE[0][key]; return stackWide([
  withHead(hair.back, head), back, b, withHead([0, 0, poke(HEAD_F, LASHES)], head), withHead(hair.front, head), front,
]); };
export const FRAMES = [...SIT, PRONE].map(draw);
export const MS = [1000, 1000];
export const NAME = 'Sit, prone (female)';
