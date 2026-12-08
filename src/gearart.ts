import { fillRect, newGrid, type Grid } from './grid';
import type { GearKind } from './gear';

/* ============================================================
   GEAR ART
   Each gear tier's icon (#791): a glyph on the 12x12 tile every
   item icon shares (#910), or bare on the floor (#1065). Every tier
   wears its own glyph — not a palette swap of one shared shape —
   and the glyphs grow with the level: the lowest tiers draw small
   (the first armour tiers are 8x8), the rest fill the 10x10, and
   the magic tiers (Lv.50 and up) carry effects on their pixels.
   The slot sets the silhouette family: a weapon is a single
   crossbow on the diagonal (#1143), though the archer herself still
   carries a pair; armour is a light courtly tabard. The tier sets
   its own geometry, its colours and its detail (#1390).
   Baked to PNG with the rest of the scenery (artsheets.ts: gear/<name>).
   Shared characters: o outline, s/S stock or cloth and its shade,
   m/M metal or prod and its shade, y trim, a the tier's accent.
   ============================================================ */

/** The tile an icon sits in, frame included. */
export const GEAR_TILE = 12;

const OUT = '#0d1424';

export interface GearTier { rows: string[]; pal: Record<string, string>; marks?: [number, number, string][] }

/** Every tier's icon, by name (gear.ts GEAR_LADDER). */
export const GEAR_ART: Record<GearKind, Record<string, GearTier>> = {
  weapon: {
    // Lv.1: a crude repeater — a worn, chipped iron prod.
    'Repeaters': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#c8944a', S: '#8a5f2a', m: '#9a8468', M: '#6a5438' },
      marks: [[0, 4, '.'], [0, 5, '.'], [4, 7, '.'], [4, 8, '.']], // broken at both limb ends
    },
    // Lv.5: a proper humble crossbow, plus its spanning crank in brass.
    'Spanners': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#a87a40', S: '#6a4a24', m: '#9aa6b8', M: '#5a6474', a: '#f0c040' },
      marks: [[5, 3, 'a'], [6, 3, 'a'], [5, 4, 'a'], [6, 4, 'a']], // the spanning crank, brass and visible
    },
    // Lv.10: all wood — stave limbs instead of metal, no iron at all.
    'Twinstaves': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#e0c890', S: '#a8905a', m: '#a8905a', M: '#7a5a3a' },
    },
    // Lv.15: wood bound with wind-teal lace; the knots are the tell.
    'Windlaces': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#c8944a', S: '#8a5f2a', m: '#6ad8c0', M: '#2a9a88', a: '#aef4e4' },
      marks: [[7, 2, 'a'], [7, 3, 'a'], [6, 5, 'a']],
    },
    // Lv.20: a heavy steel prod and a bolt rail laid along the stock.
    'Bolters': {
      rows: [
        '.......oo.',
        '......oaSo',
        '......oaSo',
        '.o...osSo.',
        'oMmo.osSo.',
        'oMMmosSo..',
        '.oMMsSo...',
        '.osMMo....',
        '..ooMo....',
        '....oo....',
      ],
      pal: { o: OUT, s: '#5a3a24', S: '#3a2414', m: '#7a8494', M: '#4a5262', a: '#dfe8f4' },
      marks: [[3, 4, '.'], [2, 7, '.']], // the prod is worn and notched, not a solid bar
    },
    // Lv.25: gunmetal and a charged prod; the streak is lightning.
    'Storm Repeaters': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o....osSo',
        'omo...osSo',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#4a5a7a', S: '#2e3a54', m: '#c8d4e8', M: '#7a8aa8', a: '#8af0ff' },
      marks: [[2, 0, 'a'], [1, 1, 'a'], [2, 1, 'a'], [1, 2, 'a'], [0, 4, 'a'], [3, 8, 'a']], // the bolt floats clear of the prod; the tips charge
    },
    // Lv.30: dark steel with a needle-thin prod; only the tips glint.
    'Needleworks': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#8a94a4', S: '#5a6474', m: '#e8eef8', M: '#b8c4d4', a: '#f0c040' },
      marks: [[0, 4, 'a'], [4, 9, 'a']],
    },
    // Lv.35: a long prod on a long stock, inlaid with gold.
    'Longshots': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        'o....osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#2e1c14', S: '#1a100a', m: '#9aa6b8', M: '#5a6474', a: '#f0c040' },
      marks: [[1, 4, 'a'], [3, 6, 'a'], [6, 2, 'a']],
    },
    // Lv.40: pale silver; the air curls around it.
    'Zephyrs': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#dfe8f2', S: '#b8c8dc', m: '#bfe8f4', M: '#8ec8dc', a: '#f4fcff' },
      marks: [[1, 2, 'a'], [2, 1, 'a'], [8, 1, 'a'], [0, 6, 'a']],
    },
    // Lv.45: silver and gale; the curls double.
    'Gale Repeaters': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#4a5c78', S: '#2e3c54', m: '#dfe8f4', M: '#a8c0d8', a: '#f4fcff' },
      marks: [[1, 1, 'a'], [2, 0, 'a'], [0, 2, 'a'], [8, 0, 'a'], [7, 1, 'a'], [0, 6, 'a'], [1, 7, 'a']],
    },
    // Lv.50: storm-forged; the charge crackles off the prod.
    'Tempests': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#2e3a5e', S: '#1a2440', m: '#9fb4d8', M: '#5a7aa8', a: '#8af0ff' },
      marks: [[3, 5, 'a'], [4, 4, 'a'], [5, 3, 'a'], [0, 4, 'a'], [3, 8, 'a'], [1, 6, 'a']],
    },
    // Lv.55: night-forged; stars trail off the prod like a fall.
    'Starfalls': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#2a3a6a', S: '#1a2450', m: '#8a9ad8', M: '#4a5a9a', a: '#ffe98a' },
      marks: [[0, 7, 'a'], [1, 6, 'a'], [2, 5, 'a'], [0, 5, 'a'], [2, 7, 'a'], [1, 8, 'a']],
    },
    // Lv.60: dawn-forged. Aurora ribbons wind round the stock.
    'Auroras': {
      rows: [
        '.......oo.',
        '......osSo',
        '......osSo',
        '.o...osSo.',
        'omo.osSo..',
        'oMmosSo...',
        '.oMsSo....',
        '.osMmo....',
        '..ooMmo...',
        '....oo....',
      ],
      pal: { o: OUT, s: '#2a3a4a', S: '#1a2a38', m: '#bfe8d8', M: '#7ac0a8', a: '#7cf0b0', k: '#f08ae0' },
      marks: [[6, 1, 'k'], [6, 2, 'a'], [6, 3, 'k'], [5, 4, 'a'], [5, 5, 'k'], [4, 6, 'a'], [4, 7, 'k'], [3, 8, 'a']],
    },
  },
  armor: {
    // Lv.1: plain linen, drawn small.
    'Linen Tabard': {
      rows: [
        '.o....o.',
        '.oyyooy.',
        '.otttto.',
        '.otttto.',
        '..otto..',
        '..otto..',
        '..otto..',
        '..oooo..',
      ],
      pal: { o: OUT, t: '#e8e0cc', T: '#b8ac90', y: '#b8ac90' },
    },
    // Lv.5: court blue with cream trim.
    'Court Surcoat': {
      rows: [
        '.o....o.',
        '.oyyooy.',
        '.otttto.',
        '.otttto.',
        '..otto..',
        '..otto..',
        '..otto..',
        '..oooo..',
      ],
      pal: { o: OUT, t: '#3a6ab8', T: '#24467e', y: '#e8e0cc' },
    },
    // Lv.10: a woven band across the chest, sleeves flared.
    'Woven Mantle': {
      rows: [
        '.o.....o.',
        '.oyyooyo.',
        '.ottttto.',
        '.oTtttTo.',
        '..ottto..',
        '..ottaTo.',
        '..ottto..',
        '..oyyyo..',
        '..ooooo..',
      ],
      pal: { o: OUT, t: '#5a8a4a', T: '#3a6230', y: '#c8944a' },
      marks: [[3, 4, 'y'], [4, 4, 'y'], [5, 4, 'y']],
    },
    // Lv.15: violet, with one glowing rune on the chest.
    'Runed Tabard': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#4a3a7a', T: '#2e2454', y: '#9aa6b8', a: '#6ad8c0' },
      marks: [[4, 4, 'a'], [5, 5, 'a'], [4, 6, 'a']],
    },
    // Lv.20: cream and gold, trimmed top to hem.
    'Gilded Raiment': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#e8e0cc', T: '#b8ac90', y: '#f0c040' },
    },
    // Lv.25: sovereign red, a gold sash over the shoulder.
    'Sovereign Surcoat': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#a8283a', T: '#701824', y: '#f0c040', a: '#ffe98a' },
      marks: [[3, 3, 'a'], [4, 4, 'a'], [5, 5, 'a'], [6, 6, 'a']],
    },
    // Lv.30: royal purple, a crown worked in gold on the chest.
    'Crown Regalia': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#6a2a8a', T: '#461a5e', y: '#f0c040', a: '#ffe98a' },
      marks: [[4, 4, 'a'], [5, 3, 'a'], [6, 4, 'a']],
    },
    // Lv.35: herald blue, a chevron of gold across the chest.
    'Heraldic Surcoat': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#2a4a8a', T: '#1a3260', y: '#c8d4e8', a: '#f0c040' },
      marks: [[3, 5, 'a'], [4, 4, 'a'], [5, 5, 'a'], [6, 4, 'a'], [7, 5, 'a']],
    },
    // Lv.40: ermine — white fur with its tails, a grey hood.
    'Ermine Mantle': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#f4f2ea', T: '#c8c4b8', y: '#8a8a94' },
      marks: [[3, 5, 'o'], [6, 5, 'o'], [4, 7, 'o'], [6, 7, 'o']],
    },
    // Lv.45: imperial purple, an orb and its highlight on the chest.
    'Imperial Robe': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#5a2a8a', T: '#3a1a5e', y: '#f0c040', a: '#ffd84a' },
      marks: [[5, 4, 'a'], [5, 5, 'a'], [4, 5, 'a']],
    },
    // Lv.50: ceremonial red, braid worked in gold over the hem.
    'Ceremonial Raiment': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#8a1a2a', T: '#5a1018', y: '#f0c040', a: '#ffe98a' },
      marks: [[3, 6, 'a'], [4, 6, 'y'], [5, 6, 'a'], [3, 7, 'a'], [4, 7, 'y'], [5, 7, 'a']],
    },
    // Lv.55: a night sky, worn; stars pinned across the cloth.
    'Celestial Mantle': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#1a2a5a', T: '#101a3a', y: '#c8d4e8', a: '#ffe98a' },
      marks: [[3, 3, 'a'], [6, 3, 'a'], [4, 5, 'a'], [6, 6, 'a'], [3, 7, 'a'], [5, 4, 'a']],
    },
    // Lv.60: radiant — white and gold, and the light spills past the frame.
    'Radiant Surcoat': {
      rows: [
        '..oo..oo..',
        '.oyyooyyo.',
        'otttyyttTo',
        'ottttttTto',
        'oTttttTtTo',
        '..otttTo..',
        '..ottaTo..',
        '..otttTo..',
        '..oyyyyo..',
        '..oooooo..',
      ],
      pal: { o: OUT, t: '#fff6d8', T: '#e8d8a0', y: '#ffd84a', a: '#ffe98a' },
      marks: [[2, 0, 'a'], [5, 0, 'a'], [8, 0, 'a'], [0, 3, 'a'], [9, 3, 'a'], [0, 6, 'a'], [9, 6, 'a'], [5, 4, 'a']],
    },
  },
};

/** A tier's glyph with its detail marked in. */
const tierRows = (t: GearTier): string[] => {
  const g = t.rows.map((r) => [...r]);
  for (const [x, y, ch] of t.marks ?? []) if (g[y]) g[y][x] = ch;
  return g.map((r) => r.join(''));
};

/** A gear tier's icon as pixels: centred on the shared 12x12 frame, or the
 *  bare glyph when `bare` (loot on the floor). */
export function gearGrid(kind: GearKind, name: string, bare = false): Grid {
  const t = GEAR_ART[kind][name], rows = tierRows(t);
  const size = bare ? rows[0].length : GEAR_TILE;
  const g = newGrid(size, size);
  if (!bare) {
    // the frame: a 1px border with its corners cut, a white tile inside (as miscart.ts)
    for (let r = 0; r < GEAR_TILE; r++) {
      const corner = r === 0 || r === GEAR_TILE - 1 ? 1 : 0;
      fillRect(g, corner, r, GEAR_TILE - 2 * corner, 1, '#000');
    }
    fillRect(g, 1, 1, GEAR_TILE - 2, GEAR_TILE - 2, '#fff');
  }
  const pad = bare ? 0 : (GEAR_TILE - rows[0].length) / 2;
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (t.pal[ch]) fillRect(g, x + pad, y + pad, 1, 1, t.pal[ch]); }));
  return g;
}