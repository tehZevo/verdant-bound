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
   and `.` is see-through.
   Baked to PNG with the rest of the scenery (artsheets.ts: gear/<name>).
   ============================================================ */

/** The tile an icon sits in, frame included. */
export const GEAR_TILE = 12;

const OUT = '#0d1424';

export interface GearTier { rows: string[]; pal: Record<string, string> }

/** A tier's glyph: its rows, and the colour each letter stands for. */
const tier = (pal: Record<string, string>, rows: string[]): GearTier => ({ rows, pal: { o: OUT, ...pal } });

/** Every tier's icon, by name (gear.ts GEAR_LADDER), lowest first. */
export const GEAR_ART: Record<GearKind, Record<string, GearTier>> = {
  weapon: {
    // a plain wooden crossbow
    'Repeaters': tier({ s: '#c8944a', S: '#8a5f2a', m: '#9aa6b8', M: '#5a6474' }, [
      '.....oo',
      '....osS',
      '.o.osSo',
      'omosSo.',
      'oMmSo..',
      '.oMmo..',
      '..oo...',
    ]),
    // a spanning crank on the butt
    'Spanners': tier({ s: '#a87a40', S: '#6a4a24', m: '#9aa6b8', M: '#5a6474', a: '#f0c040' }, [
      '....ooo.',
      '....oao.',
      '...oosSo',
      '.o.osSo.',
      'omosSo..',
      'oMmSo...',
      '.oMmo...',
      '..ooo...',
    ]),
    // all wood, long curved staves for limbs
    'Twinstaves': tier({ s: '#e0c890', S: '#a8905a', m: '#7a5a3a', M: '#4a3424', w: '#f4ecd8' }, [
      'oo....oo',
      'oMo..osS',
      '.oMoosSo',
      '..wMsSo.',
      '..wsMo..',
      '.osSwMo.',
      '.oo.wwMo',
      '.....ooo',
    ]),
    // teal laces wound up the stock
    'Windlaces': tier({ s: '#c8944a', S: '#8a5f2a', m: '#6ad8c0', M: '#2a9a88', a: '#6ad8c0' }, [
      '......oo',
      '.....oaS',
      '.o..osSo',
      'omooaSo.',
      'oMmsSo..',
      '.oMao...',
      '.oMmMo..',
      '..oooo..',
    ]),
    // heavy dark wood, a bolt loaded
    'Bolters': tier({ s: '#5a3a24', S: '#3a2414', m: '#7a8494', M: '#4a5262', a: '#c8d4e8' }, [
      '......ooo',
      '.....osSo',
      '.....osSo',
      '.o..osSo.',
      'omoosSo..',
      'oMmsSo...',
      '.oMmMo...',
      '.oaoMmo..',
      'oao..oo..',
    ]),
    // a box magazine and a lightning streak
    'Storm Repeaters': tier({ s: '#4a5a7a', S: '#2e3a54', m: '#c8d4e8', M: '#7a8aa8', a: '#f0e060', b: '#1c2438' }, [
      '.....ooo.',
      '....obbbo',
      '....obsSo',
      '.o..osaSo',
      'omooaSo..',
      'oMmsSo...',
      '.oMmao...',
      '..oMmMo..',
      '...oooo..',
    ]),
    // a slim black stock, a gold prod, a needle bolt
    'Needleworks': tier({ s: '#3a3a4a', S: '#22222e', m: '#f0c040', M: '#a8782a', a: '#e8ecf8' }, [
      '.......oo',
      '......osS',
      '.o...osSo',
      'omo.osSo.',
      'oMmosSo..',
      '.oMmSo...',
      '.oaMmo...',
      'oaoMmo...',
      'ao..oo...',
    ]),
    // a long stock with a scope and gilt inlay
    'Longshots': tier({ s: '#2e1c14', S: '#1a100a', m: '#f0c040', M: '#a8782a', a: '#f0c040', g: '#9ad0f0' }, [
      '.......oo',
      '......osS',
      '....oogSo',
      '.o..osSo.',
      'omoosaSo.',
      'oMmsSo...',
      '.oMaSo...',
      '.osMmo...',
      '..ooMmo..',
    ]),
    // pale ash, a winged sky-blue prod
    'Zephyrs': tier({ s: '#d8d0b8', S: '#a09880', m: '#a8d8f0', M: '#5a98c0', a: '#ffffff', w: '#e8f4f8' }, [
      '........oo',
      '.......osS',
      '..oo..osSo',
      '.oaao.osSo',
      'oaMmooaSo.',
      'oMmmosSo..',
      '.omMsSo...',
      '..oasMmo..',
      '..oMmMmao.',
      '...oooooo.',
    ]),
    // a magazine and curling gust-tipped limbs
    'Gale Repeaters': tier({ s: '#6a7a8a', S: '#46525e', m: '#e8f4f8', M: '#98b8c8', a: '#ffffff', b: '#2e3a46' }, [
      '.......ooo',
      '......obbo',
      '..o...omSo',
      '.oMo.osmSo',
      'omMmoomSo.',
      'oMoMmsSo..',
      '.o.oMmo...',
      '..osmMmo..',
      '..oooMoMo.',
      '.....oMo..',
    ]),
    // a storm cloud and a forked bolt
    'Tempests': tier({ s: '#2e2e48', S: '#1a1a2e', m: '#9a7ae0', M: '#5a40a0', a: '#a8f0ff', c: '#c8c8e0' }, [
      '......oooo',
      '.....occco',
      '.....oosSo',
      '.o...oaSo.',
      'omo.osaSo.',
      'oMmooaSo..',
      'oMmmaSo...',
      '.oMmMmo...',
      '.oaoMmMo..',
      'oao..ooo..',
    ]),
    // a night stock under falling stars
    'Starfalls': tier({ s: '#1c2448', S: '#10142c', m: '#e8ecf8', M: '#9aa6c8', a: '#fff4b0' }, [
      '......o.o.',
      '.......a..',
      '......oao.',
      '.o...osSo.',
      'oao.osaSo.',
      'omMosSo...',
      'oMmaSo..o.',
      '.oMmMo.oao',
      '..oMmMo.o.',
      '...oooo...',
    ]),
    // a green-to-violet glowing prod with wisps
    'Auroras': tier({ s: '#1a3a3a', S: '#0e2424', m: '#7af0b0', M: '#3aa080', a: '#f090d0', b: '#c070e0', g: '#d0fff0' }, [
      '.......ooo',
      '......oaSo',
      '..oo..osSo',
      '.obbo.oaSo',
      'obMbooaSo.',
      'omMmosSo..',
      'omMgaSo...',
      '.omMmMo...',
      '..oMmgmo..',
      '...oooo.o.',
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

/** A gear tier's icon as pixels: centred on the shared 12x12 frame, or the
 *  bare glyph when `bare` (loot on the floor), centred on a GLYPH square
 *  unless it is bigger than that. Drawn after the frame, so a glyph the
 *  full 12x12 wide overdraws it. */
export function gearGrid(kind: GearKind, name: string, bare = false): Grid {
  const { rows, pal } = GEAR_ART[kind][name];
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
