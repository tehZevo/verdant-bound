import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   MOB SHOT ART (#889)
   What the enemies' real attacks put in the air (mobattack.ts): the
   Bee's sting, a dart drawn facing right (turned along its flight when
   drawn); the Poison Frog's glob of spit, wobbling in two frames; and a
   puff of the Toadstool's spores, two frames, a cloud of them drawn
   over its dome. The Giant Hawk's (#942): the wing beat's gust, two
   frames of wind curling the way it flies with a loose feather; and its
   cyclone, a funnel of wind whirling grit and feathers, four frames.
   The Giant Clockwork Golem's (#1481): its gear shot, a heavy brass gear
   turning through four frames.
   Baked to PNG with the rest of the scenery (artsheets.ts: mobshot/sting,
   mobshot/spit/<frame>, mobshot/spores/<frame>, mobshot/gust/<frame>,
   mobshot/cyclone/<frame>, mobshot/gear/<frame>).
   ============================================================ */

const STING = [
  '.oo....',
  'oyyYkkk',
  '.oo....',
];
const STING_PAL = { o: '#2a2010', y: '#f0c030', Y: '#b88a18', k: '#1a1010' };

const SPIT = [[
  '.ooo.',
  'olgGo',
  'ogggo',
  'oGgGo',
  '.ooo.',
], [
  '......',
  '.oooo.',
  'olggGo',
  'oGggGo',
  '.oooo.',
  '......',
]];
const SPIT_PAL = { o: '#1a3a10', l: '#e8ffb0', g: '#8ad040', G: '#4a8a20' };

const SPORES = [[
  '..ppp....',
  '.pPPPp.s.',
  'pPPsPPp..',
  'pPPPPPp.s',
  '.pPPPp...',
  '..ppp..s.',
], [
  '...ppp...',
  '.spPPPp..',
  '.pPPPsPp.',
  '.pPPPPPp.',
  's.pPPPp..',
  '...ppp.s.',
]];
const SPORES_PAL = { p: '#c8a8d8a0', P: '#e8d0f0c0', s: '#f8f0a0' };

const GUST = [[
  '....oo.......',
  '.....oWo.....',
  '......owWo...',
  '..ooo..owWo..',
  '...oWWo.owWo.',
  '....owWo.oWo.',
  'f....oWWooWWo',
  'Ff..owWo.oWo.',
  '.fFoWWo.owWo.',
  '..ooo..owWo..',
  '......owWo...',
  '.....oWo.....',
  '....oo.......',
], [
  '.....oo......',
  '......oWo....',
  '...o...owWo..',
  '...oWo..owWo.',
  '....owWo.oWo.',
  '.....owWooWWo',
  '.f....oWWoWWo',
  'fF...owWooWWo',
  '.Ff.owWo.oWo.',
  '...oWo..owWo.',
  '...o...owWo..',
  '......oWo....',
  '.....oo......',
]];
const GUST_PAL = { o: '#5a7a94', w: '#b8d4ec', W: '#f4faff', f: '#8a5a34', F: '#e8dcc8' };

/** The cyclone's size (px): a funnel wide at the top, a wandering tip below. */
export const CYCLONE_W = 30, CYCLONE_H = 44;
const CYCLONE_FRAMES = 4;
/** Its wind: the outline of each band, the bands themselves (bright, then
 *  dimmer), the faint haze between them, and the grit and feathers it carries. */
const WIND = { edge: '#4e6274d0', bright: '#f4f8fcf0', dim: '#c0d2e0d0', haze: '#b0c4d450' };
const ROCK = '#6a4c30', FEATHER = '#8a5a34', QUILL = '#e8dcc8';

/** One frame of the cyclone: streaks of wind wrapping round a funnel,
 *  climbing a step each frame, its tip swaying, grit circling it. */
function cycloneGrid(f: number): Grid {
  const g = newGrid(CYCLONE_W, CYCLONE_H), turn = (f / CYCLONE_FRAMES) * Math.PI * 2;
  const centre = (y: number): number => {
    const t = y / (CYCLONE_H - 1);
    return CYCLONE_W / 2 - 0.5 + Math.sin(t * 4 - turn) * 2.5 * t;
  };
  const halfW = (y: number): number => 13 - 6 * (y / (CYCLONE_H - 1)) + Math.sin(y * 0.9 + turn) * 0.8;
  for (let y = 0; y < CYCLONE_H; y++) {
    const cx = centre(y), hw = halfW(y);
    const lo = Math.round(cx - hw), hi = Math.round(cx + hw);
    for (let x = lo; x <= hi; x++) {
      // streaks a few rows apart, tilted as they wrap round the front
      const u = (x - cx) / hw, v = y + f + u * 2;
      const k = ((Math.floor(v) % 4) + 4) % 4;
      const col = k === 0 ? WIND.bright : k === 1 ? WIND.dim : WIND.haze;
      fillRect(g, x, y, 1, 1, (x === lo || x === hi) && k < 2 ? WIND.edge : col);
    }
  }
  // grit and feathers, each circling at its own height
  [[8, ROCK], [20, FEATHER], [31, ROCK]].forEach(([y, col], k) => {
    const yy = y as number, a = turn + k * 2.1;
    const x = Math.round(centre(yy) + Math.cos(a) * (halfW(yy) + 1));
    if (col === FEATHER) { fillRect(g, x - 1, yy, 2, 1, FEATHER); fillRect(g, x + 1, yy, 1, 1, QUILL); }
    else fillRect(g, x, yy, 2, 2, col as string);
  });
  return g;
}

/** The gear: its size (px, odd so it has a centre pixel), its teeth, and
 *  the frames it turns through one tooth's width in. */
export const GEAR_SIZE = 17;
const GEAR_TEETH = 8, GEAR_FRAMES = 4;
/** Its brass (lit, body, shade), its dark outline and the hole through its hub. */
const BRASS = { lit: '#f4dc8a', body: '#d8b050', shade: '#8a6a28', edge: '#3a2a10', hole: '#1a1208' };

/** One frame of the gear: teeth round a rim, a ring of spokes' gaps
 *  inside it, and its hub, turned a quarter tooth further each frame. Lit
 *  from the top left, shaded bottom right. */
function cogShotGrid(f: number): Grid {
  const g = newGrid(GEAR_SIZE, GEAR_SIZE), c = (GEAR_SIZE - 1) / 2;
  const turn = (f / GEAR_FRAMES) * ((Math.PI * 2) / GEAR_TEETH);
  for (let y = 0; y < GEAR_SIZE; y++) {
    for (let x = 0; x < GEAR_SIZE; x++) {
      const dx = x - c, dy = y - c, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) - turn;
      // a tooth where the angle is in the first half of its pitch
      const tooth = ((a / ((Math.PI * 2) / GEAR_TEETH)) % 1 + 1) % 1 < 0.5;
      const outer = tooth ? 8.4 : 6.4;
      if (r > outer) continue;
      // the holes between the spokes, turning with the rest
      const gap = r > 3 && r < 5 && ((((a + Math.PI / 4) / (Math.PI / 2)) % 1 + 1) % 1) > 0.6;
      let col = r > outer - 1 ? BRASS.edge : r < 1.2 ? BRASS.hole : r < 2.6 ? BRASS.shade : BRASS.body;
      if (gap) col = BRASS.hole;
      else if (col === BRASS.body && dx + dy < -5) col = BRASS.lit;
      else if (col === BRASS.body && dx + dy > 5) col = BRASS.shade;
      fillRect(g, x, y, 1, 1, col);
    }
  }
  return g;
}

/** Rows of palette keys as pixels ('.' clear). */
function paint(rows: string[], pal: Record<string, string>): Grid {
  const g = newGrid(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) fillRect(g, x, y, 1, 1, pal[ch]); }));
  return g;
}

/** Frames of the spit's wobble and the spores' drift. */
export const SPIT_FRAMES = SPIT.length, SPORE_FRAMES = SPORES.length, GUST_FRAMES = GUST.length;
export { CYCLONE_FRAMES, GEAR_FRAMES };

export const stingGrid = (): Grid => paint(STING, STING_PAL);
export const spitGrid = (f: number): Grid => paint(SPIT[f], SPIT_PAL);
export const sporesGrid = (f: number): Grid => paint(SPORES[f], SPORES_PAL);
export const gustGrid = (f: number): Grid => paint(GUST[f], GUST_PAL);
export { cycloneGrid, cogShotGrid };
