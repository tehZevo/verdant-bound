// Writes the layered player sprite's cels (src/layered.ts) from the sketches
// in specs/rendering/player-sketches, so the art is edited in one place: run
// `npm run cels` after changing a sketch. Each generated block sits between
// a `// cels:<name> ...` line and `// end cels`; the stacking tests in
// test/looks.test.ts check the game still matches the sketches.
import { readFileSync, writeFileSync } from 'node:fs';
import { poke } from '../specs/rendering/player-sketches/png.mjs';
import * as fem from '../specs/rendering/player-sketches/fem.mjs';
import * as walk from '../specs/rendering/player-sketches/walk.mjs';
import * as femwalk from '../specs/rendering/player-sketches/femwalk.mjs';
import * as jump from '../specs/rendering/player-sketches/jump.mjs';
import * as femjump from '../specs/rendering/player-sketches/femjump.mjs';
import * as shoot from '../specs/rendering/player-sketches/shoot.mjs';
import * as femshoot from '../specs/rendering/player-sketches/femshoot.mjs';
import * as rush from '../specs/rendering/player-sketches/rush.mjs';
import * as femrush from '../specs/rendering/player-sketches/femrush.mjs';
import * as climb from '../specs/rendering/player-sketches/climb.mjs';
import * as femclimb from '../specs/rendering/player-sketches/femclimb.mjs';
import * as prone from '../specs/rendering/player-sketches/prone.mjs';
import * as femprone from '../specs/rendering/player-sketches/femprone.mjs';
import * as roll from '../specs/rendering/player-sketches/roll.mjs';
import * as femroll from '../specs/rendering/player-sketches/femroll.mjs';
import { BACK_ARM, BASE, FRONT_ARM } from '../specs/rendering/player-sketches/big.mjs';
import * as hair from '../specs/rendering/player-sketches/hair.mjs';
import { mirror } from '../specs/rendering/player-sketches/climb.mjs';
import * as emo from '../specs/rendering/player-sketches/emo.mjs';

/** A row run-length coded the way layered.ts reads it: '3. o 2h'. */
const rle = (row) => row.match(/(.)\1*/g).map((r) => (r.length > 1 ? r.length + r[0] : r)).join(' ');
const cel = ([x, y, rows]) => `cel(${x}, ${y}, [${rows.map((r) => `'${rle(r)}'`).join(', ')}])`;

/** Her hair at the head's offset (her head pixels are the sketch's HEAD_F rows less one). */
const headCel = ([x, y, rows]) => cel([x, y - 1, rows]);

const BLOCKS = {
  hair() {
    const his = (s) => `  { front: ${cel(s.front)},\n    rear: ${cel(s.rear)} }, // ${s.name}`;
    const hers = (s) => [
      `  { // ${s.name}`,
      ...hair.HAIR_KEYS.map((k) => `    '${k}': { back: ${headCel(s[k].back)},\n      front: ${headCel(s[k].front)} },`),
      `    rear0: { front: ${cel(s.rear)} },`,
      `    rear1: { front: ${cel(mirror(s.rear))} },`,
      '  },',
    ];
    return [
      'export const MALE_HAIRS: { front: Cel; rear: Cel }[] = [', ...hair.MALE.map(his), '];',
      'export const FEMALE_HAIRS: Record<HairKey, { back?: Cel; front: Cel }>[] = [', ...hair.FEMALE.flatMap(hers), '];',
    ];
  },
  female() {
    const body = (t, stir) => [0, 17, (stir ? poke(fem.body(t), fem.SWAY) : fem.body(t)).slice(17)];
    return [
      'const FEMALE_BODY = {',
      ...[['left', -1, 0], ['mid', 0, 0], ['right', 1, 0], ['midStir', 0, 1], ['rightStir', 1, 1]].map(([k, t, s]) => `  ${k}: ${cel(body(t, s))},`),
      '};',
    ];
  },
  walk() {
    return [
      'const WALK_FRAMES = [',
      ...walk.WALK.map(({ body, swing }) => `  { body: ${cel(body)},\n    back: ${cel(walk.swingArm(BACK_ARM, -swing))}, front: ${cel(walk.swingArm(FRONT_ARM, swing))}, swing: ${swing} },`),
      '];',
    ];
  },
  femwalk() {
    return [
      'const FEMALE_WALK_FRAMES = [',
      ...femwalk.WALK.map(({ body, swing, lag }) => `  { body: ${cel(body)},\n    back: ${cel(walk.swingArm(fem.BACK_ARM, -swing))}, front: ${cel(walk.swingArm(fem.FRONT_ARM, swing))}, swing: ${swing}, lag: ${lag} as const },`),
      '];',
    ];
  },
  jump() {
    const step = ({ body, swing }) => `  { body: ${cel(body)},\n    back: ${cel(walk.swingArm(BACK_ARM, -swing))}, front: ${cel(walk.swingArm(FRONT_ARM, swing))}, swing: ${swing} },`;
    return ['const JUMP_FRAMES = [', ...jump.JUMP.map(step), '];', 'const FALL_FRAMES = [', ...jump.FALL.map(step), '];'];
  },
  femjump() {
    const step = ({ body, swing, hair }) => `  { body: ${cel(body)},\n    back: ${cel(walk.swingArm(fem.BACK_ARM, -swing))}, front: ${cel(walk.swingArm(fem.FRONT_ARM, swing))}, swing: ${swing}, hair: '${hair}' as const },`;
    return ['const FEMALE_JUMP_FRAMES = [', ...femjump.JUMP.map(step), '];', 'const FEMALE_FALL_FRAMES = [', ...femjump.FALL.map(step), '];'];
  },
  shoot() {
    const frame = (o) => {
      const { body, back, front, hands, xbow } = shoot.layers(o);
      return `  { body: ${cel(body)},\n    back: ${cel(back)}, front: ${cel(front)}, hands: ${JSON.stringify(hands)} as Hands, xbow: ${JSON.stringify(xbow)} as Xbows },`;
    };
    return ['const SHOOT_FRAMES = [', ...shoot.SHOT.map(frame), '];', 'const SPIN_FRAMES = [', ...shoot.SPIN.map(frame), '];', 'const SHOOT_UP_FRAMES = [', ...shoot.SHOT_UP.map(frame), '];'];
  },
  femshoot() {
    const frame = (o) => {
      const { body, back, front, hands, xbow, lag } = femshoot.layers(o);
      return `  { body: ${cel(body)},\n    back: ${cel(back)}, front: ${cel(front)}, hands: ${JSON.stringify(hands)} as Hands, xbow: ${JSON.stringify(xbow)} as Xbows, lag: ${lag} as const },`;
    };
    return ['const FEMALE_SHOOT_FRAMES = [', ...femshoot.SHOT.map(frame), '];', 'const FEMALE_SPIN_FRAMES = [', ...femshoot.SPIN.map(frame), '];', 'const FEMALE_SHOOT_UP_FRAMES = [', ...femshoot.SHOT_UP.map(frame), '];'];
  },
  rush() {
    const frame = ({ body, back, front, head, hands }) => `  { body: ${cel(body)},\n    back: ${cel(back)}, front: ${cel(front)}, head: [${head}] as [number, number], hands: ${JSON.stringify(hands)} as Hands },`;
    return ['const RUSH_FRAMES = [', ...rush.RUSH.map(frame), '];', 'const DIVE_FRAMES = [', ...rush.DIVE.map(frame), '];'];
  },
  femrush() {
    const frame = ({ body, back, front, head: h, hair, hands }) => `  { body: ${cel(body)},\n    back: ${cel(back)}, front: ${cel(front)}, head: [${h}] as [number, number], hands: ${JSON.stringify(hands)} as Hands, hair: '${hair}' as const },`;
    return ['const FEMALE_RUSH_FRAMES = [', ...femrush.RUSH.map(frame), '];', 'const FEMALE_DIVE_FRAMES = [', ...femrush.DIVE.map(frame), '];'];
  },
  climb() {
    const frame = ({ body, back, front, hands }) => `  { body: ${cel(body)},\n    back: ${cel(back)}, front: ${cel(front)}, hands: ${JSON.stringify(hands)} as Hands },`;
    return [
      `const HEAD_REAR = ${cel(climb.HEAD_REAR)};`,
      'const CLIMB_FRAMES = [', ...climb.CLIMB.map(frame), '];',
    ];
  },
  femclimb() {
    // her hair from behind is the hair block's rear0, mirrored on the second step (rear1)
    const frame = ({ body, back, front, hands }, i) => `  { body: ${cel(body)},\n    back: ${cel(back)}, front: ${cel(front)}, hands: ${JSON.stringify(hands)} as Hands, hair: 'rear${i}' as const },`;
    return ['const FEMALE_CLIMB_FRAMES = [', ...femclimb.CLIMB.map(frame), '];'];
  },
  roll() {
    const { body, back, front, head, hands } = roll.ROLL;
    return [`const ROLL_BALL = { body: ${cel(body)},\n  back: ${cel(back)}, front: ${cel(front)}, head: [${head}] as [number, number], hands: ${JSON.stringify(hands)} as Hands, stowed: true };`];
  },
  femroll() {
    const { head: h, hair } = femroll.ROLL;
    return [`const FEMALE_ROLL_HEAD = { head: [${h}] as [number, number], hair: '${hair}' as const };`];
  },
  prone() {
    const frame = ({ body, back, front, head, hands }) => `  { body: ${cel(body)},\n    back: ${cel(back)}, front: ${cel(front)}, head: [${head}] as [number, number], hands: ${JSON.stringify(hands)} as Hands },`;
    return ['const SIT_FRAMES = [', ...prone.SIT.map(frame), '];', 'const PRONE_FRAMES = [', frame(prone.PRONE), '];'];
  },
  femprone() {
    const frame = ({ body, back, front, head: h, hair, hands }) => `  { body: ${cel(body)},\n    back: ${cel(back)}, front: ${cel(front)}, head: [${h}] as [number, number], hands: ${JSON.stringify(hands)} as Hands, hair: '${hair}' as const },`;
    return ['const FEMALE_SIT_FRAMES = [', ...femprone.SIT.map(frame), '];', 'const FEMALE_PRONE_FRAMES = [', frame(femprone.PRONE), '];'];
  },
  emotes() {
    // The game's head is bare skin under the face (a FACES cel): the idle's
    // brows, eyes and mouth (rows 8-13, columns 7-13) turned to skin.
    const bare = BASE.map((r, y) => (y >= 8 && y <= 13 ? r.slice(0, 7) + 's'.repeat(7) + r.slice(14) : r));
    /** An emote's face: what it changes on the bare head, cut to its bounds. */
    const face = (g) => {
      const at = g.flatMap((r, y) => [...r].flatMap((ch, x) => (ch !== bare[y][x] ? [[x, y]] : [])));
      const xs = at.map(([x]) => x), ys = at.map(([, y]) => y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const rows = g.slice(y0, y1 + 1).map((r, i) => [...r.slice(x0, x1 + 1)].map((ch, j) => (ch !== bare[y0 + i][x0 + j] ? ch : '.')).join(''));
      return cel([x0, y0, rows]);
    };
    return ['const EMOTE_FACES = {', ...Object.entries(emo.EMOTES).map(([k, g]) => `  ${k}: ${face(g)},`), '};'];
  },
};

const path = new URL('../src/layered.ts', import.meta.url);
let src = readFileSync(path, 'utf8');
for (const [name, make] of Object.entries(BLOCKS)) {
  const re = new RegExp(`(// cels:${name}\\b[^\\n]*\\n)[\\s\\S]*?(// end cels\\n)`);
  if (!re.test(src)) throw new Error(`no "// cels:${name}" block in layered.ts`);
  src = src.replace(re, (_, open, close) => `${open}${make().join('\n')}\n${close}`);
}
writeFileSync(path, src);
console.log('cels written:', Object.keys(BLOCKS).join(', '));
