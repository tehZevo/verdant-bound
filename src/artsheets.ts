import { loadGroup, loadImage } from './loading';
import { BACKDROPS, LAYER, wrapPaint } from './backdrop';
import { DECOR_FRAMES, DECOR_SIZE, EMISSIVE, paintDecor, paintSmoke, paintStyled, SMOKE, STYLE_DECOR, TOWN_PALS, type TownStyle } from './towndecor';
import { PROPS, propSize } from './props';
import { canvasGrid, fillRect, flipGrid, gridCanvas, newGrid, type Grid } from './grid';
import { PORTAL_FRAMES, portalGrid, upPortalGrid, festivePortalGrid } from './portalart';
import { boardGrid, NPC_FRAMES, npcGrid, SAGE_LOOKS, type NpcLook } from './npcart';
import { CHAIR_LIST, chairGrid } from './chairart';
import { POTION_TIERS, potionGrid } from './potionart';
import { powderGrid } from './powderart';
import { scrollGrid } from './scrollart';
import { POWDERS, SCROLL_LINES, SCROLL_TIER_LIST } from './config';
import { HATS, hatGrid } from './hatart';
import { isGround, PET_FRAMES, PET_LIST, PET_WALK_FRAMES, petGrid, type PetKind } from './petart';
import { PET_HATS, petHatGrid } from './pethatart';
import { BAKED_ART } from './baked';
import { panelGrid } from './hudart';
import { miscGrid } from './miscart';
import { chestGrid } from './chestart';
import { petBowlGrid, petFoodGrid } from './petfoodart';
import { CYCLONE_FRAMES, cycloneGrid, GEAR_FRAMES, cogShotGrid, GUST_FRAMES, gustGrid, SPIT_FRAMES, SPORE_FRAMES, spitGrid, sporesGrid, stingGrid } from './mobshotart';
import { giftGrid } from './giftart';
import { TROPHIES, trophyGrid } from './trophyart';
import { GEAR_ART, gearGrid } from './gearart';
import type { DecorKind } from './types';

/* ============================================================
   SCENERY SHEETS
   The scenery ships as PNGs (assets/art/<key>.png), one image each:
     prop/<area>/<i>          an area's props (props.ts)
     decor/<kind>/<palette>/<frame>  town decor in each town palette (towndecor.ts), and decor/smoke/<frame>
     decor/em/<kind>/<frame>    a glowing piece's glowing pixels alone (towndecor.ts's EMISSIVE), the
                                day/night cycle's emissive layer, drawn back over the night's tint
     backdrop/<area>/far|mid  an area's two parallax layers (backdrop.ts)
     portal/<frame>           the warp pad (portalart.ts)
     portal-up/<frame>        the ways up the tower (portalart.ts)
     portal-xmas/<frame>      the snowcapped Jollyville portal (#1677)
     npc/<kind>/<frame>       town NPCs (npcart.ts), and npc/board
     pet/<kind>/<frame>       the pets (petart.ts)
     pet/<kind>/walk/<frame>  a ground pet's trot
     pet/<kind>/jump          a ground pet's leap
     pet/<kind>/rest/<frame>  its rest, after a while idle (#1307)
     pet/<kind>/evo/...       its grown form (#1586), the same frames
     pethat/<n>               the pet keeper's hats (pethatart.ts)
     hat/<n>                  the hats (hatart.ts)
     hat/<n>/back             the hats seen from behind, for those that have a back view
     chair/<kind>             the chairs you sit on (chairart.ts)
     potion/<kind>/<tier>     the inventory's potion icons (potionart.ts)
     powder/<kind>            the powders' icons (powderart.ts)
     scroll/<line>/<tier>     the scrolls' icons (scrollart.ts)
     misc/bag                 the generic misc loot icon (miscart.ts)
     misc/petfood             the pet food icon (petfoodart.ts)
     mobshot/sting            the Bee's sting in flight (mobshotart.ts, #889)
     mobshot/spit/<frame>     the Poison Frog's glob of spit
     mobshot/spores/<frame>   a puff of the Toadstool's spore cloud
     mobshot/gust/<frame>     the Giant Hawk's wing beat (#942)
     mobshot/cyclone/<frame>  the Giant Hawk's cyclone
     mobshot/gear/<frame>     the Giant Clockwork Golem's gear shot (#1481)
     misc/gift                Santa's jolly gift box (giftart.ts)
     misc/petbowl             the food bowl at the pet keeper's stall
     trophy/<name>            each mob drop's own icon (trophyart.ts)
     gear/<kind>/<name>       each gear tier's own icon (gearart.ts)
     hud/panel                the panel behind the bottom bars (hudart.ts)
   baked from those painters by `npm run bake`. art(key) is the loaded
   PNG, or the painter's output until it has loaded.
   ============================================================ */

const DECOR_KINDS = Object.keys(DECOR_SIZE) as DecorKind[];

/** Paint into a fresh grid. */
function paint(w: number, h: number, draw: (p: (x: number, y: number, col: string, w?: number, h?: number) => void) => void): Grid {
  const g = newGrid(w, h);
  draw((x, y, col, pw = 1, ph = 1) => fillRect(g, x, y, pw, ph, col));
  return g;
}

/** Every piece of scenery's painter, by key. */
/** A pet form's sheets (its base, or its grown form under evo/): the flap /
 *  idle frames, its rest, and a ground pet's trot and leap. */
function petSheets(evo: boolean): [string, () => Grid][] {
  const at = (k: PetKind): string => (evo ? `pet/${k}/evo` : `pet/${k}`);
  const ground = PET_LIST.filter(isGround);
  return [
    ...PET_LIST.flatMap((k) => Array.from({ length: PET_FRAMES }, (_, f): [string, () => Grid] => [`${at(k)}/${f}`, () => petGrid(k, f, 'idle', evo)])),
    ...ground.flatMap((k) => Array.from({ length: PET_WALK_FRAMES }, (_, f): [string, () => Grid] => [`${at(k)}/walk/${f}`, () => petGrid(k, f, 'trot', evo)])),
    ...ground.map((k): [string, () => Grid] => [`${at(k)}/jump`, () => petGrid(k, 0, 'jump', evo)]),
    ...PET_LIST.flatMap((k) => Array.from({ length: PET_FRAMES }, (_, f): [string, () => Grid] => [`${at(k)}/rest/${f}`, () => petGrid(k, f, 'rest', evo)])),
  ];
}

export const ART_GEN: Record<string, () => Grid> = {
  ...Object.fromEntries(Array.from({ length: PORTAL_FRAMES }, (_, f) => [`portal/${f}`, () => portalGrid(f)])),
  ...Object.fromEntries(Array.from({ length: PORTAL_FRAMES }, (_, f) => [`portal-up/${f}`, () => upPortalGrid(f)])),
  ...Object.fromEntries(Array.from({ length: PORTAL_FRAMES }, (_, f) => [`portal-xmas/${f}`, () => festivePortalGrid(f)])),
  'npc/board': boardGrid,
  'hud/panel': panelGrid,
  'misc/bag': miscGrid,
  'chest/closed': () => chestGrid(false),
  'chest/open': () => chestGrid(true),
  'misc/petfood': petFoodGrid,
  'mobshot/sting': stingGrid,
  ...Object.fromEntries(Array.from({ length: SPIT_FRAMES }, (_, f) => [`mobshot/spit/${f}`, () => spitGrid(f)])),
  ...Object.fromEntries(Array.from({ length: SPORE_FRAMES }, (_, f) => [`mobshot/spores/${f}`, () => sporesGrid(f)])),
  ...Object.fromEntries(Array.from({ length: GUST_FRAMES }, (_, f) => [`mobshot/gust/${f}`, () => gustGrid(f)])),
  ...Object.fromEntries(Array.from({ length: CYCLONE_FRAMES }, (_, f) => [`mobshot/cyclone/${f}`, () => cycloneGrid(f)])),
  ...Object.fromEntries(Array.from({ length: GEAR_FRAMES }, (_, f) => [`mobshot/gear/${f}`, () => cogShotGrid(f)])),
  'misc/gift': giftGrid,
  'misc/petbowl': petBowlGrid,
  ...Object.fromEntries(Object.keys(TROPHIES).map((n) => [`trophy/${n}`, () => trophyGrid(n)])),
  ...Object.fromEntries((['weapon', 'armor'] as const).flatMap((k) =>
    Object.keys(GEAR_ART[k]).map((n) => [`gear/${k}/${n}`, () => gearGrid(k, n)]))),
  ...Object.fromEntries((['shop', 'santa', 'stylist', 'trainer', 'pets', ...SAGE_LOOKS, 'chairs', 'smith'] as NpcLook[]).flatMap((k) =>
    Array.from({ length: NPC_FRAMES }, (_, f) => [`npc/${k}/${f}`, () => npcGrid(k, f)]))),
  ...Object.fromEntries(CHAIR_LIST.map((k) => [`chair/${k}`, () => chairGrid(k)])),
  ...Object.fromEntries((['hp', 'mp'] as const).flatMap((k) => POTION_TIERS.map((t) => [`potion/${k}/${t}`, () => potionGrid(k, t)]))),
  ...Object.fromEntries(POWDERS.map((k) => [`powder/${k}`, () => powderGrid(k)])),
  ...Object.fromEntries(SCROLL_LINES.flatMap((l) => SCROLL_TIER_LIST.map((t) => [`scroll/${l}/${t}`, () => scrollGrid(l, t)]))),
  ...Object.fromEntries(HATS.map((_, i) => [`hat/${i + 1}`, () => hatGrid(i + 1)])),
  ...Object.fromEntries(HATS.flatMap((h, i) => (h.back ? [[`hat/${i + 1}/back`, () => hatGrid(i + 1, true)]] : []))),
  ...Object.fromEntries([...petSheets(false), ...petSheets(true)]),
  ...Object.fromEntries(PET_HATS.map((_, i) => [`pethat/${i + 1}`, () => petHatGrid(i + 1)])),
  ...Object.fromEntries(Object.entries(PROPS).flatMap(([area, ps]) =>
    ps.map((p, i) => [`prop/${area}/${i}`, () => paint(propSize(area, i).w, propSize(area, i).h, p)]))),
  ...Object.fromEntries(DECOR_KINDS.flatMap((kind) => TOWN_PALS.flatMap((pal, i) => Array.from({ length: DECOR_FRAMES[kind] }, (_, f) =>
    [`decor/${kind}/${i}/${f}`, () => paint(DECOR_SIZE[kind].w, DECOR_SIZE[kind].h, (p) => paintDecor(kind, pal, p, false, f))])))),
  ...Object.fromEntries((Object.keys(STYLE_DECOR) as TownStyle[]).flatMap((style) => (Object.keys(STYLE_DECOR[style]) as DecorKind[]).flatMap((kind) =>
    Array.from({ length: DECOR_FRAMES[kind] }, (_, f) =>
      [`decor/${style}/${kind}/${f}`, () => paint(DECOR_SIZE[kind].w, DECOR_SIZE[kind].h, (p) => paintStyled(style, kind, p, f))])))),
  ...Object.fromEntries((Object.keys(EMISSIVE) as DecorKind[]).flatMap((kind) =>
    Array.from({ length: DECOR_FRAMES[kind] }, (_, f) =>
      [`decor/em/${kind}/${f}`, () => paint(DECOR_SIZE[kind].w, DECOR_SIZE[kind].h, (p) => EMISSIVE[kind]!(p, f))]))),
  ...Object.fromEntries(Array.from({ length: SMOKE.frames }, (_, f) => [`decor/smoke/${f}`, () => paint(SMOKE.w, SMOKE.h, (p) => paintSmoke(p, f))])),
  ...Object.fromEntries(Object.entries(BACKDROPS).flatMap(([area, bd]) => (['far', 'mid'] as const).map((layer) =>
    [`backdrop/${area}/${layer}`, () => paint(LAYER, LAYER, (p) => bd[layer](wrapPaint((x, y, col, w, h) => p(x, y, col, w, h))))]))),
};

const loaded = new Map<string, Grid>();
const canvases = new Map<string, HTMLCanvasElement>();

/** Start decoding every baked piece of scenery (no-op headless). */
export function loadArtSheets(): void {
  if (typeof Image === 'undefined') return;
  loadGroup('scenery', Object.entries(BAKED_ART).map(([key, { src }]) => loadImage(src).then((img) => {
    loaded.set(key, canvasGrid(img, img.width, img.height));
    for (const k of [key, key + '|flip']) canvases.delete(k); // redraw from the PNG
  })));
}

/** A piece of scenery's pixels: the baked PNG, or its painter's until that loads. */
export function artGrid(key: string): Grid {
  let g = loaded.get(key);
  if (!g) { g = ART_GEN[key](); loaded.set(key, g); }
  return g;
}

/** A piece of scenery as a canvas (mirrored if `flip`), cached. */
export function art(key: string, flip = false): HTMLCanvasElement {
  const k = flip ? key + '|flip' : key;
  let c = canvases.get(k);
  if (!c) { const g = artGrid(key); c = gridCanvas(flip ? flipGrid(g) : g); canvases.set(k, c); }
  return c;
}
