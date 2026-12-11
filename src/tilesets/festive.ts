import { hash, ropeTassel, TOP_Y, type Paint, type Tileset } from '../tilekit';

/* ============================================================
   FESTIVE TILESETS: the Christmas event's own areas (#1580).
   Jollyville: packed snow all the way through — bright, jolly,
   no rock showing anywhere. Candy-cane top pieces, a gift that
   glows, a snowman, a green candy rope with a gold tassel and a
   candy-striped ladder.
   ============================================================ */

/* ---------------- Jollyville: packed snow, bright and jolly ---------------- */

/** A candy cane standing on the surface at (x, y): white with red stripes. */
function candyCane(p: Paint, y: number): void {
  p(8, y - 1, '#eef4fb', 7, 1);                    // a little snow at its foot
  p(8, y - 8, '#ffffff', 4, 1);                    // the hook's top
  p(7, y - 7, '#ffffff', 2, 2);                    // the hook's left end
  p(10, y - 7, '#ffffff', 2, 7);                   // the shaft
  const red = '#e03040';
  p(9, y - 8, red); p(7, y - 5, red);              // stripes on the hook
  p(10, y - 5, red); p(11, y - 4, red);            // and down the shaft
  p(10, y - 3, red); p(11, y - 2, red);
}

/** A present sitting on the surface at (x, y): red, gold ribbon, a bow. */
function gift(p: Paint, y: number): void {
  const box = '#e03040', dark = '#b02030', hi = '#f05a68', gold = '#f8c840';
  p(6, y - 5, box, 9, 5);                          // the box
  p(14, y - 5, dark, 1, 5);                        // shaded side
  p(6, y - 5, hi, 8, 1);                           // lit top
  p(6, y - 3, gold, 9, 1);                         // the ribbon across
  p(10, y - 5, gold, 1, 5);                        // and down
  p(8, y - 6, gold, 2, 1); p(11, y - 6, gold, 2, 1); p(10, y - 6, gold); // the bow
}

/** A snowman standing on the surface at (x, y): top hat, carrot, scarf. */
function snowman(p: Paint, y: number): void {
  const snow = '#f4f8fd', shade = '#d8e4f2', dark = '#2a2a34';
  p(9, y - 10, dark, 3, 2);                        // the hat's crown
  p(8, y - 8, dark, 5, 1);                         // its brim
  p(9, y - 7, snow, 3, 3);                         // the head
  p(11, y - 7, shade, 1, 2);
  p(9, y - 6, dark); p(11, y - 6, dark);           // coal eyes
  p(12, y - 6, '#f08030');                         // the carrot
  p(9, y - 5, '#e03040', 3, 1);                    // a scarf
  p(8, y - 4, snow, 5, 4);                         // the body
  p(8, y - 1, shade, 5, 1);
  p(10, y - 3, dark); p(10, y - 2, dark);          // coal buttons
}

const jolly: Tileset = {
  name: 'Jollyville',
  sky: ['#4a86c8', '#9ac4ec', '#eef8ff'],          // a bright winter's day
  fill(x, y, v) {
    // packed snow all the way down: smooth, cooling with depth, with the odd
    // faint drift seam — Craggy's snow lip over a body of snow, no rock at all
    let col = y < 8 ? '#d8e4f2' : '#ccdaea';
    if (((y + x * 0.4 + v * 3) % 6) < 0.4) col = y < 8 ? '#ccd9e8' : '#c2d0e0';
    return col;
  },
  surface(x, d, v) {
    // Craggy Mountains' packed-snow lip: white on top, cooling down, its
    // lower edge wavy and blue-shadowed. Below it the packed-snow body goes
    // on (see fill) — there is no rock here for it to sit over.
    if (d === 0) return '#ffffff';
    if (d <= 2) return '#eef4fa';
    const lip = 3 + Math.round(1.2 * Math.sin(x * 0.9 + v));
    if (d < lip) return '#dce8f4';
    if (d === lip) return '#a8bcd4';
    return null;
  },
  edge: { outer: '#6a84a8', inner: '#9ab4d4', surfOuter: '#a8bcd4', surfInner: '#eef4fa', style: 'round', r: 2 },
  top(p, v, w, e) {
    const y = TOP_Y;
    // snow drifts pile over exposed ends, as Craggy's do
    if (w) { p(0, y - 1, '#ffffff', 3, 1); p(0, y, '#eef4fa', 2, 2); p(0, y + 2, '#a8bcd4', 1, 1); }
    if (e) { p(17, y - 1, '#ffffff', 3, 1); p(18, y, '#eef4fa', 2, 2); p(19, y + 2, '#a8bcd4', 1, 1); }
    if (v === 1) candyCane(p, y);
    if (v === 2) gift(p, y);
    if (v === 3) snowman(p, y);
  },
  glow: [2],                                        // the present glows
  bottom(p, v) {
    // icicles: thin tapering spikes
    for (let i = 0; i < (v & 1) + 1; i++) {
      const x = 2 + Math.floor(hash(i, v, 95) * 12), len = 3 + Math.floor(hash(v, i, 96) * 6);
      p(x, 0, '#dcecf8', 2, Math.ceil(len / 2)); p(x, 0, '#ffffff', 1, Math.ceil(len / 2));
      p(x, Math.ceil(len / 2), '#b8d4ec', 1, Math.floor(len / 2));
    }
  },
  rope(p) { // a green-and-white candy rope
    for (let y = 0; y < 16; y++) { p(7, y, (y >> 1) % 2 ? '#2e8a4a' : '#f4f8f0'); p(8, y, (y >> 1) % 2 ? '#f4f8f0' : '#1e6a3a'); }
  },
  ropeEnd(p) { ropeTassel(p, '#e8b830', '#fff0a0', '#c89828', '#a87818'); }, // a gold tassel
  ladder(p) { // candy-striped rails with gold rungs
    for (let y = 0; y < 16; y++) { const c = (y >> 1) % 2 ? '#e0402e' : '#f8f4ec'; p(3, y, c, 2, 1); p(11, y, c, 2, 1); }
    for (const y of [3, 11]) { p(5, y, '#e8b830', 6, 2); p(5, y, '#fff0a0', 6, 1); }
  },
};

export const FESTIVE: Record<string, Tileset> = { Jollyville: jolly };
