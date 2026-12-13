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
    // Lv.30, the Christmas event's (#1580, #1782): a candy cane of a crossbow,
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
    // Lv.60, the Christmas event's (#1782): a plain repeater wound in a
    // string of Christmas lights, red, gold and green bulbs on a dark wire
    // (the Festive Snail's string).
    'Jolly Repeaters': tier({ s: '#c8944a', S: '#8a5f2a', m: '#c8ccd8', M: '#7a8094', v: '#1e4a2a', r: '#ff4a4a', y: '#ffd84a', e: '#5aff7a' }, [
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
    ], [[7, 1, 'r'], [8, 2, 'v'], [7, 3, 'v'], [6, 3, 'y'], [6, 4, 'v'], [5, 5, 'v'], [4, 5, 'e'], [4, 6, 'v'], [3, 7, 'v'], [2, 7, 'r'], [1, 4, 'y']]),
    // Lv.65: dusk-blue stock and a dawn-warm prod; the sun clears the horizon.
    'Horizons': tier({ s: '#3a4a8a', S: '#26306a', m: '#ffc890', M: '#e07a4a', a: '#ffe8a0', h: '#f0a050' }, [
      '.......oo.',
      '......osSo',
      '......osSo',
      '.o...osSo.',
      'omo.osSo..',
      'oMmosSo...',
      '.oMsSo....',
      '.osMmo..a.',
      '..ooMmoaaa',
      '....oohhhh',
    ]),
    // Lv.70: a wild-grown pair, vine-wound wood with thorns and a berry.
    'Brambles': tier({ s: '#6a5a2a', S: '#46381a', m: '#4a8a3a', M: '#2a5a24', a: '#c8e080', k: '#c82a4a' }, [
      '.......oo.',
      '......osSo',
      '.....aosSo',
      '.oa..osSoa',
      'omoaosSoa.',
      'oMmosSok..',
      '.oMsSo....',
      'aosMmo....',
      '..ooMmo...',
      '...aoo....',
    ]),
    // Lv.75: high-sky blue with a white prod; the sun stands overhead.
    'Zeniths': tier({ s: '#5ab0f0', S: '#2e78c0', m: '#ffffff', M: '#b8d4f0', a: '#fff0a0', k: '#ffc850' }, [
      '.aa....oo.',
      'akka..osSo',
      'akka..osSo',
      '.oa..osSo.',
      'omo.osSo..',
      'oMmosSo...',
      '.oMsSo....',
      '.osMmo....',
      '..ooMmo...',
      '....oo....',
    ]),
    // Lv.80: the verdant crown. Living green wood in gold, leafing as it grows.
    'Verdant Repeaters': tier({ s: '#4aa848', S: '#24702c', m: '#f0c040', M: '#a8782a', a: '#9af070', A: '#3a8a30' }, [
      '......aoo.',
      '.....aAsSo',
      '......osSo',
      '.o...osSoA',
      'omo.osSoaa',
      'oMmosSo...',
      '.oMsSo....',
      'aosMmo....',
      'aAooMmo...',
      '....oo....',
    ]),
    // Lv.85: noon-white and gold; a meridian line runs the stock to the sun.
    'Meridians': tier({ s: '#f4ecd0', S: '#c8b480', m: '#f0c040', M: '#b08020', a: '#ff9a30', w: '#ffffff' }, [
      '.......oo.',
      '......oaSo',
      '......oaSo',
      '.o...oaSo.',
      'omo.oaSo..',
      'oMmoaSo.w.',
      '.oMsSo.waw',
      '.osMmo..w.',
      '..ooMmo...',
      '....oo....',
    ]),
    // Lv.90: sky wood under a leafy green prod - sky and green meet.
    'Canopies': tier({ s: '#6ab8e8', S: '#3a88c0', m: '#6ac850', M: '#3a8a30', a: '#b0f088' }, [
      '.......oo.',
      'a.....osSo',
      'aa....osSo',
      'aoa..osSo.',
      'omoaosSo..',
      'oMmosSo...',
      '.oMsSo....',
      '.osMmoa...',
      '..ooMmoa..',
      '..aaoo.a..',
    ]),
    // Lv.95: a pair that glows from within, light streaming off it.
    'Luminaries': tier({ s: '#ffe890', S: '#d8b048', m: '#fffbe8', M: '#e8c860', a: '#ffd040', k: '#f0b020' }, [
      'a...a..oo.',
      '..k...osSo',
      '......osSo',
      '.o...osSo.',
      'omo.osSo..',
      'oMmosSo..a',
      '.oMsSo....',
      '.osMmo..k.',
      '..ooMmo...',
      'a...oo.a..',
    ]),
    // Lv.100: the capstone, the full 12x12. Evergreen wood on a long
    // stock, a long silver prod, and two little pines growing beside it.
    'Evergreens': tier({ s: '#2e8a48', S: '#145a2c', m: '#e8eef8', M: '#9aa8c0', a: '#6ad070', A: '#1e6a34', k: '#7a5a3a' }, [
      '....a....oo.',
      '...aAa..osSo',
      '.oaAaAa.osSo',
      'omo.k..osSo.',
      'oMmo..osSo..',
      '.oMmoosSo...',
      '..oMsSo.....',
      '..osMmo..a..',
      '.osSoMmoaAa.',
      '.oSo.oMaAaAa',
      '..o...oMok..',
      '.......o....',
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
    // Lv.65: a peach dawn cape over sky blue, the sun rising off the hem.
    'Dayspring Mantle': tier({ p: '#ffc8a8', P: '#e0907a', t: '#8ac8f0', T: '#5a98c8', a: '#ffe070', h: '#f0a040' }, [
      '.ooo..ooo.',
      'opppooPppo',
      'opppppppPo',
      'oPPpppPPPo',
      '.otttttTo.',
      '.ottaaTTo.',
      '.otaaaaTo.',
      '.ohhhhhho.',
      '.ottttTTo.',
      '.oooooooo.',
    ]),
    // Lv.70: a green robe, a fern frond unfurling down its front.
    'Fern Robe': tier({ t: '#4a8a48', T: '#2e6030', f: '#a8e080', y: '#c8b880' }, [
      '..oo..oo..',
      '.oyyooyyo.',
      'otttfttTTo',
      'otfffttTTo',
      'otttfffTTo',
      'otffftTTTo',
      '.otttfTTo.',
      '.otfffTTo.',
      '.otttfTTTo',
      '.oyyyyyyyo',
    ]),
    // Lv.75: pale sky cloth, a golden halo ringing the collar.
    'Halo Surcoat': tier({ t: '#e4f0ff', T: '#a8c4e8', y: '#f0c040', w: '#ffffff', b: '#4a7ac8' }, [
      '..oooooo..',
      '.oyyyyyyo.',
      'oyo....oyo',
      'otyyyyyyTo',
      'otttwtttTo',
      'ottwwwttTo',
      '.ottwtTTo.',
      '.ottttTTo.',
      '.obbbbbbo.',
      '.oooooooo.',
    ]),
    // Lv.80: the verdant crown. Gold epaulettes over living green, a
    // golden leaf down the front.
    'Verdant Raiment': tier({ t: '#3a9a48', T: '#1e6a2c', g: '#9ae870', y: '#f0c040', Y: '#a8782a' }, [
      '.yyo..oyy.',
      'oyyyooyyyo',
      'otgttttgTo',
      'ottgtygtTo',
      'oTotyyyToT',
      '..otyyyTo.',
      '..ottygTo.',
      '..ogtgtgo.',
      '..oYYYYYo.',
      '..ooooooo.',
    ]),
    // Lv.85: a sky-blue robe; the noon sun rides its meridian line.
    'Meridian Robe': tier({ t: '#6aa8e0', T: '#3a74b0', w: '#f4f0e8', y: '#f0c040', a: '#fff0a0' }, [
      '..oo..oo..',
      '.owwoowwo.',
      'ottttyttTo',
      'otaatyTTTo',
      'otaatyTTTo',
      'otttyTTTTo',
      '.ottyTTTo.',
      '.ottyTTTo.',
      '.otttyTTTo',
      '.oyyyyyyyo',
    ]),
    // Lv.90: soft moss over grey stone, speckled with new growth.
    'Moss Surcoat': tier({ m: '#6a9a48', M: '#46703a', l: '#b0d880', g: '#a8a898', G: '#78786c' }, [
      '.oo....oo.',
      'oggo..oggo',
      'omggoogGMo',
      'ommlmmmlMo',
      'oMmmmlmMMo',
      '.omlmmMMo.',
      '.ommmlMMo.',
      '.olmmMMlo.',
      '.ogggGGGo.',
      '.oooooooo.',
    ]),
    // Lv.95: deep high-sky blue, the sun at its zenith on the chest.
    'Zenith Surcoat': tier({ t: '#2e6ac0', T: '#1c4a8a', w: '#ffffff', a: '#fff0a0', A: '#ffc840', y: '#f0c040' }, [
      '.oo....oo.',
      'owwo..owwo',
      'otwwoowwTo',
      'otttaatTTo',
      'ottaAAaTTo',
      'otttaatTTo',
      '.ottttTTo.',
      '.ottttTTo.',
      '.oyyyyyyo.',
      '.oooooooo.',
    ]),
    // Lv.100: the capstone, the full 12x12. Evergreen regalia: a mantle of
    // pine needles on gold, an emerald clasp, needles down the hem.
    'Evergreen Regalia': tier({ t: '#1e5a34', T: '#0f3a20', g: '#4a9a50', G: '#2e7038', y: '#f0c040', a: '#7af0a0' }, [
      '..oo....oo..',
      '.oyyo..oyyo.',
      'oyggyooyggyo',
      'ogGgggggGgGo',
      'otttyyyytTTo',
      'otttyaayTTTo',
      'oTotyyyytoTo',
      '.ottttttTTo.',
      '.otgttgtTTo.',
      '.ogtgtgtgTo.',
      '.oyyyyyyyyo.',
      '.oooooooooo.',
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