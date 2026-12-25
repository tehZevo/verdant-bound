import { hash, ropeEndLink, ropeKnot, ropeTassel, ropeTasselTop, ropeTuft, TOP_Y, type Paint, type Tileset } from '../tilekit';

/* ============================================================
   FRONTIER TILESETS: the branches off the main roads.
   Ember Wastes (scorched lava rock), Old Keep (castle masonry),
   Chapel Spire (pale limestone and stained glass), Sky Reef (coral
   grown on cloud stone), Frozen Summit (packed snow over blue ice),
   Toy Block Towers (interlocking plastic bricks), Dragon Den (dark rock
   veined with gold, the hoard spilling over it), Keep Undercroft (damp
   rubble vaults under Banneret Keep).
   ============================================================ */

/** A hanging icicle or drip: `len` px long, tapering to a point. */
const drip = (p: Paint, x: number, len: number, col: string, tip: string): void => {
  p(x - 1, 0, col, 3, Math.ceil(len / 3)); p(x, 0, col, 1, len - 1); p(x, len - 1, tip);
};

/* ---------------- Ember Wastes: cracked basalt with glowing lava veins, ash on top ---------------- */
const wastes: Tileset = {
  name: 'Ember Wastes',
  sky: ['#1a0a0a', '#4a160e', '#a8401a'],
  fill(x, y, v) {
    // cracked plates of basalt; the cracks glow where they run deep
    const crack = (x + Math.round(3 * Math.sin(y * 0.6 + v)) + v * 3) % 9 === 0 || (y + Math.round(2 * Math.sin(x * 0.5 + v * 2))) % 11 === 0;
    if (crack) return y > 8 && hash(x, y, v + 200) < 0.3 ? '#e85a14' : '#160c0a';
    if (hash(x, y, v + 201) < 0.008) return '#ffb040'; // an ember caught in the rock
    return (x >> 2) % 2 === (y >> 2) % 2 ? '#2e2220' : '#3a2a26';
  },
  surface(x, d, v) {
    // a crust of grey ash over a scorched band
    if (d === 0) return '#8a7a74';
    if (d === 1) return hash(x, v, 202) < 0.2 ? '#6a5a54' : '#a89890';
    if (d === 2) return '#4a3a34';
    if (d === 3 && (x + v) % 6 === 0) return '#ff7a1a';
    return null;
  },
  edge: { outer: '#0a0404', inner: '#1e1412', surfOuter: '#3a2a26', surfInner: '#8a7a74', style: 'chip', r: 2 },
  top(p, v, w, e) {
    const y = TOP_Y;
    if (w) p(0, y, '#6a5a54', 2, 2);
    if (e) p(18, y, '#6a5a54', 2, 2);
    if (v === 1) { // a smouldering vent
      p(7, y - 2, '#3a2a26', 6, 2); p(8, y - 3, '#3a2a26', 4, 1); p(9, y - 3, '#ff7a1a', 2, 1);
      p(9, y - 6, '#5a4a44', 1, 2); p(10, y - 8, '#4a3a34', 1, 2);
    }
    if (v === 2) { // a charred stump
      p(12, y - 5, '#1e1412', 3, 5); p(11, y - 1, '#1e1412', 5, 1); p(13, y - 4, '#ff7a1a'); p(12, y - 6, '#1e1412');
    }
    if (v === 3) { p(5, y - 2, '#ffb040', 1, 1); p(4, y - 1, '#ff7a1a', 3, 1); } // a glowing coal
  },
  glow: [1, 3],
  bottom(p, v) {
    // molten drips with bright tips
    for (let i = 0; i < 1 + (v >> 1); i++) drip(p, 3 + Math.floor(hash(i, v, 203) * 10), 3 + Math.floor(hash(v, i, 204) * 5), '#a8401a', '#ffd070');
  },
  rope(p) { // a scorched chain
    for (let y = 0; y < 16; y += 4) { p(7, y, '#4a3a34', 2, 3); p(7, y + 1, '#8a7a74', 1, 1); }
  },
  ropeEnd(p) { // a last ember in the link
    ropeEndLink(p, '#4a3a34', '#8a7a74', '#2a1e1a'); p(10, 13, '#ff8a3a');
  },
  ladder(p) { // iron rails, rungs glowing with heat
    p(3, 0, '#2e2220', 2, 16); p(11, 0, '#2e2220', 2, 16);
    p(5, 7, '#a8401a', 6, 2); p(5, 7, '#ff9a40', 6, 1);
  },
};

/* ---------------- Old Keep: grey ashlar blocks, mossy battlements, banners ---------------- */
const keep: Tileset = {
  name: 'Old Keep',
  sky: ['#1e2430', '#3a4458', '#6a7488'],
  fill(x, y, v) {
    // staggered courses of big dressed blocks (16x8) with dark mortar, each
    // block lit along its top and shaded along its foot
    const row = y >> 3, off = row % 2 ? 8 : 0, bx = (x + off) % 16, by = y % 8;
    if (by === 7 || bx === 15) return '#2a2c34';
    // rounded blocks: the corner pixels go to mortar, the ones beside them shade in
    const cx = bx === 0 || bx === 14, cy = by === 0 || by === 6;
    if (cx && cy) return '#2a2c34';
    if ((bx === 1 || bx === 13) && cy || cx && (by === 1 || by === 5)) return by < 3 && bx < 8 ? '#7e8294' : '#4e5262';
    const block = ((x + off) >> 4) + row * 3 + v;
    if (by === 0 || bx === 0) return '#7e8294'; // lit along the top and left
    if (by === 6 || bx === 14) return '#54586a'; // shaded along the foot and right
    if (hash(x, y, v + 210) < 0.04) return '#4e5262'; // a chip
    if (v === 2 && row === 1 && bx < 3) return '#4a6a3a'; // moss in a joint
    return ['#6a6e7c', '#62667a', '#70748a', '#5e6272'][block & 3];
  },
  surface(x, d) {
    // a worn flagstone walk
    if (d === 0) return '#a8acb8';
    if (d === 1) return x % 6 === 5 ? '#4e5262' : '#8a8e9c';
    if (d === 2) return '#4e5262';
    return null;
  },
  edge: { outer: '#14161c', inner: '#2a2c34', light: '#8a8e9c', surfOuter: '#2a2c34', surfInner: '#a8acb8', style: 'bevel', r: 2 },
  top(p, v, w, e) {
    const y = TOP_Y;
    if (w) { p(0, y - 3, '#6a6e7c', 4, 3); p(0, y - 3, '#a8acb8', 4, 1); } // a merlon
    if (e) { p(16, y - 3, '#6a6e7c', 4, 3); p(16, y - 3, '#a8acb8', 4, 1); }
    if (v === 1) { // a banner on a pole
      p(8, y - 10, '#4a3a2a', 1, 10); p(9, y - 9, '#a83a3a', 4, 5); p(9, y - 5, '#a83a3a', 1, 1); p(12, y - 5, '#a83a3a', 1, 1);
      p(10, y - 8, '#f0d060', 2, 2);
    }
    if (v === 2) { p(4, y - 1, '#4a6a3a', 5, 1); p(5, y - 2, '#5a8a4a', 3, 1); } // a tuft of moss
    if (v === 3) { // a lit brazier
      p(12, y - 3, '#3a3a42', 4, 3); p(13, y - 1, '#2a2c34', 2, 1); p(12, y - 5, '#ff9a40', 4, 2); p(13, y - 6, '#ffe070', 2, 1);
    }
  },
  sway: [1],
  glow: [3],
  bottom(p, v) {
    if (v === 1) { p(6, 0, '#4a6a3a', 1, 5); p(7, 2, '#4a6a3a', 1, 4); p(5, 3, '#5a8a4a', 1, 3); } // hanging ivy
    if (v >= 2) { p(10, 0, '#3a3a42', 1, 3); p(9, 3, '#3a3a42', 3, 1); p(9, 4, '#3a3a42', 1, 2); } // an iron hook
  },
  rope(p) { // a heavy hemp rope
    for (let y = 0; y < 16; y++) { p(7, y, '#8a6a3a', 2, 1); if (y % 3 === 0) p(7 + (y % 2), y, '#b89a5a'); }
  },
  ropeEnd(p) { ropeKnot(p, '#8a6a3a', '#b89a5a', '#5a4424'); },
  ladder(p) { // a timber ladder
    p(3, 0, '#6a4a2a', 2, 16); p(11, 0, '#6a4a2a', 2, 16); p(3, 0, '#8a6a3a', 1, 16); p(11, 0, '#8a6a3a', 1, 16);
    p(5, 7, '#4a3a2a', 6, 2); p(5, 7, '#8a6a3a', 6, 1);
  },
};

/* ---------------- Chapel Spire: pale limestone, gilt trim, stained-glass rounds ---------------- */
const GLASS = ['#d83a5a', '#3a7ad8', '#f0c040', '#3ab87a'];
const chapel: Tileset = {
  name: 'Chapel Spire',
  sky: ['#2a2450', '#6a5a9a', '#e8c8a8'],
  fill(x, y, v) {
    // a rose window on some blocks
    if (v === 1 || v === 5) {
      const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy);
      if (r < 6) {
        if (r > 5 || Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6) return '#b89a4a'; // the lead
        return GLASS[(Math.floor((Math.atan2(dy, dx) + Math.PI) / (Math.PI / 2)) + v) & 3];
      }
    }
    // large smooth blocks
    if (y % 8 === 7 || (x + (y >> 3) * 6) % 12 === 11) return '#a89c8c';
    return hash(x, y, v + 220) < 0.03 ? '#c8bcac' : y < 8 ? '#e0d8cc' : '#d8d0c2';
  },
  surface(x, d) {
    // a gilt-edged marble walk
    if (d === 0) return '#fff8e8';
    if (d === 1) return '#f0c860';
    if (d === 2) return x % 4 === 0 ? '#c89a3a' : '#e8e0d4';
    if (d === 3) return '#a89c8c';
    return null;
  },
  edge: { outer: '#4a4038', inner: '#8a7e70', light: '#fff8e8', surfOuter: '#a8803a', surfInner: '#f0c860', style: 'bevel', r: 0 },
  top(p, v, w, e) {
    const y = TOP_Y;
    if (w) { p(1, y - 2, '#e0d8cc', 2, 2); p(1, y - 3, '#f0c860', 2, 1); }
    if (e) { p(17, y - 2, '#e0d8cc', 2, 2); p(17, y - 3, '#f0c860', 2, 1); }
    if (v === 1) { // a candle stand
      p(9, y - 2, '#c89a3a', 3, 2); p(10, y - 6, '#fff8e8', 1, 4); p(10, y - 8, '#ffe070', 1, 2); p(10, y - 9, '#ffffff');
    }
    if (v === 2) { // a little bell on a frame
      p(5, y - 8, '#8a6a3a', 1, 8); p(10, y - 8, '#8a6a3a', 1, 8); p(5, y - 8, '#8a6a3a', 6, 1);
      p(7, y - 7, '#f0c860', 2, 1); p(6, y - 6, '#f0c860', 4, 2); p(7, y - 4, '#8a6a3a');
    }
    if (v === 3) { p(13, y - 3, '#3ab87a', 1, 3); p(12, y - 4, '#ffffff', 3, 1); p(13, y - 5, '#fff0a0'); } // a white lily
  },
  sway: [3],
  glow: [1],
  bottom(p, v) {
    if (v < 2) return;
    // a censer on a gold chain
    const x = v === 2 ? 6 : 10;
    p(x, 0, '#c89a3a', 1, 5); p(x - 1, 5, '#f0c860', 3, 2); p(x, 7, '#a8803a');
  },
  rope(p) { // a bell rope, red with a gold tassel
    p(7, 0, '#a83a3a', 2, 16); p(8, 0, '#d85a5a', 1, 16);
    p(7, 12, '#f0c860', 2, 2);
  },
  ropeEnd(p) { ropeTassel(p, '#f0c860', '#fff0b0', '#d85a5a', '#a83a3a'); },
  ropeTop(p) { ropeTasselTop(p, '#f0c860', '#fff0b0'); },
  ladder(p) { // polished oak with brass caps
    p(3, 0, '#8a5a2a', 2, 16); p(11, 0, '#8a5a2a', 2, 16);
    p(5, 7, '#f0c860', 6, 2); p(5, 7, '#fff0b0', 6, 1);
  },
};

/* ---------------- Sky Reef: cloud stone grown over with coral ---------------- */
const reef: Tileset = {
  name: 'Sky Reef',
  sky: ['#3a8ad8', '#7ac0f0', '#d8f0ff'],
  fill(x, y, v) {
    // soft billows of cloud stone, pocked with holes
    const t = Math.sin(x * 0.7 + v) + Math.sin(y * 0.6 + v * 2) + Math.sin((x + y) * 0.4);
    if (t > 2.1) return '#9ab8d8'; // a pocket
    if (v === 3 && (x - 10) ** 2 + (y - 9) ** 2 <= 4) return (x - 10) + (y - 9) < 0 ? '#ffb0c8' : '#e87a9a'; // a coral polyp
    return t > 0.8 ? '#e8f4ff' : t > -0.8 ? '#d0e4f8' : '#bcd4f0';
  },
  surface(x, d, v) {
    // a crust of pink and teal coral, frilled into the cloud
    if (d === 0) return (x + v) % 5 < 3 ? '#ff9ab8' : '#5ad8c8';
    if (d === 1) return (x + v) % 5 < 3 ? '#e8708e' : '#2ab0a0';
    const k = (x * 3 + v) % 7, depth = k < 2 ? 2 : k < 4 ? 1 : 0;
    if (d <= 1 + depth) return '#c85a78';
    return null;
  },
  edge: { outer: '#5a7aa8', inner: '#9ab8d8', surfOuter: '#a84a68', surfInner: '#ff9ab8', style: 'round', r: 4 },
  top(p, v, w, e) {
    const y = TOP_Y;
    if (w) p(0, y, '#ff9ab8', 2, 2);
    if (e) p(18, y, '#5ad8c8', 2, 2);
    if (v === 1) { // a branching coral
      p(8, y - 6, '#ff9ab8', 1, 6); p(6, y - 8, '#ff9ab8', 1, 4); p(7, y - 5, '#ff9ab8', 1, 1);
      p(10, y - 7, '#ff9ab8', 1, 4); p(9, y - 4, '#ff9ab8', 1, 1); p(6, y - 9, '#ffd8e4'); p(10, y - 8, '#ffd8e4'); p(8, y - 7, '#ffd8e4');
    }
    if (v === 2) { // sea fans of teal
      for (let i = 0; i < 4; i++) p(11 + i, y - 2 - i, '#5ad8c8', 1, 2 + i);
      p(12, y - 6, '#b8fff0', 2, 1);
    }
    if (v === 3) { p(4, y - 3, '#f0e8a0', 3, 3); p(5, y - 2, '#ffffff'); } // a pearl in an open shell
  },
  sway: [1, 2],
  bottom(p, v) {
    // wisps of cloud trailing underneath
    for (let i = 0; i < 1 + (v >> 1); i++) {
      const x = 2 + Math.floor(hash(i, v, 230) * 9);
      p(x, 0, '#d0e4f8', 5, 2); p(x + 1, 2, '#bcd4f0', 3, 2);
    }
  },
  rope(p) { // a kelp strand
    for (let y = 0; y < 16; y++) { const s = Math.round(Math.sin(y * Math.PI / 5)); p(7 + s, y, '#2ab0a0', 2, 1); }
    p(8, 5, '#5ad8c8', 2, 1);
  },
  ropeEnd(p) { ropeTuft(p, '#2ab0a0', '#2ab0a0', '#5ad8c8', '#1a7a70'); },
  ladder(p) { // whitewashed driftwood
    p(3, 0, '#e8dcc8', 2, 16); p(11, 0, '#e8dcc8', 2, 16);
    p(5, 7, '#2ab0a0', 6, 2); p(5, 7, '#5ad8c8', 6, 1);
  },
};

/* ---------------- Frozen Summit: packed snow over clear blue ice ---------------- */
const summit: Tileset = {
  name: 'Frozen Summit',
  sky: ['#1a2a4a', '#4a6a9a', '#c8dcf0'],
  fill(x, y, v) {
    // layered glacier ice: bands, bubbles and a frozen crack
    const band = Math.floor((y + 1.5 * Math.sin(x * 0.4 + v)) / 4) & 1;
    if (hash(x, y, v + 240) < 0.025) return '#ffffff'; // a trapped bubble
    if (v === 2 && Math.abs(x - y - 2) === 0 && y > 3 && y < 13) return '#e8f8ff';
    return band ? '#7ab0e0' : '#6aa0d4';
  },
  surface(x, d, v) {
    // a thick snow cap that sags in drifts
    if (d === 0) return '#ffffff';
    const k = (x + v * 3) % 6, depth = k === 0 || k === 5 ? 3 : k === 1 || k === 4 ? 4 : 5;
    if (d < depth) return d === depth - 1 ? '#c8dcf0' : '#f0f6ff';
    return null;
  },
  edge: { outer: '#2a4a7a', inner: '#4a7ab0', surfOuter: '#a8c0dc', surfInner: '#ffffff', style: 'round', r: 3 },
  top(p, v, w, e) {
    const y = TOP_Y;
    if (w) p(0, y - 1, '#ffffff', 3, 2);
    if (e) p(17, y - 1, '#ffffff', 3, 2);
    if (v === 1) { // a snowy fir
      p(9, y - 2, '#4a3a2a', 1, 2);
      for (let i = 0; i < 4; i++) { p(9 - i, y - 3 - (3 - i) * 2, '#2a5a4a', i * 2 + 1, 2); p(9 - i, y - 3 - (3 - i) * 2, '#ffffff', i + 1, 1); }
    }
    if (v === 2) { p(12, y - 3, '#c8e8ff', 2, 3); p(14, y - 5, '#c8e8ff', 1, 5); p(14, y - 5, '#ffffff'); } // ice shards
    if (v === 3) { p(4, y - 2, '#f0f6ff', 5, 2); p(5, y - 3, '#ffffff', 3, 1); } // a snow mound
  },
  glow: [2],
  bottom(p, v) {
    for (let i = 0; i < 1 + (v >> 1); i++) drip(p, 3 + Math.floor(hash(i, v, 241) * 10), 3 + Math.floor(hash(v, i, 242) * 6), '#c8e8ff', '#ffffff'); // icicles
  },
  rope(p) { // a frost-rimed rope
    for (let y = 0; y < 16; y++) { p(7, y, '#8a7a6a', 2, 1); if (y % 4 === 1) p(6, y, '#ffffff', 4, 1); }
  },
  ropeEnd(p) { // rime on the knot
    ropeKnot(p, '#8a7a6a', '#ffffff', '#5a4a3a'); p(5, 7, '#ffffff', 6, 1);
  },
  ladder(p) { // frozen wooden rails
    p(3, 0, '#6a5a4a', 2, 16); p(11, 0, '#6a5a4a', 2, 16); p(3, 0, '#e8f4ff', 1, 16); p(11, 0, '#e8f4ff', 1, 16);
    p(5, 7, '#6a5a4a', 6, 2); p(5, 7, '#ffffff', 6, 1);
  },
};

/* ---------------- Toy Block Towers: a city built of plastic bricks (#693) ----------------
   Each brick is two tiles wide and one tall, the rows staggered by half a
   brick, its colour picked by its place. A block's fill variant says which
   brick colour (0-3) and which half: 0-3 are left halves, 4-7 their mirrors
   (the right halves). Studs stand on the bricks' tops only. */
/** Each brick colour: lit top, plastic, shade. */
export const BRICKS = [
  ['#ff8a7a', '#e0402e', '#a82a1e'], // red
  ['#fff08a', '#f0c020', '#b88a10'], // yellow
  ['#8ac0ff', '#2a6ae0', '#1a44a0'], // blue
  ['#9aec8a', '#38a838', '#24742a'], // green
] as const;
export const SEAM = '#2a2030';
/** A stud's columns in a half brick (two per half, four per brick). */
const studAt = (x: number): boolean => x % 8 >= 2 && x % 8 <= 5;
/** A toy block (a 7px cube with a white letter on its face), sitting on (x, y). */
function letterBlock(p: Paint, x: number, y: number, col: readonly string[], letter: readonly [number, number][]): void {
  p(x, y - 7, SEAM, 7, 7); p(x + 1, y - 6, col[1], 5, 5); p(x + 1, y - 6, col[0], 5, 1);
  for (const [dx, dy] of letter) p(x + 2 + dx, y - 5 + dy, '#ffffff');
}
const LETTER_A: [number, number][] = [[1, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2], [0, 3], [2, 3]];
const LETTER_B: [number, number][] = [[0, 0], [1, 0], [0, 1], [2, 1], [0, 2], [1, 2], [0, 3], [1, 3], [2, 3]];
const toy: Tileset = {
  name: 'Toy Block Towers',
  sky: ['#bfe0ff', '#e8d8ff', '#ffe0ec'],
  blockAt(tx, ty) {
    const half = (tx + (ty & 1)) & 1, brick = (tx + (ty & 1)) >> 1;
    return Math.floor(hash(brick, ty, 140) * 4) + half * 4;
  },
  fill(x, y, v) {
    // a left half brick (the right half is it mirrored): the seam down its end
    // and along its bottom, lit along its top, shaded above the seam
    if (x === 0 || y === 15) return SEAM;
    const [lit, plastic, shade] = BRICKS[v];
    return y === 0 ? lit : y === 14 ? shade : plastic;
  },
  surface(x, d, v) {
    // studs standing two rows proud of the brick's lit top face, each lit on
    // its top row and shaded down its right; dark gaps between them
    const [lit, plastic, shade] = BRICKS[v];
    if (d === 2) return lit;
    if (d > 2) return null;
    if (!studAt(x)) return SEAM;
    return d === 0 ? lit : x % 8 === 5 ? shade : plastic;
  },
  edge: { outer: SEAM, inner: '#4a3a58', light: '#6a5a7a', style: 'bevel', r: 0 },
  top(p, v, w, e) {
    const y = TOP_Y;
    void w; void e;
    if (v === 1) { letterBlock(p, 4, y, BRICKS[0], LETTER_A); letterBlock(p, 11, y, BRICKS[2], LETTER_B); } // two letter blocks
    else if (v === 2) { // a wind-up key, standing on its shaft
      p(9, y - 4, '#a8a8b8', 2, 4); p(6, y - 9, '#d8b050', 3, 5); p(11, y - 9, '#d8b050', 3, 5); p(9, y - 7, '#d8b050', 2, 2);
      p(6, y - 9, '#f8e090', 1, 5); p(11, y - 9, '#f8e090', 1, 5);
    } else if (v === 3) { // a candy-striped pole with a ball on top
      for (let i = 0; i < 7; i++) p(13, y - 1 - i, i % 3 === 0 ? '#e0402e' : '#ffffff', 2, 1);
      p(12, y - 10, '#f0c020', 4, 3); p(12, y - 10, '#fff08a', 2, 1);
    }
  },
  bottom(p, v) {
    // a string of toy beads hanging under the bricks
    if (v === 0) return;
    const x = 3 + Math.floor(hash(v, 1, 141) * 10), n = Math.min(3, v);
    p(x, 0, '#f0f0f0', 1, 1);
    for (let i = 0; i < n; i++) { const [lit, plastic] = BRICKS[(i + v) % 4]; p(x - 1, 1 + i * 3, plastic, 3, 3); p(x - 1, 1 + i * 3, lit); }
  },
  rope(p) { // a string of beads in every brick colour
    p(7, 0, '#f0f0f0', 1, 16);
    for (let i = 0; i < 4; i++) { const [lit, plastic, shade] = BRICKS[i]; p(6, i * 4, plastic, 3, 3); p(6, i * 4, lit); p(8, i * 4 + 2, shade); }
  },
  ropeEnd(p) { // the string knotted under one big red stopper bead
    const [lit, plastic, shade] = BRICKS[0];
    p(7, 6, '#f0f0f0', 1, 3);
    p(6, 9, plastic, 4, 5); p(5, 10, plastic, 6, 3);
    p(6, 9, lit, 2, 1); p(5, 10, lit); p(10, 10, shade, 1, 3); p(6, 13, shade, 4, 1);
    p(7, 14, '#f0f0f0'); p(8, 15, '#f0f0f0');
  },
  ladder(p) { // a moulded plastic ladder piece
    p(3, 0, '#f0c020', 2, 16); p(11, 0, '#f0c020', 2, 16); p(3, 0, '#fff08a', 1, 16); p(11, 0, '#fff08a', 1, 16);
    for (const y of [3, 11]) { p(5, y, '#e0402e', 6, 2); p(5, y, '#ff8a7a', 6, 1); }
  },
};

/* ---------------- Dragon Den: dark cavern rock veined with gold, the hoard spilling over it (#1661) ---------------- */
const GOLD = '#f0c040', GOLD_LIT = '#fff0a0', GOLD_SHADE = '#a8782a';
/** A coin lying on a top, its rim lit. */
const coin = (p: Paint, x: number, y: number): void => { p(x, y, GOLD, 2, 1); p(x, y, GOLD_LIT); };
const den: Tileset = {
  name: 'Dragon Den',
  sky: ['#0e0a12', '#2a1418', '#6a2a1a'],
  fill(x, y, v) {
    // slabs of dark cavern rock; now and then a short vein of gold runs
    // through one, and claw gouges score another
    if (v === 1 && y > 4 && y < 12 && (x - Math.round(y * 0.5) === 6 || x - Math.round(y * 0.5) === 7)) return y % 3 ? GOLD : GOLD_LIT;
    if (v === 3 && y > 3 && y < 12 && (x - y === 1 || x - y === 4 || x - y === 7)) return '#120c10'; // claw marks
    if (hash(x, y, v + 301) < 0.004) return '#c040f0'; // a glint of gemstone
    return (x >> 2) % 2 === ((y + 2) >> 2) % 2 ? '#2a2026' : '#342830';
  },
  surface(x, d, v) {
    // a scorched crust, coins scattered through its top
    if (d === 0) return (x + v * 5) % 7 === 0 ? GOLD_LIT : '#5a4a48';
    if (d === 1) return (x + v * 5) % 7 === 0 || (x + v * 3) % 11 === 0 ? GOLD : '#4a3a3a';
    if (d === 2) return '#3a2a2c';
    return null;
  },
  edge: { outer: '#08060a', inner: '#1a1218', surfOuter: '#2a2026', surfInner: '#5a4a48', style: 'chip', r: 2 },
  top(p, v, w, e) {
    const y = TOP_Y;
    if (w) coin(p, 1, y - 1);
    if (e) coin(p, 17, y - 1);
    if (v === 1) { // a heap of coins, a goblet on top
      p(4, y - 2, GOLD_SHADE, 10, 2); p(5, y - 3, GOLD, 8, 1); p(7, y - 4, GOLD, 4, 1); p(6, y - 3, GOLD_LIT, 2, 1);
      p(8, y - 8, GOLD, 3, 2); p(9, y - 6, GOLD_SHADE, 1, 2); p(8, y - 8, GOLD_LIT);
    }
    if (v === 2) { // a bleached skull
      p(11, y - 4, '#e8e0d0', 5, 4); p(12, y - 5, '#e8e0d0', 3, 1); p(12, y - 3, '#141018', 1, 1); p(14, y - 3, '#141018', 1, 1); p(12, y - 1, '#a8a090', 3, 1);
    }
    if (v === 3) { coin(p, 4, y - 1); coin(p, 7, y - 1); p(10, y - 2, '#c040f0', 2, 2); p(10, y - 2, '#f0a0ff'); } // spilled coins and a gem
  },
  glow: [1, 3],
  bottom(p, v) {
    // stalactites of dark rock, a few dripping molten gold
    for (let i = 0; i < 1 + (v >> 1); i++) drip(p, 3 + Math.floor(hash(i, v, 302) * 10), 3 + Math.floor(hash(v, i, 303) * 5), '#2a2026', i === 0 && v > 1 ? GOLD : '#4a3a40');
  },
  rope(p) { // a heavy gold chain
    for (let y = 0; y < 16; y += 4) { p(7, y, GOLD_SHADE, 2, 3); p(7, y + 1, GOLD_LIT, 1, 1); }
  },
  ropeEnd(p) { // its last link
    ropeEndLink(p, GOLD_SHADE, GOLD_LIT, '#6a4a1a');
  },
  ladder(p) { // bone rails lashed with gold-wired rungs
    p(3, 0, '#d8d0c0', 2, 16); p(11, 0, '#d8d0c0', 2, 16); p(3, 0, '#f4ecdc', 1, 16); p(11, 0, '#f4ecdc', 1, 16);
    p(5, 7, GOLD_SHADE, 6, 2); p(5, 7, GOLD, 6, 1);
  },
};

/* ---------------- Keep Undercroft: damp rubble vaults, wet flags, drains and chains (#800) ---------------- */
const DAMP = '#4a5048', MORTAR = '#1e221e', SLIME = '#5a7a3a', IRON = '#3a3a42', IRON_LIT = '#6a6a76';
const undercroft: Tileset = {
  name: 'Keep Undercroft',
  sky: ['#0e100e', '#1e221e', '#0a0c0a'],
  fill(x, y, v) {
    // rough rubble courses: small uneven stones, damp and green-streaked low down
    const row = Math.floor(y / 5), off = (row * 7 + v * 3) % 9, sx = (x + off) % 9, sy = y % 5;
    if (sy === 4 || sx === 8) return MORTAR;
    if (sy === 0 && sx < 7) return '#6a7068'; // lit along the top
    if (sx === 7) return '#3a403a';
    const stone = ((x + off) / 9 | 0) + row * 5 + v;
    if (y > 9 && hash(x, y, v + 350) < 0.12) return SLIME; // damp creeping up
    if (hash(x, y, v + 351) < 0.04) return '#3a403a';
    return ['#545a52', DAMP, '#5a6058', '#4e544c'][stone & 3];
  },
  surface(x, d, v) {
    // wet flagstones, a puddle shine here and there
    if (d === 0) return (x + v * 5) % 11 < 3 ? '#8a9aa8' : '#7a8078';
    if (d === 1) return x % 7 === 6 ? MORTAR : '#5e645c';
    if (d === 2) return MORTAR;
    return null;
  },
  edge: { outer: '#0a0c0a', inner: MORTAR, light: '#7a8078', surfOuter: MORTAR, surfInner: '#7a8078', style: 'bevel', r: 2 },
  top(p, v, w, e) {
    const y = TOP_Y;
    if (w) { p(0, y - 1, '#5e645c', 3, 1); }
    if (e) { p(17, y - 1, '#5e645c', 3, 1); }
    if (v === 1) { // a drain grate in the floor, a trickle beside it
      p(6, y, IRON, 6, 1); for (let x = 6; x < 12; x += 2) p(x, y, '#0e100e'); p(13, y - 1, '#8a9aa8', 2, 1);
    }
    if (v === 2) { // an old barrel
      p(6, y - 7, '#5a3e24', 6, 7); p(6, y - 7, '#7a5a34', 6, 1); p(6, y - 5, IRON, 6, 1); p(6, y - 2, IRON, 6, 1); p(7, y - 6, '#8a6a44', 1, 4);
    }
    if (v === 3) { // a candle stub in a wall niche's drip of wax
      p(10, y - 4, '#e8e0c8', 2, 4); p(9, y - 1, '#e8e0c8', 4, 1); p(10, y - 6, '#ff9a40', 2, 2); p(10, y - 7, '#ffe070');
    }
  },
  sway: [],
  glow: [3],
  bottom(p, v) {
    if (v === 1) drip(p, 6, 5, '#5a7a3a', '#8ab85a'); // slime dripping from the vault
    if (v === 2) { p(9, 0, IRON, 1, 6); p(8, 6, IRON, 3, 1); p(8, 7, IRON_LIT, 1, 2); p(10, 7, IRON, 1, 2); } // a shackle on a chain
    if (v === 3) drip(p, 11, 3, '#6a7068', '#8a9aa8'); // a water drip
  },
  rope(p) { // an iron chain
    for (let y = 0; y < 16; y += 4) { p(7, y, IRON, 2, 3); p(7, y, IRON_LIT, 1, 2); p(8, y + 3, '#0e100e'); }
  },
  ropeEnd(p) { ropeEndLink(p, IRON, IRON_LIT, '#1a1a20'); },
  ladder(p) { // iron rungs set into the wall
    p(3, 0, IRON, 2, 16); p(11, 0, IRON, 2, 16); p(3, 0, IRON_LIT, 1, 16); p(11, 0, IRON_LIT, 1, 16);
    p(5, 3, IRON, 6, 1); p(5, 11, IRON, 6, 1); p(5, 3, IRON_LIT, 6, 1);
  },
};

export const FRONTIER: Record<string, Tileset> = {
  'Ember Wastes': wastes, 'Old Keep': keep, 'Chapel Spire': chapel, 'Sky Reef': reef, 'Frozen Summit': summit,
  'Toy Block Towers': toy, 'Dragon Den': den, 'Keep Undercroft': undercroft,
};
