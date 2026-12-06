import { GLYPH, ICON, iconFrame } from './icons';
import { PAL } from './iconpal';
import { art } from './artsheets';
import { fillRect, gridCanvas, newGrid, type Grid } from './grid';
import { miscGrid } from './miscart';
import { potionGrid } from './potionart';
import { TROPHIES, trophyGrid } from './trophyart';
import { GEAR_ART, gearGrid } from './gearart';
import type { GearKind } from './gear';
import type { Item } from './inventory';

/* ============================================================
   ITEM ICONS
   The one size every item icon wears (#910): a 10x10 glyph in a 12x12
   tile, the frame and palette the skill icons set (see icons.ts). Gear
   tiers (gearart.ts, #791), potions, mob drops (trophyart.ts) and the misc
   bag ship as their own baked 12x12 art; a gear tier without art yet wears
   its slot's glyph below.
   ============================================================ */

/** The glyph a gear slot wears for any tier without its own art. */
export const ITEM_GLYPHS: Record<GearKind, string[]> = {
  // a single repeater, seen from above: bow limbs, bolt on the track, stock
  weapon: [
    'ww......ww',
    '.ww....ww.',
    '..ww..ww..',
    '...wxxw...',
    '....xx....',
    '....xx....',
    '....xx....',
    '....xx....',
    '....ww....',
    '...wwww...',
  ],
  // a light robe: shoulders, sleeves, a straight body
  armor: [
    '...pppp...',
    '..pppppp..',
    '.pppDDppp.',
    '.pp.DD.pp.',
    '..ppDDpp..',
    '..pppppp..',
    '..pppppp..',
    '..pppppp..',
    '...pppp...',
    '..........',
  ],
};

/** The tile every item icon is drawn on: the skill icons' 10x10 in its 1px frame. */
export const ITEM_TILE = ICON;

const baked = new Map<GearKind, HTMLCanvasElement>();

/** A gear slot's glyph, baked onto the shared 12x12 frame (cached). */
function gearTile(kind: GearKind): HTMLCanvasElement {
  let c = baked.get(kind);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = ICON;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  iconFrame(x, 0, 0);
  ITEM_GLYPHS[kind].forEach((row, gy) => {
    for (let gx = 0; gx < GLYPH; gx++) {
      const col = PAL[row[gy]];
      if (col) x.fillRect(1 + gx, 1 + gy, 1, 1);
    }
  });
  baked.set(kind, c);
  return c;
}

/** Does this gear tier have its own icon (#791)? */
const hasGearArt = (gear: { kind: GearKind; name: string }): boolean => !!GEAR_ART[gear.kind][gear.name];

/** Does this trophy have its own icon (#751)? Any without one wears the misc bag (#972). */
const hasTrophyArt = (name: string): boolean => !!TROPHIES[name];

/** The icon an item wears, all of them 12x12: a potion's own tier art, a mob
 *  drop's own icon (or the generic misc bag), or the gear tier's own icon
 *  (or its slot's glyph). */
export function itemTile(item: Item): CanvasImageSource {
  if (item.what === 'potion') return art(`potion/${item.potion}/${item.tier}`);
  if (item.what === 'food') return art('misc/petfood');
  if (item.what === 'trophy') return art(hasTrophyArt(item.trophy) ? `trophy/${item.trophy}` : 'misc/bag');
  return hasGearArt(item.gear) ? art(`gear/${item.gear.kind}/${item.gear.name}`) : gearTile(item.gear.kind);
}

/** The 10x10 glyph a gear slot wears, its frame stripped off. */
const glyphGrid = (rows: string[], pal: Record<string, string>): Grid => {
  const g = newGrid(GLYPH, GLYPH);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) fillRect(g, x, y, 1, 1, pal[ch]); }));
  return g;
};

const floorBaked = new Map<string, HTMLCanvasElement>();

/** The icon loot wears on the floor (#1065): the item's own glyph, 10x10,
 *  with none of the 12x12 frame the bag and the HUD's potion slot draw it on. */
export function floorTile(item: Item): CanvasImageSource {
  const trophy = item.what === 'trophy' && hasTrophyArt(item.trophy) ? item.trophy : null;
  const gear = item.what === 'gear' && hasGearArt(item.gear) ? item.gear : null;
  if (item.what === 'food') return art('misc/petfood'); // never on the floor; the bare glyph isn't needed
  const key = item.what === 'potion' ? `potion/${item.potion}/${item.tier}`
    : trophy ? `trophy/${trophy}` : item.what === 'trophy' ? 'misc/bag'
    : gear ? `gear/${gear.kind}/${gear.name}` : `gear/${item.gear.kind}`;
  let c = floorBaked.get(key);
  if (!c) {
    const g = item.what === 'potion' ? potionGrid(item.potion, item.tier, true)
      : trophy ? trophyGrid(trophy, true)
      : item.what === 'trophy' ? miscGrid(true)
      : gear ? gearGrid(gear.kind, gear.name, true)
      : glyphGrid(ITEM_GLYPHS[item.gear.kind], PAL);
    c = gridCanvas(g);
    floorBaked.set(key, c);
  }
  return c;
}
