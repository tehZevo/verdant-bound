import { fillRect, newGrid, type Grid } from './grid';
import type { GearKind } from './gear';

/* ============================================================
   GEAR ART
   Each gear tier's icon (#791): a 10x10 glyph on the 12x12 tile every
   item icon shares (#910), or bare on the floor (#1065). The slot sets
   the silhouette and the tier its colours and one detail:
   - weapons are a single crossbow on the diagonal (#1143), though the
     archer herself still carries a pair;
   - armour is a light courtly tabard, its trim and emblem richer with
     every tier.
   Baked to PNG with the rest of the scenery (artsheets.ts: gear/<name>).
     o outline   s stock   S stock shade   m prod (metal)   M prod shade
     t tunic     T tunic shade   y trim   a an accent (the tier's detail)
   ============================================================ */

/** The tile an icon sits in, frame included. */
export const GEAR_TILE = 12;

const OUT = '#0d1424';

/** One crossbow, seen from above, on the diagonal (#1143): the stock running
 *  from its butt at the top right down to the prod across the bottom left. */
const CROSSBOW = [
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
];

/** The tabard: square shoulders, short sleeves, a collar and a hem in its trim. */
const TABARD = [
  '..oo..oo..',
  '.oyyooyyo.',
  'otttyytttT',
  'ottttttTTo',
  'oTotttTToT',
  '..ottTTo..',
  '..ottaTo..',
  '..otttTo..',
  '..oyyyyo..',
  '..oooooo..',
].map((r) => r.replace(/T$/, 'o').replace(/^(.{8})T(.)$/, '$1o$2'));

export interface GearTier { rows: string[]; pal: Record<string, string>; marks?: [number, number, string][] }

/** A weapon tier: its stock, its prod, and any marks (its detail) in its accent. */
const bows = (s: string, S: string, m: string, M: string, marks: [number, number, string][] = [], a = '#f0c040'): GearTier =>
  ({ rows: CROSSBOW, pal: { o: OUT, s, S, m, M, a }, marks });
/** An armour tier: its cloth, its trim, its accent, and any marks. */
const tabard = (t: string, T: string, y: string, a: string, marks: [number, number, string][] = []): GearTier =>
  ({ rows: TABARD, pal: { o: OUT, t, T, y, a }, marks });

/** Every tier's icon, by name (gear.ts NAMES). */
export const GEAR_ART: Record<GearKind, Record<string, GearTier>> = {
  weapon: {
    'Repeaters': bows('#c8944a', '#8a5f2a', '#9aa6b8', '#5a6474'),
    'Spanners': bows('#a87a40', '#6a4a24', '#9aa6b8', '#5a6474', [[8, 3, 'a']]), // the spanning crank
    'Twinstaves': bows('#e0c890', '#a8905a', '#7a5a3a', '#4a3424'), // all wood, staves for limbs
    'Windlaces': bows('#c8944a', '#8a5f2a', '#6ad8c0', '#2a9a88'),
    'Bolters': bows('#5a3a24', '#3a2414', '#7a8494', '#4a5262'),
    'Storm Repeaters': bows('#4a5a7a', '#2e3a54', '#c8d4e8', '#7a8aa8', [[4, 5, 'a'], [6, 3, 'a']]), // a lightning streak
    'Needleworks': bows('#3a3a4a', '#22222e', '#f0c040', '#a8782a'),
    'Longshots': bows('#2e1c14', '#1a100a', '#f0c040', '#a8782a', [[3, 6, 'a'], [7, 2, 'a']]), // gilt inlay
    'Zephyrs': bows('#d8d0b8', '#a09880', '#a8d8f0', '#5a98c0', [[7, 1, 'm'], [5, 4, 'm']]), // pale ash, a sky-blue inlay
    'Gale Repeaters': bows('#6a7a8a', '#46525e', '#e8f4f8', '#98b8c8', [[7, 2, 'm'], [6, 3, 'm'], [4, 5, 'm']]), // a white gust down the stock
    'Tempests': bows('#2e2e48', '#1a1a2e', '#9a7ae0', '#5a40a0', [[7, 1, 'a'], [6, 3, 'a'], [5, 4, 'a'], [3, 6, 'a']], '#a8f0ff'), // a forked bolt
    'Starfalls': bows('#1c2448', '#10142c', '#e8ecf8', '#9aa6c8', [[7, 1, 'a'], [5, 4, 'a'], [3, 6, 'a']], '#fff4b0'), // stars on a night stock
    'Auroras': bows('#1a3a3a', '#0e2424', '#7af0b0', '#3aa080', [[7, 2, 'a'], [5, 4, 'a'], [3, 6, 'a']], '#f090d0'), // green prod, pink glints
  },
  armor: {
    'Linen Tabard': tabard('#e8e0cc', '#b8ac90', '#b8ac90', '#b8ac90'),
    'Court Surcoat': tabard('#3a6ab8', '#24467e', '#e8e0cc', '#e8e0cc'),
    'Woven Mantle': tabard('#5a8a4a', '#3a6230', '#c8944a', '#c8944a', [[4, 3, 'y'], [5, 3, 'y']]), // a woven band
    'Runed Tabard': tabard('#4a3a7a', '#2e2454', '#9aa6b8', '#6ad8c0'), // a glowing rune
    'Gilded Raiment': tabard('#e8e0cc', '#b8ac90', '#f0c040', '#f0c040'),
    'Sovereign Surcoat': tabard('#a8283a', '#701824', '#f0c040', '#f0c040', [[5, 5, 'a'], [5, 7, 'a']]), // a gold sash
    'Crown Regalia': tabard('#6a2a8a', '#461a5e', '#f0c040', '#ffffff', [[4, 5, 'a'], [5, 5, 'a']]), // an ermine star
    'Heraldic Surcoat': tabard('#b83030', '#7a1c1c', '#f0c040', '#f0c040', [[3, 4, 'y'], [4, 5, 'y'], [5, 4, 'y']]), // a gold chevron
    'Ermine Mantle': tabard('#f4f0e8', '#c8c0b0', '#a8283a', '#22222a', [[2, 2, 'a'], [7, 2, 'a'], [4, 4, 'a']]), // ermine spots
    'Imperial Robe': tabard('#4a1a6a', '#2e0e44', '#f0c040', '#f0c040', [[4, 3, 'y'], [4, 4, 'y'], [4, 5, 'y'], [4, 6, 'y'], [4, 7, 'y']]), // a gold orphrey
    'Ceremonial Raiment': tabard('#f4f0e8', '#c8c0b0', '#a8283a', '#f0c040', [[2, 3, 'y'], [3, 4, 'y'], [4, 5, 'y']]), // a crimson sash to a gold medal
    'Celestial Mantle': tabard('#1c2a5a', '#101a3a', '#c8d4e8', '#fff4b0', [[2, 2, 'a'], [7, 3, 'a'], [4, 4, 'a']]), // stars on the night
    'Radiant Surcoat': tabard('#fff0b0', '#e0b850', '#ffffff', '#f08020', [[4, 3, 'a'], [3, 4, 'a'], [5, 4, 'a'], [4, 5, 'a'], [4, 4, 'y']]), // a sunburst
  },
};

/** A tier's glyph with its detail marked in. */
const tierRows = (t: GearTier): string[] => {
  const g = t.rows.map((r) => [...r]);
  for (const [x, y, ch] of t.marks ?? []) g[y][x] = ch;
  return g.map((r) => r.join(''));
};

/** A gear tier's icon as pixels: centred on the shared 12x12 frame, or the
 *  bare 10x10 glyph when `bare` (loot on the floor). */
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
