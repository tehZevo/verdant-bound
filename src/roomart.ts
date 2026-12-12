import { ASH_DK, ASH_LT, ASH_MD, GLASS, GLOW, GOLD, GOLD_DK, IRON, IRON_LT, OUT, roof, STONE, STONE_DK, WOOD, WOOD_DK, type Decor, type DecorPaint } from './decorkit';
import { mix } from './grid';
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
   Archive, a grand Storm Sanctum. The stylist keeps a pink salon (#1713).
   ============================================================ */

/** Each piece's canvas: its bottom edge is the ground, centred on x. */
const S = {
  shop: { w: 64, h: 56 }, hall: { w: 64, h: 56 }, library: { w: 64, h: 56 }, sanctum: { w: 64, h: 64 },
  shoproom: { w: 240, h: 192 }, hallroom: { w: 240, h: 192 }, libraryroom: { w: 240, h: 192 }, sanctumroom: { w: 240, h: 192 },
  shelves: { w: 44, h: 58 }, counter: { w: 56, h: 30 }, cratestack: { w: 20, h: 38 }, weaponrack: { w: 30, h: 38 }, armorstand: { w: 22, h: 38 },
  strawdummy: { w: 20, h: 40 }, haybale: { w: 24, h: 14 }, targetboard: { w: 28, h: 36 }, bowrack: { w: 26, h: 36 },
  bookcase: { w: 40, h: 66 }, readingdesk: { w: 44, h: 30 }, bowcase: { w: 28, h: 44 },
  conduit: { w: 18, h: 56 }, armillary: { w: 28, h: 38 }, legendcase: { w: 32, h: 48 },
  salon: { w: 64, h: 56 }, salonroom: { w: 240, h: 192 },
  vanity: { w: 40, h: 58 }, salonchair: { w: 24, h: 34 }, dyecart: { w: 24, h: 30 }, wigshelf: { w: 30, h: 50 },
} satisfies Record<RoomDecorKind, { w: number; h: number }>;

const WOOD_LT = '#a87a4e', DOORWAY = '#241a2a';
const POTION_COLS = ['#e04848', '#4a7ae8', '#58c058', '#f0c040'];
const STRAW = '#d8b860', STRAW_DK = '#b89440', STRAW_LT = '#f0d890';
const SKY = '#9fd4f4', SKY_LT = '#d4f0ff';
const BOLT = '#fff080', CRYSTAL = '#6fd3ff', CRYSTAL_LT = '#bfefff', CRYSTAL_DK = '#2a6ab0';
const SILVER = '#c8ccd8', SILVER_DK = '#8a8e9c';
/** The salon's colours: the stylist's own pinks and violets, cream and gilt. */
const PINK = '#f08ab0', PINK_LT = '#ffc4d8', PINK_DK = '#b8507a', CREAM = '#f4ecd8', VIOLET = '#8a5ab8', VIOLET_DK = '#5a3480';
/** The hair on the salon's wig heads and portraits: pink, gold, teal, chestnut. */
const HAIRS = ['#f06aa0', '#f0c040', '#3ab8a8', '#8a4a24'];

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

/** The Archive: pale stone with tall arched windows either side of its
 *  doorway, an open book hung over it and wind chimes under the eaves. */
const paintArchiveFacade: Decor = (p, c) => {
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

/** The stylist's salon: pastel plaster under a scalloped awning in the
 *  stylist's pink, a hanging sign of scissors over a comb, and a round
 *  display window with a wig head in it, a box of flowers under it. */
const paintSalonFacade: Decor = (p, c) => {
  const { w, h } = S.salon, wy = 16;
  facadeWall(p, wy, h, c.wall, c.wallDk, WOOD_DK);
  roof(p, 0, 0, w, wy, c);
  facadeDoor(p, h);
  // the awning over the door, pink and cream stripes, its edge scalloped
  for (let x = 16; x < 48; x++) {
    const col = Math.floor((x - 16) / 4) % 2 ? CREAM : PINK;
    p(x, 18, col, 1, 4);
    if ((x - 16) % 4 < 3) p(x, 22, col, 1, (x - 16) % 4 === 1 ? 2 : 1);
  }
  p(15, 17, OUT, 34, 1); p(15, 17, OUT, 1, 5); p(48, 17, OUT, 1, 5);
  // the hanging sign on its bracket: open scissors over a comb
  p(6, 24, IRON, 10, 1); p(8, 25, IRON, 1, 2); p(13, 25, IRON, 1, 2);
  p(6, 27, OUT, 10, 12); p(7, 28, CREAM, 8, 10); p(7, 28, '#ffffff', 8, 1); p(7, 37, mix(CREAM, '#000000', 0.2), 8, 1);
  for (let i = 0; i < 5; i++) { p(8 + i, 29 + i, SILVER_DK); p(13 - i, 29 + i, SILVER); } // the blades
  p(8, 34, PINK_DK, 2, 2); p(12, 34, PINK_DK, 2, 2); // the finger loops
  p(8, 36, GOLD_DK, 6, 1); for (let x = 8; x < 14; x += 2) p(x, 37, GOLD_DK); // the comb
  // the round display window: a wig head on a stand behind the glass
  const cx = 51, cy = 34, r = 6;
  for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
    const d = Math.hypot(dx, dy);
    if (d <= r + 1) p(cx + dx, cy + dy, d > r ? OUT : d > r - 1 ? WOOD_DK : SKY);
  }
  p(cx - 4, cy - 4, SKY_LT, 3, 1);
  p(cx - 2, cy - 2, HAIRS[0], 5, 3); p(cx - 3, cy - 1, HAIRS[0], 1, 3); p(cx + 3, cy - 1, HAIRS[0], 1, 3); // the wig
  p(cx - 2, cy + 1, '#f2d0a9', 5, 2); p(cx, cy + 3, WOOD_DK, 1, 3); // the head and its stand
  // a box of flowers under it
  p(43, 42, OUT, 16, 4); p(44, 43, WOOD, 14, 2);
  for (const [fx, col] of [[45, PINK], [48, '#ffd166'], [51, PINK_LT], [54, VIOLET], [56, PINK]] as const) { p(fx, 40, '#4a8a3a', 1, 2); p(fx, 39, col, 2, 1); }
};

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

/** A room's lights: its lanterns (the x, y of each flame) and its window
 *  (its frame's top-left and size), whose daylight falls down and to the
 *  left across the wall in a shaft. */
interface RoomLights { lanterns: readonly (readonly [number, number])[]; window: { x: number; y: number; w: number; h: number } }

/** How lit a room's wall is at (x, y): 0 (the room's shade), 1 (in a
 *  lantern's glow or the shaft's edge) or 2 (close to a flame, or in the
 *  shaft), dithered a pixel at each step so the light falls off softly. */
function lightAt(l: RoomLights, x: number, y: number): number {
  const dither = (x + y) % 2 ? 0.5 : 0;
  let glow = 0;
  for (const [lx, ly] of l.lanterns) glow = Math.max(glow, 2.6 - Math.hypot(x - lx, (y - ly) * 1.2) / 11);
  const { x: wx, y: wy, w, h } = l.window, drop = y - (wy + h);
  const inShaft = drop > 0 && x > wx - drop * 0.6 + 2 && x < wx + w - drop * 0.6 - 2;
  const shaft = inShaft ? 2 - drop / 50 : 0;
  return Math.max(0, Math.min(2, Math.floor(Math.max(glow, shaft) + dither)));
}

/** Paint a room's back wall, `w` by `h`, a pixel at a time from `wallAt`,
 *  warmed where its lights fall. */
function litWall(p: DecorPaint, w: number, h: number, l: RoomLights, wallAt: (x: number, y: number) => string): void {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const col = wallAt(x, y), k = lightAt(l, x, y);
    p(x, y, k ? mix(col, '#f0c078', k * 0.11) : col);
  }
}

/** The lanterns hung from the beam, each `drop` px below it. */
function lanterns(p: DecorPaint, l: RoomLights, drop: number): void {
  for (const [lx] of l.lanterns) lantern(p, lx - 3, drop);
}

const SHOP_LIGHTS: RoomLights = { lanterns: [[54, 26], [210, 26]], window: { x: 150, y: 30, w: 28, h: 32 } };

/** The shop: walls of uneven planks, nailed top and bottom, over a stone
 *  wainscot with a rail; the lanterns' warm glow and the window's shaft of
 *  daylight across them; the window hung with curtains, a pot of flowers on
 *  its sill; bundles of herbs drying from the beam; a round shield and two
 *  crossed arrows on the wall, and a chalk price board. */
const paintShopRoom: Decor = (p) => {
  const { w } = S.shoproom, fy = S.shoproom.h - ROOM_FLOOR, wy = fy - 34;
  const BOARDS = ['#6e4a30', '#74503a', '#684429'], STONES = ['#8a8478', '#847e72', '#928c80'];
  litWall(p, w, fy, SHOP_LIGHTS, (x, y) => {
    if (y < wy) {
      // the planks: a seam and its lit edge, then each board's own tone with a streak of grain
      const board = Math.floor(x / 12), bx = x % 12;
      if ((bx === 3 || bx === 9) && (y === 12 || y === wy - 4)) return '#2e2016'; // the nails
      const col = bx === 0 ? '#4e3220' : bx === 1 ? '#7e5838' : BOARDS[board % 3];
      return bx === 4 + (board * 5) % 6 && (y + board * 13) % 37 < 22 ? mix(col, '#4e3220', 0.45) : col;
    }
    if (y < wy + 3) return [OUT, WOOD_LT, WOOD][y - wy]; // the rail
    // the wainscot: courses of stone, offset each course, each stone its own tone
    const yy = y - wy - 3, row = Math.floor(yy / 8), sx = x + 10 - (row % 2) * 10, stone = Math.floor(sx / 20);
    if (yy % 8 === 0 || sx % 20 === 0 || sx % 20 === 19) return '#5a544c';
    return yy % 8 === 1 ? '#a8a294' : STONES[(stone + row * 2) % 3];
  });
  // knots in the planks
  for (const [x, y] of [[29, 40], [87, 22], [136, 70], [194, 48], [222, 80], [64, 84]]) { p(x, y, '#4e3220', 2, 2); p(x, y, '#5e3e24'); }
  // the window: frame, sky and its glint, the cross bars, curtains tied back, the sill and a pot of flowers
  const { x: wx, y: wy0, w: ww, h: wh } = SHOP_LIGHTS.window;
  p(wx, wy0, OUT, ww, wh); p(wx + 1, wy0 + 1, WOOD_DK, ww - 2, wh - 2); p(wx + 3, wy0 + 3, SKY, ww - 6, wh - 6);
  p(wx + 3, wy0 + 3, SKY_LT, ww - 6, 3); p(wx + 5, wy0 + 7, '#ffffff', 3, 1); p(wx + 4, wy0 + 8, '#ffffff');
  p(wx + 19, wy0 + 18, '#ffffff', 2, 1); // a cloud's glint
  p(wx + 13, wy0 + 1, WOOD_DK, 2, wh - 2); p(wx + 1, wy0 + 15, WOOD_DK, ww - 2, 2);
  for (const [cx, dir] of [[wx - 4, 1], [wx + ww - 2, -1]] as const) {
    p(cx, wy0 - 3, OUT, 6, wh + 2); p(cx + 1, wy0 - 2, '#b8443a', 4, wh);
    p(cx + (dir > 0 ? 1 : 4), wy0 - 2, '#d86a5a', 1, wh); p(cx + (dir > 0 ? 3 : 2), wy0 - 2, '#8a2a24', 1, wh); // folds
    p(cx, wy0 + 17, GOLD_DK, 6, 2); p(cx + 1, wy0 + 17, GOLD, 4, 1); // the tie
  }
  p(wx - 6, wy0 - 4, OUT, ww + 12, 2); p(wx - 5, wy0 - 4, IRON, ww + 10, 1); // the rod
  p(wx - 2, wy0 + wh, OUT, ww + 4, 3); p(wx - 1, wy0 + wh, WOOD_LT, ww + 2, 1); p(wx - 1, wy0 + wh + 1, WOOD, ww + 2, 1);
  p(wx + 9, wy0 + wh - 5, OUT, 10, 5); p(wx + 10, wy0 + wh - 4, '#c8703a', 8, 4); p(wx + 10, wy0 + wh - 4, '#e0905a', 8, 1); // the pot
  for (const [fx, fy0, col] of [[wx + 10, wy0 + wh - 9, '#f06a8a'], [wx + 14, wy0 + wh - 11, '#ffd166'], [wx + 17, wy0 + wh - 8, '#f06a8a']] as const) {
    p(fx + 1, fy0 + 2, '#3f8a34', 1, wy0 + wh - 5 - fy0 - 2); p(fx, fy0, col, 3, 2); p(fx + 1, fy0, '#fff4c0');
  }
  p(wx + 11, wy0 + wh - 7, '#5aa84a', 2, 1); p(wx + 15, wy0 + wh - 7, '#5aa84a', 2, 1);
  // herbs drying from the beam, hung head down on strings
  for (const [hx, len, leaf, flower] of [[92, 10, '#5a8a3a', '#b89ae0'], [100, 14, '#6a9a44', '#f0d070'], [108, 8, '#4e7a34', '#e07a6a']] as const) {
    p(hx + 2, 8, '#c8b48e', 1, len);
    p(hx + 1, 8 + len, '#8a5a34', 3, 2); // the tie
    p(hx, 10 + len, leaf, 5, 6); p(hx + 1, 16 + len, leaf, 3, 2); p(hx + 2, 18 + len, flower, 1, 2);
    p(hx, 10 + len, mix(leaf, '#ffffff', 0.25), 1, 5); p(hx + 4, 11 + len, mix(leaf, '#000000', 0.3), 1, 5);
    p(hx + 1, 17 + len, flower); p(hx + 3, 16 + len, flower);
  }
  // a round shield on the wall, two arrows crossed behind it
  const [sx, sy] = [122, 52];
  for (const dir of [1, -1]) {
    for (let i = -12; i <= 12; i++) { p(sx + i, sy + dir * i, '#3a2414'); p(sx + i, sy + dir * i - 1, WOOD_LT); } // the shaft
    const hx = sx + 12, hy = sy + dir * 12; // the head at the bottom right / top right, fletching opposite
    p(hx - 1, hy - 2, '#c8ccd8', 3, 3); p(hx + 1, hy - 1 + dir, '#8a8e9c');
    const fx = sx - 12, fy0 = sy - dir * 12;
    p(fx - 2, fy0 - 2, '#e8e0c8', 2, 2); p(fx - 1, fy0 - 1 + dir, '#c84040', 2, 2);
  }
  const disc = (r: number, col: string): void => {
    for (let y = -r; y <= r; y++) { const half = Math.round(Math.sqrt(r * r - y * y)); p(sx - half, sy + y, col, half * 2 + 1, 1); }
  };
  disc(9, OUT); disc(8, '#8a8e9c'); disc(6, '#3a6aa8');
  for (let y = -6; y < 0; y++) { const half = Math.round(Math.sqrt(36 - y * y)); p(sx - half, sy + y, '#4a7ac0', half, 1); } // the lit quarter
  p(sx - 1, sy - 6, '#2a4a80', 3, 13); p(sx - 6, sy - 1, '#2a4a80', 13, 3); // the cross
  p(sx - 2, sy - 2, OUT, 5, 5); p(sx - 1, sy - 1, GOLD, 3, 3); p(sx - 1, sy - 1, '#fff4c0'); // the boss
  p(sx - 5, sy - 7, '#c8ccd8', 4, 1); p(sx - 7, sy - 5, '#c8ccd8', 1, 4); // the rim's glint
  // the price board: chalk on slate in a wooden frame, hung on a nail
  const [bx, by] = [184, 42];
  p(bx + 10, by - 5, IRON, 1, 2); p(bx + 6, by - 4, '#c8b48e', 1, 1); p(bx + 14, by - 4, '#c8b48e', 1, 1);
  for (let i = 0; i < 4; i++) { p(bx + 9 - i, by - 3 + i, '#c8b48e'); p(bx + 11 + i, by - 3 + i, '#c8b48e'); }
  p(bx, by, OUT, 22, 18); p(bx + 1, by + 1, WOOD, 20, 16); p(bx + 1, by + 1, WOOD_LT, 20, 1); p(bx + 3, by + 3, '#2e3a36', 16, 12);
  for (const [lx, ly, lw, col] of [[5, 5, 5, '#e04848'], [12, 5, 4, '#e8e4d8'], [5, 8, 5, '#4a7ae8'], [12, 8, 4, '#e8e4d8'], [5, 11, 4, '#58c058'], [12, 11, 5, '#e8e4d8']] as const) {
    p(bx + lx, by + ly, col, lw, 1);
  }
  shellFrame(p, WOOD_SHELL);
  lanterns(p, SHOP_LIGHTS, 14);
};

const HALL_LIGHTS: RoomLights = { lanterns: [[73, 24], [222, 24]], window: { x: 178, y: 34, w: 22, h: 22 } };

/** The Training Hall's boards: long planks laid across, staggered at their
 *  joints, each its own tone with a line of grain, nailed at both ends. */
function hallBoardAt(x: number, y: number): string {
  const TONES = ['#8a6440', '#84603c', '#906a46'];
  const row = Math.floor((y - 4) / 10), ry = (((y - 4) % 10) + 10) % 10;
  const sx = x + 40 - (((row % 2) + 2) % 2) * 20, seg = Math.floor(sx / 40), jx = sx % 40;
  if (ry === 0 || jx === 0) return '#5e4228';
  if (ry === 1 || jx === 1) return '#9e7650';
  if ((jx === 3 || jx === 37) && ry === 5) return '#3e2818'; // the nails
  const col = TONES[(seg * 7 + row * 3 + 30) % 3];
  return ry === 3 + ((seg + row + 10) % 5) && (x + seg * 9) % 23 < 14 ? mix(col, '#5e4228', 0.4) : col;
}

/** The Training Hall: rough boards in the lanterns' glow and the window's
 *  light, straw heaped along the foot of the wall with a pitchfork in it, a
 *  green pennant with an arrow on it, a shuttered window, a coil of rope on
 *  a peg and a chalk tally of scores. Humble. */
const paintHallRoom: Decor = (p) => {
  const { w } = S.hallroom, fy = S.hallroom.h - ROOM_FLOOR;
  litWall(p, w, fy, HALL_LIGHTS, hallBoardAt);
  for (const [x, y] of [[30, 26], [88, 52], [170, 18], [214, 74], [120, 86]]) { p(x, y, '#5e4228', 2, 2); p(x, y, '#6e4e30'); } // knots
  // the pennant on its rod: gold-edged, an arrow on it, tasselled points
  p(127, 10, OUT, 26, 3); p(128, 11, IRON, 24, 1); p(127, 10, GOLD, 1, 1); p(152, 10, GOLD, 1, 1);
  p(130, 13, OUT, 20, 29); p(131, 13, '#4a8a3a', 18, 27); p(131, 13, '#6aaa5a', 18, 1); p(131, 14, '#6aaa5a', 1, 26); p(148, 14, '#2e6a28', 1, 26);
  p(132, 15, GOLD_DK, 16, 1); p(132, 37, GOLD_DK, 16, 1);
  for (let i = 0; i < 4; i++) { p(131 + i, 40 + i, OUT, 1, 1); p(148 - i, 40 + i, OUT, 1, 1); p(135 + i, 40 + i, '#4a8a3a', 10 - 2 * i, 1); }
  for (const x of [131, 148]) { p(x, 41, GOLD, 1, 3); p(x, 44, GOLD_DK, 1, 1); } // the tassels
  p(139, 19, '#f4ecd8', 2, 15); p(137, 21, '#f4ecd8', 6, 1); p(138, 20, '#f4ecd8', 4, 1); p(139, 18, '#f4ecd8', 2, 1); // the arrow, point up
  p(137, 32, '#f4ecd8', 1, 3); p(142, 32, '#f4ecd8', 1, 3); p(138, 33, '#c8dcc0', 1, 2); p(141, 33, '#c8dcc0', 1, 2);
  // the window, its shutters open on iron hinges, and its sill
  const { x: wx, y: wy, w: ww, h: wh } = HALL_LIGHTS.window;
  p(wx, wy, OUT, ww, wh); p(wx + 1, wy + 1, SKY, ww - 2, wh - 2); p(wx + 1, wy + 1, SKY_LT, ww - 2, 4);
  p(wx + 4, wy + 7, '#ffffff', 4, 1); p(wx + 13, wy + 12, '#ffffff', 3, 1); // clouds' glints
  p(wx + 10, wy + 1, WOOD_DK, 2, wh - 2); p(wx + 1, wy + 10, WOOD_DK, ww - 2, 1);
  for (const sx of [wx - 8, wx + ww + 1]) {
    p(sx, wy, OUT, 7, wh); p(sx + 1, wy + 1, WOOD, 5, wh - 2);
    for (let y = wy + 4; y < wy + wh - 1; y += 4) p(sx + 1, y, WOOD_DK, 5, 1); // the slats
    p(sx + 1, wy + 1, WOOD_LT, 1, wh - 2);
    for (const hy of [wy + 3, wy + wh - 5]) p(sx === wx - 8 ? sx + 5 : sx, hy, IRON, 2, 2); // hinges
  }
  p(wx - 2, wy + wh, OUT, ww + 4, 3); p(wx - 1, wy + wh, WOOD_LT, ww + 2, 1); p(wx - 1, wy + wh + 1, WOOD, ww + 2, 1);
  // a coil of rope on a peg
  p(29, 44, IRON, 2, 2);
  for (const [r, col] of [[7, '#8a6a40'], [6, '#b89a6a'], [4, '#8a6a40'], [3, '#b89a6a']] as const)
    for (let a = 0; a < 40; a++) p(30 + Math.round(Math.cos(a * Math.PI / 20) * r * 0.8), 54 + Math.round(Math.sin(a * Math.PI / 20) * r), col);
  p(28, 46, '#b89a6a', 1, 3); p(31, 46, '#8a6a40', 1, 3);
  p(34, 60, '#b89a6a', 1, 5); p(35, 64, '#8a6a40', 1, 2); // its loose end
  // the score board: a slate with chalk tallies, three names' worth
  const [bx, by] = [84, 40];
  p(bx, by, OUT, 26, 18); p(bx + 1, by + 1, WOOD, 24, 16); p(bx + 1, by + 1, WOOD_LT, 24, 1); p(bx + 3, by + 3, '#2e3a36', 20, 12);
  for (let r = 0; r < 3; r++) {
    p(bx + 5, by + 5 + r * 3, '#c8d0c8', 4, 1);
    const marks = [7, 4, 6][r];
    for (let m = 0; m < marks; m++) p(bx + 11 + m + Math.floor(m / 5), by + 4 + r * 3, '#e8e4d8', 1, 2);
    if (marks >= 5) p(bx + 10, by + 5 + r * 3, '#e8e4d8', 6, 1); // the fifth, struck across
  }
  // straw along the foot of the wall: a darker heap behind, tufts in front, stray stalks
  for (let x = 6; x < w - 6; x++) {
    const back = 4 + ((x * 5) % 4) + (((x * 11) % 13) === 0 ? 4 : 0), hgt = 2 + ((x * 7) % 5) + (((x * 13) % 11) === 0 ? 3 : 0);
    p(x, fy - back, STRAW_DK, 1, back);
    p(x, fy - hgt, x % 3 ? STRAW : '#c8a450', 1, hgt);
    if (x % 4 === 0) p(x, fy - hgt, STRAW_LT, 1, 1);
    if (x % 9 === 0) p(x + 1, fy - back - 2, STRAW_LT, 1, 2);
  }
  // a pitchfork stood in the straw against the wall
  for (let i = 0; i < 44; i++) { const x = 168 + Math.floor(i / 11); p(x - 1, fy - 4 - i, OUT, 3, 1); p(x, fy - 4 - i, i % 3 ? WOOD_LT : WOOD, 1, 1); }
  const tx = 171, ty = fy - 52;
  p(tx - 3, ty + 4, IRON_LT, 8, 1); for (const dx of [-3, 0, 4]) p(tx + dx, ty, IRON_LT, 1, 4);
  shellFrame(p, { ...WOOD_SHELL, plank: '#9a6e46', plankLt: '#b88a5a', stone: '#7a6a50', stoneLt: '#8a7a5e', mortar: '#4a3e2e' });
  lanterns(p, HALL_LIGHTS, 12);
  for (const x of [20, 66, 132, 190, 226]) p(x, S.hallroom.h - ROOM_FLOOR + 1, STRAW, 3, 1); // straw scattered on the boards
};

/** The Archive's colours: a night-blue vault, its walnut panelling, gold leaf
 *  and the teal glow of its runes. */
const VAULT = '#221d40', VAULT_LT = '#2e2854', VAULT_DK = '#17132e';
const WALNUT = '#4a2e1c', WALNUT_LT = '#6a4428', WALNUT_DK = '#2e1c10';
const RUNE = '#4ad8d0', RUNE_LT = '#a8fff4', RUNE_DK = '#1e7a80';
const MOON = '#e8f0ff', NIGHT = '#141c3c', NIGHT_LT = '#24305a';
const VELLUM = '#e8dcc0', VELLUM_DK = '#c8b48e';

/** A straight line of single pixels from (x0, y0) to (x1, y1). */
function pixelLine(p: DecorPaint, x0: number, y0: number, x1: number, y1: number, col: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) p(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), col);
}

/** A star that twinkles: dim, lit, or a bright cross, by frame. */
function twinkle(p: DecorPaint, x: number, y: number, phase: number, f: number): void {
  const k = (phase + f) % 4;
  if (k === 0) { p(x - 1, y, GOLD_DK, 3, 1); p(x, y - 1, GOLD_DK, 1, 3); p(x, y, GLOW); }
  else p(x, y, k === 2 ? GOLD_DK : GOLD);
}

/** The Archive's lights: its floating candles' flames (warm) and its two
 *  windows, whose moonlight falls down and to the left in cool shafts. */
const ARCHIVE_CANDLES = [[96, 26, 0], [128, 20, 2], [152, 30, 1], [30, 50, 3]] as const;
const ARCHIVE_WINDOWS = [176, 208];
const WIN_W = 18, WIN_TOP = 18, WIN_BOTTOM = 74;

/** How the Archive's light tints its wall at (x, y), a pixel at a time:
 *  warmed near a candle, cooled in a shaft of moonlight, dithered at each
 *  step so the light falls off softly. */
function archiveLight(col: string, x: number, y: number): string {
  const dither = (x + y) % 2 ? 0.5 : 0;
  let warm = 0;
  for (const [cx, cy] of ARCHIVE_CANDLES) warm = Math.max(warm, 2 - Math.hypot(x - cx, (y - cy) * 1.2) / 7);
  let cool = 0;
  for (const wx of ARCHIVE_WINDOWS) {
    const drop = y - WIN_BOTTOM;
    if (drop > 0 && x > wx - drop * 0.5 + 2 && x < wx + WIN_W - drop * 0.5 - 2) cool = Math.max(cool, 2 - drop / 40);
  }
  const w = Math.floor(Math.max(0, Math.min(2, warm + dither))), c = Math.floor(Math.max(0, Math.min(2, cool + dither)));
  if (w >= c && w) return mix(col, '#ff9a48', w * 0.1);
  return c ? mix(col, '#a8c8ff', c * 0.1) : col;
}

/** A tall pointed window at x: leaded diamond panes over a night sky,
 *  a stone surround and sill. The first holds the crescent moon. */
function archiveWindow(p: DecorPaint, x: number, moon: boolean, f: number): void {
  const w = WIN_W, top = WIN_TOP, bottom = WIN_BOTTOM, cx = x + w / 2;
  // the pointed head: each row narrower toward the point
  const halfAt = (y: number): number => (y - top < 10 ? Math.round(Math.sqrt(Math.max(0, (y - top) / 10)) * (w / 2)) : w / 2);
  for (let y = top - 2; y < bottom + 2; y++) {
    const hw = halfAt(y + 2) + 2;
    if (hw > 1) p(Math.round(cx - hw), y, STONE_DK, hw * 2, 1);
  }
  for (let y = top; y < bottom; y++) {
    const hw = halfAt(y);
    if (hw <= 0) continue;
    p(Math.round(cx - hw), y, OUT, hw * 2, 1);
    if (hw > 1) p(Math.round(cx - hw) + 1, y, y < top + 30 ? NIGHT : NIGHT_LT, hw * 2 - 2, 1);
  }
  // stars in the sky, and the moon
  [[3, 22, 0], [12, 30, 1], [6, 44, 2], [14, 54, 3], [4, 64, 1]].forEach(([dx, y, ph]) => twinkle(p, x + dx, y, ph + (moon ? 0 : 2), f));
  if (moon) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dy * dy > 16) continue;
      if ((dx - 2) * (dx - 2) + (dy + 1) * (dy + 1) <= 10) continue; // the crescent's bite
      p(x + 7 + dx, 34 + dy, MOON);
    }
  }
  // the leading: a diamond lattice, and the mullion
  for (let y = top + 6; y < bottom; y++) {
    const hw = halfAt(y), d = (y - top) % 8;
    for (const dx of [d, 8 - d, 8 + d, 16 - d]) if (Math.abs(x + 1 + dx - cx) < hw - 1) p(x + 1 + dx, y, IRON);
  }
  p(Math.round(cx) - 1, top + 3, IRON, 1, bottom - top - 3);
  p(x - 3, bottom, STONE, w + 6, 2); p(x - 3, bottom, '#c8c4cc', w + 6, 1); p(x - 2, bottom + 2, STONE_DK, w + 4, 1); // the sill
}

/** The Archive's seal: a great circle of glowing runes over the sage, an
 *  eight-pointed star in it and an eye at its heart, its glow breathing frame by frame. */
function archiveSeal(p: DecorPaint, cx: number, cy: number, f: number): void {
  const bright = [RUNE, RUNE_LT, RUNE_LT, RUNE][f], dim = f === 1 || f === 2 ? RUNE : RUNE_DK;
  for (let a = 0; a < 120; a++) {
    const t = (a / 120) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    p(cx + Math.round(c * 19), cy + Math.round(s * 19), (a + f * 3) % 6 ? VAULT_LT : RUNE_DK); // the halo
    p(cx + Math.round(c * 17), cy + Math.round(s * 17), bright);
    p(cx + Math.round(c * 11), cy + Math.round(s * 11), dim);
  }
  // the runes between the rings, a different mark at each of twelve points
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * Math.PI * 2 + 0.26, rx = cx + Math.round(Math.cos(t) * 14), ry = cy + Math.round(Math.sin(t) * 14);
    const mark = i % 3;
    if (mark === 0) p(rx, ry - 1, bright, 1, 3);
    else if (mark === 1) { p(rx - 1, ry, bright, 3, 1); p(rx, ry - 1, dim); }
    else { p(rx - 1, ry - 1, dim); p(rx + 1, ry + 1, dim); p(rx, ry, bright); }
  }
  // the eight-pointed star, each point joined to the third along
  const pts = Array.from({ length: 8 }, (_, i) => {
    const t = -Math.PI / 2 + (i / 8) * Math.PI * 2;
    return [cx + Math.round(Math.cos(t) * 11), cy + Math.round(Math.sin(t) * 11)];
  });
  for (let i = 0; i < 8; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 3) % 8]; pixelLine(p, x0, y0, x1, y1, dim); }
  // the eye
  p(cx - 3, cy, bright, 7, 1); p(cx - 2, cy - 1, bright, 5, 1); p(cx - 2, cy + 1, bright, 5, 1);
  p(cx - 1, cy - 1, VAULT_DK, 3, 3); p(cx, cy, f % 2 ? '#ffffff' : RUNE_LT);
}

/** A candle floating in the air, bobbing a pixel on its own beat, its flame
 *  flickering. (x, y) is the flame. */
function floatingCandle(p: DecorPaint, x: number, y: number, phase: number, f: number): void {
  const bob = [0, -1, 0, 1][(phase + f) % 4], fy = y + bob;
  p(x - 1, fy + 2, OUT, 3, 8); p(x, fy + 2, '#f4ecd8', 1, 7); p(x - 1, fy + 3, '#f4ecd8', 1, 6); // the candle
  p(x - 1, fy + 2, '#fffaf0'); p(x + 1, fy + 4, '#f4ecd8', 1, 1); // a drip
  p(x, fy + 1, OUT); // the wick
  const tall = (phase + f) % 2;
  p(x, fy - 1 - tall, GLASS, 1, 2 + tall); p(x, fy, GLOW); // the flame
  if ((phase + f) % 3 === 0) p(x + (f % 2 ? 1 : -1), fy - 3, GLASS); // a spark off it
}

/** A small book flying open over the shelves, its pages flapping. */
function flyingBook(p: DecorPaint, x: number, y: number, col: string, phase: number, f: number): void {
  const k = (phase + f) % 4, up = k === 1 || k === 2 ? 1 : 0, by = y - [0, 1, 1, 0][k];
  p(x - 4, by + up, col, 4, 3 - up); p(x + 1, by + up, col, 4, 3 - up); // the covers
  p(x - 3, by - 1 + up * 2, VELLUM, 3, 1); p(x + 1, by - 1 + up * 2, VELLUM, 3, 1); // the pages
  p(x, by, OUT, 1, 3); // the spine
}

/** The Archive (#1700): a night-blue vault painted with gold constellations
 *  over walnut panelling inlaid with a band of glowing runes; tall pointed
 *  windows onto a moonlit sky, their light falling in cool shafts; a great
 *  seal of runes over the sage; candles floating in the air, a book or two
 *  flying open overhead, motes of light drifting, and a floor inlaid with
 *  gold stars. Mystical. */
const paintArchiveRoom: Decor = (p, _c, f) => {
  const { w } = S.libraryroom, fy = S.libraryroom.h - ROOM_FLOOR, wy = fy - 34;
  for (let y = 0; y < wy; y++) for (let x = 0; x < w; x++) {
    // the vault: darker toward the top, a pilaster every 64px
    const px = (x + 24) % 64;
    let col = y < 30 ? VAULT_DK : y < 34 && (x + y) % 2 ? VAULT_DK : VAULT;
    if (px < 6) col = px === 0 ? OUT : px === 1 ? VAULT_LT : px === 5 ? VAULT_DK : '#262048';
    p(x, y, archiveLight(col, x, y));
  }
  for (let x = 40; x < w; x += 64) { p(x - 1, 14, GOLD_DK, 8, 2); p(x - 1, 14, GOLD, 8, 1); } // the pilasters' gilt capitals
  // the constellations, gold leaf on the vault
  const CONSTELLATIONS = [
    [[86, 44], [94, 50], [104, 46], [110, 54], [120, 51]],
    [[132, 56], [138, 46], [148, 50], [156, 42]],
    [[196, 92], [206, 86], [222, 90]],
  ];
  CONSTELLATIONS.forEach((c, ci) => {
    for (let i = 1; i < c.length; i++) pixelLine(p, c[i - 1][0], c[i - 1][1], c[i][0], c[i][1], mix(GOLD_DK, VAULT, 0.45));
    c.forEach(([x, y], i) => twinkle(p, x, y, ci + i, f));
  });
  // the panelling: walnut panels under a rail inlaid with glowing runes
  for (let y = wy; y < fy; y++) for (let x = 0; x < w; x++) {
    const yy = y - wy, bx = (x + 4) % 24;
    let col = WALNUT;
    if (yy < 5) col = [OUT, GOLD_DK, WALNUT_DK, WALNUT_DK, WALNUT][yy];
    else if (yy > 7 && yy < 30 && bx > 2 && bx < 22) col = yy === 8 || bx === 3 ? WALNUT_DK : yy === 29 || bx === 21 ? WALNUT_LT : '#55341f';
    p(x, y, archiveLight(col, x, y));
  }
  for (let x = 6, i = 0; x < w - 6; x += 7, i++) {
    const lit = (i + f) % 4 === 0 ? RUNE_LT : RUNE, m = i % 4;
    if (m === 0) p(x, wy + 2, lit, 3, 1);
    else if (m === 1) { p(x, wy + 2, lit); p(x + 2, wy + 2, lit); p(x + 1, wy + 3, lit); }
    else if (m === 2) p(x + 1, wy + 2, lit, 1, 2);
    else { p(x, wy + 3, lit, 3, 1); p(x + 1, wy + 2, lit); }
  }
  for (const [i, x] of ARCHIVE_WINDOWS.entries()) archiveWindow(p, x, i === 0, f);
  archiveSeal(p, 60, 42, f);
  for (const [x, y, ph] of ARCHIVE_CANDLES) floatingCandle(p, x, y, ph, f);
  flyingBook(p, 114, 36, '#5a2e66', 0, f);
  flyingBook(p, 24, 76, '#24447a', 2, f);
  // motes of light drifting up, a little higher each frame
  [[90, 70], [36, 82], [166, 60], [196, 80], [228, 40]].forEach(([x, y], i) => {
    const my = y - ((f + i) % 4) * 3;
    p(x + ((f + i) % 2), my, (f + i) % 4 === 3 ? RUNE : RUNE_LT);
  });
  shellFrame(p, {
    beam: WALNUT_DK, beamLt: WALNUT, post: WALNUT_DK, postLt: WALNUT,
    plank: '#3e2616', plankLt: WALNUT_LT, plankDk: '#24160c', under: '#1a0e08',
    stone: '#4a4660', stoneLt: '#5e5a78', mortar: '#26223a', arch: { face: '#5e5a78', lit: '#8a86a4', key: RUNE },
  });
  for (let x = 10; x < w; x += 20) { p(x, fy + 2, GOLD_DK, 3, 1); p(x + 1, fy + 1, GOLD, 1, 3); } // gold stars inlaid in the boards
};

/** A steady pseudo-random roll in [0, n) for the brick at (col, row): the
 *  same brick always weathers the same way. `salt` picks an independent roll. */
function brickRoll(col: number, row: number, salt: number, n: number): number {
  let h = (col * 374761393 + row * 668265263 + salt * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

/** The sanctum's ashlar: three tones of dark slate. */
const ASHLAR = ['#363a4a', '#3a3e4e', '#3f4356'];
const MORTAR = '#1c1e26', MORTAR_LT = '#2a2c38';

/** The Storm Sanctum's back wall: staggered ashlar blocks, each its own tone,
 *  bevelled (lit top and left, shaded bottom and right), in mortar that wears
 *  unevenly. Some blocks are chipped or cracked, a few streaked pale with
 *  age, and here and there one is carved with a rune that still glows. */
function sanctumWall(p: DecorPaint, w: number, fy: number): void {
  p(0, 0, MORTAR, w, fy);
  for (let y = 0, row = 0; y < fy; y += 10, row++) {
    for (let x = (row % 2) * 10 - 10, col = 0; x < w; x += 20, col++) {
      const face = ASHLAR[brickRoll(col, row, 0, ASHLAR.length)];
      const lit = mix(face, '#8a90b0', 0.3), shade = mix(face, '#000000', 0.3);
      p(x + 1, y + 1, face, 18, 9);
      p(x + 1, y + 1, lit, 18, 1); p(x + 1, y + 2, mix(face, lit, 0.5), 1, 7); // lit top and left
      p(x + 2, y + 9, shade, 17, 1); p(x + 18, y + 2, shade, 1, 7); // shaded bottom and right
      if (brickRoll(col, row, 1, 3) === 0) p(x + 4 + brickRoll(col, row, 2, 12), y, MORTAR_LT, 3, 1); // worn mortar
      weatherBrick(p, x, y, face, brickRoll(col, row, 3, 10));
    }
  }
}

/** Wear on one ashlar block whose top-left is (x, y), picked by `roll`: a
 *  chipped corner, a hairline crack, a pale streak, a carved glowing rune,
 *  or (most often) nothing. */
function weatherBrick(p: DecorPaint, x: number, y: number, face: string, roll: number): void {
  const dark = mix(face, '#000000', 0.45), pale = mix(face, '#c8cce0', 0.25);
  if (roll === 0) { p(x + 16, y + 1, MORTAR, 3, 1); p(x + 17, y + 2, MORTAR, 2, 1); p(x + 18, y + 3, MORTAR); p(x + 16, y + 2, dark); } // a chipped corner
  else if (roll === 1) { for (const [cx, cy] of [[6, 2], [7, 3], [7, 4], [8, 5], [9, 6], [9, 7]]) p(x + cx, y + cy, dark); } // a crack
  else if (roll === 2) { p(x + 11, y + 2, pale, 1, 6); p(x + 12, y + 4, pale, 1, 4); } // a pale streak
  else if (roll === 3) carvedRune(p, x + 7, y + 3);
}

/** A rune carved into a block, 5x4 with its top-left at (x, y): a dark
 *  groove with a glow of crystal along it. */
function carvedRune(p: DecorPaint, x: number, y: number): void {
  p(x + 2, y, CRYSTAL_DK, 1, 4); p(x, y + 1, CRYSTAL_DK, 5, 1); p(x + 1, y + 3, CRYSTAL_DK, 3, 1); // the groove
  p(x + 2, y + 1, CRYSTAL); p(x + 1, y + 1, CRYSTAL); p(x + 3, y + 1, CRYSTAL); p(x + 2, y + 2, CRYSTAL_LT); // its glow
}

/** The glyphs along the rune band, 5 wide by 3 tall ('#' carved). */
const BAND_GLYPHS = [
  ['#.#.#', '.###.', '..#..'],
  ['##..#', '.#.#.', '#..##'],
  ['..#..', '#####', '#...#'],
  ['#...#', '.#.#.', '..#..'],
];

/** The glowing rune band at row y: a dark stone course between gilt-edged
 *  trim, glyphs carved along it, each lit from within with a soft halo. */
function sanctumRuneBand(p: DecorPaint, w: number, y: number): void {
  p(0, y, OUT, w, 10); p(0, y + 1, ASH_DK, w, 1); p(0, y + 8, ASH_DK, w, 1); // the trim
  p(0, y + 1, GOLD_DK, w, 1); p(0, y + 8, GOLD_DK, w, 1); p(0, y + 2, '#2a2c38', w, 6);
  for (let x = 4, i = 0; x < w - 4; x += 12, i++) {
    const glyph = BAND_GLYPHS[i % BAND_GLYPHS.length];
    p(x - 1, y + 2, '#26324a', 7, 6); // the halo the glyph throws on the stone
    glyph.forEach((line, gy) => [...line].forEach((c, gx) => { if (c === '#') p(x + gx, y + 3 + gy, gy === 0 ? CRYSTAL_LT : CRYSTAL); }));
    p(x + 8, y + 4, ASH_MD, 2, 2); p(x + 8, y + 4, ASH_LT); // a stud between glyphs
  }
}

/** The Storm Sanctum: dark ashlar under a band of glowing runes, a great
 *  round window on a storm with a bolt through it, crystal sconces. Grand. */
const paintSanctumRoom: Decor = (p) => {
  const { w } = S.sanctumroom, fy = S.sanctumroom.h - ROOM_FLOOR;
  sanctumWall(p, w, fy);
  sanctumRuneBand(p, w, 78);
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

/** Tall shelves stocked with potions, then scrolls and jars, then boxes and
 *  a sack, then more potions: dark boards behind, each shelf casting a
 *  shadow onto the back, its stock outlined and lit from the top left. The
 *  top board is clear: you can stand on it (STANDABLE). */
const paintShelves: Decor = (p) => {
  const { w, h } = S.shelves, BACK = '#3e2818', BACK_DK = '#2e1c10';
  p(0, 0, OUT, w, h); p(1, 1, BACK, w - 2, h - 2);
  for (let x = 4; x < w - 4; x += 9) p(x, 4, BACK_DK, 1, h - 8); // the back's boards
  p(1, 1, WOOD, 3, h - 2); p(w - 4, 1, WOOD, 3, h - 2); p(1, 1, WOOD_LT, 1, h - 2); p(3, 4, WOOD_DK, 1, h - 6); p(w - 2, 1, WOOD_DK, 1, h - 2); // the sides
  p(0, 0, OUT, w, 4); p(1, 1, WOOD, w - 2, 2); p(1, 1, WOOD_LT, w - 2, 1); // the top board
  p(4, 4, BACK_DK, w - 8, 2);
  const shelf = (y: number): void => {
    p(1, y, WOOD_LT, w - 2, 1); p(1, y + 1, WOOD, w - 2, 1); p(4, y + 2, OUT, w - 8, 1); p(4, y + 3, BACK_DK, w - 8, 2);
  };
  // the potions, a row of each colour in turn, and a price tag hung off the shelf
  for (let i = 0; i < 6; i++) bottle(p, 6 + i * 6, 12, POTION_COLS[i % 4]);
  shelf(17);
  p(20, 19, '#f4ecd8', 4, 3); p(21, 20, '#c84040', 2, 1); p(20, 19, OUT, 1, 1);
  // scrolls, rolled and tied, beside two big jars
  for (let i = 0; i < 3; i++) {
    p(6, 26 - i * 2, '#e8dcc0', 10, 2); p(6, 26 - i * 2, '#c8b48e', 1, 2); p(15, 27 - i * 2, '#c8b48e', 1, 1); p(11, 26 - i * 2, '#c84040', 1, 2);
  }
  for (const [x, col] of [[22, '#58c058'], [31, '#4a7ae8']] as const) {
    p(x + 1, 21, OUT, 5, 1); p(x + 2, 21, WOOD_LT, 3, 1); p(x, 22, OUT, 7, 6); p(x + 1, 22, col, 5, 5);
    p(x + 1, 26, mix(col, '#000000', 0.35), 5, 1); p(x + 1, 23, '#ffffff', 1, 2); p(x + 2, 24, mix(col, '#ffffff', 0.4), 1, 1);
  }
  shelf(28);
  // boxes and a tied sack
  p(6, 34, OUT, 10, 8); p(7, 35, WOOD, 8, 6); p(7, 35, WOOD_LT, 8, 1); p(11, 35, WOOD_DK, 1, 6); p(7, 40, WOOD_DK, 8, 1);
  p(18, 37, OUT, 8, 5); p(19, 38, WOOD, 6, 4); p(19, 38, WOOD_LT, 6, 1); p(21, 39, GOLD, 2, 1);
  p(28, 34, OUT, 11, 8); p(29, 35, '#b8a684', 9, 7); p(30, 34, '#b8a684', 7, 1); p(32, 33, '#8a7a5a', 3, 1); p(29, 41, '#8a7a5a', 9, 1);
  p(29, 35, '#d4c4a0', 1, 5); p(37, 36, '#8a7a5a', 1, 5); p(33, 35, '#6a5a3a', 1, 1);
  shelf(42);
  // more potions, and a quiver of arrows leaning in the corner
  for (let i = 0; i < 3; i++) bottle(p, 6 + i * 7, 50, POTION_COLS[(i + 2) % 4]);
  p(31, 47, OUT, 6, 9); p(32, 48, '#7a4a2a', 4, 7); p(32, 48, '#9a6a3a', 1, 7);
  for (const x of [32, 34]) { p(x, 44, '#e8e0c8', 1, 4); p(x + 1, 44, '#c84040', 1, 2); }
  p(0, h - 4, OUT, w, 4); p(1, h - 3, WOOD, w - 2, 2); p(1, h - 3, WOOD_LT, w - 2, 1); // the plinth
};

/** The counter: a panelled front under a lit top you can stand on, with
 *  scales, a stack of coins, a brass bell, a potion and the open ledger on it. */
const paintCounter: Decor = (p) => {
  const { w, h } = S.counter, top = 10;
  p(0, top, OUT, w, h - top); p(1, top + 1, WOOD_LT, w - 2, 1); p(1, top + 2, WOOD, w - 2, 2);
  p(2, top + 4, OUT, w - 4, 1);
  p(2, top + 5, WOOD, w - 4, h - top - 8); p(2, top + 5, WOOD_DK, w - 4, 1); // the top's shadow on the front
  for (let x = 5; x < w - 6; x += 16) {
    p(x, top + 7, WOOD_DK, 13, 9); p(x + 1, top + 8, '#6e4a30', 11, 7); p(x + 1, top + 15, WOOD_LT, 12, 1); p(x + 12, top + 8, WOOD_LT, 1, 8); // the panels
    p(x + 4, top + 10, '#7e5838', 4, 1); p(x + 3, top + 12, '#7e5838', 6, 1); // their carving
  }
  p(1, h - 3, WOOD_DK, w - 2, 3);
  // the scales: a post, its beam and two pans
  p(9, 2, GOLD_DK, 1, 8); p(4, 2, GOLD, 11, 1); p(8, 1, GOLD, 3, 1); p(4, 3, GOLD_DK, 1, 3); p(14, 3, GOLD_DK, 1, 3);
  p(2, 6, GOLD, 5, 1); p(12, 6, GOLD, 5, 1); p(3, 7, GOLD_DK, 3, 1); p(13, 7, GOLD_DK, 3, 1); p(7, 9, GOLD_DK, 5, 1);
  // coins, stacked
  for (let i = 0; i < 3; i++) { p(19, 8 - i * 2, GOLD_DK, 6, 2); p(19, 8 - i * 2, GOLD, 6, 1); p(19, 8 - i * 2, '#fff4c0'); }
  // the bell: a brass dome with its button
  p(27, 9, OUT, 7, 1); p(28, 6, GOLD, 5, 3); p(29, 5, GOLD, 3, 1); p(30, 4, GOLD_DK, 1, 1); p(28, 8, GOLD_DK, 5, 1); p(29, 6, '#fff4c0');
  bottle(p, 36, 5, '#e04848');
  // the ledger, open, a quill in its inkpot beside it
  p(41, 7, OUT, 12, 3); p(42, 7, '#f4ecd8', 4, 2); p(47, 7, '#f4ecd8', 4, 2); p(46, 7, '#c8b48e', 1, 2);
  p(43, 8, '#8a7a5a', 2, 1); p(48, 8, '#8a7a5a', 2, 1);
  p(51, 7, OUT, 3, 3); p(52, 3, '#f4f4f0', 1, 4); p(53, 2, '#f4f4f0', 1, 2);
};

/** Two crates stacked by the shelves, a step up between the counter and the
 *  shelves' top: a big crate, braced, and a smaller one on it, lid clear to
 *  stand on (STANDABLE). */
const paintCrateStack: Decor = (p) => {
  const { w, h } = S.cratestack;
  const crate = (x: number, y: number, cw: number, ch: number): void => {
    p(x, y, OUT, cw, ch); p(x + 1, y + 1, WOOD, cw - 2, ch - 2);
    for (let yy = y + 5; yy < y + ch - 2; yy += 4) p(x + 1, yy, WOOD_DK, cw - 2, 1); // the slats
    for (let i = 0; i < ch - 4; i++) p(x + 2 + Math.round(i * (cw - 5) / (ch - 5)), y + ch - 3 - i, WOOD_LT, 1, 1); // the brace
    p(x + 1, y + 1, WOOD_LT, cw - 2, 1); p(x + 1, y + 1, '#b08458', 2, ch - 2); p(x + cw - 3, y + 1, WOOD_DK, 2, ch - 2); // lid and corner posts
    for (const [nx, ny] of [[x + 1, y + 2], [x + cw - 2, y + 2], [x + 1, y + ch - 3], [x + cw - 2, y + ch - 3]]) p(nx, ny, IRON);
  };
  crate(0, h - 20, w, 20);
  crate(2, 0, w - 4, 18);
  p(7, 7, '#3a2414', 6, 1); p(7, 9, '#3a2414', 1, 3); p(9, 9, '#3a2414', 2, 1); p(12, 9, '#3a2414', 1, 3); // a stamped mark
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

/** A straw practice dummy on a post: a sack head stitched with an X and
 *  patched, a bundled body tied with rope with a red ring painted on its
 *  chest and an arrow stuck in it, straw arms out. Shaded on its right.
 *  Not the town's hittable dummy: this one is decor. */
const paintStrawDummy: Decor = (p) => {
  const { w, h } = S.strawdummy, cx = w / 2;
  p(cx - 6, h - 3, OUT, 12, 3); p(cx - 5, h - 3, WOOD, 10, 1); p(cx - 5, h - 2, WOOD_DK, 10, 1); // the foot
  p(cx - 1, 10, OUT, 3, h - 12); p(cx, 10, WOOD_LT, 1, h - 12); // the post
  p(cx - 6, 21, OUT, 13, 9); p(cx - 5, 22, STRAW, 11, 7); p(cx - 5, 22, STRAW_LT, 11, 1); p(cx + 4, 23, STRAW_DK, 2, 6); // the body
  for (const x of [cx - 4, cx - 1]) p(x, 23, STRAW_DK, 1, 5);
  p(cx - 5, 28, '#8a6a40', 11, 1); // the rope
  p(cx - 2, 23, '#c84040', 3, 1); p(cx - 3, 24, '#c84040', 1, 2); p(cx + 1, 24, '#c84040', 1, 2); p(cx - 2, 26, '#c84040', 3, 1); // the ring
  p(cx - 1, 25, '#3e2818', 1, 1); p(cx, 24, WOOD_LT, 4, 1); p(cx + 4, 23, '#e8e0c8', 1, 3); // the arrow, in the middle
  p(1, 19, OUT, w - 2, 4); p(2, 20, STRAW, w - 4, 2); p(2, 20, STRAW_LT, w - 4, 1); p(1, 21, STRAW_DK, 2, 3); p(w - 3, 21, STRAW_DK, 2, 3); // the arms
  p(0, 22, STRAW_LT, 1, 1); p(w - 1, 21, STRAW, 1, 2); // stray stalks at the hands
  p(cx - 4, 8, OUT, 9, 11); p(cx - 3, 9, '#c8b48e', 7, 9); p(cx - 3, 9, '#e0d0a8', 7, 1); p(cx + 2, 10, '#a8946e', 1, 8); // the head
  p(cx - 2, 12, '#5e3e24'); p(cx, 12, '#5e3e24'); p(cx - 1, 13, '#5e3e24'); p(cx - 2, 14, '#5e3e24'); p(cx, 14, '#5e3e24');
  p(cx - 3, 16, '#8a7a5a', 3, 2); p(cx - 3, 16, '#6a5a3a'); // a patch
  p(cx - 3, 6, STRAW, 2, 3); p(cx + 1, 5, STRAW_LT, 1, 4); p(cx + 2, 7, STRAW, 2, 2); p(cx - 1, 6, STRAW_DK, 1, 2); // tufts out of the top
};

/** A bale of hay, bound with two twines, its top lit and ragged and its
 *  stalks running along it; you can stand on it (STANDABLE). */
const paintHayBale: Decor = (p) => {
  const { w, h } = S.haybale;
  p(0, 1, OUT, w, h - 1); p(1, 2, STRAW, w - 2, h - 3); p(1, 2, STRAW_LT, w - 2, 2); p(1, h - 3, STRAW_DK, w - 2, 2);
  for (let x = 1; x < w - 1; x += 2) p(x, 1, x % 4 ? STRAW_LT : OUT, 1, 1); // the ragged top
  for (let x = 2; x < w - 2; x += 3) p(x, 5 + (x % 3), STRAW_DK, 2, 1); // stalks lying along it
  for (let x = 3; x < w - 3; x += 5) p(x, 8 + (x % 2), '#c8a450', 3, 1);
  p(1, 2, '#f8e8b0', 1, h - 5); p(w - 2, 2, STRAW_DK, 1, h - 4); // its lit and shaded ends
  for (const x of [6, 17]) { p(x, 2, '#8a6a40', 1, h - 3); p(x, 2, '#6a4a28', 1, 1); } // the twine
  p(16, 6, '#8a6a40', 3, 2); p(15, 8, '#8a6a40', 1, 2); // a knot, its end hanging
  p(w - 1, 6, STRAW, 1, 2); p(0, 9, STRAW_LT, 1, 1); // stray stalks
};

/** A round target on an easel braced across its legs, two arrows in it. */
const paintTargetBoard: Decor = (p) => {
  const { w, h } = S.targetboard, cx = w / 2, cy = 14;
  for (const x of [4, w - 6]) { p(x - 1, 20, OUT, 4, h - 20); p(x, 20, WOOD, 2, h - 20); p(x, 20, WOOD_LT, 1, h - 20); } // the legs
  p(cx - 2, 24, OUT, 4, h - 24); p(cx - 1, 24, WOOD_DK, 2, h - 24);
  p(4, h - 9, OUT, w - 8, 3); p(5, h - 8, WOOD, w - 10, 1); // the brace
  ring(p, cx, cy, 12, [OUT, '#f4ecd8', '#c84040', '#c84040', '#f4ecd8', '#f4ecd8', '#c84040', '#c84040', '#f4ecd8', '#f4ecd8', '#f0c040', '#f0c040', '#fff4c0']);
  for (const [x, y] of [[cx + 2, cy - 1], [cx - 5, cy + 4]]) {
    p(x, y, '#3e2818', 1, 1); p(x + 1, y, WOOD_LT, 5, 1); p(x + 6, y - 1, '#e8e0c8', 1, 3); p(x + 7, y - 1, '#c84040', 1, 3);
  }
  p(cx - 8, cy - 7, '#ffffff', 2, 1); // the glint on its face
};

/** A rack of three plain bows on pegs, strung, under a shelf of arrows. */
const paintBowRack: Decor = (p) => {
  const { w, h } = S.bowrack;
  p(0, 3, OUT, w, 4); p(1, 4, WOOD, w - 2, 1); p(1, 4, WOOD_LT, w - 2, 1); p(1, 5, WOOD_DK, w - 2, 1); // the peg board
  for (let i = 0; i < 6; i++) { p(4 + i * 3, 0, '#e8e0c8', 1, 3); p(4 + i * 3, 0, i % 2 ? '#c84040' : '#4a8a3a', 1, 1); } // arrows on the shelf
  p(1, h - 2, OUT, w - 2, 2); p(2, h - 2, WOOD_DK, w - 4, 1);
  for (const x of [2, w - 4]) { p(x, 4, OUT, 2, h - 4); p(x, 5, WOOD_DK, 1, h - 7); p(x + 1, 6, WOOD, 1, h - 8); }
  for (let i = 0; i < 3; i++) {
    const x0 = 6 + i * 6;
    p(x0, 8, '#e8e0c8', 1, h - 14); // the string
    for (let y = 7; y < h - 5; y++) {
      const x = x0 + Math.round(3 * Math.sin(Math.PI * (y - 7) / (h - 12)));
      p(x, y, OUT, 1, 1); p(x + 1, y, i === 1 ? WOOD : WOOD_LT, 1, 1);
    }
    p(x0 + 3, Math.round(h / 2) - 2, '#c84040', 1, 3); // the grip's wrap
    p(x0 + 2, 6, IRON, 2, 2); p(x0 + 2, 6, IRON_LT); // its peg
  }
};

/* ---- The Archive's furniture ---- */

/** A tall bookcase: a gilt crown along its flat top (you can stand on it,
 *  STANDABLE), rows of tomes in their bindings, one shelf of glowing grimoires,
 *  a row of scroll cubbies, a crystal skull and a stack of ledgers. */
const paintBookcase: Decor = (p, _c, f) => {
  const { w, h } = S.bookcase;
  p(0, 0, OUT, w, h); p(1, 4, WALNUT_DK, w - 2, h - 5);
  p(1, 4, WALNUT, 3, h - 5); p(w - 4, 4, WALNUT, 3, h - 5); p(1, 4, WALNUT_LT, 1, h - 5); p(w - 2, 4, '#24160c', 1, h - 5); // the sides
  p(0, 0, OUT, w, 5); p(1, 1, WALNUT, w - 2, 2); p(1, 1, GOLD_DK, w - 2, 1); p(1, 3, GOLD_DK, w - 2, 1); // the crown, gilt-edged
  for (let x = 6; x < w - 6; x += 6) p(x, 2, GOLD); // its studs
  const spines = ['#8a3424', '#2e5e24', '#24447a', '#7e5a18', '#5a2e66', '#1a5a5a'];
  const shelf = (y: number): void => { p(4, y, WALNUT_LT, w - 8, 1); p(4, y + 1, WALNUT, w - 8, 1); p(4, y + 2, '#1a0e08', w - 8, 1); };
  const tomes = (top: number, n: number): void => {
    for (let x = 4, i = 0; x < w - 5; i++) {
      const bw = 2 + ((i + n) % 3 === 0 ? 1 : 0), bh = 10 - ((i * 3 + n) % 4);
      p(x, top + 12 - bh, spines[(i + n) % spines.length], bw, bh); p(x, top + 12 - bh + 2, GOLD, bw, 1); p(x, top + 12 - bh, OUT, 1, bh);
      x += bw + ((i + n) % 5 === 4 ? 2 : 0);
    }
  };
  tomes(6, 0); shelf(18);
  // the grimoires: thick tomes with glowing clasps, a crystal skull and leaning ledgers
  for (const [x, col] of [[5, '#3a1e4a'], [10, '#1e3a4a'], [15, '#4a1e1e']] as const) {
    p(x, 23, OUT, 5, 10); p(x + 1, 24, col, 3, 9); p(x + 1, 26, GOLD_DK, 3, 1); p(x + 2, 28, (f + x) % 4 ? RUNE : RUNE_LT, 1, 2);
  }
  p(23, 26, OUT, 7, 7); p(24, 27, '#bfefff', 5, 5); p(25, 28, '#2a6ab0', 1, 1); p(27, 28, '#2a6ab0', 1, 1); p(24, 27, '#ffffff'); p(25, 31, '#6fd3ff', 3, 1); // the crystal skull
  for (let i = 0; i < 3; i++) p(31 + i * 2, 25 + i, spines[i + 2], 2, 8 - i);
  shelf(33);
  // the scroll cubbies
  for (let x = 4; x < w - 5; x += 8) {
    p(x, 36, WALNUT, 1, 11);
    for (const y of [38, 42]) { p(x + 2, y, VELLUM, 5, 3); p(x + 2, y, VELLUM_DK, 1, 3); p(x + 4, y, '#8a3424', 1, 3); }
  }
  shelf(47);
  tomes(50, 3);
  p(0, h - 4, OUT, w, 4); p(1, h - 3, WALNUT, w - 2, 2); p(1, h - 3, GOLD_DK, w - 2, 1);
};

/** A reading desk (its top you can stand on, STANDABLE): carved walnut on
 *  claw legs, a great tome lying open with runes rising off its pages, a
 *  star chart unrolled beside it, a candle and an ink pot with its quill. */
const paintReadingDesk: Decor = (p, _c, f) => {
  const { w, h } = S.readingdesk, top = 12;
  for (const x of [3, w - 7]) {
    p(x, top + 3, OUT, 4, h - top - 3); p(x + 1, top + 3, WALNUT, 2, h - top - 4); p(x + 1, top + 3, WALNUT_LT, 1, h - top - 4);
    p(x - 1, h - 2, OUT, 6, 2); p(x, h - 2, WALNUT_LT, 4, 1); // the claw
  }
  p(5, h - 9, OUT, w - 10, 3); p(6, h - 8, WALNUT_DK, w - 12, 1); // the stretcher
  p(0, top, OUT, w, 4); p(1, top + 1, WALNUT_LT, w - 2, 1); p(1, top + 2, WALNUT, w - 2, 1); // the top
  p(2, top + 4, OUT, w - 4, 4); p(3, top + 4, WALNUT_DK, w - 6, 3); // the apron
  for (let x = 6; x < w - 6; x += 6) p(x, top + 5, GOLD_DK, 2, 1); // its carving, gilt
  // the star chart, curling at its ends
  p(4, top - 2, '#2a3462', 14, 2); p(3, top - 3, '#3e4a80', 2, 2); p(17, top - 3, '#3e4a80', 2, 2);
  p(7, top - 2, GOLD); p(11, top - 1, GOLD); p(14, top - 2, GOLD);
  // the great tome, open, its pages lit by the runes rising off them
  p(19, top - 3, OUT, 15, 3); p(20, top - 3, VELLUM, 6, 2); p(27, top - 3, VELLUM, 6, 2); p(26, top - 3, '#8a3424', 1, 3);
  p(21, top - 2, VELLUM_DK, 4, 1); p(28, top - 2, VELLUM_DK, 4, 1);
  [[23, 5], [27, 8], [30, 6]].forEach(([x, rise], i) => {
    const y = top - 4 - ((rise + f * 2 + i) % 8);
    p(x, y, (f + i) % 2 ? RUNE_LT : RUNE);
    if (i === 1) p(x + 1, y + 1, RUNE_DK);
  });
  // the candle and its flame, the ink pot and its quill
  const tall = f % 2;
  p(36, top - 6, '#f4ecd8', 3, 6); p(35, top - 1, GOLD_DK, 5, 1); p(37, top - 8 - tall, GLASS, 1, 2 + tall); p(37, top - 7, GLOW);
  p(40, top - 3, OUT, 3, 3); p(41, top - 7, '#f4ecd8', 1, 4); p(42, top - 9, '#f4ecd8', 1, 3);
};

/** A glass case on a walnut cabinet (its cornice you can stand on,
 *  STANDABLE): a fine silver bow with runes glowing down its limbs, a green
 *  wind cloak, and a sigil on the cabinet's door. */
const paintBowCase: Decor = (p, _c, f) => {
  const { w, h } = S.bowcase, cab = 14, top = 0;
  p(0, h - cab, OUT, w, cab); p(1, h - cab + 1, WALNUT, w - 2, cab - 2); p(1, h - cab + 1, WALNUT_LT, w - 2, 1);
  p(4, h - cab + 4, WALNUT_DK, w - 8, cab - 8);
  const sx = w / 2, sy = h - cab + 7; // the sigil on the door
  p(sx - 2, sy, GOLD, 4, 1); p(sx - 1, sy - 1, GOLD, 2, 3); p(sx - 1, sy, f % 2 ? RUNE_LT : RUNE, 2, 1);
  const glass = h - cab - 3;
  p(0, top, OUT, w, 3); p(1, top + 1, WALNUT, w - 2, 1); p(1, top + 1, GOLD_DK, w - 2, 1); // the cornice
  p(0, top + 3, OUT, w, glass - top); p(1, top + 3, '#1e2a4a', w - 2, glass - top - 1); p(1, top + 3, '#3e4a7a', 1, glass - top - 1); // dark glass
  p(2, top + 4, '#5a6aa0', 1, 6); // its glint
  // the bow: silver limbs with runes glowing down them, a gold grip
  const span = glass - top - 6;
  for (let i = 0; i < span; i++) {
    const y = top + 5 + i, x = 7 + Math.round(3 * Math.sin(Math.PI * i / (span - 1)));
    p(x, y, SILVER); if (i % 5 === (f + 1) % 5) p(x + 1, y, RUNE_LT);
  }
  p(7, top + 6, '#ffffff', 1, span - 2); p(9, top + 5 + Math.round(span / 2) - 1, GOLD, 2, 3);
  // the cloak, hung from a rail, its hem flaring as if in a breeze
  p(14, top + 5, GOLD_DK, 11, 1);
  for (let y = 0; y < 20; y++) p(16 - Math.floor(y / 6), top + 6 + y, y % 5 === 4 ? '#2e5e24' : '#4a8a3a', 7 + Math.floor(y / 3), 1);
  p(17, top + 6, '#6aaa5a', 2, 12);
  p(0, glass, OUT, w, 3); p(1, glass + 1, WALNUT, w - 2, 1); // the case's foot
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
 *  sparks crackling round it. Its gilt lid is flat enough to stand on
 *  (STANDABLE). */
const paintLegendCase: Decor = (p) => {
  const { w, h } = S.legendcase, plinth = 14;
  p(2, h - plinth, OUT, w - 4, plinth); p(3, h - plinth + 1, ASH_MD, w - 6, plinth - 2); p(3, h - plinth + 1, ASH_LT, w - 6, 1);
  p(6, h - plinth + 4, ASH_DK, w - 12, plinth - 7);
  for (let x = 8; x < w - 8; x += 5) p(x, h - plinth + 6, CRYSTAL, 2, 1); // runes on its face
  const top = 3, bot = h - plinth;
  p(3, top, OUT, w - 6, bot - top); p(4, top + 1, '#1e2a4a', w - 8, bot - top - 1);
  p(4, top + 2, '#2e3e66', 1, bot - top - 2);
  // the gilt lid, broad and flat: you can stand on it (STANDABLE)
  p(0, 0, OUT, w, 4); p(1, 1, GOLD, w - 2, 2); p(1, 1, '#fff4c0', w - 2, 1); p(1, 3, GOLD_DK, w - 2, 1);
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

const SALON_LIGHTS: RoomLights = { lanterns: [[58, 26], [214, 26]], window: { x: 176, y: 30, w: 26, h: 30 } };

/** A small framed portrait of a hairdo, its top-left at (x, y): a gilt frame,
 *  a pale ground, a head with `hair` piled on it. */
function hairPortrait(p: DecorPaint, x: number, y: number, hair: string): void {
  p(x, y, GOLD_DK, 16, 20); p(x + 1, y + 1, GOLD, 14, 18); p(x + 2, y + 2, '#e8dcf0', 12, 16);
  p(x + 4, y + 4, hair, 8, 5); p(x + 3, y + 6, hair, 1, 5); p(x + 12, y + 6, hair, 1, 5); // the hair
  p(x + 5, y + 8, '#f2d0a9', 6, 5); p(x + 6, y + 10, OUT); p(x + 9, y + 10, OUT); // the face
  p(x + 4, y + 14, VIOLET, 8, 4); p(x + 7, y + 14, CREAM, 2, 2); // the shoulders
  p(x + 5, y + 4, mix(hair, '#ffffff', 0.4), 3, 1); // the shine on it
}

/** The salon: pink-and-cream striped paper over a violet wainscot with a
 *  gilt rail, warmed by two lanterns and the window's shaft of daylight; the
 *  window hung with pink drapes; three framed portraits of hairdos; a
 *  hanging fern; a ribbon garland swagged along the beam. */
const paintSalonRoom: Decor = (p) => {
  const { w } = S.salonroom, fy = S.salonroom.h - ROOM_FLOOR, rail = fy - 30;
  litWall(p, w, fy, SALON_LIGHTS, (x, y) => {
    if (y >= rail) { // the wainscot: violet panels between stiles
      const panel = (x % 30), edge = panel < 2 || y === rail + 3 || y === fy - 3;
      return edge ? VIOLET_DK : panel === 2 || y === rail + 4 ? '#a47ad0' : VIOLET;
    }
    const stripe = Math.floor(x / 6) % 2;
    if (stripe && (y + Math.floor(x / 12) * 9) % 18 === 0 && x % 6 === 3) return PINK_DK; // a small motif in the pink stripes
    return stripe ? '#f4b8cc' : '#fbe8ee';
  });
  p(0, rail, OUT, w, 1); p(0, rail + 1, GOLD, w, 1); p(0, rail + 2, GOLD_DK, w, 1); // the rail
  // the window, pink drapes swept to either side
  const { x: wx, y: wy0, w: ww, h: wh } = SALON_LIGHTS.window;
  p(wx, wy0, OUT, ww, wh); p(wx + 1, wy0 + 1, '#f4f0e8', ww - 2, wh - 2); p(wx + 3, wy0 + 3, SKY, ww - 6, wh - 6);
  p(wx + 3, wy0 + 3, SKY_LT, ww - 6, 3); p(wx + 12, wy0 + 1, '#f4f0e8', 2, wh - 2); p(wx + 1, wy0 + 14, '#f4f0e8', ww - 2, 2);
  for (const [cx, dir] of [[wx - 4, 1], [wx + ww - 2, -1]] as const) {
    p(cx, wy0 - 3, OUT, 6, wh + 4); p(cx + 1, wy0 - 2, PINK, 4, wh + 2);
    p(cx + (dir > 0 ? 1 : 4), wy0 - 2, PINK_LT, 1, wh + 2); p(cx + (dir > 0 ? 3 : 2), wy0 - 2, PINK_DK, 1, wh + 2);
    p(cx, wy0 + 16, GOLD_DK, 6, 2); p(cx + 1, wy0 + 16, GOLD, 4, 1); // the tie
  }
  p(wx - 6, wy0 - 4, OUT, ww + 12, 2); p(wx - 5, wy0 - 4, GOLD, ww + 10, 1); // the rod
  p(wx - 2, wy0 + wh, OUT, ww + 4, 3); p(wx - 1, wy0 + wh, CREAM, ww + 2, 1);
  // the portraits of hairdos
  [[92, 40, HAIRS[1]], [116, 34, HAIRS[0]], [140, 40, HAIRS[2]]].forEach(([x, y, hair]) => hairPortrait(p, x as number, y as number, hair as string));
  // a fern hung from the beam in a basket
  const fx = 82;
  p(fx + 4, 8, '#c8b48e', 1, 14);
  p(fx, 22, OUT, 10, 6); p(fx + 1, 22, '#c8945a', 8, 5); p(fx + 1, 23, '#a8743a', 8, 1); p(fx + 1, 25, '#a8743a', 8, 1);
  for (let i = 0; i < 5; i++) { p(fx - 2 + i, 20 - (i % 2), '#4a8a3a'); p(fx + 7 + i, 20 - ((i + 1) % 2), '#4a8a3a'); p(fx - 3 + i, 28 + i, '#3f7a34'); p(fx + 9 + i, 32 - i, '#3f7a34'); }
  p(fx + 3, 19, '#6aaa5a', 4, 2);
  // a ribbon garland swagged along the beam, a bow at each peak
  for (let x = 40; x < w - 10; x++) p(x, 12 + Math.round(4 * Math.sin(Math.PI * ((x - 40) % 40) / 40)), PINK_DK);
  for (let x = 40; x < w - 10; x += 40) { p(x - 2, 10, PINK, 2, 3); p(x + 1, 10, PINK, 2, 3); p(x, 11, PINK_DK, 1, 2); }
  shellFrame(p, {
    beam: '#4a2e3a', beamLt: '#6a4458', post: '#4a2e3a', postLt: '#6a4458',
    plank: '#c8a07a', plankLt: '#e0bc94', plankDk: '#8a6448', under: '#4a3020',
    stone: '#8a7a74', stoneLt: '#a8968e', mortar: '#4e403c', arch: { face: CREAM, lit: '#ffffff', key: PINK },
  });
  lanterns(p, SALON_LIGHTS, 14);
};

/* ---- The salon's furniture ---- */

/** A vanity: a pale dresser with drawers and brass pulls, a tall oval mirror
 *  in a gilt frame on it, brushes and bottles laid out before the glass. */
const paintVanity: Decor = (p) => {
  const { w, h } = S.vanity, top = 32;
  // the dresser
  p(0, top, OUT, w, h - top); p(1, top + 1, CREAM, w - 2, h - top - 2); p(1, top + 1, '#ffffff', w - 2, 1);
  p(0, top, OUT, w, 1); p(1, h - 2, mix(CREAM, '#000000', 0.3), w - 2, 1);
  for (const y of [top + 4, top + 13]) { p(3, y, mix(CREAM, '#000000', 0.25), w - 6, 1); p(3, y + 8, mix(CREAM, '#000000', 0.25), w - 6, 1); p(w / 2 - 2, y + 4, GOLD, 4, 1); p(w / 2 - 1, y + 4, GOLD_DK, 2, 1); }
  for (const x of [1, w - 3]) p(x, h - 2, WOOD_DK, 2, 2); // its feet
  // the oval mirror in its gilt frame
  const cx = w / 2, cy = 15, rx = 11, ry = 14;
  for (let dy = -ry - 2; dy <= ry + 2; dy++) for (let dx = -rx - 2; dx <= rx + 2; dx++) {
    const d = Math.hypot(dx / (rx + 0.5), dy / (ry + 0.5));
    if (d > 1.18) continue;
    p(cx + dx, cy + dy, d > 1.1 ? OUT : d > 0.94 ? (dy < 0 ? GOLD : GOLD_DK) : dx + dy < -6 ? '#e8f4fc' : '#b8d4e8');
  }
  p(cx - 6, cy - 9, '#ffffff', 2, 1); p(cx - 7, cy - 8, '#ffffff', 1, 3); p(cx - 4, cy - 6, '#ffffff', 1, 1); // the glass's glint
  p(cx - 1, 0, GOLD, 2, 1); p(cx - 2, 1, GOLD_DK, 4, 1); // the crest on its frame
  // brushes and bottles before the glass
  p(4, top - 2, PINK, 3, 2); p(4, top - 3, OUT, 3, 1); bottle(p, 9, top - 5, VIOLET);
  p(w - 12, top - 2, WOOD_LT, 6, 2); p(w - 12, top - 3, SILVER_DK, 6, 1); // a brush, bristles up
  p(w - 5, top - 4, '#f2d0a9', 2, 4); p(w - 5, top - 5, GOLD, 2, 1); // a powder puff jar
};

/** A salon chair: a pink upholstered seat and tall back on a chrome
 *  pedestal, a footrest at its foot. It faces left (towards the vanity). */
const paintSalonChair: Decor = (p) => {
  const { w, h } = S.salonchair;
  p(w - 9, 2, OUT, 8, 20); p(w - 8, 3, PINK, 6, 18); p(w - 8, 3, PINK_LT, 1, 17); p(w - 3, 3, PINK_DK, 1, 18); // the back
  for (const y of [7, 12, 17]) p(w - 6, y, PINK_DK); // its buttons
  p(w - 8, 0, OUT, 6, 3); p(w - 7, 1, PINK_DK, 4, 1); // the headrest
  p(3, 18, OUT, w - 4, 6); p(4, 19, PINK, w - 6, 4); p(4, 19, PINK_LT, w - 6, 1); p(4, 22, PINK_DK, w - 6, 1); // the seat
  p(4, 15, SILVER_DK, 10, 1); p(4, 15, SILVER, 9, 1); p(4, 16, SILVER_DK, 1, 2); // the armrest
  p(w / 2 - 1, 24, SILVER_DK, 3, h - 28); p(w / 2 - 1, 24, SILVER, 1, h - 28); // the pedestal
  p(w / 2 - 6, h - 4, OUT, 13, 4); p(w / 2 - 5, h - 3, SILVER, 11, 1); p(w / 2 - 5, h - 2, SILVER_DK, 11, 1); // its base
  p(0, 27, SILVER_DK, 6, 1); p(0, 27, SILVER, 5, 1); p(3, 24, SILVER_DK, 1, 3); // the footrest
};

/** A dye cart: a two-shelf trolley on castors, rows of hair dye in every
 *  colour on top and a stack of folded towels below. */
const paintDyeCart: Decor = (p) => {
  const { w, h } = S.dyecart;
  for (const x of [1, w - 3]) { p(x, 6, OUT, 2, h - 9); p(x, 6, SILVER, 1, h - 9); } // the uprights
  for (const y of [11, 22]) { p(0, y, OUT, w, 3); p(1, y + 1, SILVER, w - 2, 1); } // the shelves
  HAIRS.concat([VIOLET]).forEach((col, i) => bottle(p, 3 + i * 4, 6, col)); // the dyes
  for (let i = 0; i < 3; i++) { p(4, 20 - i * 2, i % 2 ? PINK_LT : '#ffffff', 16, 2); p(4, 21 - i * 2, mix(CREAM, '#000000', 0.15), 16, 1); } // the towels
  for (const x of [1, w - 4]) { p(x, h - 3, OUT, 3, 3); p(x + 1, h - 2, IRON_LT); } // the castors
};

/** A wig shelf: a tall cream stand with three wig heads on its two shelves,
 *  each in its own colour of hair; its top is clear to stand on (STANDABLE). */
const paintWigShelf: Decor = (p) => {
  const { w, h } = S.wigshelf;
  p(0, 0, OUT, w, 3); p(1, 1, CREAM, w - 2, 1); // the top board
  for (const x of [0, w - 3]) { p(x, 0, OUT, 3, h); p(x + 1, 1, CREAM, 1, h - 2); } // the sides
  p(3, 3, '#e0d4c0', w - 6, h - 5); // the back
  const head = (x: number, y: number, hair: string, tall: boolean): void => {
    p(x + 2, y + 9, WOOD_DK, 1, 3); p(x, y + 12, WOOD_DK, 5, 1); // the stand
    p(x, y + 4, '#f2d0a9', 5, 5); p(x + 1, y + 6, OUT); p(x + 3, y + 6, OUT); // the head
    p(x - 1, y + (tall ? 0 : 2), hair, 7, tall ? 5 : 3); p(x - 1, y + 4, hair, 1, tall ? 6 : 4); p(x + 5, y + 4, hair, 1, tall ? 6 : 4); // the wig
    p(x, y + (tall ? 0 : 2), mix(hair, '#ffffff', 0.4), 3, 1);
  };
  head(6, 6, HAIRS[1], true); head(18, 8, HAIRS[2], false);
  p(3, 21, OUT, w - 6, 2); p(3, 21, CREAM, w - 6, 1); // the middle shelf
  head(12, 28, HAIRS[3], true);
  p(3, 42, OUT, w - 6, 2); p(3, 42, CREAM, w - 6, 1); // the bottom shelf
  for (let i = 0; i < 3; i++) p(5 + i * 7, 45, [PINK, VIOLET, '#f0c040'][i], 5, 3); // ribbons rolled on it
  p(0, h - 2, OUT, w, 2);
};

/** A room piece's art: its paint routine, its frames (1: still), and whether
 *  it stands behind the town's levels (a facade, a room's shell). */
export interface RoomArt { paint: Decor; frames?: number; back?: boolean }

export const ROOM_ART: Record<RoomDecorKind, RoomArt> = {
  shop: { paint: paintShop, back: true }, hall: { paint: paintHallFacade, back: true },
  library: { paint: paintArchiveFacade, back: true }, sanctum: { paint: paintSanctumFacade, back: true },
  shoproom: { paint: paintShopRoom, back: true }, hallroom: { paint: paintHallRoom, back: true },
  libraryroom: { paint: paintArchiveRoom, frames: 4, back: true }, sanctumroom: { paint: paintSanctumRoom, back: true },
  shelves: { paint: paintShelves }, counter: { paint: paintCounter }, cratestack: { paint: paintCrateStack }, weaponrack: { paint: paintWeaponRack }, armorstand: { paint: paintArmorStand },
  strawdummy: { paint: paintStrawDummy }, haybale: { paint: paintHayBale }, targetboard: { paint: paintTargetBoard }, bowrack: { paint: paintBowRack },
  bookcase: { paint: paintBookcase, frames: 4 }, readingdesk: { paint: paintReadingDesk, frames: 4 }, bowcase: { paint: paintBowCase, frames: 4 },
  conduit: { paint: paintConduit, frames: 4 }, armillary: { paint: paintArmillary }, legendcase: { paint: paintLegendCase },
  salon: { paint: paintSalonFacade, back: true }, salonroom: { paint: paintSalonRoom, back: true },
  vanity: { paint: paintVanity }, salonchair: { paint: paintSalonChair }, dyecart: { paint: paintDyeCart }, wigshelf: { paint: paintWigShelf },
};

/** The furniture you can stand on: the width of its top, centred on the
 *  piece, and the row of its canvas the top is at (the counter's stock
 *  stands above it). */
export const STANDABLE: Partial<Record<RoomDecorKind, { w: number; y: number }>> = {
  shelves: { w: S.shelves.w, y: 0 }, counter: { w: S.counter.w, y: 10 }, cratestack: { w: S.cratestack.w - 4, y: 0 },
  haybale: { w: S.haybale.w, y: 1 }, wigshelf: { w: S.wigshelf.w, y: 0 }, legendcase: { w: S.legendcase.w, y: 0 },
  bookcase: { w: S.bookcase.w, y: 0 }, readingdesk: { w: S.readingdesk.w, y: 12 }, bowcase: { w: S.bowcase.w, y: 0 },
};

/** Each room piece's canvas size. */
export const ROOM_DECOR_SIZE: Record<RoomDecorKind, { w: number; h: number }> = S;
