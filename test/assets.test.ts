import { describe, expect, it } from 'vitest';
import { POSE_FPS } from '../src/archer';
import { POSES } from '../src/ghost';
import { BACKDROPS, meteorFade, particlesAt } from '../src/backdrop';
import { HURT, MOB_ART, paintMob } from '../src/mobart';
import { PROP_H, PROP_W, propAt, PROPS } from '../src/props';
import { PORTAL_H, PORTAL_W, UP_H, UP_W, portalGrid, upPortalGrid } from '../src/portalart';
import { BOT_H, hash, TILESETS, tilesetFor, TOP_H, TOP_W, variantAt } from '../src/tileset';
import { MAP_AREAS } from '../src/world';
import { fillRect, newGrid } from '../src/grid';
import fontPng from '../assets/font.png';
import { FONT_CHARS } from '../src/font';
import { bubbleable, bubbleText, bubbleWidth, dmgLabel, DMG_H } from '../src/dmgfont';
import { NUM_LINE } from '../src/combat';
import { GLYPH, ICON } from '../src/icons';
import { ITEM_GLYPHS } from '../src/itemicons';
import { TROPHIES, TROPHY_TILE, trophyGrid } from '../src/trophyart';
import { MOB_TYPES } from '../src/config';
import { GEAR_ART, GEAR_TILE, gearGrid } from '../src/gearart';


const HEX6 = /^#[0-9a-f]{6}$/i;

/** A paint function that records any pixel outside a w x h box, or with a bad colour. */
function boxChecker(w: number, h: number, colour = HEX6) {
  const bad: string[] = [];
  const paint = (x: number, y: number, c: string, pw = 1, ph = 1): void => {
    if (x < 0 || y < 0 || x + pw > w || y + ph > h || !colour.test(c)) bad.push(`${x},${y} ${pw}x${ph} ${c}`);
  };
  return { paint, bad };
}

describe('archer poses', () => {
  it('every networked pose has a frame rate (but down, drawn as the tombstone)', () => {
    for (const pose of POSES) {
      if (pose === 'dead') continue;
      expect(POSE_FPS[pose]).toBeGreaterThan(0);
    }
  });

  it('new poses go on the end of the networked list (older clients show them as idle)', () => {
    expect(POSES[0]).toBe('idle');
    expect(POSES.indexOf('prone')).toBe(6);
    expect(POSES.indexOf('fall')).toBe(9);
    expect(POSES.indexOf('roll')).toBe(10);
    expect(POSES.indexOf('sit')).toBe(11);
    expect(POSES.indexOf('dead')).toBe(12);
    expect(POSES.indexOf('shootUp')).toBe(POSES.length - 1);
  });
});


describe('tilesets', () => {
  // areas with no set of their own yet use the Harbor's
  const FALLBACK = ['Harbor', 'Dreamwood'];

  it('every area in play has a tileset, and Tide Pools is on the map', () => {
    for (const area of ['Sunlit Shore', 'Whispering Woods', 'Misty Riverbank', 'Mushroom Grotto', 'Dreamwood', 'Tide Pools']) {
      expect(tilesetFor(area)).toBeTruthy();
    }
    expect(MAP_AREAS).toContain('Tide Pools');
  });

  it('every other area on the map has its own tileset', () => {
    for (const area of MAP_AREAS.filter((a) => !FALLBACK.includes(a))) expect(tilesetFor(area).name).toBe(area);
  });

  it('unknown areas fall back to the Harbor (there is no Classic set)', () => {
    expect(tilesetFor('Nowhere').name).toBe('Harbor');
    expect(TILESETS.Classic).toBeUndefined();
    expect(PROPS.Classic).toBeUndefined();
    expect(BACKDROPS.Classic).toBeUndefined();
  });



  it('tile variants are 0-3, all used, and the same for the same tile', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 64; i++) seen.add(variantAt(i, 3));
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
    expect(variantAt(5, 7)).toBe(variantAt(5, 7));
  });

});

describe('props and backdrops', () => {
  it('every area with a tileset has its own props and backdrop', () => {
    for (const area of Object.keys(TILESETS)) {
      expect(PROPS[area]).toBeTruthy();
      expect(BACKDROPS[area]).toBeTruthy();
    }
  });



});


describe('the portal', () => {
  /** Whether a pixel of a portal frame is filled. */
  const filled = (f: number, x: number, y: number): boolean => portalGrid(f).px[(y * PORTAL_W + x) * 4 + 3] > 0;

  it('is an oval: its top corners are empty', () => {
    expect(filled(0, 0, 0)).toBe(false);
  });

  it('is an oval: its middle is filled', () => {
    expect(filled(0, PORTAL_W / 2, 13)).toBe(true);
  });

  it('swirls: the next frame is a different picture', () => {
    expect(portalGrid(1).px.join()).not.toBe(portalGrid(0).px.join());
  });

  it('sits on its ground ring at the bottom', () => {
    expect(filled(0, PORTAL_W / 2, PORTAL_H - 1)).toBe(true);
  });
});

describe('the way up', () => {
  /** A pixel's alpha on a frame of the way up. */
  const alpha = (f: number, x: number, y: number): number => upPortalGrid(f).px[(y * UP_W + x) * 4 + 3];
  /** How many separate lit runs cross a row: one per godray. */
  const rays = (y: number): number => {
    const g = upPortalGrid(0);
    const bright = (x: number): boolean => g.px[(y * UP_W + x) * 4 + 3] >= 56;
    return Array.from({ length: UP_W }, (_, x) => x).filter((x) => bright(x) && (x === 0 || !bright(x - 1))).length;
  };

  it('is larger than the pad', () => {
    expect(UP_W).toBeGreaterThan(PORTAL_W);
  });

  it('its rift runs across: lit near both sides of the top', () => {
    expect(alpha(0, 6, 6)).toBe(255);
    expect(alpha(0, UP_W - 7, 6)).toBe(255);
  });

  it('its light reaches the ground', () => {
    expect(alpha(0, UP_W / 2, UP_H - 1)).toBeGreaterThan(0);
  });

  it('pours down in more than five godrays', () => {
    const underRift = 14;
    expect(rays(underRift)).toBeGreaterThan(5);
  });

  it('shimmers: the next frame is a different picture', () => {
    expect(upPortalGrid(1).px.join()).not.toBe(upPortalGrid(0).px.join());
  });
});

describe('backdrop and tile polish', () => {

  describe('Starfall Observatory comets', () => {
    const comets = BACKDROPS['Starfall Observatory'].particles!;


    it('a comet\'s head is drawn in one of its colours, with the fade as its alpha', () => {
      // a colour with alpha is '#rrggbbaa'; tails stay under 25%, so look for a brighter head
      const headAlphas = (t: number): number[] => particlesAt(comets, t, 320, 240)
        .filter((q) => q.col.length === 9 && comets.cols.includes(q.col.slice(0, 7)))
        .map((q) => parseInt(q.col.slice(7), 16));
      const fading = [0.3, 1.1, 2.7, 5.2].some((t) => headAlphas(t).some((a) => a > 70 && a < 255));
      expect(fading).toBe(true);
    });
  });
});


describe('damage numbers (a bubble font)', () => {


  it('every digit and MISS has a glyph', () => {
    expect(bubbleable('0123456789')).toBe(true);
    expect(bubbleable('MISS')).toBe(true);
    expect(bubbleable('?')).toBe(false);
  });

  it('a crit leads with a bang', () => {
    expect(dmgLabel(1234, true)).toBe('✸1234');
  });

  it('a normal hit has no bang', () => {
    expect(dmgLabel(1234, false)).toBe('1234');
  });

  it('the bang has a glyph', () => {
    expect(bubbleable('✸')).toBe(true);
  });

});

describe('item icons (#910)', () => {
  it('every item glyph is a 10x10 grid', () => {
    for (const [kind, glyph] of Object.entries(ITEM_GLYPHS)) {
      expect(glyph.length, kind).toBe(GLYPH);
      for (const row of glyph) expect(row.length, `${kind}: ${row}`).toBe(GLYPH);
    }
  });

  it('every mob drop has its own icon (#751)', () => {
    for (const drop of MOB_TYPES.flatMap((t) => t.drops ?? [])) expect(TROPHIES[drop], drop).toBeDefined();
  });

  it('a drop\'s icon wears the shared 12x12 tile', () => {
    expect(TROPHY_TILE).toBe(ICON);
  });

  it('a drop\'s glyph is 10x10', () => {
    for (const [name, t] of Object.entries(TROPHIES)) {
      expect(t.rows.length, name).toBe(GLYPH);
      for (const row of t.rows) expect(row.length, name).toBe(GLYPH);
    }
  });

  it('on the floor a drop shows its bare glyph', () => {
    expect(trophyGrid('Blue Shell', true).w).toBe(GLYPH);
  });

  it('a gear icon wears the shared 12x12 tile', () => {
    expect(GEAR_TILE).toBe(ICON);
  });

  it('a gear tier\'s glyph fits the 12x12 tile', () => {
    for (const tiers of Object.values(GEAR_ART)) {
      for (const [name, t] of Object.entries(tiers)) {
        expect(t.rows.length, name).toBeLessThanOrEqual(GEAR_TILE);
        expect(t.rows[0].length, name).toBeLessThanOrEqual(GEAR_TILE);
        for (const row of t.rows) expect(row.length, name).toBe(t.rows[0].length);
      }
    }
  });

  it('a gear glyph is never smaller than the tier below it', () => {
    for (const tiers of Object.values(GEAR_ART)) {
      const sizes = Object.values(tiers).map((t) => t.rows.length); // listed lowest tier first
      expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    }
  });

  it('every gear tier has its own glyph, not a palette swap', () => {
    for (const tiers of Object.values(GEAR_ART)) {
      // a shared frame with its own colours and marks still reads as its own glyph
      const shapes = Object.values(tiers).map((t) => t.rows.join('/') + JSON.stringify(t.pal) + JSON.stringify(t.marks ?? []));
      expect(new Set(shapes).size).toBe(shapes.length);
    }
  });

  it('on the floor a gear tier shows its bare glyph on a 10x10 square', () => {
    expect(gearGrid('weapon', 'Repeaters', true).w).toBe(GLYPH);
    expect(gearGrid('weapon', 'Auroras', true).w).toBe(GLYPH); // the magic tiers fill the tile
    expect(gearGrid('armor', 'Linen Tabard', true).w).toBe(GLYPH); // bare glyphs pad to the shared square
  });
});

describe('see-through colours (#714)', () => {
  it('a #rrggbbaa colour sets the pixel\'s alpha', () => {
    const g = newGrid(1, 1);
    fillRect(g, 0, 0, 1, 1, '#ff000080');
    expect(g.px[3]).toBe(0x80);
  });

  it('a #rrggbb colour is opaque', () => {
    const g = newGrid(1, 1);
    fillRect(g, 0, 0, 1, 1, '#ff0000');
    expect(g.px[3]).toBe(255);
  });
});
