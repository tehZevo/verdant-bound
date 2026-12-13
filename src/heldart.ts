/* ============================================================
   HELD CROSSBOWS (#1456)
   The pair in the archer's hands, per weapon tier: the one crossbow
   shape (layered.ts, level and 45°) in the tier's own colours, plus a
   few accent pixels that echo its icon (gearart.ts) - a brass crank, a
   gold inlay, thorns, leaves, a spark. Keyed by the weapon's name
   (gear.ts GEAR_LADDER, plus the Christmas Candy Canes and Jolly Repeaters).

   Letters: k stock, K its shadow, q its outline; g the prod, z its dark
   edge; x the string. Marks paint single pixels over the sprite, in
   accent letters a and d (or '.' to chip a pixel away), on the level
   sprite and the 45° one (the aimed-up sprite is the 45° one flipped,
   marks and all). Sprite coordinates, x then y:

     level             45°
     .........zz...    .q...........
     .........xgz..    qkq..........
     .........x.gz.    qKkq.........
     qqqqqqqqqqqgz.    .qKkq........
     qkkkkkkkkkkkgz    ..qKkq.....z.
     qKKKKKKKKKKgz.    ...qKkq..xzgz
     qKKKqqqqqqqgz.    ....qKkqxxzgz
     .qqq.....xgz..    .....qKkxzggz
     .........zz...    ......xKkqgz.
                       .....xxqKgz..
                       .....zzggKq..
                       ....zgggzq...
                       .....zzz.....
   ============================================================ */

type Mark = [number, number, string];

export interface HeldTier {
  /** the tier's colours for the crossbow's letters (and its accents a, d) */
  pal: Record<string, string>;
  /** accent pixels on the level sprite */
  level?: Mark[];
  /** accent pixels on the 45° sprite */
  d45?: Mark[];
}

/** A tier's colours: stock, shadow, outline, prod, prod edge, then the
 *  string and accents (the string defaults to pale cord). */
const pal = (k: string, K: string, q: string, g: string, z: string, more: Record<string, string> = {}): Record<string, string> =>
  ({ k, K, q, g, z, x: '#ece4cc', ...more });

/** Every weapon's held crossbow, by name, lowest tier first. */
export const HELD_XBOW: Record<string, HeldTier> = {
  // Lv.1: worn wood and a chipped iron prod, broken at both limb ends
  'Repeaters': {
    pal: pal('#c8944a', '#8a5f2a', '#3a2414', '#9a8468', '#4a3a28'),
    level: [[10, 0, '.'], [9, 8, '.']],
    d45: [[11, 4, '.'], [5, 12, '.']],
  },
  // Lv.5: a steel prod and the brass spanning crank
  'Spanners': {
    pal: pal('#a87a40', '#6a4a24', '#2e1e0e', '#9aa6b8', '#4a5464', { a: '#f0c040' }),
    level: [[6, 2, 'a'], [6, 3, 'a']],
    d45: [[6, 4, 'a'], [7, 4, 'a']],
  },
  // Lv.10: all wood, stave limbs and no iron
  'Twinstaves': { pal: pal('#e0c890', '#a8905a', '#4a3a20', '#a8905a', '#6a4a2a') },
  // Lv.15: wood bound with wind-teal lace, the knots showing
  'Windlaces': {
    pal: pal('#c8944a', '#8a5f2a', '#3a2414', '#6ad8c0', '#2a7a6a', { a: '#aef4e4' }),
    level: [[6, 4, 'a'], [9, 4, 'a']],
    d45: [[5, 5, 'a'], [7, 7, 'a']],
  },
  // Lv.20: a dark stock, a heavy steel prod, a bolt rail along the top
  'Bolters': {
    pal: pal('#5a3a24', '#3a2414', '#1e120a', '#7a8494', '#3a4252', { a: '#dfe8f4' }),
    level: [[5, 3, 'a'], [6, 3, 'a'], [7, 3, 'a'], [8, 3, 'a'], [9, 3, 'a'], [10, 3, 'a']],
    d45: [[5, 4, 'a'], [6, 5, 'a'], [7, 6, 'a']],
  },
  // Lv.25: gunmetal, the prod itself the charge
  'Storm Repeaters': { pal: pal('#4a5a7a', '#2e3a54', '#1a2236', '#8af0ff', '#2ea8c8') },
  // Lv.30: polished steel on grey, the needle tips glinting gold
  'Needleworks': {
    pal: pal('#8a94a4', '#5a6474', '#2a3240', '#e8eef8', '#8894a4', { a: '#f0c040' }),
    level: [[10, 0, 'a'], [10, 8, 'a']],
    d45: [[11, 4, 'a'], [5, 12, 'a']],
  },
  // Lv.35: a near-black stock inlaid with gold
  'Longshots': {
    pal: pal('#2e1c14', '#1a100a', '#0a0604', '#9aa6b8', '#4a5464', { a: '#f0c040' }),
    level: [[6, 4, 'a'], [8, 4, 'a'], [10, 4, 'a']],
    d45: [[5, 5, 'a'], [7, 7, 'a']],
  },
  // Lv.40: pale silver, the air curling off the prod
  'Zephyrs': {
    pal: pal('#dfe8f2', '#b8c8dc', '#5a6a80', '#bfe8f4', '#6ea8bc', { a: '#f4fcff' }),
    level: [[13, 1, 'a'], [13, 7, 'a']],
    d45: [[12, 3, 'a'], [10, 12, 'a']],
  },
  // Lv.45: a dark stock and a silver prod, the curls doubled
  'Gale Repeaters': {
    pal: pal('#4a5c78', '#2e3c54', '#1a2436', '#dfe8f4', '#88a0b8', { a: '#f4fcff' }),
    level: [[12, 0, 'a'], [13, 1, 'a'], [13, 7, 'a'], [12, 8, 'a']],
    d45: [[11, 3, 'a'], [12, 3, 'a'], [9, 12, 'a'], [10, 12, 'a']],
  },
  // Lv.50: storm-forged, sparks crackling along the prod
  'Tempests': {
    pal: pal('#2e3a5e', '#1a2440', '#0e1428', '#9fb4d8', '#4a6a98', { a: '#8af0ff' }),
    level: [[11, 2, 'a'], [12, 4, 'a'], [11, 6, 'a']],
    d45: [[11, 5, 'a'], [10, 8, 'a'], [6, 11, 'a']],
  },
  // Lv.55: night-forged, stars falling off the prod
  'Starfalls': {
    pal: pal('#2a3a6a', '#1a2450', '#0e1430', '#8a9ad8', '#3a4a8a', { a: '#ffe98a' }),
    level: [[13, 6, 'a'], [12, 8, 'a']],
    d45: [[12, 8, 'a'], [11, 10, 'a']],
  },
  // Lv.60: dawn-forged, aurora ribbons wound round the stock
  'Auroras': {
    pal: pal('#2a3a4a', '#1a2a38', '#0e1820', '#bfe8d8', '#5aa088', { a: '#7cf0b0', d: '#f08ae0' }),
    level: [[5, 4, 'd'], [6, 4, 'a'], [7, 4, 'd'], [8, 4, 'a'], [9, 4, 'd'], [10, 4, 'a']],
    d45: [[5, 5, 'a'], [6, 6, 'd'], [7, 7, 'a'], [8, 8, 'd']],
  },
  // Lv.30, the Christmas event's (#1580, #1782): a striped candy cane
  'Candy Canes': {
    pal: pal('#f2cfc8', '#d8a8a0', '#6a1a20', '#e02a34', '#901820', { x: '#ffffff', a: '#e02a34' }),
    level: [[6, 4, 'a'], [8, 4, 'a'], [10, 4, 'a'], [5, 5, 'a'], [7, 5, 'a'], [9, 5, 'a']],
    d45: [[5, 5, 'a'], [7, 7, 'a'], [4, 5, 'a'], [6, 7, 'a']],
  },
  // Lv.60, the Christmas event's (#1782): a repeater wound in Christmas
  // lights, red, gold and green bulbs on a dark wire along the stock
  'Jolly Repeaters': {
    pal: pal('#c8944a', '#8a5f2a', '#3a2414', '#c8ccd8', '#6a7084', { v: '#1e4a2a', r: '#ff4a4a', y: '#ffd84a', e: '#5aff7a' }),
    level: [[2, 4, 'r'], [3, 5, 'v'], [4, 5, 'v'], [5, 4, 'y'], [6, 5, 'v'], [7, 5, 'v'], [8, 4, 'e'], [9, 5, 'v'], [10, 5, 'v'], [11, 4, 'r']],
    d45: [[2, 2, 'r'], [2, 3, 'v'], [3, 4, 'v'], [4, 4, 'y'], [4, 5, 'v'], [5, 6, 'v'], [6, 6, 'e'], [6, 7, 'v'], [7, 8, 'r']],
  },
  // Lv.65: dusk-blue wood, a dawn-warm prod with the sun at its heart
  'Horizons': {
    pal: pal('#3a4a8a', '#26306a', '#141a40', '#ffc890', '#c06a3a', { a: '#ffe8a0' }),
    level: [[12, 4, 'a']],
    d45: [[11, 6, 'a']],
  },
  // Lv.70: vine-wound wood with thorns and a berry
  'Brambles': {
    pal: pal('#6a5a2a', '#46381a', '#221a0a', '#4a8a3a', '#2a5a24', { a: '#c8e080', d: '#c82a4a' }),
    level: [[7, 2, 'a'], [6, 7, 'a'], [11, 1, 'd']],
    d45: [[6, 4, 'a'], [3, 6, 'a'], [12, 6, 'd']],
  },
  // Lv.75: high-sky blue, a white prod, the sun overhead
  'Zeniths': {
    pal: pal('#5ab0f0', '#2e78c0', '#1a3a6a', '#ffffff', '#a8c4e0', { a: '#ffd860' }),
    level: [[6, 4, 'a'], [12, 4, 'a']],
    d45: [[5, 5, 'a'], [11, 6, 'a']],
  },
  // Lv.80: the verdant crown - living green wood in gold, leafing out
  'Verdant Repeaters': {
    pal: pal('#4aa848', '#24702c', '#123a16', '#f0c040', '#a8782a', { a: '#9af070' }),
    level: [[7, 2, 'a'], [8, 2, 'a'], [9, 2, 'a'], [5, 7, 'a'], [6, 7, 'a']],
    d45: [[6, 4, 'a'], [7, 4, 'a'], [7, 5, 'a'], [3, 6, 'a'], [3, 7, 'a']],
  },
  // Lv.85: noon-white and gold, a meridian line down the stock
  'Meridians': {
    pal: pal('#f4ecd0', '#c8b480', '#6a5a30', '#f0c040', '#b08020', { a: '#ff9a30' }),
    level: [[5, 4, 'a'], [6, 4, 'a'], [7, 4, 'a'], [8, 4, 'a'], [9, 4, 'a'], [10, 4, 'a']],
    d45: [[5, 5, 'a'], [6, 6, 'a'], [7, 7, 'a'], [8, 8, 'a']],
  },
  // Lv.90: sky wood under a leafy green prod, leaves at its tips
  'Canopies': {
    pal: pal('#6ab8e8', '#3a88c0', '#1a3a60', '#6ac850', '#3a8a30', { a: '#b0f088' }),
    level: [[9, 0, 'a'], [10, 0, 'a'], [9, 8, 'a'], [10, 8, 'a']],
    d45: [[11, 4, 'a'], [4, 11, 'a'], [5, 12, 'a'], [6, 12, 'a']],
  },
  // Lv.95: a pair that glows from within, light glinting off it
  'Luminaries': {
    pal: pal('#ffe890', '#d8b048', '#8a6a20', '#fffbe8', '#e8c860', { a: '#ffd040' }),
    level: [[13, 1, 'a'], [13, 7, 'a'], [7, 2, 'a']],
    d45: [[12, 3, 'a'], [9, 12, 'a'], [6, 4, 'a']],
  },
  // Lv.100: evergreen wood and a silver prod, pine needles sprouting
  'Evergreens': {
    pal: pal('#2e8a48', '#145a2c', '#0a3018', '#e8eef8', '#9aa8c0', { a: '#6ad070', d: '#a8f0a0' }),
    level: [[6, 2, 'a'], [8, 2, 'a'], [7, 7, 'a'], [6, 4, 'd'], [9, 4, 'd']],
    d45: [[6, 4, 'a'], [7, 5, 'a'], [3, 6, 'a'], [4, 7, 'a'], [5, 5, 'd'], [7, 7, 'd']],
  },
};
