import { fillRect, newGrid, type Grid } from './grid';
import { GLYPH } from './icons';
import type { GearKind } from './gear';

/* ============================================================
   GEAR ART
   Each gear tier's icon (#791, #1390): its own glyph on the 12x12 tile
   every item icon shares (#910), or bare on the floor (#1065). Every
   tier is drawn as its own shape, not a palette swap, and the icons grow
   with the ladder: the first tiers do not fill the tile, the later ones
   fill the 10x10 inside the frame with more detail, and the very top may
   overdraw the frame to the full 12x12.
   - weapons are a single crossbow on the diagonal (#1143), stock from
     the top right down to the prod at the bottom left, though the archer
     herself still carries a pair;
   - armour is light courtly cloth, plain linen up to royal regalia.
   Each glyph's letters are its own palette; `o` is always the outline
   and `.` is see-through. A tier may add `marks`: single pixels painted
   over its rows (a crank, an inlay, a charge).
   Baked to PNG with the rest of the scenery (artsheets.ts: gear/<name>).
   ============================================================ */

/** The tile an icon sits in, frame included. */
export const GEAR_TILE = 12;

const OUT = '#0d1424';

export interface GearTier { rows: string[]; pal: Record<string, string>; marks?: [number, number, string][] }

/** A tier's glyph: its rows, the colour each letter stands for, and any
 *  single-pixel marks painted over the rows. */
const tier = (pal: Record<string, string>, rows: string[], marks?: [number, number, string][]): GearTier =>
  ({ rows, pal: { o: OUT, ...pal }, marks });

/** Every tier's icon, by name (gear.ts GEAR_LADDER), lowest first. */
export const GEAR_ART: Record<GearKind, Record<string, GearTier>> = {
  weapon: {
    // Lv.1: a crude repeater — a worn, chipped iron prod.
    'Repeaters': tier({ s: '#c8944a', S: '#8a5f2a', m: '#9a8468', M: '#6a5438' }, [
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
    ], [[0, 4, '.'], [0, 5, '.'], [4, 7, '.'], [4, 8, '.']]), // broken at both limb ends
    // Lv.5: a proper humble crossbow, plus its spanning crank in brass.
    'Spanners': tier({ s: '#a87a40', S: '#6a4a24', m: '#9aa6b8', M: '#5a6474', a: '#f0c040' }, [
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
    ], [[5, 3, 'a'], [6, 3, 'a'], [5, 4, 'a'], [6, 4, 'a']]), // the spanning crank, brass and visible
    // Lv.10: all wood — stave limbs instead of metal, no iron at all.
    'Twinstaves': tier({ s: '#e0c890', S: '#a8905a', m: '#a8905a', M: '#7a5a3a' }, [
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
    ]),
    // Lv.15: wood bound with wind-teal lace; the knots are the tell.
    'Windlaces': tier({ s: '#c8944a', S: '#8a5f2a', m: '#6ad8c0', M: '#2a9a88', a: '#aef4e4' }, [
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
    ], [[7, 2, 'a'], [7, 3, 'a'], [6, 5, 'a']]),
    // Lv.20: a heavy steel prod and a bolt rail laid along the stock.
    'Bolters': tier({ s: '#5a3a24', S: '#3a2414', m: '#7a8494', M: '#4a5262', a: '#dfe8f4' }, [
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
    ], [[3, 4, '.'], [2, 7, '.']]), // the prod is worn and notched, not a solid bar
    // Lv.25: gunmetal stock; the prod itself is the charge.
    'Storm Repeaters': tier({ s: '#4a5a7a', S: '#2e3a54', m: '#8af0ff', M: '#3ec8e8' }, [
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
    ]),
    // Lv.30: polished steel against a grey stock; the needle tips glint.
    'Needleworks': tier({ s: '#8a94a4', S: '#5a6474', m: '#e8eef8', M: '#b8c4d4', a: '#f0c040' }, [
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
    ], [[0, 4, 'a'], [4, 9, 'a']]),
    // Lv.35: a long prod on a long stock, inlaid with gold.
    'Longshots': tier({ s: '#2e1c14', S: '#1a100a', m: '#9aa6b8', M: '#5a6474', a: '#f0c040' }, [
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
    ], [[1, 4, 'a'], [3, 6, 'a'], [6, 2, 'a']]),
    // Lv.40: pale silver; the air curls around it.
    'Zephyrs': tier({ s: '#dfe8f2', S: '#b8c8dc', m: '#bfe8f4', M: '#8ec8dc', a: '#f4fcff' }, [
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
    ], [[1, 2, 'a'], [2, 1, 'a'], [8, 1, 'a'], [0, 6, 'a']]),
    // Lv.45: a dark stock and a silver prod; the curls double.
    'Gale Repeaters': tier({ s: '#4a5c78', S: '#2e3c54', m: '#dfe8f4', M: '#a8c0d8', a: '#f4fcff' }, [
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
    ], [[1, 1, 'a'], [2, 0, 'a'], [0, 2, 'a'], [8, 0, 'a'], [7, 1, 'a'], [0, 6, 'a'], [1, 7, 'a']]),
    // Lv.50: storm-forged; the charge crackles off the prod.
    'Tempests': tier({ s: '#2e3a5e', S: '#1a2440', m: '#9fb4d8', M: '#5a7aa8', a: '#8af0ff' }, [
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
    ], [[3, 5, 'a'], [4, 4, 'a'], [5, 3, 'a'], [0, 4, 'a'], [3, 8, 'a'], [1, 6, 'a']]),
    // Lv.55: night-forged; stars trail off the prod like a fall.
    'Starfalls': tier({ s: '#2a3a6a', S: '#1a2450', m: '#8a9ad8', M: '#4a5a9a', a: '#ffe98a' }, [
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
    ], [[0, 7, 'a'], [1, 6, 'a'], [2, 5, 'a'], [0, 5, 'a'], [2, 7, 'a'], [1, 8, 'a']]),
    // Lv.60: dawn-forged. Aurora ribbons wind round the stock.
    'Auroras': tier({ s: '#2a3a4a', S: '#1a2a38', m: '#bfe8d8', M: '#7ac0a8', a: '#7cf0b0', k: '#f08ae0' }, [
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
    ], [[6, 1, 'k'], [6, 2, 'a'], [6, 3, 'k'], [5, 4, 'a'], [5, 5, 'k'], [4, 6, 'a'], [4, 7, 'k'], [3, 8, 'a']]),
    // Lv.60, the Christmas event's (#1580): a candy cane of a crossbow,
    // striped stock to tip, its upper limb curled over into the cane's crook.
    'Candy Canes': tier({ w: '#f2cfc8', r: '#e02a34' }, [
      '.ooo...oo.',
      'orwro.owro',
      'owowo.orwo',
      'oro.oowro.',
      'owo.orwo..',
      'orwowro...',
      '.owrwo....',
      '.orwro....',
      '..oowro...',
      '....oo....',
    ]),
  },
  armor: {
    // a plain linen shirt
    'Linen Tabard': tier({ t: '#e8e0cc', T: '#b8ac90' }, [
      '.o...o.',
      'ottottT',
      'otttTTo',
      '.otttT.',
      '.ottTo.',
      '.otTTo.',
      '.ooooo.',
    ]),
    // blue with a cream collar, placket and hem
    'Court Surcoat': tier({ t: '#3a6ab8', T: '#24467e', y: '#e8e0cc' }, [
      '.oo..oo.',
      'oyyooyyo',
      'otttytTo',
      'oTotttoT',
      '.ottyTo.',
      '.ottyTo.',
      '.oyyyyo.',
      '.oooooo.',
    ]),
    // a green shoulder cape with a woven band over cream
    'Woven Mantle': tier({ t: '#5a8a4a', T: '#3a6230', y: '#c8944a', Y: '#8a5f2a', c: '#e8e0cc', C: '#b8ac90' }, [
      '.oo..oo.',
      'ottooTto',
      'otttttTo',
      'oyYyYyYo',
      '.occcCo.',
      '.occcCo.',
      '.occCCo.',
      '.oooooo.',
    ]),
    // a glowing rune
    'Runed Tabard': tier({ t: '#4a3a7a', T: '#2e2454', y: '#9aa6b8', a: '#6ad8c0' }, [
      '.oo..oo.',
      'oyyooyyo',
      'ottatTTo',
      'oTaaaToT',
      '.ottaTo.',
      '.otataT.',
      '.oyyyyo.',
      '.oooooo.',
    ]),
    // gilt bands and a belt
    'Gilded Raiment': tier({ t: '#e8e0cc', T: '#b8ac90', y: '#f0c040', Y: '#a8782a' }, [
      '.oo...oo.',
      'oyyo.oyyo',
      'otyyoyyTo',
      'ottyttyTo',
      'oToyttyoT',
      '.otyttyo.',
      '.oYYYYYo.',
      '.otyttyo.',
      '.oyyyyyo.',
    ]),
    // a gold sash under a white collar
    'Sovereign Surcoat': tier({ t: '#a8283a', T: '#701824', y: '#f0c040', w: '#ffffff' }, [
      '.oo...oo.',
      'oyyoooyyo',
      'otyywwyTo',
      'ottttyyTo',
      'oToTyyToT',
      '.ottyyTo.',
      '.otyyTTo.',
      '.oyyyyyo.',
      '.ooooooo.',
    ]),
    // an ermine collar over a crowned chest
    'Crown Regalia': tier({ t: '#6a2a8a', T: '#461a5e', y: '#f0c040', w: '#ffffff', W: '#c8c0b0', k: '#22222a' }, [
      '.oo...oo.',
      'owwoooWwo',
      'owkwwwwWo',
      'otttttTTo',
      'oTytytyTo',
      '.otyyyTo.',
      '.ottttTo.',
      '.oyyyyyo.',
      '.ooooooo.',
    ]),
    // quartered red and blue under a gold cross
    'Heraldic Surcoat': tier({ t: '#b83030', T: '#7a1c1c', b: '#3a5ab8', B: '#24387e', y: '#f0c040' }, [
      '.oo...oo.',
      'oyyoooyyo',
      'otttybbBo',
      'otttybbBo',
      'oTyyyyyyo',
      '.obbytto.',
      '.obbyTTo.',
      '.oyyyyyo.',
      '.ooooooo.',
    ]),
    // a spotted ermine cape over a red tunic
    'Ermine Mantle': tier({ w: '#f4f0e8', W: '#c8c0b0', k: '#22222a', t: '#a8283a', T: '#701824', y: '#f0c040' }, [
      '.ooo..ooo.',
      'owwwooWwwo',
      'owwkwwwwWo',
      'owwwwwkwWo',
      'okwwwwwwWo',
      'oWWwwkWWWo',
      '.ottttTTo.',
      '.ottyttTo.',
      '.oyyyyyyo.',
      '.oooooooo.',
    ]),
    // a long robe with a gold orphrey and a jewel
    'Imperial Robe': tier({ t: '#4a1a6a', T: '#2e0e44', y: '#f0c040', Y: '#a8782a', a: '#c83040' }, [
      '..oo..oo..',
      '.oyyooyyo.',
      'ottyaayTTo',
      'otttyyTTTo',
      'ottTyyTTTo',
      'ottoyyoTTo',
      '.ottyyTTo.',
      '.ottyyTTo.',
      '.otttyTTTo',
      '.oyyyyyyyo',
    ]),
    // gold epaulettes, a crimson sash
    'Ceremonial Raiment': tier({ t: '#f4f0e8', T: '#c8c0b0', y: '#f0c040', r: '#a8283a', R: '#701824' }, [
      '.yyo..oyy.',
      'oyyyooyyyo',
      'orttttttTo',
      'ottrrtttTo',
      'oTotrrtToT',
      '..ottrrTo.',
      '..ottyrro.',
      '..ottttTo.',
      '..oRRRRo..',
      '..oooooo..',
    ]),
    // a crescent moon and stars on midnight
    'Celestial Mantle': tier({ t: '#1c2a5a', T: '#101a3a', y: '#c8d4e8', a: '#fff4b0', w: '#ffffff' }, [
      '.oo....oo.',
      'oyyo..oyyo',
      'otyyooyyTo',
      'ottttttaTo',
      'otttwwttTo',
      'ottwttaTTo',
      '.ottwwTTo.',
      '.attttTTo.',
      '.oyyyyyyo.',
      '.oooooooo.',
    ]),
    // a sunburst on gold
    'Radiant Surcoat': tier({ t: '#fff0b0', T: '#e0b850', y: '#ffffff', a: '#f08020', r: '#f0a020' }, [
      'r.oo..oo.r',
      '.ryyooyyr.',
      'otrtttrtTo',
      'otttattTTo',
      'ortaaatrTo',
      'oTttattTTo',
      '.orttTrTo.',
      '.ottrtTTo.',
      '.oyyyyyyo.',
      '.oooooooo.',
    ]),
  },
};

/** A gear tier's icon as pixels: its marks painted over its rows, then
 *  centred on the shared 12x12 frame, or bare on the floor (#1065),
 *  centred on a GLYPH square unless it is bigger than that. Drawn after
 *  the frame, so a glyph the full 12x12 wide overdraws it. */
export function gearGrid(kind: GearKind, name: string, bare = false): Grid {
  const art = GEAR_ART[kind][name];
  const marked = art.rows.map((r) => [...r]);
  for (const [x, y, ch] of art.marks ?? []) if (marked[y]) marked[y][x] = ch;
  const rows = marked.map((r) => r.join(''));
  const { pal } = art;
  const w = rows[0].length, h = rows.length;
  const size = bare ? Math.max(GLYPH, w, h) : GEAR_TILE;
  const g = newGrid(size, size);
  if (!bare) {
    // the frame: a 1px border with its corners cut, a white tile inside (as miscart.ts)
    for (let r = 0; r < GEAR_TILE; r++) {
      const corner = r === 0 || r === GEAR_TILE - 1 ? 1 : 0;
      fillRect(g, corner, r, GEAR_TILE - 2 * corner, 1, '#000');
    }
    fillRect(g, 1, 1, GEAR_TILE - 2, GEAR_TILE - 2, '#fff');
  }
  const left = Math.floor((size - w) / 2), top = Math.floor((size - h) / 2);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) fillRect(g, x + left, y + top, 1, 1, pal[ch]); }));
  return g;
}