import { ASH_DK, ASH_LT, ASH_MD, GLASS, GLOW, GOLD, GOLD_DK, IRON, OUT, roof, STONE, STONE_DK, WOOD, WOOD_DK, type Decor, type DecorPaint } from './decorkit';
import type { RoomDecorKind } from './types';

/* ============================================================
   ROOM ART (#1479, #1480)
   The buildings whose doorways lead indoors, and the rooms inside
   them (see roomfloor.ts):
   - each building's facade, in the town's palette, with a stone
     arched doorway the blue portal stands in (the opening fits it);
   - each room's shell: the back wall, the beam across the top, the
     corner posts, the exit's doorway on the left and the floor's
     edge with its footing under it (over the bare ground slab), the
     floor ROOM_FLOOR up from its bottom;
   - the furniture standing on the room's floor.
   The rooms are one design each wherever they stand, so their pieces
   keep fixed colours rather than the town's palette. The sages' three
   escalate with the job each gives: a humble Training Hall, a refined
   Library, a grand Storm Sanctum.
   ============================================================ */

/** Each piece's canvas: its bottom edge is the ground, centred on x. */
const S = {
  shop: { w: 64, h: 56 }, hall: { w: 64, h: 56 }, library: { w: 64, h: 56 }, sanctum: { w: 64, h: 64 },
  shoproom: { w: 240, h: 192 }, hallroom: { w: 240, h: 192 }, libraryroom: { w: 240, h: 192 }, sanctumroom: { w: 240, h: 192 },
  shelves: { w: 44, h: 58 }, counter: { w: 56, h: 30 }, weaponrack: { w: 30, h: 38 }, armorstand: { w: 22, h: 38 },
  strawdummy: { w: 20, h: 40 }, haybale: { w: 24, h: 14 }, targetboard: { w: 28, h: 36 }, bowrack: { w: 26, h: 36 },
  bookcase: { w: 40, h: 66 }, readingdesk: { w: 44, h: 30 }, bowcase: { w: 28, h: 44 },
  conduit: { w: 18, h: 56 }, armillary: { w: 28, h: 38 }, legendcase: { w: 32, h: 48 },
} satisfies Record<RoomDecorKind, { w: number; h: number }>;

const WOOD_LT = '#a87a4e', DOORWAY = '#241a2a';
const POTION_COLS = ['#e04848', '#4a7ae8', '#58c058', '#f0c040'];
const STRAW = '#d8b860', STRAW_DK = '#b89440', STRAW_LT = '#f0d890';
const SKY = '#9fd4f4', SKY_LT = '#d4f0ff';
const BOLT = '#fff080', CRYSTAL = '#6fd3ff', CRYSTAL_LT = '#bfefff', CRYSTAL_DK = '#2a6ab0';
const SILVER = '#c8ccd8', SILVER_DK = '#8a8e9c';

/** A potion bottle 3 wide and 5 tall, its top-left at (x, y): a cork, then a
 *  glass body with a glint. */
function bottle(p: DecorPaint, x: number, y: number, col: string): void {
  p(x + 1, y, WOOD_LT);
  p(x, y + 1, col, 3, 4); p(x, y + 4, OUT, 3, 1); p(x, y + 1, '#ffffff');
}

/** The stone an arch is built of: its face, its lit top course and its keystone. */
interface ArchStone { face: string; lit: string; key: string }
const GREY_STONE: ArchStone = { face: STONE, lit: '#c8c4cc', key: STONE_DK };

/** An arched opening `w` wide from x, its top at y down to `bottom`: a ring of
 *  stone `ring` px thick round a dark doorway. */
function arch(p: DecorPaint, x: number, y: number, w: number, bottom: number, ring: number, st = GREY_STONE): void {
  const inset = [5, 2, 1];
  for (let r = 0; y - ring + r < bottom; r++) {
    const ins = inset[r] ?? 0, row = y - ring + r;
    p(x - ring - 1 + ins, row, OUT, w + 2 * ring + 2 - 2 * ins, 1);
    p(x - ring + ins, row, r === 0 ? st.lit : st.face, w + 2 * ring - 2 * ins, 1);
  }
  for (let r = 0; y + r < bottom; r++) {
    const ins = inset[r] ?? 0;
    p(x + ins, y + r, DOORWAY, w - 2 * ins, 1);
  }
  p(x + w / 2 - 1, y - ring - 1, st.key, 2, ring + 1); // the keystone
}

/* ---- Facades ---- */

/** The doorway every facade shares, where its portal stands (20 by 30). */
const facadeDoor = (p: DecorPaint, h: number, st?: ArchStone): void => arch(p, 21, 26, 22, h, 2, st);

/** A facade's wall from row `wy` down, `fill` (the plaster or planks) inside
 *  an outline, with corner timbers and a stone footing. */
function facadeWall(p: DecorPaint, wy: number, h: number, fill: string, shade: string, corner: string): void {
  p(4, wy, OUT, 56, h - wy); p(5, wy, fill, 54, h - wy); p(5, wy, shade, 54, 1);
  for (const x of [5, 58]) p(x, wy, corner, 1, h - wy);
  p(4, h - 2, STONE_DK, 56, 2);
}

/** The shop: a house with an awning over its doorway, a hanging potion sign
 *  and a display window. */
const paintShop: Decor = (p, c) => {
  const { w, h } = S.shop, wy = 14;
  p(4, wy, OUT, 56, h - wy); p(5, wy, c.wall, 54, h - wy); p(5, h - 3, c.wallDk, 54, 1);
  p(5, wy, c.wallDk, 54, 1);
  for (const [x, y] of [[9, 12], [41, 6], [54, 22], [16, 30], [12, 4]]) p(x, wy + y, c.wallDk, 2, 1); // scuffs
  for (const x of [5, 58]) p(x, wy, WOOD_DK, 1, h - wy); // corner timbers
  roof(p, 0, 0, w, wy, c);
  // the doorway the portal stands in (20 by 30: the opening fits it)
  arch(p, 21, 26, 22, h, 2);
  // the awning over it, striped in the town's cloth, its edge scalloped
  for (let x = 14; x < 50; x++) {
    const col = Math.floor((x - 14) / 4) % 2 ? c.cloth2 : c.cloth;
    p(x, 17, col, 1, 5);
    if ((x - 14) % 4 < 3) p(x, 22, col, 1, (x - 14) % 4 === 1 ? 2 : 1);
  }
  p(13, 16, OUT, 38, 1); p(13, 16, OUT, 1, 6); p(50, 16, OUT, 1, 6);
  // the hanging sign on its bracket: a red potion on a board
  p(6, 26, IRON, 10, 1); p(8, 27, IRON, 1, 2); p(13, 27, IRON, 1, 2);
  p(6, 29, OUT, 10, 10); p(7, 30, WOOD, 8, 8); p(7, 30, WOOD_LT, 8, 1); p(7, 37, WOOD_DK, 8, 1);
  p(10, 31, WOOD_LT, 2, 1); p(9, 32, '#e04848', 4, 4); p(9, 32, '#ffffff'); p(9, 35, '#a02828', 4, 1);
  // the display window, potions on its sill
  p(45, 28, WOOD_DK, 12, 13); p(46, 29, GLASS, 10, 11); p(47, 30, GLOW, 2, 2);
  p(51, 29, WOOD_DK, 1, 11); p(46, 33, WOOD_DK, 10, 1);
  bottle(p, 47, 35, '#4a7ae8'); bottle(p, 52, 35, '#e04848');
  p(44, 41, WOOD, 14, 1); p(44, 42, WOOD_DK, 14, 1);
  p(4, h - 2, STONE_DK, 56, 2); // the footing
};


/** The Training Hall: a plank barn, a round target hung by its door and a
 *  shuttered window, a hay bale at its foot. */
const paintHallFacade: Decor = (p, c) => {
  const { w, h } = S.hall, wy = 16;
  facadeWall(p, wy, h, '#8a6440', '#5e4228', WOOD_DK);
  for (let y = wy + 5; y < h - 2; y += 6) { p(5, y, '#5e4228', 54, 1); p(5, y + 1, '#9e7650', 54, 1); } // the boards
  roof(p, 0, 0, w, wy, c);
  facadeDoor(p, h);
  // the target on its bracket, an arrow in it
  p(5, 24, IRON, 12, 1); p(10, 25, IRON, 1, 2);
  ring(p, 10, 32, 5, ['#f4ecd8', '#c84040', '#f4ecd8', '#c84040', '#f0c040']);
  p(12, 30, WOOD_LT, 4, 1); p(16, 29, '#e8e0c8', 1, 3);
  // the window, its shutters thrown open
  p(46, 28, OUT, 10, 10); p(47, 29, SKY, 8, 8); p(47, 29, SKY_LT, 8, 2); p(51, 29, WOOD_DK, 1, 8);
  p(43, 28, WOOD, 3, 10); p(56, 28, WOOD, 3, 10); p(43, 28, WOOD_DK, 1, 10); p(58, 28, WOOD_DK, 1, 10);
  // a bale of hay against the wall
  p(45, h - 10, OUT, 14, 8); p(46, h - 9, STRAW, 12, 6); p(46, h - 9, STRAW_LT, 12, 1); p(51, h - 9, STRAW_DK, 1, 6);
};

/** The Library: pale stone with tall arched windows either side of its
 *  doorway, an open book hung over it and wind chimes under the eaves. */
const paintLibraryFacade: Decor = (p, c) => {
  const { w, h } = S.library, wy = 16;
  facadeWall(p, wy, h, c.wall, c.wallDk, STONE);
  for (const x of [5, 57]) for (let y = wy + 2; y < h - 2; y += 6) p(x, y, STONE_DK, 2, 3); // the quoins
  roof(p, 0, 0, w, wy, c);
  facadeDoor(p, h);
  // tall windows, each an arch of glass
  for (const x of [9, 47]) {
    p(x, 26, OUT, 8, 18); p(x + 1, 27, SKY, 6, 16); p(x + 1, 27, OUT, 1, 1); p(x + 6, 27, OUT, 1, 1);
    p(x + 1, 28, SKY_LT, 6, 3); p(x + 3, 27, c.wallDk, 1, 16); p(x, 44, STONE, 8, 1);
  }
  // the open book over the door
  p(25, 18, OUT, 14, 7); p(26, 19, '#f4ecd8', 5, 5); p(33, 19, '#f4ecd8', 5, 5); p(31, 19, '#8a3424', 2, 6);
  for (const y of [20, 22]) { p(27, y, '#8a7a5a', 3, 1); p(34, y, '#8a7a5a', 3, 1); }
  // wind chimes, tubes of four lengths
  p(44, 17, SILVER_DK, 7, 1);
  [3, 5, 4, 6].forEach((len, i) => p(44 + i * 2, 18, SILVER, 1, len));
};

/** The Storm Sanctum: dark stone, a lightning rod on its peak with a crystal
 *  crackling at its tip, cyan runes either side of the door and a storm
 *  banner over it. */
const paintSanctumFacade: Decor = (p, c) => {
  const { w, h } = S.sanctum, wy = 24;
  facadeWall(p, wy, h, '#3a3e4e', '#22242e', ASH_DK);
  for (let y = wy + 3, row = 0; y < h - 2; y += 6, row++)
    for (let x = 6 + (row % 2) * 6; x < 57; x += 12) p(x, y, '#2a2c38', Math.min(10, 58 - x), 1); // the courses
  roof(p, 0, 8, w, wy - 8, { ...c, roof: ASH_DK, roofDk: '#2a2c38' });
  // the rod, and the crystal at its tip
  p(31, 0, IRON, 2, 10); p(30, 0, OUT, 4, 1);
  p(30, 1, CRYSTAL_DK, 4, 5); p(31, 1, CRYSTAL, 2, 4); p(31, 1, CRYSTAL_LT, 1, 2);
  facadeDoor(p, h, { face: ASH_MD, lit: ASH_LT, key: CRYSTAL });
  // the runes
  for (const x of [10, 51]) for (const y of [30, 38, 46]) { p(x, y, CRYSTAL, 3, 1); p(x + 1, y + 1, CRYSTAL_LT, 1, 2); }
  // the banner: the town's cloth, a bolt on it
  p(24, 17, GOLD_DK, 16, 1);
  p(25, 18, OUT, 14, 7); p(26, 18, c.cloth, 12, 6);
  p(32, 18, BOLT, 2, 2); p(31, 20, BOLT, 2, 1); p(30, 21, BOLT, 4, 1); p(31, 22, BOLT, 2, 1); p(30, 23, BOLT, 1, 1);
};

/** Concentric rings round (cx, cy), from the outside in, a pixel apart: a target. */
function ring(p: DecorPaint, cx: number, cy: number, r: number, cols: string[]): void {
  for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
    const d = Math.round(Math.sqrt(dx * dx + dy * dy));
    if (d > r + 1) continue;
    p(cx + dx, cy + dy, d === r + 1 ? OUT : cols[Math.min(cols.length - 1, r - d)]);
  }
}

/* ---- Room shells ---- */

/** The floor's edge above ground (ROOM_FLOOR px of a room's bottom is the
 *  ground slab's depth). */
const ROOM_FLOOR = 64;

/** What a room's frame is made of: its beam and posts, its floorboards, the
 *  footing under them, and the stone of the exit's doorway. */
interface ShellLook {
  beam: string; beamLt: string; post: string; postLt: string;
  plank: string; plankLt: string; plankDk: string; under: string;
  stone: string; stoneLt: string; mortar: string; arch: ArchStone;
}

/** A room's frame, over the wall its own painter drew: the beam across the
 *  top with its joists, the corner posts, the exit's doorway, and the floor's
 *  plank edge over courses of footing stone. */
function shellFrame(p: DecorPaint, k: ShellLook): void {
  const { w, h } = S.shoproom, fy = h - ROOM_FLOOR;
  p(0, 0, k.beam, w, 8); p(0, 7, k.beamLt, w, 1);
  for (let x = 16; x < w; x += 40) { p(x, 8, k.beam, 6, 4); p(x, 11, k.beamLt, 6, 1); }
  for (const x of [0, w - 6]) { p(x, 0, k.post, 6, fy); p(x + 1, 0, k.postLt, 1, fy); }
  arch(p, 12, fy - 32, 24, fy, 3, k.arch);
  p(0, fy, k.plankLt, w, 1); p(0, fy + 1, k.plank, w, 4); p(0, fy + 5, k.under, w, 2);
  for (let x = 0; x < w; x += 24) p(x + (x % 48 ? 12 : 0), fy + 1, k.plankDk, 1, 4);
  p(0, fy + 7, k.mortar, w, h - fy - 7);
  for (let y = fy + 7, row = 0; y < h; y += 10, row++)
    for (let x = (row % 2) * 8 - 8; x < w; x += 16) { p(x + 1, y + 1, k.stone, 14, 9); p(x + 1, y + 1, k.stoneLt, 14, 1); }
}

/** A lantern on a chain from the beam, at x, hanging `drop` px. */
function lantern(p: DecorPaint, x: number, drop: number): void {
  p(x + 2, 8, IRON, 1, drop);
  p(x, 8 + drop, OUT, 6, 9); p(x + 1, 9 + drop, GLASS, 4, 6); p(x + 2, 10 + drop, GLOW, 2, 3); p(x - 1, 7 + drop, OUT, 8, 1);
}

const WOOD_SHELL: ShellLook = {
  beam: '#3e2818', beamLt: WOOD_DK, post: '#3e2818', postLt: WOOD_DK,
  plank: WOOD, plankLt: WOOD_LT, plankDk: WOOD_DK, under: '#3e2818',
  stone: '#6a6058', stoneLt: '#7e746a', mortar: '#3e3830', arch: GREY_STONE,
};

/** The shop: planks over a stone wainscot, a window, two lanterns. */
const paintShopRoom: Decor = (p) => {
  const { w } = S.shoproom, fy = S.shoproom.h - ROOM_FLOOR;
  p(0, 0, '#6e4a30', w, fy);
  for (let x = 0; x < w; x += 12) {
    p(x, 0, '#4e3220', 1, fy); p(x + 1, 0, '#7e5838', 1, fy);
    p(x + 5, 20 + ((x * 7) % 50), '#4e3220', 2, 1);
  }
  const wy = fy - 34;
  p(0, wy, OUT, w, 1); p(0, wy + 1, WOOD_LT, w, 1); p(0, wy + 2, WOOD, w, 1);
  for (let y = wy + 3, row = 0; y < fy; y += 8, row++) {
    p(0, y, '#5a544c', w, 8);
    for (let x = (row % 2) * 10 - 10; x < w; x += 20) { p(x + 1, y + 1, '#8a8478', 18, 7); p(x + 1, y + 1, '#a8a294', 18, 1); }
  }
  p(150, 30, OUT, 28, 32); p(151, 31, WOOD_DK, 26, 30); p(153, 33, SKY, 22, 26);
  p(153, 33, SKY_LT, 22, 3); p(155, 37, '#ffffff', 3, 1); p(163, 31, WOOD_DK, 2, 30); p(151, 45, WOOD_DK, 26, 2);
  p(148, 62, WOOD, 32, 2); p(148, 63, WOOD_DK, 32, 1);
  shellFrame(p, WOOD_SHELL);
  for (const x of [52, 208]) lantern(p, x, 14);
};

/** The Training Hall: rough boards, straw heaped along the foot of the wall,
 *  a green pennant with an arrow on it, a shuttered window. Humble. */
const paintHallRoom: Decor = (p) => {
  const { w } = S.hallroom, fy = S.hallroom.h - ROOM_FLOOR;
  p(0, 0, '#8a6440', w, fy);
  for (let y = 4, row = 0; y < fy; y += 10, row++) {
    p(0, y, '#5e4228', w, 1); p(0, y + 1, '#9e7650', w, 1);
    for (let x = (row % 2) * 20; x < w; x += 40) p(x, y + 1, '#5e4228', 1, 9); // the joints, staggered
  }
  for (const [x, y] of [[30, 26], [88, 52], [170, 18], [214, 74], [120, 86]]) p(x, y, '#5e4228', 2, 2); // knots
  // the pennant, hung from the beam
  p(130, 12, OUT, 20, 30); p(131, 12, '#4a8a3a', 18, 28); p(131, 12, '#6aaa5a', 18, 1);
  for (let i = 0; i < 4; i++) { p(131 + i, 40 + i, OUT, 1, 1); p(148 - i, 40 + i, OUT, 1, 1); p(135 + i, 40 + i, '#4a8a3a', 10 - 2 * i, 1); }
  p(139, 18, '#f4ecd8', 2, 16); p(137, 20, '#f4ecd8', 6, 1); p(138, 19, '#f4ecd8', 4, 1); // the arrow, point up
  p(137, 32, '#f4ecd8', 1, 2); p(142, 32, '#f4ecd8', 1, 2);
  // the window and its open shutters
  p(178, 34, OUT, 22, 22); p(179, 35, SKY, 20, 20); p(179, 35, SKY_LT, 20, 4); p(188, 35, WOOD_DK, 2, 20);
  p(171, 34, WOOD, 7, 22); p(201, 34, WOOD, 7, 22); p(171, 34, WOOD_DK, 1, 22); p(207, 34, WOOD_DK, 1, 22);
  p(176, 56, WOOD, 26, 2);
  // straw along the foot of the wall, in tufts
  for (let x = 6; x < w - 6; x++) {
    const hgt = 2 + ((x * 7) % 5) + (((x * 13) % 11) === 0 ? 3 : 0);
    p(x, fy - hgt, x % 3 ? STRAW : STRAW_DK, 1, hgt);
    if (x % 4 === 0) p(x, fy - hgt, STRAW_LT, 1, 1);
  }
  shellFrame(p, { ...WOOD_SHELL, plank: '#9a6e46', plankLt: '#b88a5a', stone: '#7a6a50', stoneLt: '#8a7a5e', mortar: '#4a3e2e' });
  lantern(p, 70, 12);
  for (const x of [20, 66, 132, 190, 226]) p(x, S.hallroom.h - ROOM_FLOOR + 1, STRAW, 3, 1); // straw scattered on the boards
};

/** The Library: plaster over panelled wood, tall arched windows, a framed map,
 *  pale streamers drifting from the beam and wind chimes. Refined. */
const paintLibraryRoom: Decor = (p) => {
  const { w } = S.libraryroom, fy = S.libraryroom.h - ROOM_FLOOR;
  p(0, 0, '#e8dcc0', w, fy);
  for (let y = 16; y < fy; y += 18) p(0, y, '#ddd0b0', w, 1); // a faint plaster course
  // the panelling
  const wy = fy - 40;
  p(0, wy, OUT, w, 1); p(0, wy + 1, '#9a6a44', w, 2); p(0, wy + 3, '#5a3420', w, fy - wy - 3);
  for (let x = 2; x < w; x += 22) { p(x, wy + 7, '#7a4a2e', 18, fy - wy - 11); p(x, wy + 7, '#9a6a44', 18, 1); p(x, wy + 7, '#9a6a44', 1, fy - wy - 11); }
  // tall arched windows
  for (const x of [150, 196]) {
    p(x, 22, OUT, 22, 52); p(x + 1, 24, SKY, 20, 49);
    for (let i = 0; i < 4; i++) { p(x + 1, 23 + i, OUT, [6, 3, 2, 1][i], 1); p(x + 21 - [6, 3, 2, 1][i], 23 + i, OUT, [6, 3, 2, 1][i], 1); }
    p(x + 7, 22, OUT, 8, 1); p(x + 3, 26, SKY_LT, 16, 4); p(x + 10, 24, '#7a4a2e', 2, 49); p(x + 1, 46, '#7a4a2e', 20, 2);
    p(x - 2, 74, '#9a6a44', 26, 2);
  }
  // the map, in a gilt frame
  p(56, 22, GOLD_DK, 30, 22); p(57, 23, GOLD, 28, 20); p(58, 24, '#e8dcb0', 26, 18);
  p(62, 28, '#8a7a5a', 6, 1); p(61, 29, '#8a7a5a', 1, 5); p(62, 34, '#8a7a5a', 8, 1); p(70, 31, '#8a7a5a', 1, 4);
  p(74, 27, '#8a7a5a', 7, 1); p(80, 28, '#8a7a5a', 1, 8); p(76, 36, '#c84040', 2, 2); p(65, 31, '#4a7ae8', 3, 2);
  shellFrame(p, {
    beam: '#4a2e1c', beamLt: '#6a4428', post: '#4a2e1c', postLt: '#6a4428',
    plank: '#7a4a2e', plankLt: '#9a6a44', plankDk: '#4a2e1c', under: '#2e1c10',
    stone: '#8a8478', stoneLt: '#a8a294', mortar: '#5a544c', arch: GREY_STONE,
  });
  // streamers drifting from the beam, and wind chimes
  ([[118, '#a8e0d0', 30], [140, '#f0e8c0', 22], [184, '#c8d8f8', 26], [226, '#a8e0d0', 20]] as const).forEach(([x, col, len]) => {
    for (let y = 0; y < len; y++) p(x + Math.round(Math.sin(y / 4) * 2), 12 + y, col, 2, 1);
  });
  for (const x of [96, 170]) {
    p(x + 3, 8, SILVER_DK, 1, 5); p(x, 13, SILVER_DK, 8, 1);
    [6, 9, 7, 10].forEach((len, i) => p(x + i * 2, 14, SILVER, 1, len));
  }
};

/** The Storm Sanctum: dark ashlar under a band of glowing runes, a great
 *  round window on a storm with a bolt through it, crystal sconces. Grand. */
const paintSanctumRoom: Decor = (p) => {
  const { w } = S.sanctumroom, fy = S.sanctumroom.h - ROOM_FLOOR;
  p(0, 0, '#22242e', w, fy);
  for (let y = 0, row = 0; y < fy; y += 10, row++)
    for (let x = (row % 2) * 10 - 10; x < w; x += 20) { p(x + 1, y + 1, '#3a3e4e', 18, 9); p(x + 1, y + 1, '#4a4e60', 18, 1); }
  // the rune band
  p(0, 78, OUT, w, 8); p(0, 79, '#2a2c38', w, 6);
  for (let x = 8; x < w; x += 12) { p(x, 81, CRYSTAL, 3, 1); p(x + 1, 82, CRYSTAL_LT, 1, 1); p(x + (x % 24 ? 0 : 2), 83, CRYSTAL, 1, 1); }
  // the storm window: a gold rim round dark sky, clouds, and the bolt
  const cx = 144, cy = 42, r = 24;
  for (let dy = -r - 2; dy <= r + 2; dy++) for (let dx = -r - 2; dx <= r + 2; dx++) {
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > r + 2) continue;
    p(cx + dx, cy + dy, d > r + 1 ? OUT : d > r - 1 ? GOLD : dy < 2 - Math.abs(dx) / 3 && dy < -4 ? '#5a6078' : '#1e2a4a');
  }
  for (const [x, y, s] of [[-12, -10, 7], [2, -14, 8], [14, -9, 6]]) for (let i = 0; i < s; i++) p(cx + x - i, cy + y + Math.floor(i / 3), '#7a80a0', 2 * i - i + 2, 1);
  [[2, -6], [0, -2], [-2, 2], [3, 2], [1, 6], [-1, 10], [-3, 14]].forEach(([x, y], i) => { p(cx + x, cy + y, BOLT, 3, 4); if (i % 2) p(cx + x + 1, cy + y, '#ffffff', 1, 2); });
  // storm banners hung either side of it, a bolt on each
  for (const x of [104, 172]) {
    p(x, 8, GOLD_DK, 16, 2);
    p(x + 1, 10, OUT, 14, 52); p(x + 2, 10, '#24447a', 12, 50); p(x + 2, 10, GOLD, 1, 50); p(x + 13, 10, GOLD, 1, 50);
    for (let i = 0; i < 6; i++) { p(x + 2 + i, 60 + i, OUT, 1, 1); p(x + 13 - i, 60 + i, OUT, 1, 1); p(x + 3 + i, 60 + i, '#24447a', 10 - 2 * i, 1); }
    [[6, 22], [5, 26], [4, 30], [7, 30], [6, 34], [5, 38]].forEach(([dx, y]) => p(x + dx, y, BOLT, 3, 4));
  }
  // crystal sconces either side of it
  for (const x of [88, 196]) {
    p(x, 46, IRON, 8, 2); p(x + 3, 40, CRYSTAL_DK, 3, 6); p(x + 3, 41, CRYSTAL, 2, 4); p(x + 3, 41, CRYSTAL_LT, 1, 2);
  }
  shellFrame(p, {
    beam: '#2a2c38', beamLt: ASH_DK, post: ASH_DK, postLt: ASH_MD,
    plank: '#4e5262', plankLt: ASH_MD, plankDk: '#2a2c38', under: '#1a1c24',
    stone: '#2e303a', stoneLt: '#3a3e4e', mortar: '#16181e', arch: { face: ASH_MD, lit: ASH_LT, key: CRYSTAL },
  });
  for (let x = 4; x < w; x += 16) p(x, fy + 2, CRYSTAL, 6, 1); // the floor's inlay
};

/* ---- The shop's furniture ---- */

/** Tall shelves stocked with potions, then scrolls and jars, then boxes. */
const paintShelves: Decor = (p) => {
  const { w, h } = S.shelves;
  p(0, 0, OUT, w, h); p(1, 1, '#3e2818', w - 2, h - 2);
  p(1, 1, WOOD, 3, h - 2); p(w - 4, 1, WOOD, 3, h - 2); p(1, 1, WOOD_LT, 1, h - 2); // the sides
  p(0, 0, OUT, w, 4); p(1, 1, WOOD, w - 2, 2); p(1, 1, WOOD_LT, w - 2, 1); // the top board
  const shelf = (y: number): void => { p(1, y, WOOD_LT, w - 2, 1); p(1, y + 1, WOOD, w - 2, 1); p(4, y + 2, OUT, w - 8, 1); };
  // the potions, a row of each colour in turn
  for (let i = 0; i < 6; i++) bottle(p, 6 + i * 6, 12, POTION_COLS[i % 4]);
  shelf(17);
  // scrolls, rolled and tied, beside two big jars
  for (let i = 0; i < 3; i++) { p(6, 26 - i * 2, '#e8dcc0', 10, 2); p(6, 26 - i * 2, '#c8b48e', 1, 2); p(11, 26 - i * 2, '#c84040', 1, 2); }
  for (const [x, col] of [[22, '#58c058'], [31, '#4a7ae8']] as const) {
    p(x + 2, 21, WOOD_LT, 3, 1); p(x, 22, OUT, 7, 6); p(x + 1, 22, col, 5, 5); p(x + 1, 23, '#ffffff', 1, 2);
  }
  shelf(28);
  // boxes and a tied sack
  p(6, 34, OUT, 10, 8); p(7, 35, WOOD, 8, 6); p(7, 35, WOOD_LT, 8, 1); p(11, 35, WOOD_DK, 1, 6);
  p(18, 37, OUT, 8, 5); p(19, 38, WOOD, 6, 4); p(19, 38, WOOD_LT, 6, 1);
  p(29, 35, '#b8a684', 9, 7); p(30, 34, '#b8a684', 7, 1); p(32, 33, '#8a7a5a', 3, 1); p(29, 41, '#8a7a5a', 9, 1);
  shelf(42);
  for (let i = 0; i < 4; i++) bottle(p, 8 + i * 8, 50, POTION_COLS[(i + 2) % 4]);
  p(0, h - 4, OUT, w, 4); p(1, h - 3, WOOD, w - 2, 2); p(1, h - 3, WOOD_LT, w - 2, 1); // the plinth
};

/** The counter: a panelled front under a lit top, with scales, a stack of
 *  coins, a potion and the open ledger on it. */
const paintCounter: Decor = (p) => {
  const { w, h } = S.counter, top = 10;
  p(0, top, OUT, w, h - top); p(1, top + 1, WOOD_LT, w - 2, 1); p(1, top + 2, WOOD, w - 2, 2);
  p(2, top + 4, OUT, w - 4, 1);
  p(2, top + 5, WOOD, w - 4, h - top - 8);
  for (let x = 5; x < w - 6; x += 16) { p(x, top + 7, WOOD_DK, 13, 9); p(x + 1, top + 8, '#6e4a30', 11, 7); p(x + 1, top + 15, WOOD_LT, 12, 1); } // the panels
  p(1, h - 3, WOOD_DK, w - 2, 3);
  // the scales: a post, its beam and two pans
  p(9, 2, GOLD_DK, 1, 8); p(4, 2, GOLD, 11, 1); p(4, 3, GOLD_DK, 1, 3); p(14, 3, GOLD_DK, 1, 3);
  p(2, 6, GOLD, 5, 1); p(12, 6, GOLD, 5, 1); p(7, 9, GOLD_DK, 5, 1);
  // coins, stacked
  for (let i = 0; i < 3; i++) { p(21, 8 - i * 2, GOLD_DK, 6, 2); p(21, 8 - i * 2, GOLD, 6, 1); }
  p(28, 8, GOLD_DK, 6, 2); p(28, 8, GOLD, 6, 1);
  bottle(p, 37, 5, '#e04848');
  // the ledger, open
  p(42, 7, OUT, 12, 3); p(43, 7, '#f4ecd8', 4, 2); p(48, 7, '#f4ecd8', 4, 2); p(47, 7, '#c8b48e', 1, 2);
  p(44, 8, '#8a7a5a', 2, 1); p(49, 8, '#8a7a5a', 2, 1);
};

/** A weapon rack: a bow, a spear and a sword standing in a wooden frame. */
const paintWeaponRack: Decor = (p) => {
  const { w, h } = S.weaponrack;
  // the bow: a curved limb with its string straight behind it
  p(6, 3, '#e8e0c8', 1, h - 8);
  for (let y = 2; y < h - 4; y++) {
    const x = 6 + Math.round(3 * Math.sin(Math.PI * (y - 2) / (h - 7)));
    p(x, y, WOOD_LT, 2, 1); p(x + 1, y, WOOD_DK, 1, 1);
  }
  p(7 + 3, Math.round((h - 2) / 2) - 1, '#c84040', 2, 3); // the grip's wrap
  // the spear
  p(15, 5, WOOD, 1, h - 7); p(15, 0, STONE_DK, 1, 6); p(14, 2, STONE, 3, 3); p(15, 1, '#c8c4cc');
  // the sword, point up: blade, gold guard, leather grip, pommel
  p(21, 4, '#c8ccd8', 2, 20); p(21, 3, '#c8ccd8', 1, 1); p(22, 5, '#8a8e9c', 1, 19);
  p(18, 24, GOLD, 8, 2); p(18, 25, GOLD_DK, 8, 1); p(21, 26, '#5e3e24', 2, 5); p(20, 31, GOLD, 4, 2);
  // the frame: two uprights, two rails, and its feet
  for (const x of [1, w - 3]) { p(x, 6, OUT, 2, h - 6); p(x, 7, WOOD, 1, h - 9); }
  for (const y of [9, 27]) { p(1, y, OUT, w - 2, 3); p(2, y + 1, WOOD, w - 4, 1); }
  p(0, h - 2, OUT, w, 2); p(1, h - 2, WOOD_DK, w - 2, 1);
};

/** An armor stand: a helmet with a plume over a breastplate on a cross, on a post. */
const paintArmorStand: Decor = (p) => {
  const { w, h } = S.armorstand, cx = w / 2;
  p(cx - 7, h - 3, OUT, 14, 3); p(cx - 6, h - 3, WOOD, 12, 1); // the base
  p(cx - 1, 12, OUT, 2, h - 14); p(cx - 1, 12, WOOD, 1, h - 15); // the post
  p(cx - 9, 13, OUT, 18, 2); p(cx - 8, 13, WOOD_DK, 16, 1); // the cross arm
  // the breastplate, narrowing to the waist, a belt round it
  for (let y = 0; y < 13; y++) {
    const half = y < 8 ? 6 : 6 - (y - 7);
    p(cx - half - 1, 14 + y, OUT, half * 2 + 2, 1);
    p(cx - half, 14 + y, ASH_MD, half * 2, 1); p(cx - half, 14 + y, ASH_LT, 2, 1); p(cx + half - 1, 14 + y, ASH_DK, 1, 1);
  }
  p(cx - 4, 23, '#5e3e24', 8, 1); p(cx - 1, 23, GOLD, 2, 1);
  for (const x of [cx - 9, cx + 5]) { p(x, 12, OUT, 4, 4); p(x + 1, 13, ASH_LT, 2, 2); } // the pauldrons
  // the helmet: a dome with a visor slit, a red plume on top
  p(cx - 4, 3, OUT, 8, 9); p(cx - 3, 4, ASH_MD, 6, 7); p(cx - 3, 4, ASH_LT, 2, 4); p(cx - 3, 7, IRON, 6, 1);
  p(cx - 1, 0, '#c84040', 2, 3); p(cx, 0, '#e85a4a', 2, 1);
};


/* ---- The Training Hall's furniture ---- */

/** A straw practice dummy on a post: a sack head stitched with an X, a
 *  bundled body tied with rope, straw arms out. Not the town's hittable
 *  dummy: this one is decor. */
const paintStrawDummy: Decor = (p) => {
  const { w, h } = S.strawdummy, cx = w / 2;
  p(cx - 6, h - 2, OUT, 12, 2); p(cx - 5, h - 2, WOOD_DK, 10, 1); // the foot
  p(cx - 1, 10, OUT, 3, h - 12); p(cx, 10, WOOD, 1, h - 12); // the post
  p(cx - 6, 21, OUT, 13, 9); p(cx - 5, 22, STRAW, 11, 7); p(cx - 5, 22, STRAW_LT, 11, 1); // the body
  for (const x of [cx - 4, cx - 1, cx + 2]) p(x, 23, STRAW_DK, 1, 5);
  p(cx - 5, 25, '#8a6a40', 11, 1); // the rope
  p(1, 19, OUT, w - 2, 4); p(2, 20, STRAW, w - 4, 2); p(1, 21, STRAW_DK, 2, 3); p(w - 3, 21, STRAW_DK, 2, 3); // the arms
  p(cx - 4, 8, OUT, 9, 11); p(cx - 3, 9, '#c8b48e', 7, 9); p(cx - 3, 9, '#e0d0a8', 7, 1); // the head
  p(cx - 2, 12, '#5e3e24'); p(cx, 12, '#5e3e24'); p(cx - 1, 13, '#5e3e24'); p(cx - 2, 14, '#5e3e24'); p(cx, 14, '#5e3e24');
  p(cx - 3, 6, STRAW, 2, 3); p(cx + 1, 5, STRAW_LT, 1, 4); p(cx + 2, 7, STRAW, 2, 2); // tufts out of the top
};

const paintHayBale: Decor = (p) => {
  const { w, h } = S.haybale;
  p(0, 0, OUT, w, h); p(1, 1, STRAW, w - 2, h - 2); p(1, 1, STRAW_LT, w - 2, 1); p(1, h - 2, STRAW_DK, w - 2, 1);
  for (let x = 2; x < w - 2; x += 3) p(x, 3 + (x % 2), STRAW_DK, 1, 4);
  for (const x of [6, 17]) p(x, 1, '#8a6a40', 1, h - 2); // the twine
};

/** A round target on an easel, two arrows in it. */
const paintTargetBoard: Decor = (p) => {
  const { w, h } = S.targetboard, cx = w / 2, cy = 14;
  p(4, 20, WOOD_DK, 2, h - 20); p(w - 6, 20, WOOD_DK, 2, h - 20); p(cx - 1, 24, WOOD_DK, 2, h - 24); // the legs
  ring(p, cx, cy, 11, ['#f4ecd8', '#c84040', '#c84040', '#f4ecd8', '#f4ecd8', '#c84040', '#c84040', '#f4ecd8', '#f4ecd8', '#f0c040', '#f0c040', '#f0c040']);
  for (const [x, y] of [[cx + 2, cy - 1], [cx - 5, cy + 4]]) { p(x, y, WOOD_LT, 6, 1); p(x + 6, y - 1, '#e8e0c8', 1, 3); }
};

/** A rack of three plain bows on pegs. */
const paintBowRack: Decor = (p) => {
  const { w, h } = S.bowrack;
  p(0, 4, OUT, w, 3); p(1, 5, WOOD, w - 2, 1); // the peg board
  p(1, h - 2, OUT, w - 2, 2);
  for (const x of [2, w - 4]) { p(x, 4, OUT, 2, h - 4); p(x, 5, WOOD_DK, 1, h - 7); }
  for (let i = 0; i < 3; i++) {
    const x0 = 6 + i * 6;
    p(x0, 8, '#e8e0c8', 1, h - 14);
    for (let y = 7; y < h - 5; y++) p(x0 + Math.round(3 * Math.sin(Math.PI * (y - 7) / (h - 12))), y, i === 1 ? WOOD : WOOD_LT, 1, 1);
    p(x0 + 2, 6, IRON, 2, 2); // its peg
  }
};

/* ---- The Library's furniture ---- */

/** A tall bookcase: rows of tomes in their bindings, a row of scroll cubbies. */
const paintBookcase: Decor = (p) => {
  const { w, h } = S.bookcase;
  p(0, 0, OUT, w, h); p(1, 1, '#2e1c10', w - 2, h - 2);
  p(1, 1, '#7a4a2e', 3, h - 2); p(w - 4, 1, '#7a4a2e', 3, h - 2); p(1, 1, '#9a6a44', 1, h - 2);
  p(1, 1, '#7a4a2e', w - 2, 3); p(1, 1, '#9a6a44', w - 2, 1);
  const spines = ['#8a3424', '#2e5e24', '#24447a', '#7e5a18', '#5a2e66', '#8a3424', '#1a5a5a'];
  const shelf = (y: number): void => { p(4, y, '#9a6a44', w - 8, 1); p(4, y + 1, '#7a4a2e', w - 8, 1); };
  for (const [top, n] of [[6, 0], [20, 3], [48, 5]] as const) {
    let x = 4;
    for (let i = 0; x < w - 5; i++) {
      const bw = 2 + ((i + n) % 3 === 0 ? 1 : 0), bh = 10 - ((i * 3 + n) % 4);
      p(x, top + 12 - bh, spines[(i + n) % spines.length], bw, bh); p(x, top + 12 - bh + 2, GOLD, bw, 1);
      x += bw + ((i + n) % 5 === 4 ? 2 : 0);
    }
    shelf(top + 12);
  }
  // the scroll cubbies
  for (let x = 4; x < w - 5; x += 8) {
    p(x, 35, '#4a2e1c', 1, 12);
    for (const y of [37, 41]) { p(x + 2, y, '#e8dcc0', 5, 3); p(x + 2, y, '#c8b48e', 1, 3); }
  }
  shelf(46);
  p(0, h - 4, OUT, w, 4); p(1, h - 3, '#7a4a2e', w - 2, 2); p(1, h - 3, '#9a6a44', w - 2, 1);
};

/** A reading desk: a slanted top with a map spread on it, a candle and an ink
 *  pot with its quill. */
const paintReadingDesk: Decor = (p) => {
  const { w, h } = S.readingdesk, top = 12;
  for (const x of [4, w - 7]) { p(x, top + 3, OUT, 3, h - top - 3); p(x + 1, top + 3, '#7a4a2e', 1, h - top - 4); } // the legs
  p(4, h - 8, '#4a2e1c', w - 8, 2); // the stretcher
  p(1, top, OUT, w - 2, 4); p(2, top + 1, '#9a6a44', w - 4, 1); p(2, top + 2, '#7a4a2e', w - 4, 1); // the top
  // the map, its corners curling
  p(8, top - 2, '#e8dcb0', 22, 2); p(7, top - 3, '#d8c898', 2, 1); p(29, top - 3, '#d8c898', 2, 1);
  p(11, top - 2, '#8a7a5a', 6, 1); p(20, top - 2, '#4a7ae8', 3, 1); p(25, top - 2, '#c84040', 1, 1);
  // the candle and its flame
  p(34, top - 6, '#f4ecd8', 3, 6); p(34, top - 1, GOLD_DK, 5, 1); p(35, top - 9, GLASS, 1, 3); p(35, top - 8, GLOW, 1, 1);
  // the ink pot and its quill
  p(39, top - 3, OUT, 3, 3); p(40, top - 7, '#f4ecd8', 1, 4); p(41, top - 9, '#f4ecd8', 1, 3);
};

/** A glass case on a cabinet: a fine silver bow and a green wind cloak. */
const paintBowCase: Decor = (p) => {
  const { w, h } = S.bowcase, cab = 14;
  p(0, h - cab, OUT, w, cab); p(1, h - cab + 1, '#7a4a2e', w - 2, cab - 2); p(1, h - cab + 1, '#9a6a44', w - 2, 1);
  p(4, h - cab + 4, '#5a3420', w - 8, cab - 8); p(w / 2 - 1, h - cab + 6, GOLD, 2, 1);
  const top = 2;
  p(0, top, OUT, w, h - cab - top); p(1, top + 1, '#cfe6ee', w - 2, h - cab - top - 2); p(1, top + 1, '#ffffff', 1, h - cab - top - 2);
  p(0, top, '#9a6a44', w, 2);
  // the bow: silver limbs, a gold grip
  for (let y = top + 4; y < h - cab - 3; y++) p(7 + Math.round(3 * Math.sin(Math.PI * (y - top - 4) / (h - cab - top - 7))), y, SILVER, 1, 1);
  p(7, top + 5, '#ffffff', 1, h - cab - top - 9); p(9, Math.round((top + h - cab) / 2) - 1, GOLD, 2, 3);
  // the cloak, hung from a rail, its hem flaring as if in a breeze
  p(14, top + 4, GOLD_DK, 11, 1);
  for (let y = 0; y < 20; y++) p(16 - Math.floor(y / 6), top + 5 + y, y % 5 === 4 ? '#2e5e24' : '#4a8a3a', 7 + Math.floor(y / 3), 1);
  p(17, top + 5, '#6aaa5a', 2, 12);
};

/* ---- The Storm Sanctum's furniture ---- */

/** A lightning conduit: a crystal column on an iron base under a rod, an arc
 *  of lightning leaping from its tip, a new shape each frame. */
const paintConduit: Decor = (p, _c, f) => {
  const { w, h } = S.conduit, cx = w / 2;
  p(cx - 6, h - 6, OUT, 12, 6); p(cx - 5, h - 5, IRON, 10, 4); p(cx - 5, h - 5, '#6a6e78', 10, 1); // the base
  for (const x of [cx - 4, cx + 3]) p(x, h - 12, IRON, 1, 6); // its claws
  // the column
  p(cx - 3, 14, OUT, 7, h - 18); p(cx - 2, 15, CRYSTAL_DK, 5, h - 20); p(cx - 1, 15, CRYSTAL, 3, h - 20); p(cx - 1, 16, CRYSTAL_LT, 1, h - 24);
  for (let i = 0; i < 3; i++) p(cx - 2, 15 - i, CRYSTAL_DK, 5 - 2 * Math.min(i, 2), 1); // the point
  p(cx - 1, 13, CRYSTAL_LT, 3, 1);
  // the rod over it
  p(cx, 0, IRON, 1, 6); p(cx - 1, 0, '#6a6e78', 3, 1);
  // the arc, tip to rod, a different zigzag each frame
  const path = [[0, 12], [[-2, 1, -1, 2][f], 10], [[1, -2, 2, -1][f], 8], [[-1, 1, -2, 0][f], 7]];
  path.forEach(([x, y]) => p(cx + x, y, BOLT, 1, 2));
  if (f % 2) p(cx + [3, -4][f >> 1], 18 + f * 4, CRYSTAL_LT, 1, 1); // a spark off its side
};

/** An armillary sphere: gold rings round a small blue globe on a stand. */
const paintArmillary: Decor = (p) => {
  const { w, h } = S.armillary, cx = w / 2, cy = 14, r = 11;
  p(cx - 6, h - 3, OUT, 12, 3); p(cx - 5, h - 3, GOLD_DK, 10, 1); p(cx - 1, cy + r, GOLD_DK, 2, h - cy - r - 3); // the stand
  for (let a = 0; a < 64; a++) {
    const t = (a / 64) * Math.PI * 2;
    p(cx + Math.round(Math.cos(t) * r), cy + Math.round(Math.sin(t) * r), GOLD); // the meridian
    p(cx + Math.round(Math.cos(t) * r), cy + Math.round(Math.sin(t) * 3), GOLD_DK); // the equator
    p(cx + Math.round(Math.cos(t) * 4), cy + Math.round(Math.sin(t) * r), GOLD_DK); // the colure
  }
  p(cx - 2, cy - 2, CRYSTAL_DK, 5, 5); p(cx - 1, cy - 2, CRYSTAL, 3, 4); p(cx - 1, cy - 1, CRYSTAL_LT, 1, 1); // the globe
  p(cx, cy - r - 2, GOLD, 1, 2); // the axis' tip
};

/** The legendary bow on a stone plinth under glass, gold and storm-blue,
 *  sparks crackling round it. */
const paintLegendCase: Decor = (p) => {
  const { w, h } = S.legendcase, plinth = 14;
  p(2, h - plinth, OUT, w - 4, plinth); p(3, h - plinth + 1, ASH_MD, w - 6, plinth - 2); p(3, h - plinth + 1, ASH_LT, w - 6, 1);
  p(6, h - plinth + 4, ASH_DK, w - 12, plinth - 7);
  for (let x = 8; x < w - 8; x += 5) p(x, h - plinth + 6, CRYSTAL, 2, 1); // runes on its face
  const top = 2, bot = h - plinth;
  p(3, top, OUT, w - 6, bot - top); p(4, top + 1, '#1e2a4a', w - 8, bot - top - 1);
  p(3, top, GOLD, w - 6, 2); p(4, top + 2, '#2e3e66', 1, bot - top - 2);
  // the bow: gold limbs, a crystal set in its grip, a string of light
  const cx = w / 2 - 2;
  p(cx - 2, top + 5, CRYSTAL_LT, 1, bot - top - 9);
  for (let y = top + 4; y < bot - 3; y++) {
    const x = cx - 2 + Math.round(5 * Math.sin(Math.PI * (y - top - 4) / (bot - top - 7)));
    p(x, y, GOLD, 2, 1); p(x + 1, y, GOLD_DK, 1, 1);
  }
  const gy = Math.round((top + bot) / 2) - 2;
  p(cx + 2, gy, CRYSTAL_DK, 3, 4); p(cx + 3, gy, CRYSTAL, 1, 3);
  // sparks round it
  for (const [x, y] of [[8, 10], [w - 10, 16], [9, 30], [w - 9, 34], [w - 12, 8]]) { p(x, y, BOLT); p(x + 1, y + 1, CRYSTAL_LT); }
};

/** A room piece's art: its paint routine, its frames (1: still), and whether
 *  it stands behind the town's levels (a facade, a room's shell). */
export interface RoomArt { paint: Decor; frames?: number; back?: boolean }

export const ROOM_ART: Record<RoomDecorKind, RoomArt> = {
  shop: { paint: paintShop, back: true }, hall: { paint: paintHallFacade, back: true },
  library: { paint: paintLibraryFacade, back: true }, sanctum: { paint: paintSanctumFacade, back: true },
  shoproom: { paint: paintShopRoom, back: true }, hallroom: { paint: paintHallRoom, back: true },
  libraryroom: { paint: paintLibraryRoom, back: true }, sanctumroom: { paint: paintSanctumRoom, back: true },
  shelves: { paint: paintShelves }, counter: { paint: paintCounter }, weaponrack: { paint: paintWeaponRack }, armorstand: { paint: paintArmorStand },
  strawdummy: { paint: paintStrawDummy }, haybale: { paint: paintHayBale }, targetboard: { paint: paintTargetBoard }, bowrack: { paint: paintBowRack },
  bookcase: { paint: paintBookcase }, readingdesk: { paint: paintReadingDesk }, bowcase: { paint: paintBowCase },
  conduit: { paint: paintConduit, frames: 4 }, armillary: { paint: paintArmillary }, legendcase: { paint: paintLegendCase },
};

/** Each room piece's canvas size. */
export const ROOM_DECOR_SIZE: Record<RoomDecorKind, { w: number; h: number }> = S;
