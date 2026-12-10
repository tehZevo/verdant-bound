import { GLYPH, ICON } from './icons';
import { PAL } from './iconpal';
import { fillRect, gridCanvas, newGrid, type Grid } from './grid';
import { miscGrid } from './miscart';
import { petFoodGrid } from './petfoodart';
import { potionGrid } from './potionart';
import { powderGrid } from './powderart';
import { scrollGrid } from './scrollart';
import { TROPHIES, trophyGrid } from './trophyart';
import { GEAR_ART, gearGrid } from './gearart';
import type { GearKind } from './gear';
import type { Item } from './inventory';

/* ============================================================
   ITEM ICONS
   Every item wears its bare glyph (#1316): a 10x10 with no frame or tile,
   in lists centred in the 12x12 cell the rows leave for it. Gear tiers
   (gearart.ts, #791), potions, mob drops (trophyart.ts), pet food, powders,
   scrolls and the misc bag draw their own art; a gear tier without art yet wears its
   slot's glyph below.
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

/** Does this gear tier have its own icon (#791)? */
const hasGearArt = (gear: { kind: GearKind; name: string }): boolean => !!GEAR_ART[gear.kind][gear.name];

/** Does this trophy have its own icon (#751)? Any without one wears the misc bag (#972). */
const hasTrophyArt = (name: string): boolean => !!TROPHIES[name];

/** The 10x10 glyph a gear slot wears, its frame stripped off. */
const glyphGrid = (rows: string[], pal: Record<string, string>): Grid => {
  const g = newGrid(GLYPH, GLYPH);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) fillRect(g, x, y, 1, 1, pal[ch]); }));
  return g;
};

const bareBaked = new Map<string, HTMLCanvasElement>();

/** The icon an item wears everywhere - in the bag, the shop and on the
 *  floor (#1065, #1316): the item's own glyph, bare, with no frame or tile
 *  behind it. 10x10, or bigger for a top gear tier (gearart.ts). Potions,
 *  mob drops (or the misc bag), pet food and gear tiers (or their slot's
 *  glyph) all go bare, so a list never mixes two looks. */
export function itemTile(item: Item): HTMLCanvasElement {
  const trophy = item.what === 'trophy' && hasTrophyArt(item.trophy) ? item.trophy : null;
  const gear = item.what === 'gear' && hasGearArt(item.gear) ? item.gear : null;
  const key = item.what === 'potion' ? `potion/${item.potion}/${item.tier}`
    : item.what === 'food' ? 'misc/petfood'
    : item.what === 'powder' ? `powder/${item.powder}`
    : item.what === 'scroll' ? `scroll/${item.line}/${item.tier}`
    : trophy ? `trophy/${trophy}` : item.what === 'trophy' ? 'misc/bag'
    : gear ? `gear/${gear.kind}/${gear.name}` : `gear/${item.gear.kind}`;
  let c = bareBaked.get(key);
  if (!c) {
    const g = item.what === 'potion' ? potionGrid(item.potion, item.tier, true)
      : item.what === 'food' ? petFoodGrid(true)
      : item.what === 'powder' ? powderGrid(item.powder)
      : item.what === 'scroll' ? scrollGrid(item.line, item.tier)
      : trophy ? trophyGrid(trophy, true)
      : item.what === 'trophy' ? miscGrid(true)
      : gear ? gearGrid(gear.kind, gear.name, true)
      : glyphGrid(ITEM_GLYPHS[item.gear.kind], PAL);
    c = gridCanvas(g);
    bareBaked.set(key, c);
  }
  return c;
}

/** Draws an item's bare icon centred in the ICON-sized (12x12) cell at
 *  (x, y) that list rows leave for it. */
export function drawItemIcon(ctx: CanvasRenderingContext2D, item: Item, x: number, y: number): void {
  const tile = itemTile(item);
  ctx.drawImage(tile, x + Math.floor((ICON - tile.width) / 2), y + Math.floor((ICON - tile.height) / 2));
}
