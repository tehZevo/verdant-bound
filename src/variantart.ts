/* ============================================================
   VARIANT ART
   The hand-drawn enemies' cousins, each drawn as its own creature (not a
   palette swap of its parent): a Red Snail with a spiralled shell on a
   soft foot (and its late cousin, the spiked Black Snail), a Blue Crab with one huge crusher claw, a Wild Boar with
   tusks and a bristling mane, a Storm Gull with a crest and a lightning
   streak, a Cool Gull in sunglasses, and a tiny Green Snail under a tall cone of a shell. Character grids like sprites.ts's crab and gull: a palette key
   per pixel, '.' clear. Facing right, feet on the bottom row; frames 0-3
   are the walk/flap cycle, then a hurt pose (eyes squeezed shut).
   ============================================================ */

export interface VariantArt {
  w: number; h: number; fps: number;
  pal: Record<string, string>;
  rows: (f: number) => string[];
  hurt: () => string[];
  /** its 4-beat idle for standing still (none: it holds the stride it stopped on) */
  idle?: (i: number) => string[];
}

/** Rows with some cells changed: [col, row, char] (out-of-range cells are skipped). */
export const mark = (rows: string[], marks: [number, number, string][]): string[] => {
  const g = rows.map((r) => r.split(''));
  for (const [x, y, c] of marks) if (g[y] && x >= 0 && x < g[y].length) g[y][x] = c;
  return g.map((r) => r.join(''));
};
/** The rows dropped by `dy` (a bob), keeping the height. */
const drop = (rows: string[], dy: number): string[] =>
  dy > 0 ? [...Array(dy).fill('.'.repeat(rows[0].length)), ...rows.slice(0, rows.length - dy)] : rows;

/* ---------------- Red Snail ----------------
   A tall spiralled shell on a peach foot, eyes up on stalks. It glides: the
   foot ripples and the stalks sway. The tallest of the Woods snails (#1524):
   its shell stands a row above the Garden Snail's. */
const SNAIL = [
  '..oooooo.......',
  'oSSsssSSo......',
  'oSsddddSSo.....',
  'oSdSSSSdSo.....',
  'oSdSddSdSooBBo.',
  'oSdSdSSdSoBBBBo',
  'oSdSSddSSoBBBmo',
  'oSSdSSSSdoBBBo.',
  '.oSSddddSoBBBo.',
  '..oSSSSo..BBo..',
  'oBBBBBBBBBBBBo.',
];
/** How many rows a shell stands above the Black Snail's (the build the
 *  stalk and face marks below are drawn for). */
const rise = (shell: string[]): number => shell.length - 10;
/** Marks moved down by `dy` rows. */
const lower = (marks: [number, number, string][], dy: number): [number, number, string][] =>
  marks.map(([x, y, c]) => [x, y + dy, c]);
/** A shelled snail's walk frames: its shell and head rows over a rippling
 *  foot, the eyes up on swaying stalks. */
const shelledRows = (shell: string[]) => (f: number): string[] => {
  const sway = f === 1 ? 1 : f === 3 ? -1 : 0, ripple = f % 2;
  return mark([
    ...shell,
    'o' + Array.from({ length: 12 }, (_, x) => (x % 2 === ripple ? 'b' : 'B')).join('') + 'o.',
    '.oooooooooooo..',
  ], lower([[10 + sway, 0, 'k'], [13 + sway, 0, 'k'], [10, 1, 'b'], [13, 1, 'b'], [10, 2, 'b'], [12, 2, 'b']], rise(shell)));
};
/** A shelled snail from its rows and palette: it glides at 6fps; hurt, the
 *  stalks snap down into the head and the eyes screw shut. Each snail adds
 *  its own idle. */
const shelledSnail = (shell: string[], pal: Record<string, string>): VariantArt => {
  const rows = shelledRows(shell), dy = rise(shell);
  return {
    w: 15, h: shell.length + 2, fps: 6, pal, rows,
    hurt: () => mark(rows(0), lower([[10, 0, '.'], [13, 0, '.'], [10, 1, '.'], [13, 1, '.'], [10, 2, '.'], [12, 2, '.'], [11, 4, 'k'], [12, 4, 'k'], [13, 5, 'k'], [12, 6, 'k']], dy)),
  };
};
/** The Red Snail's stalks craned up a row taller, or swung back to look
 *  over its shell, or upright with the eyes shut (a blink). */
const CRANED: [number, number, string][] = [[10, 0, 'k'], [13, 0, 'k'], [10, 1, 'b'], [13, 1, 'b']];
const LOOK_BACK: [number, number, string][] = [[9, 0, 'k'], [12, 0, 'k'], [10, 1, 'b'], [13, 1, 'b']];
const BLINK: [number, number, string][] = [[10, 1, 'b'], [13, 1, 'b']];
/** A glint on the crown of its shell. */
const GLINT: [number, number, string][] = [[4, 1, 'x'], [2, 2, 'x']];
/** Vain of the tallest shell in the Woods: it cranes its stalks up to full
 *  height, swings them back to admire its shell as a glint runs over it,
 *  then turns forward again with a satisfied blink. */
const RED_SNAIL: VariantArt = {
  ...shelledSnail(SNAIL, { o: '#2a1010', S: '#d8402a', s: '#ff8a5a', d: '#8a1a10', B: '#f0c8a0', b: '#c8946a', k: '#0d1424', m: '#8a4a3a', x: '#fff4e0' }),
  idle: (i) => {
    const walk = RED_SNAIL.rows(0);
    return [walk, mark(walk, CRANED), mark(walk, [...LOOK_BACK, ...GLINT]), mark(walk, BLINK)][i];
  },
};

/* ---------------- Black Snail ----------------
   The snails' late cousin (Lv.56-60): the Red Snail's build under a heavy
   obsidian whorl with a violet sheen, studded with pale spikes along its
   crest and back, on a slate foot; its eyes glow ember red. */
const BLACK_SHELL = [
  '..x..x.........',
  '.oxooxoo.......',
  'oxSsssSxo......',
  'oSssSSSSxooBBo.',
  'oSsSdddSSoBBBBo',
  'xSsdSsdSSoBBBmo',
  'oSsdSdSdSoBBBo.',
  'xSSdSSdSxoBBBo.',
  '.oSSddSSo.BBo..',
  'oBBBBBBBBBBBBo.',
];
/** The Black Snail's foot, cut off at the shell's mouth once it has pulled in. */
const TUCKED_FOOT = ['oBBBBBBBBBo....', 'obBbBbBbBbo....', '.ooooooooo.....'];
/** The Black Snail tucked into its shell: head and stalks gone, the mouth
 *  dark, one ember eye glowing out of it. */
const TUCKED = mark([...BLACK_SHELL.slice(0, 9).map((r) => r.slice(0, 10) + '.....'), ...TUCKED_FOOT], [[9, 4, 'm'], [9, 5, 'k'], [9, 6, 'm']]);
/** Its stalks drawn down onto its head (stubs, the eyes just above it), or
 *  halfway back up (the eyes a row under their full height). */
const STALKS_DOWN: [number, number, string][] = [[10, 0, '.'], [13, 0, '.'], [10, 1, '.'], [13, 1, '.'], [10, 2, 'k'], [12, 2, 'k']];
const STALKS_HALF: [number, number, string][] = [[10, 0, '.'], [13, 0, '.'], [10, 1, 'k'], [13, 1, 'k']];
/** Grumpy, it sulks: its stalks draw down, it pulls into its spiked shell
 *  and glowers out of the dark with one ember eye, then peeks back out. */
const BLACK_SNAIL: VariantArt = {
  ...shelledSnail(BLACK_SHELL, { o: '#08080e', S: '#363650', s: '#8a6ac8', d: '#101016', x: '#b8b4c8', B: '#646a7c', b: '#40455a', k: '#ff5a3c', m: '#1c1e28' }),
  idle: (i) => {
    const walk = BLACK_SNAIL.rows(0);
    return [walk, mark(walk, STALKS_DOWN), TUCKED, mark(walk, STALKS_HALF)][i];
  },
};

/* ---------------- Green Snail ----------------
   The smallest enemy: a cone of a shell, whorls running up it to the tip,
   over a little pale foot. Its one eye stalk bobs as it glides. The shortest
   of the Woods snails (#1524): two rows under the Garden Snail. */
const CONE = [
  '...o........',
  '..ogo.......',
  '..oGDo......',
  '.ogDGGo.....',
  '.oGGDDGo....',
  'ogDDGGGDo...',
  'oGGGGDDGGo..',
];
const coneRows = (f: number): string[] => {
  const bob = f === 1 || f === 2 ? 1 : 0, ripple = f % 2;
  return mark([
    ...CONE,
    'oBBBBBBBBwBo',
    'o' + Array.from({ length: 10 }, (_, x) => (x % 2 === ripple ? 'b' : 'B')).join('') + 'o',
    '.oooooooooo.',
  ], [
    // the head and its stalk, nodding a pixel
    [11, 1 + bob, 'k'], [11, 2, 'b'], [11, 3, 'b'], [10, 3, 'o'],
    [10, 4, 'B'], [11, 4, 'B'], [9, 5, 'B'], [10, 5, 'B'], [11, 5, 'm'], [10, 6, 'B'], [11, 6, 'B'],
  ]);
};
const GREEN_SNAIL: VariantArt = {
  w: 12, h: CONE.length + 3, fps: 6,
  pal: { o: '#12301a', G: '#4aa84a', g: '#9ae07a', D: '#2a6a2a', B: '#d8e8a0', b: '#a8b870', w: '#f4fae0', k: '#0d1424', m: '#6a7a3a' },
  rows: coneRows,
  // the stalk ducks down and the eye screws shut
  hurt: () => mark(coneRows(0), [[11, 1, '.'], [11, 2, '.'], [11, 3, 'o'], [11, 4, 'k'], [10, 4, 'k'], [11, 5, 'k']]),
  // idle, the dozy little one: it nods off (its stalk sags, then sinks with the
  // eye shut and its head drooping), jolts awake with the stalk stretched tall,
  // then settles with a blink
  idle: (i) => mark(coneRows(0), [
    [[11, 1, '.'], [11, 2, 'k']],
    [[11, 1, '.'], [11, 2, '.'], [11, 3, 'm'], [11, 5, 'B'], [11, 6, 'm']],
    [[11, 0, 'k'], [11, 1, 'b']],
    [[11, 1, 'm']],
  ][i] as [number, number, string][]),
};

/* ---------------- Blue Crab ----------------
   A fiddler: a small claw in back and one huge crusher up front, held high
   and snapping; a ridged shell. */
const crabRows = (f: number): string[] => {
  const open = f === 1 || f === 2, legs = f % 2;
  return [
    open ? '............oooooo..' : '....................',
    open ? '...........oCCCCCCo.' : '............oooooo..',
    open ? '......wo.wo.oCcCCCo.' : '......wo.wo.oCcCCCo.',
    open ? '.oo...ko.ko..oooCCo.' : '.oo...ko.ko.oCCCCCo.',
    open ? 'oRco...o..o...oCCCo.' : 'oRco...o..o..oCCCo..',
    '.ooo.oooooooo.oCCo..',
    '...ooRRRRRRRRooCo...',
    '..oRRtRtRtRtRRRo....',
    '.oRRrRRRRRRRRrRRo...',
    '..oDDDDDDDDDDDDo....',
    legs ? '.oDo.oDo.oDo.oDo....' : '..oDo.oDo.oDo.oDo...',
    legs ? '.o...o...o...o......' : '..o...o...o...o.....',
  ];
};
/** The crusher (its columns from 13 on) hoisted a row, its arm stretched. */
const hoisted = (rows: string[]): string[] =>
  rows.map((r, y) => (y < 5 ? r.slice(0, 13) + rows[y + 1].slice(13) : r));
const BLUE_CRAB: VariantArt = {
  w: 20, h: 12, fps: 7,
  pal: { o: '#0e1a3a', R: '#4a8ae8', r: '#9ac8ff', t: '#2a5ab8', D: '#2a4aa8', C: '#3a70d8', c: '#b8dcff', w: '#ffffff', k: '#0d1424' },
  rows: crabRows,
  // the crusher flung up, eyes squeezed into dashes
  hurt: () => mark(crabRows(1), [[6, 2, '.'], [9, 2, '.'], [6, 3, 'o'], [9, 3, 'o'], [7, 3, 'o'], [10, 3, 'o'], [8, 6, 'o'], [9, 6, 'o']]),
  // idle, the show-off fiddler: it hoists its crusher high, flings it open at
  // the top of the wave, then lowers it and blinks, pleased with itself
  idle: (i) => {
    const shut = crabRows(0);
    if (i === 1) return hoisted(shut);
    if (i === 2) return crabRows(1).map((r, y) => (y < 5 ? shut[y].slice(0, 12) + r.slice(12) : shut[y]));
    if (i === 3) return mark(shut, [[6, 2, 'o'], [9, 2, 'o'], [6, 3, 'o'], [9, 3, 'o']]);
    return shut;
  },
};

/* ---------------- Wild Boar ----------------
   Heavier than the Boar: a dark bristling mane down its back, a long
   snout with upcurved tusks, a red eye; trots on four stubby legs. */
const BOAR_BODY = [
  '.......................',
  '.......................',
  '....M.M.M.M............',
  '...MMMMMMMMMMM.........',
  '..oMMMMMMMMMMMMooo.....',
  '.oBBBBBBBBBBBBBBBBo....',
  'oBBBBBBBBBBBBBBBrBBo...',
  'oBBBBBBBBBBBBBBBBBBnno.',
  'oBBBBBBBBBBBBBBBBBBnnko',
  'oBBBBBBBBBBBBBBBBBtnno.',
  '.oBlllllllllllllBBto...',
  '..obbbbbbbbbbbbbbbo....',
];
/** The mane's tufts stood up a pixel taller (on the standing frame's rows). */
const BRISTLE: [number, number, string][] = [[4, 3, 'M'], [6, 3, 'M'], [8, 3, 'M'], [10, 3, 'M'], [12, 4, 'M']];
const boarRows = (f: number): string[] => {
  const up = f % 2, step = f === 1 ? 1 : f === 3 ? -1 : 0;
  const body = drop(BOAR_BODY, 1 - up);
  // four legs: the diagonal pairs step together
  const legs = [2, 7, 12, 16].map((x, i) => x + (i % 2 ? -step : step));
  const legRow = (cap: string, fill: string): string => {
    const r = '.'.repeat(23).split('');
    for (const x of legs) { r[x] = cap; r[x + 1] = fill; r[x + 2] = fill; r[x + 3] = cap; }
    return r.join('');
  };
  // stubby legs (#797: a pixel shorter, so it sits in its size band)
  return ['.'.repeat(23), ...body, ...Array(4).fill(legRow('o', 'b')), legRow('o', 'o')];
};
const WILD_BOAR: VariantArt = {
  w: 23, h: 18, fps: 9,
  pal: { o: '#1e120a', B: '#8a5a3a', b: '#5a3a24', l: '#b88a5a', M: '#2e1c10', n: '#c89a7a', t: '#f0e8c8', r: '#ff4a3a', k: '#1e120a' },
  rows: boarRows,
  // the snout tossed up, the eye shut, the mane flattened back
  hurt: () => mark(boarRows(0), [[16, 7, 'o'], [17, 7, 'o'], [16, 6, 'B'], [4, 3, '.'], [6, 3, '.'], [8, 3, '.'], [10, 3, '.'], [21, 8, 'B'], [21, 9, 'o']]),
  // idle, ornery: its mane bristles up, it glares through a blink, then it
  // snorts, nostrils flared, as the mane settles
  idle: (i) => mark(boarRows(0), [[], BRISTLE, [...BRISTLE, [16, 8, 'B']], [[20, 10, 'k']]][i] as [number, number, string][]),
};

/* ---------------- Storm Gull ----------------
   The gull's wingbeat in slate and black, with a swept-back crest and a
   yellow lightning streak down its side. */
const GULL_LEVEL = [
  '..................',
  '..................',
  '..................',
  '..................',
  '.......oowwoo.....',
  '.....oowwwwwwkwo..',
  'ogggowwwwwwwwwYYo.',
  '.gggooowwwwwoggo..',
  '........oowwo.oggg',
  '.........oggo.....',
  '..........oo......',
  '..........YY......',
];
const GULL_UP = [
  '.oo............oo.',
  '.gg............gg.',
  '.oggg........gggo.',
  '..oggg..oo..gggo..',
  '...oggoowwooggo...',
  '....oowwwwwwkwo...',
  '.....owwwwwwwwYYo.',
  '......oowwwwwooo..',
  '........oowwo.....',
  '.........oggo.....',
  '..........oo......',
  '..........YY......',
];
const GULL_DOWN = [
  '..................',
  '..................',
  '........oo........',
  '......oowwoo......',
  '....oowwwwwwkwo...',
  '..oggowwwwwwwwYYo.',
  '.oggo.oowwwwwoggo.',
  'oggo....oowwo.oggo',
  'gg.......oggo...gg',
  '..........oo......',
  '..........YY......',
  '..................',
];
/** The crest and the lightning streak, placed off the eye wherever this frame has it. */
function stormMarks(rows: string[]): string[] {
  const y = rows.findIndex((r) => r.includes('k')), x = rows[y].indexOf('k');
  return mark(rows, [
    [x - 2, y - 2, 'c'], [x - 3, y - 2, 'c'], [x - 1, y - 1, 'c'], [x - 4, y - 3, 'c'], // the crest
    [x - 4, y + 1, 'Z'], [x - 5, y + 1, 'Z'], [x - 6, y + 2, 'Z'], [x - 5, y + 2, 'Z'], [x - 7, y + 2, 'Z'], // the streak
  ]);
}
const stormRows = (f: number): string[] => stormMarks(f % 2 ? GULL_LEVEL : f ? GULL_DOWN : GULL_UP);
const STORM_GULL: VariantArt = {
  w: 18, h: 12, fps: 10,
  pal: { o: '#141a24', w: '#6a7488', g: '#262c3a', k: '#f0f4ff', Y: '#e8c040', c: '#9aa6c0', Z: '#ffe870' },
  rows: stormRows,
  // wings flung up, the eye shut, the beak gaping
  hurt: () => {
    const r = stormRows(0), y = r.findIndex((row) => row.includes('k')), x = r[y].indexOf('k');
    return mark(r, [[x, y, 'o'], [x - 1, y, 'o'], [x + 2, y + 1, 'o']]);
  },
};

/* ---------------- Cool Gull ----------------
   The gull's own wingbeat and colours, in a pair of dark shades (#1126) big
   enough to read at a glance (#1466): a dark brow bar across the top, a wide
   lens over the eye with a glint across it, the far lens peeking past the
   front of the head, the arm back to the ear, and the beak left showing below. */
/** Where this frame's eye is: [col, row]. */
const eyeAt = (rows: string[]): [number, number] => {
  const y = rows.findIndex((r) => r.includes('k'));
  return [rows[y].indexOf('k'), y];
};
/** The shades, worn over the eye at [x, y]. */
const shades = (rows: string[], [x, y] = eyeAt(rows)): string[] => mark(rows, [
  [x - 2, y - 1, 'S'], [x - 1, y - 1, 'S'], [x, y - 1, 'S'], [x + 1, y - 1, 'S'], [x + 2, y - 1, 'S'], // the brow bar
  [x - 3, y, 'S'], [x - 2, y, 'S'], // the arm
  [x - 1, y, 'S'], [x, y, 'G'], [x + 1, y, 'H'], [x + 2, y, 'S'], // the near lens, its glint across the top...
  [x - 1, y + 1, 'S'], [x, y + 1, 'S'], [x + 1, y + 1, 'S'], // ...and its dark bottom
  [x + 3, y - 1, 'S'], // the far lens, peeking past the front of the head
]);
const coolRows = (f: number): string[] => shades(f % 2 ? GULL_LEVEL : f ? GULL_DOWN : GULL_UP);
const COOL_GULL: VariantArt = {
  w: 18, h: 12, fps: 10,
  pal: { o: '#2a3442', w: '#f4f7fc', g: '#9aa6b8', k: '#0d1424', Y: '#f0c040', S: '#141820', G: '#c8e0ff', H: '#5a7ab8' },
  rows: coolRows,
  // wings flung up, the eye shut, the beak gaping, the shades knocked down its face
  hurt: () => {
    const [x, y] = eyeAt(GULL_UP);
    return shades(mark(GULL_UP, [[x, y, 'o'], [x - 1, y, 'o'], [x + 2, y + 1, 'o']]), [x, y + 1]);
  },
};

/** Every drawn variant, by name (its parent is MOB_TYPES' `of`). */
export const VARIANT_ART: Record<string, VariantArt> = {
  'Red Snail': RED_SNAIL,
  'Black Snail': BLACK_SNAIL,
  'Green Snail': GREEN_SNAIL,
  'Blue Crab': BLUE_CRAB,
  'Wild Boar': WILD_BOAR,
  'Storm Gull': STORM_GULL,
  'Cool Gull': COOL_GULL,
};
