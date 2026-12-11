import { gridCanvas, hexRgb, newGrid } from './grid';
import { EYES, HAIR_COLS, lookKey, OUTFITS, SKINS, type Look } from './look';
import { HATS, hatView } from './hatart';
import { art } from './artsheets';
import { archerFrameIndex } from './archer';
import type { Emote } from './emotes';
import { HELD_XBOW } from './heldart';

/* ============================================================
   LAYERED PLAYER SPRITE (#390)
   The new 20x28 archer, drawn as layers stacked back to front:
   [back hair,] back crossbow, back arm, body, head, face, hair, hat, front
   crossbow, front arm. The hair is the look's style (its body's own list). Each layer is
   hand-drawn per frame as letter rows (facing right), recoloured per
   look like the old sheets. The head, face and hair are drawn once
   and placed at each frame's head offset, so faces and hair styles
   work in every pose. Each frame also gives its two hand points, where
   the crossbows are held (the equipped weapon's own pair, #1456).
   Long hair also has a back layer, behind everything; hair may reach past
   the 20x28 frame, into the stacking canvas's padding.
   Poses not drawn yet show the idle. The art comes from specs/rendering/player-sketches
   (big.mjs for him, fem.mjs for her).
   ============================================================ */

export const LAYER_W = 20, LAYER_H = 28;

/** A piece of one layer: letter rows ('.' is clear) with their top-left, and
 *  any colours of its own over the look's (a weapon tier's crossbow). */
interface Cel { x: number; y: number; rows: string[]; pal?: Record<string, string> }

/** A frame's back and front hand points. */
type Hands = [[number, number], [number, number]];
/** Each hand's crossbow angle, back then front. */
type Xbows = [XbowAngle, XbowAngle];

/** One frame of a pose. The body and arms are in frame pixels; `head` moves
 *  the head, face and hair (drawn in head pixels: the idle's head sits at 0,0). */
interface LayerFrame {
  back: Cel; body: Cel; front: Cel;
  head: [number, number];
  /** the back and front hands, in frame pixels */
  hands: Hands;
  /** the face shown, picked by withFace from the face clock (blinks) and any
   *  emote; pose data leaves it out, and the face is open */
  face?: FaceKey;
  /** eyes squeezed shut for the whole pose (the roll) */
  shut?: boolean;
  /** her hair's state (FEMALE_HAIRS); his frames leave it out */
  hair?: HairKey;
  /** seen from behind (the climb): the back of the head, its hair and the hat's back view, no face */
  rear?: boolean;
  /** the crossbows put away (the climb and the roll need both hands; the sit rests them) */
  stowed?: boolean;
  /** how the crossbows are held: the idle hangs them at 45°, the rest hold
   *  them level; a pair sets each hand's (back, front), as the shot's one-two */
  xbow?: XbowAngle | Xbows;
}

/** Rows written run-length style: '3. o 2h' is three clear cells, an outline, two hair. */
const rle = (s: string): string =>
  s.split(' ').map((t) => { const m = /^(\d+)(.)$/.exec(t); return m ? m[2].repeat(Number(m[1])) : t; }).join('');
const cel = (x: number, y: number, rows: string[]): Cel => ({ x, y, rows: rows.map(rle) });

/* ---------------- palette ----------------
   Fixed letters keep their colour; the rest follow the look (layerPalette). */
const FIXED: Record<string, string> = {
  o: '#1b2235', // outline
  e: '#000000', w: '#ffffff', // pupil, glint (the iris E and its dark top b follow the look)
  m: '#6a3a2a', // mouth
  v: '#e0d2aa', V: '#bba882', X: '#6e6048', // shirt, shadow, outline
  p: '#6a5040', P: '#4e3a2e', Y: '#2e2219', // trousers and bracers, shadow, outline
  f: '#3e3028', F: '#1c1410', // boots, outline
  n: '#3a2a20', y: '#d4ac52', // belt, buckle
  M: '#b8323a', u: '#f0a49a', t: '#8fd0ff', // an open mouth, a blush, tears and sweat
  k: '#a8743c', K: '#7a5028', q: '#3a2414', // crossbow stock, shadow, outline
  g: '#c9d3de', z: '#3c4656', x: '#ece4cc', // its steel prod, the prod's dark edge, the string
};

/** A colour mixed part way (0-1) toward another. */
function mix(a: string, b: string, k: number): string {
  const [r1, g1, b1] = hexRgb(a), [r2, g2, b2] = hexRgb(b);
  const ch = (x: number, y: number): string => Math.round(x + (y - x) * k).toString(16).padStart(2, '0');
  return `#${ch(r1, r2)}${ch(g1, g2)}${ch(b1, b2)}`;
}

/** A look's colours. Hair: h, shadow H, highlight i. Skin: s, shadow S, the
 *  arms' outline D. Eyes: iris E, its dark top b. The outfit's tunic colours the mantle (c, C, outline Q)
 *  and its cape colours the scarf (r, R, outline Z). */
export function layerPalette(l: Look): Record<string, string> {
  const [h, H] = HAIR_COLS[l.hair], [s, S, D] = SKINS[l.skin], [E, b] = EYES[l.eyes], [t, T, c, C] = OUTFITS[l.outfit];
  return {
    ...FIXED, h, H, i: mix(h, '#ffffff', 0.35), s, S, D, E, b,
    c: t, C: T, Q: mix(T, '#000000', 0.45), r: c, R: C, Z: mix(C, '#000000', 0.45),
  };
}

/* ---------------- head (head pixels) ---------------- */

/** The bare head: skin, the ear and outline, round at the back, the chin tapering in. */
const HEAD = cel(1, 1, [
  '5. 6o 5.',
  '3. 2o 6s 2o 3.',
  '2. o 10s o 2.',
  '. o 12s o .',
  'o 14s o',
  'o 14s o',
  'o 14s o',
  'o 14s o',
  'o s S 12s o',
  'o S s S 11s o', // ear
  'o s S 12s o',
  '. o S 12s o .',
  '2. o S 10s o .',
  '3. o 2S 6s S o 2.', // chin
]);

/** The emotes (F1-F7), each a face of its own: shown in place of the pose's
 *  face while one plays (#687). From emo.mjs. */
// cels:emotes (written by `npm run cels` from emo.mjs: edit the sketch, not these)
const EMOTE_FACES = {
  flinch: cel(7, 7, ['H 5. H', '. 2H 2. H .', '. e w 2. e w', '. 2o 2. 2o', '. E o 2. E o', '7.', '3. 2m 2.']),
  smile: cel(6, 8, ['. 3H 2. 2H .', '9.', '2. o 4. o .', 'u o . o 2. o . u', '3. 4o 2.', '3. o 2M o 2.', '4. 2o 3.']),
  unamused: cel(7, 9, ['3o 2. 3o', '. 2o 2. 2o .', '. 2E 2. 2E .', '3. S 2o 2.']),
  cry: cel(7, 7, ['2. o 2. o 2.', '2o 4. 2o', '8.', '. 2o 2. 2o .', '. t 4. t .', '. t . 2o 3.', '2. o 2. o 2.']),
  angry: cel(7, 7, ['o 6. o', '. 2o 2. 2o .', '. 6o .', '. w e 2. e w .', '. 2w 2. 2w .', '2. 4o 2.', '2. o 2M o 2.', '2. 4o 2.']),
  surprised: cel(7, 7, ['3o 2. 3o .', '8. t', '. 2o 2. 2o . t', '. w e 2. w e 2.', '. 2w 2. 2w 2.', '3. 2o 4.', '3. 2o 4.']),
  ugh: cel(7, 8, ['3o 2. 2o', '7.', '. 2o 2. 2o', '7.', '7.', '2. 4o .']),
};
// end cels

/** Faces, over the head: brows; eyes (pupil and glint, the iris's dark top
 *  and the pupil, the iris and its corner); a row of skin; a small mouth. */
const FACES = {
  ...EMOTE_FACES,
  neutral: cel(7, 8, ['3H 2. 2H', '. e w 2. e w', '. b e 2. b e', '. E o 2. E o', '7.', '3. 2m 2.']),
  blink: cel(7, 8, ['3H 2. 2H', '7.', '. 2o 2. 2o', '7.', '7.', '3. 2m 2.']),
  // hers: each eye's top line runs a pixel past its outer corner and flicks
  // up (the back brow gives its outer pixel to the flick); shut, the line
  // runs out past the corners
  lashes: cel(6, 8, ['o . 2H 2. 2H . o', '. o e w 2. e w o .', '2. b e 2. b e 2.', '2. E o 2. E o 2.', '10.', '4. 2m 4.']),
  lashesBlink: cel(6, 8, ['2. 2H 2. 2H 2.', '10.', '. 3o 2. 3o .', '10.', '10.', '4. 2m 4.']),
  // her flinch (#1101, #1552), by his rules on her lashes: eyes open in their
  // own colours, the lower lid rides the eye's middle row over the iris's dark
  // top so the iris row keeps its colour, each brow's outer end up a row
  lashesFlinch: cel(6, 7, ['2. H 4. H 2.', 'o 2. H 2. H 2. o', '. o e w 2. e w o .', '2. 2o 2. 2o 2.', '2. E o 2. E o 2.', '10.', '4. 2m 4.']),
};
type FaceKey = keyof typeof FACES;

/** Which drawing of her hair a frame shows: trailing a frame behind her
 *  turn (lag), lifted on the fall and dive, tucked short (the roll and prone),
 *  or from behind (the climb, mirrored on its second step). His hair sits the
 *  same in every pose: the front view, or the back of the head when `rear`. */
type HairKey = 'lag-1' | 'lag0' | 'lag1' | 'lift0' | 'lift1' | 'tuck' | 'prone' | 'rear0' | 'rear1';

/** The hair styles (#689, #933), per body, by look.style: his (Short, Shaggy,
 *  Spiky) over his head, hers (Long wavy, Ponytail, Twin tails, Twin drills) in each of
 *  her hair's states, a back layer behind everything and a front one over
 *  the head. From hair.mjs. */
// cels:hair (written by `npm run cels` from hair.mjs: edit the sketch, not these)
export const MALE_HAIRS: { front: Cel; rear: Cel }[] = [
  { front: cel(2, 2, ['4. 6h 4.', '2. 2h 3i 5h 2.', '. 2h 2i 8h .', 'h H 12h', 'h H 6h 5. h', 'h H 3h 9.', 'h H h 11.', 'h 13.', '14.', 'h 13.']),
    rear: cel(0, 0, ['20.', '20.', '6. 6h 8.', '4. 3h 3i 4h 6.', '3. 2h 3i 7h 5.', '2. 2h 2i 10h 4.', '2. 2h i 11h 4.', '2. 14h 4.', '2. 14h 4.', '2. 14h 4.', '2. 2h H 8h H 2h 4.', '2. h H 10h H h 4.', '3. H h H 6h H h H 5.', '5. H . H 2. H . H 7.', '20.']) }, // SHORT
  { front: cel(0, 0, ['5. 3o . 4o 5.', '3. 2o h 2i o 4h 2o 3.', '2. o h 3i 8h o 2.', '. o h i 12h o .', 'o 8h H 7h o', 'o 2h H 4h H 4h H 3h o', 'o 2h H 3h 2H 3h 2H 3h o', 'o 2h H 2h H 2. H h H 2. H 2h o', 'o 2h H h H 4. H 4. H h o', 'o h H h H 11. H o', 'o h H h H 11. H o', 'o h H h H 13.', '2o . h H 13.', 'o 2. o 14.']),
    rear: cel(-1, 0, ['6. 3o . 4o 6.', '4. 2o 2h i o i 3h 2o 4.', '3. o 2h 4i 6h o 3.', '2. o 2h 3i 9h o 2.', '. o 16h o .', '. o 3h H 12h o .', '. o 3h H 12h o .', '. o 8h H 7h o .', '. o 8h H 7h o .', 'o 3h H 9h H 4h o', 'o 3h H 10h H 3h o', '. o 2h H 10h H 2h o .', '. o 6h H h 2H 6h o .', '2. 2o . h 2H . 2H . 2H h . 2o 2.']) }, // SHAGGY
  { front: cel(0, -2, ['4. o 4. o 7.', '3. o h o 2. o h o 3. o 2.', '2. o 3h 2o 3h o . o h o .', '. o 3h 3i 3h H o 3h o', 'o 2h 3i h H 8h o', '. o h H 11h o .', '2. o H 11h o .', '2. h H 6h 5H h .', '2. h H 2h 4H 5. H .', '2. h 3H 3. H 7.', '2. h H 13.', '2. H 14.', '17.', '2. H 14.']),
    rear: cel(0, -2, ['8. o 9.', '3. o 3. o h o 3. o 4.', '2. o h o . o h H h o . o h o 3.', '2. o H h o 4i h o h H h o 2.', '. o 3h 3i 8h o .', 'o 16h o', '. o 6h H 7h o .', '. o 6h H 7h o .', '. o 14h o .', '. o 14h o .', '. o 14h o .', '2. H 2h H 5h H 3h H 2.', '2. H 2h H 5h H 3h H 2.', '2. 3h 2H 2h 2H 2h 2H h 2.', '3. h H 2. 2H 2. 2H 5.']) }, // SPIKY
];
export const FEMALE_HAIRS: Record<HairKey, { back?: Cel; front: Cel }>[] = [
  { // LONG
    'lag-1': { back: cel(-5, -1, ['9. 9o .', '7. 2o 2h 4i 3h .', '5. 2o h 3i 4h H 2h .', '3. 2o 2h i 2h H 5h H h .', '4. o 6h H 5h H .', '3. o 8h H 4h H .', '3. o 8h H 5h .', '2. o 10h H 3h H .', '2. o 14h H .', '. o 2h H 4h H 4h H 3h .', '. o 2h H 4h H 4h H 3h .', '2. o 2h H 4h H 4h H 2h .', '2. o 2h H 4h H 4h H 2h .', '2. o 3h H 4h H 4h 2H .', '2. o 3h H 4h H 4h 2H .', '3. o 2h H 4h H 4h H h H', '3. o 2h H 4h H 4h H 2h', '2. o 2h H 4h H 4h H 3h', '. o 3h H 4h H 4h H 3h', 'o 3h H 4h H 4h H 3h o', 'o 3h H h o 2h H 4h H 3h o', '. o 2h H o . o h H 2h . h H 3h .', '2. o h o 3. o h o 3. h H h 2.', '3. o 5. o 5. H 3.']),
      front: cel(-1, -1, ['5. 9o 8.', '3. 2o 2h 4i 3h 2o 6.', '2. o h 3i 4h H 4h o 5.', '. 2h i 2h H 5h H 4h o 4.', 'o 6h H 5h H 3h o 4.', '8h H 4h H 4h o 3.', '8h H 5h H 3h o 3.', '9h 3H 3h H 2h o 3.', '8h H 3. H 3h H h o 3.', 'H 4h H 2h 7. H . H o 3.', 'H 4h H h H 9. H o 3.', 'h H 2h 4H 9. H o 3.', 'h H h H 12. H 2h o 2.', '2h 2H 13. H 2h o .', '17. o 2h o .', '18. o 2h o', '17. o 2h o .', '17. 2h o 2.', '16. 3o 3.']) },
    'lag0': { back: cel(-6, -1, ['10. 9o', '8. 2o 2h 4i 3h', '6. 2o h 3i 4h H 2h', '4. 2o 2h i 2h H 5h H h', '5. o 6h H 5h H', '4. o 8h H 4h H', '4. o 8h H 5h', '3. o 10h H 3h H', '3. o 14h H', '2. o 2h H 4h H 4h H 3h', '2. o 2h H 4h H 4h H 3h', '3. o 2h H 4h H 4h H 2h', '3. o 2h H 4h H 4h H 2h', '3. o 3h H 4h H 4h 2H', '3. o 3h H 4h H 4h 2H', '3. o 3h H 4h H 4h 2H', '3. o 3h H 4h H 4h H h', '2. o 3h H 4h H 4h H 2h', '. o 4h H 4h H 4h H 2h', 'o 4h H 4h H 4h H 2h o', 'o 4h H o 3h H 4h H 2h o', '. o 3h o . o 2h H h . 2h H 2h .', '2. o h o 3. o h o 3. 2h H 2.', '3. o 5. o 5. h 3.']),
      front: cel(-1, -1, ['5. 9o 7.', '3. 2o 2h 4i 3h 2o 5.', '2. o h 3i 4h H 4h o 4.', '. 2h i 2h H 5h H 4h o 3.', 'o 6h H 5h H 3h o 3.', '8h H 4h H 4h o 2.', '8h H 5h H 3h o 2.', '9h 3H 3h H 2h o 2.', '8h H 3. H 3h H h o 2.', 'H 4h H 2h 7. H . H o 2.', 'H 4h H h H 9. H o 2.', 'h H 2h 4H 9. H o 2.', 'h H h H 12. H 2h o .', '2h 2H 13. H 2h o', '17. H 2h o', '17. o 2h o', '16. o H h o .', '16. H h o 2.', '15. 3o 3.']) },
    'lag1': { back: cel(-7, -1, ['11. 9o', '9. 2o 2h 4i 3h', '7. 2o h 3i 4h H 2h', '5. 2o 2h i 2h H 5h H h', '6. o 6h H 5h H', '5. o 8h H 4h H', '5. o 8h H 5h', '4. o 10h H 3h H', '4. o 14h H', '3. o 2h H 4h H 4h H 3h', '3. o 2h H 4h H 4h H 3h', '4. o 2h H 4h H 4h H 2h', '4. o 2h H 4h H 4h H 2h', '4. o 3h H 4h H 4h 2H', '4. o 3h H 4h H 4h 2H', '3. o 4h H 4h H 4h H .', '3. o 4h H 4h H 4h H .', '2. o 4h H 4h H 4h H h .', '. o H 4h H 4h H 4h H h .', 'o H 4h H 4h H 4h H 2h .', 'o H 4h o 4h H 4h H 2h .', '. o 3h o . o 3h H . 3h H h 2.', '2. o h o 3. o h o 3. 3h 3.', '3. o 5. o 5. h 4.']),
      front: cel(-1, -1, ['5. 9o 7.', '3. 2o 2h 4i 3h 2o 5.', '2. o h 3i 4h H 4h o 4.', '. 2h i 2h H 5h H 4h o 3.', 'o 6h H 5h H 3h o 3.', '8h H 4h H 4h o 2.', '8h H 5h H 3h o 2.', '9h 3H 3h H 2h o 2.', '8h H 3. H 3h H h o 2.', 'H 4h H 2h 7. H . H o 2.', 'H 4h H h H 9. H o 2.', 'h H 2h 4H 9. H o 2.', 'h H h H 12. H 2h o .', '2h 2H 13. H 2h o', '17. H 2h o', '16. h H h o .', '15. 2h H o 2.', '15. h H o 3.', '14. 3o 4.']) },
    'lift0': { back: cel(-6, -1, ['10. 9o', '8. 2o 2h 4i 3h', '6. 2o h 3i 4h H 2h', '4. 2o 2h i 2h H 5h H h', '5. o 6h H 5h H', '4. o 8h H 4h H', '4. o 8h H 5h', '2. 2o 10h H 3h H', '2. o 15h H', '. o 3h H 4h H 4h H 3h', '. o 3h H 4h H 4h H 3h', '. o 4h H 4h H 4h H 2h', '. o 4h H 4h H 4h H 2h', 'o h H 3h o H 4h H 4h 2H', '. o H 2h o . o 3h H . H 3h H .', '2. o h o 3. o h H 3. H h H 2.', '3. o 5. o 5. h 3.']),
      front: cel(-1, -1, ['5. 9o 7.', '3. 2o 2h 4i 3h 2o 5.', '2. o h 3i 4h H 4h o 4.', '. 2h i 2h H 5h H 4h o 3.', 'o 6h H 5h H 3h o 3.', '8h H 4h H 4h o 2.', '8h H 5h H 3h o 2.', '9h 3H 3h H 2h o 2.', '8h H 3. H 3h H h o 2.', 'H 4h H 2h 7. H . H o 2.', 'H 4h H h H 9. H o 2.', 'h H 2h 4H 9. H o 2.', 'h H h H 12. H 2h o .', 'h o 2H 13. H 2h o', '17. H h o .', '17. 3o .']) },
    'lift1': { back: cel(-7, -1, ['11. 9o', '9. 2o 2h 4i 3h', '7. 2o h 3i 4h H 2h', '5. 2o 2h i 2h H 5h H h', '6. o 6h H 5h H', '5. o 8h H 4h H', '4. o 9h H 5h', '3. o 11h H 3h H', '2. o 16h H', '2. o 3h H 4h H 4h H 3h', '. o 4h H 4h H 4h H 3h', '2. o 4h H 4h H 4h H 2h', '. o H 4h H 4h H 4h H 2h', '2. o H 4h H 4h H 4h 2H', '2o h H 2h o h H 3h 2H 4h 2H', '. o h H h o . o H 2h H . H 3h H . H', '2. o H o 3. o 2h 3. 3h 3.', '3. o 5. o 5. h 4.']),
      front: cel(-1, -1, ['5. 9o 7.', '3. 2o 2h 4i 3h 2o 5.', '2. o h 3i 4h H 4h o 4.', '. 2h i 2h H 5h H 4h o 3.', 'o 6h H 5h H 3h o 3.', '8h H 4h H 4h o 2.', '8h H 5h H 3h o 2.', '9h 3H 3h H 2h o 2.', '8h H 3. H 3h H h o 2.', 'H 4h H 2h 7. H . H o 2.', 'H 4h H h H 9. H o 2.', 'h H 2h 4H 9. H o 2.', 'h H h H 12. H 2h o .', '2h 2H 13. H 2h o', '17. H 2h o', '17. o h o .', '16. 3o 2.']) },
    'tuck': { back: cel(-6, -1, ['10. 9o', '8. 2o 2h 4i 3h', '6. 2o h 3i 4h H 2h', '4. 2o 2h i 2h H 5h H h', '5. o 6h H 5h H', '4. o 8h H 4h H', '4. o 8h H 5h', '2. 2o 10h H 3h H', '2. o 15h H', '. o 3h H 4h H 4h H 3h', '. o 3h H 4h H 4h H 3h', '. o 4h H 4h H 4h H 2h', '. o 4h H 4h H 4h H 2h', 'o h H 3h o H 4h H 4h 2H', '. o H 2h o . o 3h H . H 3h H .', '2. o h o 3. o h H 3. H h H 2.', '3. o 5. o 5. h 3.']),
      front: cel(-1, -1, ['5. 9o 6.', '3. 2o 2h 4i 3h 2o 4.', '2. o h 3i 4h H 4h o 3.', '. 2h i 2h H 5h H 4h o 2.', 'o 6h H 5h H 3h o 2.', '8h H 4h H 4h o .', '8h H 5h H 3h o .', '9h 3H 3h H 2h o .', '8h H 3. H 3h H h o .', 'H 4h H 2h 7. H . H o .', 'H 4h H h H 9. H o .', 'h H 2h 4H 9. H o .', 'h H h H 12. H 2h o', 'h o 2H 13. H h o', '17. 3o']) },
    'prone': { back: cel(-6, -1, ['10. 9o', '8. 2o 2h 4i 3h', '6. 2o h 3i 4h H 2h', '4. 2o 2h i 2h H 5h H h', '5. o 6h H 5h H', '4. o 8h H 4h H', '4. o 8h H 5h', '2. 2o 10h H 3h H', '2. o 15h H', '. o 3h H 4h H 4h H 3h', '. o 3h H 4h H 4h H 3h', '. o 4h H 4h H 4h H 2h', '. o 4h H 4h H 4h H 2h', 'o h H 3h o H 4h H 4h 2H', '. o H 2h o . o 3h H . H 3h H .', '2. o h o 3. o h H 3. H h H 2.']),
      front: cel(-1, -1, ['5. 9o 6.', '3. 2o 2h 4i 3h 2o 4.', '2. o h 3i 4h H 4h o 3.', '. 2h i 2h H 5h H 4h o 2.', 'o 6h H 5h H 3h o 2.', '8h H 4h H 4h o .', '8h H 5h H 3h o .', '9h 3H 3h H 2h o .', '8h H 3. H 3h H h o .', 'H 4h H 2h 7. H . H o .', 'H 4h H h H 9. H o .', 'h H 2h 4H 9. H o .', 'h H h H 12. H 2h o', 'h o 2H 13. H h o', '17. 3o']) },
    rear0: { front: cel(0, 0, ['5. 8o 5.', '3. 2o h 4i 3h 2o 3.', '2. o h 3i 8h o 2.', '. o h i 12h o .', 'o 16h o', 'o 16h o', 'o h H 3h H 3h H 3h H 2h o', 'o H 3h H 3h H 3h H 3h o', 'o H 3h H 3h H 3h H 3h o', 'o H 3h H 3h H 3h H 3h o', 'o H 3h H 3h H 3h H 3h o', 'o h H 3h H 3h H 3h H 2h o', 'o h H 3h H 3h H 3h H 2h o', 'o 2h H 3h H 3h H 3h H h o', 'o 2h H 3h H 3h H 3h H h o', 'o 2h H o 2h H o 2h H o 2h H 2o', '. o h o . o h o . o h o . o h o . o', '2. o 3. o 3. o 3. o 3.']) },
    rear1: { front: cel(0, 0, ['5. 8o 5.', '3. 2o 3h 4i h 2o 3.', '2. o 8h 3i h o 2.', '. o 12h i h o .', 'o 16h o', 'o 16h o', 'o 2h H 3h H 3h H 3h H h o', 'o 3h H 3h H 3h H 3h H o', 'o 3h H 3h H 3h H 3h H o', 'o 3h H 3h H 3h H 3h H o', 'o 3h H 3h H 3h H 3h H o', 'o 2h H 3h H 3h H 3h H h o', 'o 2h H 3h H 3h H 3h H h o', 'o h H 3h H 3h H 3h H 2h o', 'o h H 3h H 3h H 3h H 2h o', '2o H 2h o H 2h o H 2h o H 2h o', 'o . o h o . o h o . o h o . o h o .', '3. o 3. o 3. o 3. o 2.']) },
  },
  { // PONYTAIL
    'lag-1': { back: cel(-6, 2, ['5. 2o', '3. 2o 2h', '2. o 2h o h', '. o 3h o .', 'o 5h .', 'o 5h .', 'o 4h H .', '. o 3h H o', '. o 3h o .', '. o 3h o .', '. 2o 2h o .', '3. o 2h o', '3. o 2h o', '3. o h o .', '4. 2o .']),
      front: cel(-1, -1, ['5. 9o 5.', '3. 2o 2h 4i 3h 2o 3.', '2. o h 3i 4h H 4h o 2.', '. o h i 2h H 5h H 4h o .', '7h H 5h H 3h o .', 'o 7h H 4h H 4h o', 'o 7h H 5h H 3h o', '. 8h 3H 3h H 2h o', '. 7h H 3. H 3h H h o', '. 3h 4H 7. H . H o', '17. H o', '17. H o']) },
    'lag0': { back: cel(-6, 2, ['5. 2o', '3. 2o 2h', '2. o 2h o h', '. o 3h o .', 'o 5h .', 'o 5h .', 'o 4h H .', 'o 4h o .', 'o H 2h o 2.', 'o H 2h o 2.', 'o h H h o 2.', '. o H h o 2.', '. o H h o 2.', '. o H o 3.', '2. 2o 3.']),
      front: cel(-1, -1, ['5. 9o 5.', '3. 2o 2h 4i 3h 2o 3.', '2. o h 3i 4h H 4h o 2.', '. o h i 2h H 5h H 4h o .', '7h H 5h H 3h o .', 'o 7h H 4h H 4h o', 'o 7h H 5h H 3h o', '. 8h 3H 3h H 2h o', '. 7h H 3. H 3h H h o', '. o 2h 4H 7. H . H o', '17. H o', '17. H o']) },
    'lag1': { back: cel(-7, 2, ['6. 2o', '4. 2o 2h', '3. o 2h o h', '2. o 3h o .', '. o 5h .', '. o 5h .', '. o 4h o .', 'o H 3h o 2.', 'o h H h o 3.', 'o h H h o 3.', 'o 2h H o 3.', 'o 2h o 4.', 'o 2h o 4.', 'o h o 5.', '. 2o 5.']),
      front: cel(-1, -1, ['5. 9o 5.', '3. 2o 2h 4i 3h 2o 3.', '2. o h 3i 4h H 4h o 2.', '. o h i 2h H 5h H 4h o .', '7h H 5h H 3h o .', 'o 7h H 4h H 4h o', 'o 7h H 5h H 3h o', '. 8h 3H 3h H 2h o', '. 7h H 3. H 3h H h o', '. o 2h 4H 7. H . H o', '17. H o', '17. H o']) },
    'lift0': { back: cel(-8, 0, ['3. 3o 3.', '. 2o 3h 2o .', 'o 7h o', 'o 8h', '. 2o 4h o .', '3. 4o 2.']),
      front: cel(-1, -1, ['5. 9o 5.', '3. 2o 2h 4i 3h 2o 3.', '2. o h 3i 4h H 4h o 2.', '. o h i 2h H 5h H 4h o .', '7h H 5h H 3h o .', 'o 7h H 4h H 4h o', 'o 7h H 5h H 3h o', '. o 7h 3H 3h H 2h o', '. o 6h H 3. H 3h H h o', '. o 2h 4H 7. H . H o', '17. H o', '17. H o']) },
    'lift1': { back: cel(-8, 1, ['2. 5o 2.', '2o 5h 2o', 'o 8h', 'o 4h 3o .', 'o h 3o 4.', '2o 7.']),
      front: cel(-1, -1, ['5. 9o 5.', '3. 2o 2h 4i 3h 2o 3.', '2. o h 3i 4h H 4h o 2.', '. o h i 2h H 5h H 4h o .', '7h H 5h H 3h o .', 'o 7h H 4h H 4h o', 'o 7h H 5h H 3h o', '. o 7h 3H 3h H 2h o', '. o 6h H 3. H 3h H h o', '. o 2h 4H 7. H . H o', '17. H o', '17. H o']) },
    'tuck': { back: cel(-6, 2, ['5. 2o', '3. 2o 2h', '2. o 2h o h', '. o 3h o .', 'o 5h .', 'o 4h o .', 'o 3h o 2.', '. o 2h o 2.', '. 3o 3.']),
      front: cel(-1, -1, ['5. 9o 5.', '3. 2o 2h 4i 3h 2o 3.', '2. o h 3i 4h H 4h o 2.', '. o h i 2h H 5h H 4h o .', '7h H 5h H 3h o .', 'o 7h H 4h H 4h o', 'o 7h H 5h H 3h o', '. 8h 3H 3h H 2h o', '. 7h H 3. H 3h H h o', '. o 2h 4H 7. H . H o', '17. H o', '17. H o']) },
    'prone': { back: cel(-6, 2, ['5. 2o', '3. 2o 2h', '2. o 2h o h', '. o 3h o .', 'o 5h .', 'o 4h o .', 'o 3h o 2.', '. o 2h o 2.', '. 3o 3.']),
      front: cel(-1, -1, ['5. 9o 5.', '3. 2o 2h 4i 3h 2o 3.', '2. o h 3i 4h H 4h o 2.', '. o h i 2h H 5h H 4h o .', '7h H 5h H 3h o .', 'o 7h H 4h H 4h o', 'o 7h H 5h H 3h o', '. 8h 3H 3h H 2h o', '. 7h H 3. H 3h H h o', '. o 2h 4H 7. H . H o', '17. H o', '17. H o']) },
    rear0: { front: cel(0, 0, ['5. 8o 5.', '3. 2o h 4i 3h 2o 3.', '2. o h 3i 8h o 2.', '. o h i 12h o .', 'o 16h o', 'o 7h H 8h o', 'o 7h H 8h o', 'o 7h H 8h o', 'o 8h H 7h o', 'o 8h H 7h o', '. 7h H 8h .', '2. 7h H 6h 2.', '3. h 2H 6h 2H h 3.', '6. 6H 6.', '6. H 4h H 6.', '6. o 4h o 6.', '6. o h H 2h o 6.', '6. o 2h H h o 6.', '6. o h H 2h o 6.', '7. o h H o 7.', '7. o 2h o 7.', '8. 2o 8.']) },
    rear1: { front: cel(0, 0, ['5. 8o 5.', '3. 2o 3h 4i h 2o 3.', '2. o 8h 3i h o 2.', '. o 12h i h o .', 'o 16h o', 'o 8h H 7h o', 'o 8h H 7h o', 'o 8h H 7h o', 'o 7h H 8h o', 'o 7h H 8h o', '. 8h H 7h .', '2. 6h H 7h 2.', '3. h 2H 6h 2H h 3.', '6. 6H 6.', '6. H 4h H 6.', '6. o 4h o 6.', '6. o 2h H h o 6.', '6. o h H 2h o 6.', '6. o 2h H h o 6.', '7. o H h o 7.', '7. o 2h o 7.', '8. 2o 8.']) },
  },
  { // TWIN TAILS
    'lag-1': { back: cel(-6, 5, ['3. 2o h', '2. o 3h', '. 5o', 'o 4h H', 'o 4h o', 'o H 3h o', 'o H 3h o', '. o H 2h o', '. o H 2h o', '. o H 2h o', '2. o 2h o', '2. o h o .', '3. 2o .']),
      front: cel(-1, -1, ['5. 9o 10.', '3. 2o 2h 4i 3h 2o 8.', '2. o h 3i 4h H 4h o 7.', '. o h i 2h H 5h H 4h o 6.', 'o 6h H 5h H 3h o 6.', 'o 7h H 4h H 4h o 5.', '8h H 5h H 4h o 4.', '. 8h 3H 3h H 4h o 3.', '. 7h H 3. H 3h H 5o 2.', '. o 2h 4H 7. H . H 2h H h o .', '17. H 2h H h o .', '17. H 3h H o .', '17. H o 2h H o .', '19. o 2h H o', '19. o 2h H o', '19. o 2h H o', '19. o 2h o .', '20. o H o .', '20. 2o 2.']) },
    'lag0': { back: cel(-6, 5, ['3. 2o h', '2. o 3h', '. 5o', 'o 4h H', 'o 4h o', 'o H 3h o', 'o H 3h o', 'o h H h o .', 'o h H h o .', 'o h H h o .', '. o H h o .', '. o h o 2.', '2. 2o 2.']),
      front: cel(-1, -1, ['5. 9o 9.', '3. 2o 2h 4i 3h 2o 7.', '2. o h 3i 4h H 4h o 6.', '. o h i 2h H 5h H 4h o 5.', 'o 6h H 5h H 3h o 5.', 'o 7h H 4h H 4h o 4.', '8h H 5h H 4h o 3.', '. 8h 3H 3h H 4h o 2.', '. 7h H 3. H 3h H 5o .', '. o 2h 4H 7. H . H 2h H h o', '17. H 2h H h o', '17. H 3h H o', '17. H 3h H o', '18. 4h o', '18. o 3h o', '18. o 3h o', '18. o 2h o .', '19. o h o .', '19. 2o 2.']) },
    'lag1': { back: cel(-7, 5, ['4. 2o h', '3. o 3h', '2. 5o', '. o 4h H', '. o 4h o', '. o H 3h o', '. o H 2h 2o', 'o 2h H o 2.', 'o 2h H o 2.', 'o 2h H o 2.', '. o h H o 2.', '. o H o 3.', '2. 2o 3.']),
      front: cel(-1, -1, ['5. 9o 9.', '3. 2o 2h 4i 3h 2o 7.', '2. o h 3i 4h H 4h o 6.', '. o h i 2h H 5h H 4h o 5.', 'o 6h H 5h H 3h o 5.', 'o 7h H 4h H 4h o 4.', '8h H 5h H 4h o 3.', '. 8h 3H 3h H 4h o 2.', '. 7h H 3. H 3h H 5o .', '. o 2h 4H 7. H . H 2h H h o', '17. H 2h H h o', '17. H 3h H o', '17. H 3h H o', '17. H 3h o .', '17. H 3h o .', '17. o 3h o .', '17. o 2h o 2.', '18. o h o 2.', '18. 2o 3.']) },
    'lift0': { back: cel(-8, 1, ['. 3o 4.', 'o 3h 2o 2.', 'o 5h 2o', 'o 7h', '. 3o 4h', '4. 4o']),
      front: cel(-1, -1, ['5. 9o 11.', '3. 2o 2h 4i 3h 2o 9.', '2. o h 3i 4h H 4h o 4. 3o .', '. o h i 2h H 5h H 4h o . 2o 3h o', 'o 6h H 5h H 4h o 5h o', '8h H 4h H 10h o', '8h H 5h H 6h 3o .', '. 8h 3H 3h H 3h 2o 4.', '. o 6h H 3. H 3h H 2o 6.', '. o 2h 4H 7. H . H o 6.', '17. H o 6.', '17. H o 6.']) },
    'lift1': { back: cel(-8, 2, ['. 4o 3.', 'o 4h 2o .', 'o 7h', 'o 7h', 'o 3h 4o', '4o 4.']),
      front: cel(-1, -1, ['5. 9o 11.', '3. 2o 2h 4i 3h 2o 9.', '2. o h 3i 4h H 4h o 8.', '. o h i 2h H 5h H 4h o 2. 4o .', 'o 6h H 5h H 4h 2o 4h o', '8h H 4h H 10h o', '8h H 5h H 9h o', '. 8h 3H 3h H 3h 2o 3h o', '. o 6h H 3. H 3h H 2o 2. 4o', '. o 2h 4H 7. H . H o 6.', '17. H o 6.', '17. H o 6.']) },
    'tuck': { back: cel(-6, 5, ['3. 2o h', '2. o 3h', '. 5o', 'o 4h H', 'o 4h o', 'o H 3h o', 'o H 3h o', '5o .']),
      front: cel(-1, -1, ['5. 9o 9.', '3. 2o 2h 4i 3h 2o 7.', '2. o h 3i 4h H 4h o 6.', '. o h i 2h H 5h H 4h o 5.', 'o 6h H 5h H 3h o 5.', 'o 7h H 4h H 4h o 4.', '8h H 5h H 4h o 3.', '. 8h 3H 3h H 4h o 2.', '. 7h H 3. H 3h H 5o .', '. o 2h 4H 7. H . H 2h H h o', '17. H 2h H h o', '17. H 3h H o', '17. H 3h H o', '18. 5o']) },
    'prone': { back: cel(-6, 5, ['3. 2o h', '2. o 3h', '. 5o', 'o 4h H', 'o 4h o', 'o H 3h o', 'o H 3h o', '5o .']),
      front: cel(-1, -1, ['5. 9o 9.', '3. 2o 2h 4i 3h 2o 7.', '2. o h 3i 4h H 4h o 6.', '. o h i 2h H 5h H 4h o 5.', 'o 6h H 5h H 3h o 5.', 'o 7h H 4h H 4h o 4.', '8h H 5h H 4h o 3.', '. 8h 3H 3h H 4h o 2.', '. 7h H 3. H 3h H 5o .', '. o 2h 4H 7. H . H 2h H h o', '17. H 2h H h o', '17. H 3h H o', '17. H 3h H o', '18. 5o']) },
    rear0: { front: cel(-3, 0, ['8. 8o 8.', '6. 2o h 4i 3h 2o 6.', '5. o h 3i 8h o 5.', '4. o h i 12h o 4.', '3. o 16h o 3.', '3. o 7h H 8h o 3.', '3o 8h H 9h 3o', 'o 11h H 10h o', 'o 11h H 10h o', 'o h H 8h H 9h H h o', 'o 2h H 7h H 8h H 2h o', 'o 2h H 8h H 7h H 2h o', 'o h H 2h o h 10H h o 2h H h o', 'o h H h o 14. o h H h o', 'o 2h H o 14. o H 2h o', 'o 2h H o 14. o H 2h o', 'o h H h o 14. o h H h o', '. o H h o 14. o h H o .', '. o h H o 14. o H h o .', '. o 2h o 14. o 2h o .', '2. 2o 16. 2o 2.']) },
    rear1: { front: cel(-3, 0, ['8. 8o 8.', '6. 2o 3h 4i h 2o 6.', '5. o 8h 3i h o 5.', '4. o 12h i h o 4.', '3. o 16h o 3.', '3. o 8h H 7h o 3.', '3o 9h H 8h 3o', 'o 10h H 11h o', 'o 10h H 11h o', 'o h H 9h H 8h H h o', 'o 2h H 8h H 7h H 2h o', 'o 2h H 7h H 8h H 2h o', 'o h H 2h o h 10H h o 2h H h o', 'o h H h o 14. o h H h o', 'o 2h H o 14. o H 2h o', 'o 2h H o 14. o H 2h o', 'o h H h o 14. o h H h o', '. o H h o 14. o h H o .', '. o h H o 14. o H h o .', '. o 2h o 14. o 2h o .', '2. 2o 16. 2o 2.']) },
  },
  { // TWIN DRILLS
    'lag-1': { back: cel(-7, 4, ['5. o h', '4. o 2h', '3. 4o', '. 2o i 3h', 'o 4h H h', 'o H 3h 2o', 'o 3H o 2.', 'o 2i 2h o .', 'o H 2h H o .', '. o 2H o 2.', 'o 2i h o 2.', '. o 2H o 2.', '2. 2o 3.', '3. o 3.']),
      front: cel(-1, -1, ['5. 9o 10.', '3. 2o 2h 4i 3h 2o 8.', '2. o h 3i 4h H 4h o 7.', '. o h i 2h H 5h H 4h o 6.', 'o 6h H 5h H 3h o 6.', '8h H 4h H 4h o 5.', '8h H 5h H 4h o 4.', '. 8h 3H 3h H h 4o 3.', '. 7h H 3. H 3h H h 2i h 2o .', '. o 2h 4H 7. H . 5h H o', '17. h H 3h H o', '17. H h 4H o', '18. h 2i 2h o', '18. o H 2h H o', '19. o 2H o .', '19. o 2i h o', '19. o 2H o .', '20. 2o 2.', '20. o 3.']) },
    'lag0': { back: cel(-7, 4, ['5. o h', '4. o 2h', '3. 4o', '. 2o i 3h', 'o 4h H h', 'o H 3h H o', '. o 3H o .', '. o 2i 2h o', '. o H 2h H o', '2. o 2H o .', '. o 2i h o .', '2. o 2H o .', '3. 2o 2.', '4. o 2.']),
      front: cel(-1, -1, ['5. 9o 10.', '3. 2o 2h 4i 3h 2o 8.', '2. o h 3i 4h H 4h o 7.', '. o h i 2h H 5h H 4h o 6.', 'o 6h H 5h H 3h o 6.', '8h H 4h H 4h o 5.', '8h H 5h H 4h o 4.', '. 8h 3H 3h H h 4o 3.', '. 7h H 3. H 3h H h 2i h 2o .', '. o 2h 4H 7. H . 5h H o', '17. h H 3h H o', '17. 5H o .', '17. h 2i 2h o .', '17. o H 2h H o .', '18. o 2H o 2.', '18. o 2i h o .', '18. o 2H o 2.', '19. 2o 3.', '19. o 4.']) },
    'lag1': { back: cel(-7, 4, ['5. o h .', '4. o 2h .', '3. 4o .', '. 2o i 3h .', 'o 4h H h .', '2o 3h H o .', '2. o 3H o .', '2. o 2i 2h o', '2. o H 2h H o', '3. o 2H o .', '2. o 2i h o .', '3. o 2H o .', '4. 2o 2.', '5. o 2.']),
      front: cel(-1, -1, ['5. 9o 10.', '3. 2o 2h 4i 3h 2o 8.', '2. o h 3i 4h H 4h o 7.', '. o h i 2h H 5h H 4h o 6.', 'o 6h H 5h H 3h o 6.', '8h H 4h H 4h o 5.', '8h H 5h H 4h o 4.', '. 8h 3H 3h H h 4o 3.', '. 7h H 3. H 3h H h 2i h 2o .', '. o 2h 4H 7. H . 5h H o', '17. h H 3h 2o', '17. 4H o 2.', '16. h 2i 2h o 2.', '16. h H 2h H o 2.', '17. 3H o 3.', '17. o 2i h o 2.', '17. o 2H o 3.', '18. 2o 4.', '18. o 5.']) },
    'lift0': { back: cel(-7, 3, ['5. 2o', '4. o 2h', '3. 4o', '. 2o i 3h', 'o 4h H h', 'o H 3h 2o', 'o 3H o 2.', 'o 2i 2h o .', 'o H 2h H o .', '. o 2H o 2.', 'o 2i h o 2.', '. o 2H o 2.', '2. 2o 3.', '3. o 3.']),
      front: cel(-1, -1, ['5. 9o 10.', '3. 2o 2h 4i 3h 2o 8.', '2. o h 3i 4h H 4h o 7.', '. o h i 2h H 5h H 4h o 6.', 'o 6h H 5h H 4h o 5.', '8h H 4h H 5h o 4.', 'o 7h H 5h H 2h 4o 3.', '. 8h 3H 3h H 2h 2i h 2o .', '. 7h H 3. H 3h H 5h H o', '. o 2h 4H 7. H . h H 3h H o', '17. H h 4H o', '17. H h 2i 2h o', '18. o H 2h H o', '19. o 2H o .', '19. o 2i h o', '19. o 2H o .', '20. 2o 2.', '20. o 3.']) },
    'lift1': { back: cel(-8, 2, ['6. 2o', '5. o 2h', '4. 4o', '2. 2o i 3h', '. o 4h H h', '. o H 2h 3o', 'o 3H o 3.', 'o 2i 2h o 2.', 'o H 2h H o 2.', '. o 2H o 3.', 'o 2i h o 3.', '. o 2H o 3.', '2. 2o 4.', '3. o 4.']),
      front: cel(-1, -1, ['5. 9o 11.', '3. 2o 2h 4i 3h 2o 9.', '2. o h 3i 4h H 4h o 8.', '. o h i 2h H 5h H 4h 2o 6.', '7h H 5h H 5h o 5.', 'o 7h H 4h H 3h 4o 4.', '8h H 5h H 3h 2i h 2o 2.', '. 8h 3H 3h H 6h H o .', '. 7h H 3. H 3h H h H o 2h H o .', '. o 2h 4H 7. H . H o . o 3H o', '17. H h o 2i 2h o', '17. H 2o H 2h H o', '20. o 2H o .', '20. o 2i h o', '20. o 2H o .', '21. 2o 2.', '21. o 3.']) },
    'tuck': { back: cel(-7, 4, ['5. o h', '4. o 2h', '3. 4o', '. 2o i 3h', 'o 4h H h', 'o H 3h H o', '. o 3H o .', '. o 2i 2h o', '. o H 2h H o', '2. 4o .']),
      front: cel(-1, -1, ['5. 9o 10.', '3. 2o 2h 4i 3h 2o 8.', '2. o h 3i 4h H 4h o 7.', '. o h i 2h H 5h H 4h o 6.', 'o 6h H 5h H 3h o 6.', '8h H 4h H 4h o 5.', '8h H 5h H 4h o 4.', '. 8h 3H 3h H h 4o 3.', '. 7h H 3. H 3h H h 2i h 2o .', '. o 2h 4H 7. H . 5h H o', '17. h H 3h H o', '17. 5H o .', '17. h 2i 2h o .', '17. o H 2h H o .', '18. 4o 2.']) },
    'prone': { back: cel(-7, 4, ['5. o h', '4. o 2h', '3. 4o', '. 2o i 3h', 'o 4h H h', 'o H 3h H o', '. o 3H o .', '. o 2i 2h o', '. o H 2h H o', '2. 4o .']),
      front: cel(-1, -1, ['5. 9o 10.', '3. 2o 2h 4i 3h 2o 8.', '2. o h 3i 4h H 4h o 7.', '. o h i 2h H 5h H 4h o 6.', 'o 6h H 5h H 3h o 6.', '8h H 4h H 4h o 5.', '8h H 5h H 4h o 4.', '. 8h 3H 3h H h 4o 3.', '. 7h H 3. H 3h H h 2i h 2o .', '. o 2h 4H 7. H . 5h H o', '17. h H 3h H o', '17. 5H o .', '17. h 2i 2h o .', '17. o H 2h H o .', '18. 4o 2.']) },
    rear0: { front: cel(-5, 0, ['10. 8o 10.', '8. 2o h 4i 3h 2o 8.', '7. o h 3i 8h o 7.', '6. o h i 12h o 6.', '5. o 16h o 5.', '4. o 8h H 9h o 4.', '3. o 9h H 10h o 3.', '. 2o i 10h H 7h 2i h 2o .', 'o 4h H 8h H 11h H o', 'o H 3h 2H 6h H 8h H 3h H o', '. o 4H 7h H 8h 4H o .', '. o 2i 10h H 7h 2i 2h o .', '. o H 2h H o . h 10H h . o H 2h H o .', '2. o 2H o 16. o 2H o 2.', '. o 2i h o 16. o 2i h o .', '2. o 2H o 16. o 2H o 2.', '3. 2o 18. 2o 3.', '4. o 18. o 4.']) },
    rear1: { front: cel(-5, 0, ['10. 8o 10.', '8. 2o 3h 4i h 2o 8.', '7. o 8h 3i h o 7.', '6. o 12h i h o 6.', '5. o 16h o 5.', '4. o 9h H 8h o 4.', '3. o 10h H 9h o 3.', '. 2o h 2i 7h H 10h i 2o .', 'o H 11h H 8h H 4h o', 'o H 3h H 8h H 6h 2H 3h H o', '. o 4H 8h H 7h 4H o .', '. o 2h 2i 7h H 10h 2i o .', '. o H 2h H o . h 10H h . o H 2h H o .', '2. o 2H o 16. o 2H o 2.', '. o h 2i o 16. o h 2i o .', '2. o 2H o 16. o 2H o 2.', '3. 2o 18. 2o 3.', '4. o 18. o 4.']) },
  },
];
// end cels

/* ---------------- male idle (frame pixels) ----------------
   The body is turned a little toward his front (our right): the arm on
   our left is in front of the body, the other tucked behind it. Every
   0.6s the body turns a pixel (center, right, center, left): the head
   and the torso's outline stay while the front of the torso (scarf knot
   and drape, mantle opening, buckle) and the front arm slide, and the
   back arm swings the other way. The scarf tail stirs on two frames;
   one blinks. */

/** The body from the scarf down, without the arms, turned left, centred or
 *  right; the "Stir" ones curl the scarf tail back on a breath of wind. */
const BODY = {
  left: cel(1, 15, ['2. Z 2R 8r R Z .', '. Z R c Z 5r 2R Z 2c Q', 'Z R Q 3c C 2v r R C 3c Q', 'Z r 3. X 3v R Z v X 3.', '. Z 3. Y 2n y 3n Y 3.',
    '5. X 6V X 3.', '5. X 6V X 3.', '5. 8X 3.', '4. Y 3p Y 3p Y 3.', '4. Y p P p Y p P p Y 3.', '4. F 3f F 3f F 3.', '4. F 4f F 4f F .', '4. 5F . 5F .']),
  mid: cel(1, 15, ['2. Z 2R 8r R Z .', '. Z R c Z 6r 2R Z c Q', 'Z R Q 4c C 2v r R C 2c Q', 'Z r 3. X 4v R Z X 3.', '. Z 3. Y 3n y 2n Y 3.',
    '5. X 6V X 3.', '5. X 6V X 3.', '5. 8X 3.', '4. Y 3p Y 3p Y 3.', '4. Y p P p Y p P p Y 3.', '4. F 3f F 3f F 3.', '4. F 4f F 4f F .', '4. 5F . 5F .']),
  right: cel(1, 15, ['2. Z 2R 8r R Z .', '. Z R c Z 7r 2R Z Q', 'Z R Q 5c C 2v r R C c Q', 'Z r 3. X 5v R X 3.', '. Z 3. Y 4n y n Y 3.',
    '5. X 6V X 3.', '5. X 6V X 3.', '5. 8X 3.', '4. Y 3p Y 3p Y 3.', '4. Y p P p Y p P p Y 3.', '4. F 3f F 3f F 3.', '4. F 4f F 4f F .', '4. 5F . 5F .']),
  midStir: cel(0, 15, ['3. Z 2R 8r R Z .', '2. Z R c Z 6r 2R Z c Q', '. Z R Q 4c C 2v r R C 2c Q', 'Z R 4. X 4v R Z X 3.', 'Z 5. Y 3n y 2n Y 3.',
    '6. X 6V X 3.', '6. X 6V X 3.', '6. 8X 3.', '5. Y 3p Y 3p Y 3.', '5. Y p P p Y p P p Y 3.', '5. F 3f F 3f F 3.', '5. F 4f F 4f F .', '5. 5F . 5F .']),
  rightStir: cel(0, 15, ['3. Z 2R 8r R Z .', '2. Z R c Z 7r 2R Z Q', '. Z R Q 5c C 2v r R C c Q', 'Z R 4. X 5v R X 3.', 'Z 5. Y 4n y n Y 3.',
    '6. X 6V X 3.', '6. X 6V X 3.', '6. 8X 3.', '5. Y 3p Y 3p Y 3.', '5. Y p P p Y p P p Y 3.', '5. F 3f F 3f F 3.', '5. F 4f F 4f F .', '5. 5F . 5F .']),
};

/** The arms: bracer, forearm, round hand. They swing as the body turns: the
 *  front one (its hand outlined both sides) with it, the back one, tucked
 *  behind the body, the other way. */
const BACK_ARM_ROWS = ['p 2.', 's p D', '2s D', '2S D', '2D .'];
const FRONT_ARM_ROWS = ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .'];
const backArm = (turn: number): Cel => cel(13 - turn, 18, BACK_ARM_ROWS);
const frontArm = (turn: number): Cel => cel(4 + turn, 18, FRONT_ARM_ROWS);
const ARMS: Record<-1 | 0 | 1, { back: Cel; front: Cel }> = {
  [-1]: { back: backArm(-1), front: frontArm(-1) },
  0: { back: backArm(0), front: frontArm(0) },
  1: { back: backArm(1), front: frontArm(1) },
};

/* ---------------- female idle ----------------
   His idle on her body: narrower shoulders, a belted waist, a skirt
   flaring out from the belt, 2px shorter (her head sits two pixels lower). Her
   long wavy hair hangs in front and back layers, and from the jaw down
   swings a frame behind her body's turn. */
// cels:female (written by `npm run cels` from fem.mjs: edit the sketch, not these)
const FEMALE_BODY = {
  left: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 3r 2R Z 2c Q 4.', '2. Z R Q 2c C v r R C 2c Q 4.', '. Z r 4. X v R Z v X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
  mid: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '. Z r 4. X 2v R Z X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
  right: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '. Z r 4. X 3v R X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
  midStir: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '2. Z R 3. X 2v R Z X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
  rightStir: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '2. Z R 3. X 3v R X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
};
// end cels

const femArms = (turn: -1 | 0 | 1): { back: Cel; front: Cel } => ({
  back: cel(12 - turn, 20, ['p 2.', 's p D', '2s D', '2S D', '2D .']),
  front: cel(5 + turn, 20, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']),
});
/** A frame of hers: the body turned `turn`, the hair lagging at `lag` (the turn before). */
const femFrame = (body: Cel, turn: -1 | 0 | 1, lag: -1 | 0 | 1): LayerFrame => ({
  body, ...femArms(turn), head: [0, 2], hands: [[13 - turn, 23], [6 + turn, 23]], hair: `lag${lag}`, xbow: 'd45',
});

const idleFrame = (body: Cel, turn: -1 | 0 | 1): LayerFrame => ({
  body, ...ARMS[turn], head: [0, 0], hands: [[14 - turn, 21], [5 + turn, 21]], xbow: 'd45',
});

/** The male idle, starting centred so a still archer (frame 0) stands square. */
export const IDLE: LayerFrame[] = [
  idleFrame(BODY.mid, 0), idleFrame(BODY.rightStir, 1), idleFrame(BODY.midStir, 0), idleFrame(BODY.left, -1),
  idleFrame(BODY.mid, 0), idleFrame(BODY.right, 1), idleFrame(BODY.mid, 0), idleFrame(BODY.left, -1),
];
/** Her idle, in step with his. */
export const FEMALE_IDLE: LayerFrame[] = [
  femFrame(FEMALE_BODY.mid, 0, -1), femFrame(FEMALE_BODY.rightStir, 1, 0), femFrame(FEMALE_BODY.midStir, 0, 1), femFrame(FEMALE_BODY.left, -1, 0),
  femFrame(FEMALE_BODY.mid, 0, -1), femFrame(FEMALE_BODY.right, 1, 0), femFrame(FEMALE_BODY.mid, 0, 1), femFrame(FEMALE_BODY.left, -1, 0),
];
/** A look's idle: body 0 is hers, 1 his. */
export const idleFor = (l: Look): LayerFrame[] => (l.body === 0 ? FEMALE_IDLE : IDLE);
export const IDLE_FRAME_S = 0.6;

/** The idle frame at cycle time t (s). */
export const idleIndex = (t: number): number => Math.floor(t / IDLE_FRAME_S) % IDLE.length;

/* ---------------- male walk ----------------
   Four steps after MapleStory's, at 225ms a frame (its 180ms, slowed): passing
   (legs together under him), a stride (one leg planted ahead, the other
   kicked up behind), passing (legs crossing), the other stride. The head
   holds still; the arms swing opposite the legs, the shoulders staying put
   while the arm leans (the hand `swing` px forward for the front arm, back
   for the back one), hanging straight as the legs pass. The shirt's back
   edge reaches a pixel further than the idle's, to show under the
   swinging arm. From walk.mjs. */
// cels:walk (written by `npm run cels` from walk.mjs: edit the sketch, not these)
const WALK_FRAMES = [
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 6r 2R Z c Q 3.', '. Z R Q 4c C 2v r R C 2c Q 3.', '. Z r 3. X 4v R Z v X 5.', '2. Z 3. Y 3n y 3n Y 5.', '6. X 7V X 5.', '6. X 7V X 5.', '6. 9X 5.', '5. Y 3p Y 3p Y 6.', '5. Y p P p P p P Y 7.', '5. Y p P p P p Y 8.', '4. F 5f F 9.', '4. 8F 8.']),
    back: cel(13, 18, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(4, 18, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), swing: 0 },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 6r 2R Z c Q 3.', '. Z R Q 4c C 2v r R C 2c Q 3.', 'Z R 4. X 4v R Z v X 5.', 'Z 5. Y 3n y 3n Y 5.', '6. X 7V X 5.', '6. X 7V X 5.', '6. 9X 5.', '5. Y 3p Y 3P Y 6.', '4. Y p P p 2Y 3P Y 6.', '3. F Y p P Y 2. Y 2P Y 6.', '3. 4F 3. F 3f F 5.', '10. 6F 4.']),
    back: cel(11, 18, ['2. p 2.', '. s p D .', '2s D 2.', '2S D 2.', '2D 3.']), front: cel(4, 18, ['D p 4.', '. D s p 2.', '2. D 2s D', '2. D 2S D', '3. 2D .']), swing: 2 },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 6r 2R Z c Q 3.', '. Z R Q 4c C 2v r R C 2c Q 3.', 'Z R 4. X 4v R Z v X 5.', 'Z 5. Y 3n y 3n Y 5.', '6. X 7V X 5.', '6. X 7V X 5.', '6. 9X 5.', '5. Y 3p Y 3P Y 6.', '6. Y p P Y 2P Y 7.', '5. F f Y p P Y P Y 7.', '5. 4F 3f F 7.', '8. 6F 6.']),
    back: cel(13, 18, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(4, 18, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), swing: 0 },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 6r 2R Z c Q 3.', '. Z R Q 4c C 2v r R C 2c Q 3.', '. Z r 3. X 4v R Z v X 5.', '2. Z 3. Y 3n y 3n Y 5.', '6. X 7V X 5.', '6. X 7V X 5.', '6. 9X 5.', '5. Y 3P Y 3p Y 6.', '4. Y 3P 2Y p P p Y 6.', '3. F Y 2P Y 2. Y p P Y 6.', '3. 4F 3. F 3f F 5.', '10. 6F 4.']),
    back: cel(13, 18, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(2, 18, ['2. D p 2.', '. D s p 2.', 'D 2s D 2.', 'D 2S D 2.', '. 2D 3.']), swing: -2 },
];
// end cels

const walkFrame = ({ body, back, front, swing }: { body: Cel; back: Cel; front: Cel; swing: number }): LayerFrame => ({
  body, back, front, head: [0, 0], hands: [[14 - swing, 21], [5 + swing, 21]],
});
/** The crossbows turn with the stride (#1168): the hand swinging back lets
 *  its crossbow dip to 45°, as the idle hangs it, while the hand swinging
 *  forward holds its own level; both come level as the legs pass. */
const strideXbows = (swing: number): Xbows => {
  if (swing > 0) return ['d45', 'level'];
  if (swing < 0) return ['level', 'd45'];
  return ['level', 'level'];
};
export const WALK: LayerFrame[] = WALK_FRAMES.map((f) => ({ ...walkFrame(f), xbow: strideXbows(f.swing) }));
/* ---------------- female walk ----------------
   His steps on her body at his pace: her legs show only below the skirt.
   Her hair trails a pixel behind on the strides and settles as she passes,
   so it bounces with each step. From femwalk.mjs. */
// cels:femwalk (written by `npm run cels` from femwalk.mjs: edit the sketch, not these)
const FEMALE_WALK_FRAMES = [
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '. Z r 4. X 2v R Z X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '5. Y p P p P p P Y 7.', '5. Y p P p P p Y 8.', '4. F 5f F 9.', '4. 8F 8.']),
    back: cel(12, 20, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(5, 20, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), swing: 0, lag: 0 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '2. Z R 3. X 2v R Z X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '4. Y p P p 2Y 3P Y 6.', '3. F Y p P Y 2. Y 2P Y 6.', '3. 4F 3. F 3f F 5.', '10. 6F 4.']),
    back: cel(10, 20, ['2. p 2.', '. s p D .', '2s D 2.', '2S D 2.', '2D 3.']), front: cel(5, 20, ['D p 4.', '. D s p 2.', '2. D 2s D', '2. D 2S D', '3. 2D .']), swing: 2, lag: 1 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '2. Z R 3. X 2v R Z X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y p P Y 2P Y 7.', '5. F f Y p P Y P Y 7.', '5. 4F 3f F 7.', '8. 6F 6.']),
    back: cel(12, 20, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(5, 20, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), swing: 0, lag: 0 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '. Z r 4. X 2v R Z X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '4. Y 3P 2Y p P p Y 6.', '3. F Y 2P Y 2. Y p P Y 6.', '3. 4F 3. F 3f F 5.', '10. 6F 4.']),
    back: cel(12, 20, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(3, 20, ['2. D p 2.', '. D s p 2.', 'D 2s D 2.', 'D 2S D 2.', '. 2D 3.']), swing: -2, lag: 1 as const },
];
// end cels
export const FEMALE_WALK: LayerFrame[] = FEMALE_WALK_FRAMES.map(({ body, back, front, swing, lag }) => ({
  body, back, front, head: [0, 2], hands: [[13 - swing, 23], [6 + swing, 23]], hair: `lag${lag}`, xbow: strideXbows(swing),
}));
export const WALK_FRAME_S = 0.225; // MapleStory's 180ms, slowed 20%

/* ---------------- jump and fall ----------------
   His jump tucks the leading knee and trails the other leg; his fall lets
   both legs dangle and the scarf tail flap up. From jump.mjs. */
// cels:jump (written by `npm run cels` from jump.mjs: edit the sketch, not these)
const JUMP_FRAMES = [
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 6r 2R Z c Q 3.', '. Z R Q 4c C 2v r R C 2c Q 3.', '. Z r 3. X 4v R Z X 6.', '2. Z 3. Y 3n y 2n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 4P Y 5.', '4. Y 3p Y . Y 4P Y 4.', '4. Y 2p Y 3. F 3f F 4.', '3. F 2f F 4. 5F 4.', '3. 5F 12.']),
    back: cel(11, 18, ['2. p 2.', '. s p D .', '2s D 2.', '2S D 2.', '2D 3.']), front: cel(4, 18, ['D p 4.', '. D s p 2.', '2. D 2s D', '2. D 2S D', '3. 2D .']), swing: 2 },
];
const FALL_FRAMES = [
  { body: cel(0, 12, ['20.', '2Z 18.', '2R Z 17.', 'Z 5R 8r R Z 4.', '3Z R c Z 6r 2R Z c Q 3.', '3. Q 4c C 2v r R C 2c Q 3.', '6. X 4v R Z X 6.', '6. Y 3n y 2n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3P Y 6.', '4. Y 3p Y . Y 3P Y 5.', '4. Y 3p Y . Y 3P Y 5.', '4. F 3f F . F 3f F 5.', '5. 4F 2. 4F 5.']),
    back: cel(12, 18, ['. p 2.', '. s p D', '2s D .', '2S D .', '2D 2.']), front: cel(4, 18, ['D p 3.', 'D s p 2.', '. D 2s D', '. D 2S D', '2. 2D .']), swing: 1 },
  { body: cel(0, 12, ['Z 19.', 'R Z 18.', '2R Z 17.', 'Z 5R 8r R Z 4.', '. 2Z R c Z 6r 2R Z c Q 3.', '3. Q 4c C 2v r R C 2c Q 3.', '6. X 4v R Z X 6.', '6. Y 3n y 2n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3P Y 6.', '4. Y 3p Y . Y 3P Y 5.', '4. Y 3p Y . Y 3P Y 5.', '4. F 3f F . F 3f F 5.', '5. 4F 2. 4F 5.']),
    back: cel(12, 18, ['. p 2.', '. s p D', '2s D .', '2S D .', '2D 2.']), front: cel(4, 18, ['D p 3.', 'D s p 2.', '. D 2s D', '. D 2S D', '2. 2D .']), swing: 1 },
];
// end cels
export const JUMP: LayerFrame[] = JUMP_FRAMES.map(walkFrame);
export const FALL: LayerFrame[] = FALL_FRAMES.map(walkFrame);
export const FALL_FPS = 7; // as today's sprite
/* Hers: on the fall her hair lifts, flared out and waving, and her skirt
   billows. From femjump.mjs. */
// cels:femjump (written by `npm run cels` from femjump.mjs: edit the sketch, not these)
const FEMALE_JUMP_FRAMES = [
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '. Z r 4. X 2v R Z X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '4. Y 3p Y . Y 4P Y 4.', '4. Y 2p Y 3. F 3f F 4.', '3. F 2f F 4. 5F 4.', '3. 5F 12.']),
    back: cel(10, 20, ['2. p 2.', '. s p D .', '2s D 2.', '2S D 2.', '2D 3.']), front: cel(5, 20, ['D p 4.', '. D s p 2.', '2. D 2s D', '2. D 2S D', '3. 2D .']), swing: 2, hair: 'lag0' as const },
];
const FEMALE_FALL_FRAMES = [
  { body: cel(0, 14, ['20.', '. 2Z 17.', '. 2R Z 16.', '. Z 5R 6r R Z 5.', '. 3Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '7. X 2v R Z X 7.', '7. Y 2n y n Y 7.', '4. X 10V X 4.', '4. 12X 4.', '5. Y 2p Y . Y 2P Y 6.', '5. Y 2p Y . Y 2P Y 6.', '4. F 3f F . F 3f F 5.', '5. 4F 2. 4F 5.']),
    back: cel(11, 20, ['. p 2.', '. s p D', '2s D .', '2S D .', '2D 2.']), front: cel(5, 20, ['D p 3.', 'D s p 2.', '. D 2s D', '. D 2S D', '2. 2D .']), swing: 1, hair: 'lift0' as const },
  { body: cel(0, 14, ['. Z 18.', '. R Z 17.', '. 2R Z 16.', '. Z 5R 6r R Z 5.', '2. 2Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '7. X 2v R Z X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '5. Y 2p Y . Y 2P Y 6.', '5. Y 2p Y . Y 2P Y 6.', '4. F 3f F . F 3f F 5.', '5. 4F 2. 4F 5.']),
    back: cel(11, 20, ['. p 2.', '. s p D', '2s D .', '2S D .', '2D 2.']), front: cel(5, 20, ['D p 3.', 'D s p 2.', '. D 2s D', '. D 2S D', '2. 2D .']), swing: 1, hair: 'lift1' as const },
];
// end cels
const femAirFrame = ({ body, back, front, swing, hair }: { body: Cel; back: Cel; front: Cel; swing: number; hair: HairKey }): LayerFrame => ({
  body, back, front, head: [0, 2], hands: [[13 - swing, 23], [6 + swing, 23]], hair,
});
export const FEMALE_JUMP: LayerFrame[] = FEMALE_JUMP_FRAMES.map(femAirFrame);
export const FEMALE_FALL: LayerFrame[] = FEMALE_FALL_FRAMES.map(femAirFrame);

/* ---------------- shot and spin ----------------
   A one-two (#1182), a crossbow in each fist: the front arm comes up toward
   the target and fires, the back one joins it and fires, then the front one
   drops, then the back one, a lowered arm hanging as on the idle with its
   crossbow at 45°. The spin (either side of Cyclone Sweep's whirl) tucks the
   knees up, both arms held out. From shoot.mjs and femshoot.mjs. */
// cels:shoot (written by `npm run cels` from shoot.mjs: edit the sketch, not these)
const SHOOT_FRAMES = [
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', '. Z r 3. X 5v R X 6.', '2. Z 3. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3p Y 6.', '5. Y p P p Y p P p Y 6.', '5. F 3f F 3f F 6.', '5. F 4f F 4f F 4.', '5. 5F . 5F 4.']),
    back: cel(12, 18, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(4, 18, ['. 3D 3Y 2D .', 'D 3s 3p 2s D', 'D 3S 3P S s D', '. 3D 3Y 2S D', '7. 2D .']), hands: [[13,21],[12,20]] as Hands, xbow: ["d45","level"] as Xbows },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', 'Z R 4. X 5v R X 6.', 'Z 5. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3p Y 6.', '5. Y p P p Y p P p Y 6.', '5. F 3f F 3f F 6.', '5. F 4f F 4f F 4.', '5. 5F . 5F 4.']),
    back: cel(13, 16, ['D 3Y 2D .', 's 3p 2s D', 'S 3P S s D', 'D 3Y 2S D', '4. 2D .']), front: cel(4, 18, ['. 3D 3Y 2D .', 'D 3s 3p 2s D', 'D 3S 3P S s D', '. 3D 3Y 2S D', '7. 2D .']), hands: [[18,18],[12,20]] as Hands, xbow: ["level","level"] as Xbows },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', 'Z R 4. X 5v R X 6.', 'Z 5. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3p Y 6.', '5. Y p P p Y p P p Y 6.', '5. F 3f F 3f F 6.', '5. F 4f F 4f F 4.', '5. 5F . 5F 4.']),
    back: cel(13, 16, ['D 3Y 2D .', 's 3p 2s D', 'S 3P S s D', 'D 3Y 2S D', '4. 2D .']), front: cel(5, 18, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), hands: [[18,18],[6,21]] as Hands, xbow: ["level","d45"] as Xbows },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', '. Z r 3. X 5v R X 6.', '2. Z 3. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3p Y 6.', '5. Y p P p Y p P p Y 6.', '5. F 3f F 3f F 6.', '5. F 4f F 4f F 4.', '5. 5F . 5F 4.']),
    back: cel(12, 18, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(5, 18, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), hands: [[13,21],[6,21]] as Hands, xbow: ["d45","d45"] as Xbows },
];
const SPIN_FRAMES = [
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', 'Z R 4. X 5v R X 6.', 'Z 5. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 8p Y 5.', '5. Y p 6P p Y 5.', '6. 6Y F 2f F 4.', '11. F 4f F 3.', '11. 5F 4.']),
    back: cel(13, 16, ['D 3Y 2D .', 's 3p 2s D', 'S 3P S s D', 'D 3Y 2S D', '4. 2D .']), front: cel(4, 18, ['. 3D 3Y 2D .', 'D 3s 3p 2s D', 'D 3S 3P S s D', '. 3D 3Y 2S D', '7. 2D .']), hands: [[18,18],[12,20]] as Hands, xbow: ["level","level"] as Xbows },
];
const SHOOT_UP_FRAMES = [
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', '. Z r 3. X 5v R X 6.', '2. Z 3. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3p Y 6.', '5. Y p P p Y p P p Y 6.', '5. F 3f F 3f F 6.', '5. F 4f F 4f F 4.', '5. 5F . 5F 4.']),
    back: cel(12, 18, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(4, 14, ['10.', '8. 2D', '7. D s D', '6. Y 2s D', '. 3D 2Y p 2S .', 'D 3s 2p P S D .', 'D 3S 2P Y D 2.', '. 3D 2Y 4.', '10.']), hands: [[13,21],[12,17]] as Hands, xbow: ["d45","u45"] as Xbows },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', 'Z R 4. X 5v R X 6.', 'Z 5. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3p Y 6.', '5. Y p P p Y p P p Y 6.', '5. F 3f F 3f F 6.', '5. F 4f F 4f F 4.', '5. 5F . 5F 4.']),
    back: cel(13, 11, ['7.', '5. 2D', '4. D s D', '3. Y 2s D', '2. Y p 2S .', 'D Y p P S D .', 's p P Y D 2.', 'S P Y 4.', 'D Y 5.', '7.']), front: cel(4, 14, ['10.', '8. 2D', '7. D s D', '6. Y 2s D', '. 3D 2Y p 2S .', 'D 3s 2p P S D .', 'D 3S 2P Y D 2.', '. 3D 2Y 4.', '10.']), hands: [[18,14],[12,17]] as Hands, xbow: ["u45","u45"] as Xbows },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', 'Z R 4. X 5v R X 6.', 'Z 5. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3p Y 6.', '5. Y p P p Y p P p Y 6.', '5. F 3f F 3f F 6.', '5. F 4f F 4f F 4.', '5. 5F . 5F 4.']),
    back: cel(13, 11, ['7.', '5. 2D', '4. D s D', '3. Y 2s D', '2. Y p 2S .', 'D Y p P S D .', 's p P Y D 2.', 'S P Y 4.', 'D Y 5.', '7.']), front: cel(5, 18, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), hands: [[18,14],[6,21]] as Hands, xbow: ["u45","d45"] as Xbows },
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 7r 2R Z Q 3.', '. Z R Q 5c C 2v r R C c Q 3.', '. Z r 3. X 5v R X 6.', '2. Z 3. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 3p Y 6.', '5. Y p P p Y p P p Y 6.', '5. F 3f F 3f F 6.', '5. F 4f F 4f F 4.', '5. 5F . 5F 4.']),
    back: cel(12, 18, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(5, 18, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), hands: [[13,21],[6,21]] as Hands, xbow: ["d45","d45"] as Xbows },
];
// end cels
// cels:femshoot (written by `npm run cels` from femshoot.mjs: edit the sketch, not these)
const FEMALE_SHOOT_FRAMES = [
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '. Z r 4. X 3v R X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
    back: cel(11, 20, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(5, 20, ['. 3D 3Y 2D .', 'D 3s 3p 2s D', 'D 3S 3P S s D', '. 3D 3Y 2S D', '7. 2D .']), hands: [[12,23],[13,22]] as Hands, xbow: ["d45","level"] as Xbows, lag: 0 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '2. Z R 3. X 3v R X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
    back: cel(12, 18, ['D 3Y 2D .', 's 3p 2s D', 'S 3P S s D', 'D 3Y 2S D', '4. 2D .']), front: cel(5, 20, ['. 3D 3Y 2D .', 'D 3s 3p 2s D', 'D 3S 3P S s D', '. 3D 3Y 2S D', '7. 2D .']), hands: [[17,20],[13,22]] as Hands, xbow: ["level","level"] as Xbows, lag: 1 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '2. Z R 3. X 3v R X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
    back: cel(12, 18, ['D 3Y 2D .', 's 3p 2s D', 'S 3P S s D', 'D 3Y 2S D', '4. 2D .']), front: cel(6, 20, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), hands: [[17,20],[7,23]] as Hands, xbow: ["level","d45"] as Xbows, lag: 0 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '. Z r 4. X 3v R X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
    back: cel(11, 20, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(6, 20, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), hands: [[12,23],[7,23]] as Hands, xbow: ["d45","d45"] as Xbows, lag: 0 as const },
];
const FEMALE_SPIN_FRAMES = [
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '2. Z R 3. X 3v R X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 6p Y 6.', '6. 6Y F 2f F 4.', '11. F 4f F 3.', '11. 5F 4.']),
    back: cel(12, 18, ['D 3Y 2D .', 's 3p 2s D', 'S 3P S s D', 'D 3Y 2S D', '4. 2D .']), front: cel(5, 20, ['. 3D 3Y 2D .', 'D 3s 3p 2s D', 'D 3S 3P S s D', '. 3D 3Y 2S D', '7. 2D .']), hands: [[17,20],[13,22]] as Hands, xbow: ["level","level"] as Xbows, lag: 0 as const },
];
const FEMALE_SHOOT_UP_FRAMES = [
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '. Z r 4. X 3v R X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
    back: cel(11, 20, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(5, 16, ['10.', '8. 2D', '7. D s D', '6. Y 2s D', '. 3D 2Y p 2S .', 'D 3s 2p P S D .', 'D 3S 2P Y D 2.', '. 3D 2Y 4.', '10.']), hands: [[12,23],[13,19]] as Hands, xbow: ["d45","u45"] as Xbows, lag: 0 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '2. Z R 3. X 3v R X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
    back: cel(12, 13, ['7.', '5. 2D', '4. D s D', '3. Y 2s D', '2. Y p 2S .', 'D Y p P S D .', 's p P Y D 2.', 'S P Y 4.', 'D Y 5.', '7.']), front: cel(5, 16, ['10.', '8. 2D', '7. D s D', '6. Y 2s D', '. 3D 2Y p 2S .', 'D 3s 2p P S D .', 'D 3S 2P Y D 2.', '. 3D 2Y 4.', '10.']), hands: [[17,16],[13,19]] as Hands, xbow: ["u45","u45"] as Xbows, lag: 1 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '2. Z R 3. X 3v R X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
    back: cel(12, 13, ['7.', '5. 2D', '4. D s D', '3. Y 2s D', '2. Y p 2S .', 'D Y p P S D .', 's p P Y D 2.', 'S P Y 4.', 'D Y 5.', '7.']), front: cel(6, 20, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), hands: [[17,16],[7,23]] as Hands, xbow: ["u45","d45"] as Xbows, lag: 0 as const },
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 5r 2R Z Q 4.', '2. Z R Q 4c C v r R C Q 4.', '. Z r 4. X 3v R X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '6. Y 2p Y 2p Y 7.', '6. Y p P Y P p Y 7.', '6. F 3f F 3f F 5.', '6. 4F . 4F 5.']),
    back: cel(11, 20, ['p 2.', 's p D', '2s D', '2S D', '2D .']), front: cel(6, 20, ['D p 2.', 'D s p .', 'D 2s D', 'D 2S D', '. 2D .']), hands: [[12,23],[7,23]] as Hands, xbow: ["d45","d45"] as Xbows, lag: 0 as const },
];
// end cels
type ShotCels = { body: Cel; back: Cel; front: Cel; hands: Hands; xbow: Xbows };
const shotFrame = ({ body, back, front, hands, xbow }: ShotCels): LayerFrame => ({
  body, back, front, hands, xbow, head: [0, 0],
});
const femShotFrame = ({ body, back, front, hands, xbow, lag }: ShotCels & { lag: -1 | 0 | 1 }): LayerFrame => ({
  body, back, front, hands, xbow, head: [0, 2], hair: `lag${lag}`,
});
export const SHOOT: LayerFrame[] = SHOOT_FRAMES.map(shotFrame);
export const SPIN: LayerFrame[] = SPIN_FRAMES.map(shotFrame);
export const FEMALE_SHOOT: LayerFrame[] = FEMALE_SHOOT_FRAMES.map(femShotFrame);
export const FEMALE_SPIN: LayerFrame[] = FEMALE_SPIN_FRAMES.map(femShotFrame);
/** Rising Arrows' cast (#1299): the same one-two with each raised arm aimed
 *  up at the sky, its crossbow at 45° up, so the cast matches the volley. */
export const SHOOT_UP: LayerFrame[] = SHOOT_UP_FRAMES.map(shotFrame);
export const FEMALE_SHOOT_UP: LayerFrame[] = FEMALE_SHOOT_UP_FRAMES.map(femShotFrame);

/* ---------------- rush and dive ----------------
   The rush (Rush Toss's slide) crouches low and leans into the slide, the
   arms swept back and the scarf tail streaming out level behind. The dive
   (Talon Dive) strikes feet first like a hawk's talons, so the head stays
   upright: the body leans back, the near leg kicks out down and ahead, and
   the scarf tail flaps up (her hair lifts as on her fall). The dive sits 3px
   up so the kicked foot stays in the frame. From rush.mjs and femrush.mjs. */
// cels:rush (written by `npm run cels` from rush.mjs: edit the sketch, not these)
const RUSH_FRAMES = [
  { body: cel(2, 17, ['Z 2R Z 2R 8r R Z 4.', '2Z . R c Z 7r 2R Z Q 3.', '3. Q 5c C 2v r R C c Q 3.', '6. X 5v R X 6.', '6. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 4P Y 5.', '3. Y 3p Y 4. Y 3P Y 3.', '2. F 2f F 6. F 3f 2F 2.']),
    back: cel(15, 20, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(3, 20, ['3. D p 2.', '2. D s p 2.', 'D 2s D 3.', 'D 2S D 3.', '. 2D 4.']), head: [2,2] as [number, number], hands: [[18,23],[4,23]] as Hands },
  { body: cel(2, 17, ['. Z R Z 2R 8r R Z 4.', 'Z R . R c Z 7r 2R Z Q 3.', '3. Q 5c C 2v r R C c Q 3.', '6. X 5v R X 6.', '6. Y 4n y n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 4P Y 5.', '3. Y 3p Y 4. Y 3P Y 3.', '2. F 2f F 6. F 3f 2F 2.']),
    back: cel(15, 20, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(3, 20, ['3. D p 2.', '2. D s p 2.', 'D 2s D 3.', 'D 2S D 3.', '. 2D 4.']), head: [2,2] as [number, number], hands: [[18,23],[4,23]] as Hands },
];
const DIVE_FRAMES = [
  { body: cel(0, 9, ['20.', 'Z 19.', 'R Z 18.', '5R 8r R Z 5.', '2Z R c Z 6r 2R Z c Q 4.', '2. Q 4c C 2v r R C 2c Q 4.', '5. X 4v R Z X 7.', '6. Y 3n y 2n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 4P Y 5.', '5. Y 4p Y 4P Y 4.', '6. Y 4p Y F 3f F 3.', '7. Y 4p Y 4F 3.', '8. Y 4p Y 6.', '9. F 5f F 4.', '9. F 6f F 3.', '10. 6F 4.']),
    back: cel(12, 15, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(1, 15, ['2. D p 2.', '. D s p 2.', 'D 2s D 2.', 'D 2S D 2.', '. 2D 3.']), head: [-2,-3] as [number, number], hands: [[15,18],[2,18]] as Hands },
  { body: cel(0, 9, ['20.', 'Z 19.', 'R Z 18.', '5R 8r R Z 5.', '2Z R c Z 6r 2R Z c Q 4.', '2. Q 4c C 2v r R C 2c Q 4.', '5. X 4v R Z X 7.', '6. Y 3n y 2n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 6.', '5. Y 3p Y 4P Y 5.', '5. Y 4p Y 4P Y 4.', '6. Y 4p Y F 3f F 3.', '7. Y 4p Y 4F 3.', '8. Y 4p Y 6.', '9. F 5f F 4.', '9. F 6f F 3.', '10. 6F 4.']),
    back: cel(12, 15, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(1, 15, ['2. D p 2.', '. D s p 2.', 'D 2s D 2.', 'D 2S D 2.', '. 2D 3.']), head: [-2,-3] as [number, number], hands: [[15,18],[2,18]] as Hands },
];
// end cels
// cels:femrush (written by `npm run cels` from femrush.mjs: edit the sketch, not these)
const FEMALE_RUSH_FRAMES = [
  { body: cel(2, 19, ['. Z 2R Z 2R 6r R Z 5.', '. 2Z . R c Z 5r 2R Z Q 4.', '4. Q 4c C v r R C Q 4.', '7. X 3v R X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '3. Y 2p Y 5. Y 2P Y 4.', '. F 2f F 7. F 3f 2F 2.']),
    back: cel(14, 22, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(4, 22, ['3. D p 2.', '2. D s p 2.', 'D 2s D 3.', 'D 2S D 3.', '. 2D 4.']), head: [2,2] as [number, number], hands: [[17,25],[5,25]] as Hands, hair: 'lag1' as const },
  { body: cel(2, 19, ['2. Z R Z 2R 6r R Z 5.', '. Z R . R c Z 5r 2R Z Q 4.', '4. Q 4c C v r R C Q 4.', '7. X 3v R X 7.', '7. Y 2n y n Y 7.', '5. X 8V X 5.', '4. 12X 4.', '3. Y 2p Y 5. Y 2P Y 4.', '. F 2f F 7. F 3f 2F 2.']),
    back: cel(14, 22, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(4, 22, ['3. D p 2.', '2. D s p 2.', 'D 2s D 3.', 'D 2S D 3.', '. 2D 4.']), head: [2,2] as [number, number], hands: [[17,25],[5,25]] as Hands, hair: 'lag1' as const },
];
const FEMALE_DIVE_FRAMES = [
  { body: cel(0, 11, ['20.', '2Z 18.', '2R Z 17.', 'Z 5R 6r R Z 6.', '3Z R c Z 4r 2R Z c Q 5.', '. Z R Q 3c C v r R C c Q 5.', '6. X 2v R Z X 8.', '6. Y 2n y n Y 8.', '5. X 8V X 5.', '4. 12X 4.', '5. Y 4p Y 4P Y 4.', '6. Y 4p Y F 3f F 3.', '7. Y 4p Y 4F 3.', '8. Y 4p Y 6.', '9. F 5f F 4.', '9. F 6f F 3.', '10. 6F 4.']),
    back: cel(11, 17, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(2, 17, ['2. D p 2.', '. D s p 2.', 'D 2s D 2.', 'D 2S D 2.', '. 2D 3.']), head: [-2,-3] as [number, number], hands: [[14,20],[3,20]] as Hands, hair: 'lift0' as const },
  { body: cel(0, 11, ['Z 19.', 'R Z 18.', '2R Z 17.', 'Z 5R 6r R Z 6.', '. 2Z R c Z 4r 2R Z c Q 5.', '. Z R Q 3c C v r R C c Q 5.', '6. X 2v R Z X 8.', '6. Y 2n y n Y 8.', '5. X 8V X 5.', '4. 12X 4.', '5. Y 4p Y 4P Y 4.', '6. Y 4p Y F 3f F 3.', '7. Y 4p Y 4F 3.', '8. Y 4p Y 6.', '9. F 5f F 4.', '9. F 6f F 3.', '10. 6F 4.']),
    back: cel(11, 17, ['p 4.', '. s p D .', '2. 2s D', '2. 2S D', '2. 2D .']), front: cel(2, 17, ['2. D p 2.', '. D s p 2.', 'D 2s D 2.', 'D 2S D 2.', '. 2D 3.']), head: [-2,-3] as [number, number], hands: [[14,20],[3,20]] as Hands, hair: 'lift1' as const },
];
// end cels
/** A frame with the head moved by `head` (in frame pixels). */
interface Moved { body: Cel; back: Cel; front: Cel; head: [number, number]; hands: Hands }
const movedFrame = ({ body, back, front, head, hands }: Moved): LayerFrame => ({ body, back, front, head, hands });
const femMovedFrame = (f: Moved & { hair: HairKey }): LayerFrame => ({
  ...movedFrame(f), head: [f.head[0], f.head[1] + 2], hair: f.hair,
});
export const RUSH: LayerFrame[] = RUSH_FRAMES.map(movedFrame);
export const DIVE: LayerFrame[] = DIVE_FRAMES.map(movedFrame);
export const FEMALE_RUSH: LayerFrame[] = FEMALE_RUSH_FRAMES.map(femMovedFrame);
export const FEMALE_DIVE: LayerFrame[] = FEMALE_DIVE_FRAMES.map(femMovedFrame);
export const RUSH_FPS = 8, DIVE_FPS = 10; // as today's

/* ---------------- climb ----------------
   Ropes and ladders, seen from behind: the back of the head and its hair
   (each style's back view) and the hat's (#691), no face. One arm reaches high, its
   hand by the ear, the other pulls down by the jaw, and the legs step up
   opposite; the second step is the first mirrored, as today's sprite. Both
   arms are drawn behind the body (#1173), so only their reach past the
   silhouette shows; her long hair falls down her back over them. A
   step every 8px climbed (poseCycle), so it holds still while hanging.
   From climb.mjs and femclimb.mjs. */
// cels:climb (written by `npm run cels` from climb.mjs: edit the sketch, not these)
const HEAD_REAR = cel(0, 0, ['20.', '6. 6o 8.', '4. 2o 6s 2o 6.', '3. o 10s o 5.', '2. o 12s o 4.', '. o 14s o 3.', '. o 14s o 3.', '. o 14s o 3.', '. o 14s o 3.', 'o S 14s S o 2.', 'o S 14s S o 2.', '. o 14s o 3.', '2. o 12s o 4.', '3. o S 8s S o 5.', '4. o 2S 4s 2S o 6.']);
const CLIMB_FRAMES = [
  { body: cel(0, 15, ['3. Z R 8r R Z 5.', '2. Q 3c C 3c r Z 3c Q 4.', '. Q 4c C 3c r R Z 3c Q 3.', '. Q 3c C 4c r R Z 2c C Q 3.', '. 9Q Z r Z 4Q 3.', '5. Y 5n Z Y 7.', '5. X 6V X 7.', '5. 8X 7.', '4. Y 3p 2Y 3p Y 6.', '4. Y p P p 2Y p P p Y 6.', '4. F 3f F Y p P p Y 6.', '4. 6F 3f F 6.', '9. 5F 6.']),
    back: cel(-1, 7, ['. 2D 17.', 'D 2s D 16.', 'D S s D 16.', 'Y 2p Y 16.', 'Y p P Y 13. 2D .', 'D 2s D 12. D 2s D', 'D s S D 12. D s S D', 'Q 2c Q 12. Y 2p Y', 'Q c C Q 12. Y P p Y', '16. Q 2c Q']), front: cel(0, 0, ['.']), hands: [[16,12],[0,8]] as Hands },
  { body: cel(-2, 15, ['5. Z R 8r R Z 3.', '4. Q 3c Z r 3c C 3c Q 2.', '3. Q 3c Z R r 3c C 4c Q .', '3. Q C 2c Z R r 4c C 3c Q .', '3. 4Q Z r Z 9Q .', '7. Y Z 5n Y 5.', '7. X 6V X 5.', '7. 8X 5.', '6. Y 3p 2Y 3p Y 4.', '6. Y p P p 2Y p P p Y 4.', '6. Y p P p Y F 3f F 4.', '6. F 3f 6F 4.', '6. 5F 9.']),
    back: cel(-1, 7, ['17. 2D .', '16. D 2s D', '16. D s S D', '16. Y 2p Y', '. 2D 13. Y P p Y', 'D 2s D 12. D 2s D', 'D S s D 12. D S s D', 'Y 2p Y 12. Q 2c Q', 'Y p P Y 12. Q C c Q', 'Q 2c Q 16.']), front: cel(0, 0, ['.']), hands: [[1,12],[17,8]] as Hands },
];
// end cels
// cels:femclimb (written by `npm run cels` from femclimb.mjs: edit the sketch, not these)
const FEMALE_CLIMB_FRAMES = [
  { body: cel(0, 17, ['4. Z R 6r R Z 6.', '3. Q 10c Q 5.', '2. Q 2c C 6c C 2c Q 4.', '2. 14Q 4.', '5. Y 6n Y 7.', '4. X 8V X 6.', '3. 12X 5.', '5. Y 2p 2Y 2p Y 7.', '5. F 2f F Y p P Y 7.', '5. 5F 2f F 7.', '9. 4F 7.']),
    back: cel(-1, 9, ['. 2D 17.', 'D 2s D 16.', 'D S s D 16.', 'Y 2p Y 16.', 'Y p P Y 13. 2D .', 'D 2s D 12. D 2s D', 'D s S D 12. D s S D', 'Q 2c Q 12. Y 2p Y', 'Q c C Q 12. Y P p Y', '16. Q 2c Q']), front: cel(0, 0, ['.']), hands: [[16,14],[0,10]] as Hands, hair: 'rear0' as const },
  { body: cel(-2, 17, ['6. Z R 6r R Z 4.', '5. Q 10c Q 3.', '4. Q 2c C 6c C 2c Q 2.', '4. 14Q 2.', '7. Y 6n Y 5.', '6. X 8V X 4.', '5. 12X 3.', '7. Y 2p 2Y 2p Y 5.', '7. Y P p Y F 2f F 5.', '7. F 2f 5F 5.', '7. 4F 9.']),
    back: cel(-1, 9, ['17. 2D .', '16. D 2s D', '16. D s S D', '16. Y 2p Y', '. 2D 13. Y P p Y', 'D 2s D 12. D 2s D', 'D S s D 12. D S s D', 'Y 2p Y 12. Q 2c Q', 'Y p P Y 12. Q C c Q', 'Q 2c Q 16.']), front: cel(0, 0, ['.']), hands: [[1,14],[17,10]] as Hands, hair: 'rear1' as const },
];
// end cels
interface Rear { body: Cel; back: Cel; front: Cel; hands: Hands; hair?: HairKey }
const rearFrame = ({ body, back, front, hands, hair }: Rear): LayerFrame => ({
  body, back, front, hands, head: [0, 0], hair, rear: true, stowed: true,
});
export const CLIMB: LayerFrame[] = CLIMB_FRAMES.map(rearFrame);
export const FEMALE_CLIMB: LayerFrame[] = FEMALE_CLIMB_FRAMES.map((f) => ({ ...rearFrame(f), head: [0, 2] }));

/* ---------------- roll ----------------
   The dodge roll: curled into a ball, knees drawn up under the chin, the
   mantle round the back, the front arm hugging the shins, eyes squeezed
   shut. Only this first frame is drawn; the others are it stacked for the
   look (hair, hat and all) and turned a quarter turn at a time
   (anticlockwise: rolling backward, away from the facing), exact for pixel
   art, so every look rolls whole. Her long hair sweeps out behind. From
   roll.mjs and femroll.mjs. */
// cels:roll (written by `npm run cels` from roll.mjs: edit the sketch, not these)
const ROLL_BALL = { body: cel(-1, 9, ['3. 3Q 16.', '2. Q 2c Q 16.', '. Q 2c C Q 16.', '. Q 2c C Q 16.', 'Q 3c C Q 16.', 'Q 3c C Q 12. 2Y 2.', 'Q 3c C Q 11. Y 3p Y', 'Q 3c C Q 10. Y 3p P Y', 'Q 3c C Q 10. Y 3p P Y', 'Q 4c C Q 9. Y 3p P Y', '. Q 3c C Q 2Z 7. Y 3p P Y', '. Q 3c C Z r R Z 6. Y 3p P Y', '2. Q 3c C Q Z 6. Y 3p P Y .', '2. Q 4c C Q 5. Y 4p P Y .', '3. Q 4c C Q Y 4P F 2f F 3.', '4. Q 4c Q P 2p F 4f F 3.', '5. 2Q 2c Q 2P F 5f F 3.', '7. 2Q Y 2P F 5f F 3.', '9. 2Y 7F 4.']),
  back: cel(16, 17, ['. 2D', 'D s S D', '. 2D .']), front: cel(10, 20, ['D 5s 2D .', 'D p 3s S s D', '. D 3S D S D', '5. 2D .']), head: [0,5] as [number, number], hands: [[17,18],[16,21]] as Hands, stowed: true };
// end cels
// cels:femroll (written by `npm run cels` from femroll.mjs: edit the sketch, not these)
const FEMALE_ROLL_HEAD = { head: [0,3] as [number, number], hair: 'tuck' as const };
// end cels
export const ROLL: LayerFrame = { ...ROLL_BALL, shut: true };
export const FEMALE_ROLL: LayerFrame = {
  ...ROLL_BALL, head: [FEMALE_ROLL_HEAD.head[0], FEMALE_ROLL_HEAD.head[1] + 2], shut: true, hair: FEMALE_ROLL_HEAD.hair,
};

/* ---------------- sit and prone ----------------
   Sitting (a chair or a town bench): the thighs level on the seat, the
   shins hanging off its front edge (the frame's bottom four rows, as chairs
   lift the archer by the seat's height less four), the hands in the lap,
   held still with the crossbows put away (#1172). Her skirt drapes over her
   lap. Prone (holding Down on the ground): flat on the belly, the head
   propped up on the fists at the front, the legs out behind, past the
   frame's back edge. From prone.mjs and femprone.mjs. */
// cels:prone (written by `npm run cels` from prone.mjs: edit the sketch, not these)
const SIT_FRAMES = [
  { body: cel(0, 15, ['3. Z 2R 8r R Z 4.', '2. Z R c Z 6r 2R Z c Q 3.', '. Z R Q 4c C 2v r R C 2c Q 3.', '. Z r 3. X 4v R Z X 6.', '2. Z 3. Y 3n y 2n Y 6.', '6. X 6V X 6.', '6. X 6V X 6.', '6. 8X 4Y 2.', '5. Y 12p Y .', '5. 10Y 3p Y .', '13. F 3f F 2.', '13. F 4f F .', '13. 6F .']),
    back: cel(13, 18, ['p 5.', '. s p D 2.', '3. 2s D', '3. 2S D', '3. 2D .']), front: cel(4, 18, ['D p 5.', '. D s p 3.', '3. D 2s D', '3. D 2S D', '4. 2D .']), head: [0,0] as [number, number], hands: [[17,21],[8,21]] as Hands },
];
const PRONE_FRAMES = [
  { body: cel(-8, 19, ['15. Z 2r Z 5.', '9. 6Q Z R r Z 5.', '7. 2Q 7c Q 2Z 5.', '. F 3. 2Q 6c C 3c Q 6.', 'F f F 2Y Q 7c 2C 3c Q 5.', 'F f F p 2Y 13Q X 4.', 'F f F 4p P Y 2n y 2n X 5v X 3.', 'F f F 4p 7P X 5V X 3.', '3F . 4F 7Y 13X']),
    back: cel(22, 22, ['. 2D 5.', 'D 2S D 3Y .', 'D 2S D 3P Y', 'X 2D 4V X', '7X .']), front: cel(20, 23, ['. 2D 5.', 'D 2s D 3Y .', 'D 2S D 3p Y', 'X 2D 4v X', '7X .']), head: [5,13] as [number, number], hands: [[23,23],[21,24]] as Hands },
];
// end cels
// cels:femprone (written by `npm run cels` from femprone.mjs: edit the sketch, not these)
const FEMALE_SIT_FRAMES = [
  { body: cel(0, 17, ['4. Z 2R 6r R Z 5.', '3. Z R c Z 4r 2R Z c Q 4.', '2. Z R Q 3c C v r R C c Q 4.', '. Z r 4. X 2v R Z X 7.', '2. Z 4. Y 2n y n Y 7.', '5. X 8V X 3Y 2.', '4. 11X 3p Y .', '14. Y 3p Y .', '14. F 3f F .', '14. F 4f F', '14. 6F']),
    back: cel(12, 20, ['p 5.', '. s p D 2.', '3. 2s D', '3. 2S D', '3. 2D .']), front: cel(5, 20, ['D p 5.', '. D s p 3.', '3. D 2s D', '3. D 2S D', '4. 2D .']), head: [0,0] as [number, number], hands: [[16,23],[9,23]] as Hands, hair: 'lag0' as const },
];
const FEMALE_PRONE_FRAMES = [
  { body: cel(-8, 19, ['15. Z 2r Z 5.', '9. 6Q Z R r Z 5.', '7. 2Q 7c Q 2Z 5.', '. F 3. 2Q 6c C 3c Q 6.', 'F f F 2Y Q 7c 2C 3c Q 5.', 'F f F p 2Y 13Q X 4.', 'F f F 4p P Y 2n y 2n X 5v X 3.', 'F f F 4p 7P X 5V X 3.', '3F . 4F 7Y 13X']),
    back: cel(22, 22, ['. 2D 5.', 'D 2S D 3Y .', 'D 2S D 3P Y', 'X 2D 4V X', '7X .']), front: cel(20, 23, ['. 2D 5.', 'D 2s D 3Y .', 'D 2S D 3p Y', 'X 2D 4v X', '7X .']), head: [5,11] as [number, number], hands: [[23,23],[21,24]] as Hands, hair: 'prone' as const },
];
// end cels
export const SIT: LayerFrame[] = SIT_FRAMES.map((f) => ({ ...movedFrame(f), stowed: true }));
export const FEMALE_SIT: LayerFrame[] = FEMALE_SIT_FRAMES.map((f) => ({ ...femMovedFrame(f), stowed: true }));
export const PRONE: LayerFrame[] = PRONE_FRAMES.map(movedFrame);
export const FEMALE_PRONE: LayerFrame[] = FEMALE_PRONE_FRAMES.map(femMovedFrame);

/** A look's frame for a pose at cycle time t (s); a shot picks its frame by
 *  `since`, the time since it began, as the old sprite's (archerFrameIndex).
 *  Poses not drawn yet show the idle. */
export function layerFrame(l: Look, pose: string, t: number, since?: number): LayerFrame {
  if (pose === 'shoot') { const s = l.body === 0 ? FEMALE_SHOOT : SHOOT; return s[archerFrameIndex('shoot', s.length, t, since)]; }
  if (pose === 'shootUp') { const s = l.body === 0 ? FEMALE_SHOOT_UP : SHOOT_UP; return s[archerFrameIndex('shootUp', s.length, t, since)]; }
  if (pose === 'rush') { const r = l.body === 0 ? FEMALE_RUSH : RUSH; return r[Math.floor(t * RUSH_FPS) % r.length]; }
  if (pose === 'dive') { const d = l.body === 0 ? FEMALE_DIVE : DIVE; return d[Math.floor(t * DIVE_FPS) % d.length]; }
  if (pose === 'spin') return (l.body === 0 ? FEMALE_SPIN : SPIN)[0];
  if (pose === 'climb') { const c = l.body === 0 ? FEMALE_CLIMB : CLIMB; return c[archerFrameIndex('climb', c.length, t)]; }
  if (pose === 'roll') return l.body === 0 ? FEMALE_ROLL : ROLL; // turned in drawLayered
  if (pose === 'sit') return (l.body === 0 ? FEMALE_SIT : SIT)[0];
  if (pose === 'prone') return (l.body === 0 ? FEMALE_PRONE : PRONE)[0];
  if (pose === 'walk') { const w = l.body === 0 ? FEMALE_WALK : WALK; return w[Math.floor(t / WALK_FRAME_S) % w.length]; }
  if (pose === 'jump') return (l.body === 0 ? FEMALE_JUMP : JUMP)[0];
  if (pose === 'fall') { const f = l.body === 0 ? FEMALE_FALL : FALL; return f[Math.floor(t * FALL_FPS) % f.length]; }
  const idle = idleFor(l);
  return idle[idleIndex(t)];
}

/* ---------------- crossbows (#686) ---------------- */

/** The crossbow, facing right: a chunky stock with the butt dropping behind
 *  the grip, a wide steel prod bowed forward at its nose, and the string
 *  between the prod's tips. One in each hand, gripped at XBOW_GRIP (the fist
 *  covers the grip). */
const XBOW = cel(0, 0, [
  '9. 2z 3.',
  '9. x g z 2.',
  '9. x . g z .',
  '11q g z .',
  'q 11k g z',
  'q 10K g z .',
  'q 3K 7q g z .',
  '. 3q 5. x g z 2.',
  '9. 2z 3.',
]);
const XBOW_GRIP: [number, number] = [4, 5];

/** The same weapon held at 45° (the idle): the stock drops from the fist, so
 *  the prod hangs low and forward, past the feet. Gripped where the fist is,
 *  a row up from the stock's near edge. Drawn in player-sketches/xbow.mjs. */
const XBOW_45 = cel(0, 0, [
  '. q 11.',
  'q k q 10.',
  'q K k q 9.',
  '. q K k q 8.',
  '2. q K k q 5. z .',
  '3. q K k q 2. x z g z',
  '4. q K k q 2x z g z',
  '5. q K k x z 2g z',
  '6. x K k q g z .',
  '5. 2x q K g z 2.',
  '5. 2z 2g K q 2.',
  '4. z 3g z q 3.',
  '5. 3z 5.',
]);
const XBOW_45_GRIP: [number, number] = [3, 4];

/** The same weapon aimed up at 45° (Rising Arrows' cast): the 45° one
 *  turned over top to bottom, so the prod points up and forward. */
const XBOW_U45 = cel(0, 0, [...XBOW_45.rows].reverse());
const XBOW_U45_GRIP: [number, number] = [XBOW_45_GRIP[0], XBOW_45.rows.length - 1 - XBOW_45_GRIP[1]];

export type XbowAngle = 'level' | 'd45' | 'u45';
/** The grip point for each crossbow angle. */
const XBOW_GRIP_AT: Record<XbowAngle, [number, number]> = { level: XBOW_GRIP, d45: XBOW_45_GRIP, u45: XBOW_U45_GRIP };
/** The plain crossbow's sprite at each angle (no weapon given). */
const PLAIN_XBOW: Record<XbowAngle, Cel> = { level: XBOW, d45: XBOW_45, u45: XBOW_U45 };

/** A sprite's rows with single-pixel marks painted over them. */
const marked = (rows: string[], marks: [number, number, string][] = []): string[] => {
  const grid = rows.map((r) => [...r]);
  for (const [x, y, ch] of marks) grid[y][x] = ch;
  return grid.map((r) => r.join(''));
};

/** Each weapon's held crossbow at each angle (#1456), made once. */
const heldXbows = new Map<string, Record<XbowAngle, Cel>>();
/** The crossbow sprites for a weapon by name: its tier's colours and accents
 *  (heldart.ts), or the plain crossbow for no weapon or one without art. */
function xbowSheets(weapon?: string): Record<XbowAngle, Cel> {
  const tier = weapon ? HELD_XBOW[weapon] : undefined;
  if (!weapon || !tier) return PLAIN_XBOW;
  let sheets = heldXbows.get(weapon);
  if (!sheets) {
    const d45 = marked(XBOW_45.rows, tier.d45);
    sheets = {
      level: { x: 0, y: 0, rows: marked(XBOW.rows, tier.level), pal: tier.pal },
      d45: { x: 0, y: 0, rows: d45, pal: tier.pal },
      u45: { x: 0, y: 0, rows: [...d45].reverse(), pal: tier.pal },
    };
    heldXbows.set(weapon, sheets);
  }
  return sheets;
}

/** A crossbow held at a hand point, in the angle the frame asks for. */
const xbowAt = ([x, y]: [number, number], angle: XbowAngle = 'level', weapon?: string): [Cel, number, number] => {
  const grip = XBOW_GRIP_AT[angle];
  return [xbowSheets(weapon)[angle], x - grip[0], y - grip[1]];
};
/** The angle a frame holds one hand's crossbow at. */
const angleOf = (f: LayerFrame, hand: 0 | 1): XbowAngle | undefined =>
  (Array.isArray(f.xbow) ? f.xbow[hand] : f.xbow);
/** A frame's crossbow in one hand (0 back, 1 front), if it holds them and they aren't stowed. */
const xbowIn = (f: LayerFrame, hand: 0 | 1, bows: boolean, weapon?: string): [Cel, number, number][] =>
  (bows && !f.stowed ? [xbowAt(f.hands[hand], angleOf(f, hand), weapon)] : []);

/** A frame's hair in a style: hers in the frame's state, his front or back view. */
const hairOf = (f: LayerFrame, style: number): { back?: Cel; front: Cel } =>
  (f.hair ? FEMALE_HAIRS[style][f.hair] : { front: f.rear ? MALE_HAIRS[style].rear : MALE_HAIRS[style].front });

/** Hers are the frames that carry her hair's state (FEMALE_HAIRS); his leave it out. */
const isHers = (f: LayerFrame): boolean => f.hair !== undefined;

/** The face a frame shows: the one withFace picked, or open (shut on the roll). */
const faceOf = (f: LayerFrame): FaceKey => f.face ?? restFace(f, !!f.shut);
/** A body's face at rest: open, or shut for a blink. */
const restFace = (f: LayerFrame, shut: boolean): FaceKey =>
  (isHers(f) ? (shut ? 'lashesBlink' : 'lashes') : shut ? 'blink' : 'neutral');

/** Each layer of a frame in a hair style, back to front, with its top-left in
 *  frame pixels (the hat goes in between, see drawLayered). With `bows`, each
 *  hand holds a crossbow (the named weapon's, see xbowSheets), just under its
 *  arm so the fist wraps the grip. A
 *  front crossbow aimed up (Rising Arrows) would cross the face, so it goes
 *  behind the head instead: the fist still holds it, the prod shows past the face. */
export function frameCels(f: LayerFrame, bows = false, style = 0, weapon?: string): { under: [Cel, number, number][]; over: [Cel, number, number][] } {
  const [hx, hy] = f.head, hair = hairOf(f, style);
  const frontBehind = angleOf(f, 1) === 'u45';
  return {
    under: [
      ...(hair.back ? [[hair.back, hx, hy] as [Cel, number, number]] : []),
      ...xbowIn(f, 0, bows, weapon), [f.back, 0, 0], [f.body, 0, 0], ...(frontBehind ? xbowIn(f, 1, bows, weapon) : []), [f.rear ? HEAD_REAR : HEAD, hx, hy],
      ...(f.rear ? [] : [[FACES[faceOf(f)], hx, hy] as [Cel, number, number]]), [hair.front, hx, hy],
    ],
    over: [...(frontBehind ? [] : xbowIn(f, 1, bows, weapon)), [f.front, 0, 0]],
  };
}

/** A frame's letters, as one grid of rows (no hat): what the layers stack up
 *  to (the bare archer, as sketched, unless `bows` adds the crossbows, the
 *  named weapon's), in a hair style. The grid is w x h with the frame's top-left at (ox, oy);
 *  anything past it is cut off. */
export function stackRows(f: LayerFrame, w = LAYER_W, h = LAYER_H, ox = 0, oy = 0, bows = false, style = 0, weapon?: string): string[] {
  const out = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  const { under, over } = frameCels(f, bows, style, weapon);
  for (const [c, dx, dy] of [...under, ...over]) {
    c.rows.forEach((r, y) => [...r].forEach((ch, x) => {
      const X = c.x + dx + x + ox, Y = c.y + dy + y + oy;
      if (ch !== '.' && X >= 0 && Y >= 0 && X < w && Y < h) out[Y][X] = ch;
    }));
  }
  return out.map((r) => r.join(''));
}

/* ---------------- drawing ---------------- */

/** Each cel in each look's colours, made once. */
const celCanvases = new WeakMap<Cel, Map<string, HTMLCanvasElement>>();
function celCanvas(c: Cel, look: Look): HTMLCanvasElement {
  let byLook = celCanvases.get(c);
  if (!byLook) celCanvases.set(c, (byLook = new Map()));
  const k = lookKey(look);
  let cv = byLook.get(k);
  if (!cv) {
    const pal = { ...layerPalette(look), ...c.pal }, g = newGrid(c.rows[0].length, c.rows.length);
    c.rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === '.') return;
      const i = (y * g.w + x) * 4;
      [g.px[i], g.px[i + 1], g.px[i + 2]] = hexRgb(pal[ch]); g.px[i + 3] = 255;
    }));
    byLook.set(k, (cv = gridCanvas(g)));
  }
  return cv;
}

/** Room around the frame on the stacking canvas, for a hat above the head
 *  (the tallest rise 5px over the head, and the dive lifts the head 3px) and
 *  hair out past the frame (her ponytail lifted on the dive, up to 10px behind).
 *  The bottom room is for the idle's crossbow, hung at 45° below the feet;
 *  the front room for the crossbows held out ahead of her face when prone (#1560). */
export const LAYER_PAD = 14;
const PAD = LAYER_PAD;
let stackCv: HTMLCanvasElement | null = null;

/** A frame's layers, hat and all, drawn onto `x` with the frame's top-left at
 *  (ox, oy), holding the named weapon. */
function stackOnto(x: CanvasRenderingContext2D, look: Look, f: LayerFrame, ox: number, oy: number, weapon?: string): void {
  const { under, over } = frameCels(f, true, look.style, weapon);
  const put = ([c, dx, dy]: [Cel, number, number]): void => x.drawImage(celCanvas(c, look), ox + c.x + dx, oy + c.y + dy);
  under.forEach(put);
  if (look.hat) {
    const h = HATS[look.hat - 1], rear = f.rear && h.back, v = hatView(h, !!f.rear);
    x.drawImage(art(rear ? `hat/${look.hat}/back` : `hat/${look.hat}`), ox + f.head[0] + v.left, oy + f.head[1] + v.top - (look.body === 0 ? h.herLift ?? 0 : 0));
  }
  over.forEach(put);
}

/** The roll turns on a square this size, centred on the ball, with the
 *  frame's top-left at (ROLL_OX, ROLL_OY): room for the tallest hat on any side. */
export const ROLL_SQ = 36, ROLL_OX = 8, ROLL_OY = 1;
/** Each look's four roll frames (per face: an emote turns with the ball; the
 *  eyes are shut already, so a blink changes nothing),
 *  made the first time it rolls. */
const rolls = new Map<string, HTMLCanvasElement[]>();
function rollFrames(look: Look, emote?: Emote, weapon?: string): HTMLCanvasElement[] {
  const k = `${lookKey(look)}|${emote ?? ''}|${weapon ?? ''}`;
  let frames = rolls.get(k);
  if (!frames) {
    const square = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
      const c = document.createElement('canvas'); c.width = c.height = ROLL_SQ;
      const x = c.getContext('2d') as CanvasRenderingContext2D;
      x.imageSmoothingEnabled = false;
      return [c, x];
    };
    const [first, fx] = square();
    stackOnto(fx, look, withFace(layerFrame(look, 'roll', 0), emote), ROLL_OX, ROLL_OY, weapon);
    /** The first frame turned `n` quarter turns anticlockwise (whole pixels: nothing lost). */
    const turned = (n: number): HTMLCanvasElement => {
      const [c, x] = square();
      x.translate(ROLL_SQ / 2, ROLL_SQ / 2);
      x.rotate((-n * Math.PI) / 2);
      x.drawImage(first, -ROLL_SQ / 2, -ROLL_SQ / 2);
      return c;
    };
    rolls.set(k, (frames = [first, turned(1), turned(2), turned(3)]));
  }
  return frames;
}

/** A frame with its face picked from the face channel: an emote playing
 *  shows in place of the open face, or else a blink shuts the eyes (a pose
 *  seen from behind, with no face, shows none). Her flinch is her own, on her lashes. */
export function withFace(f: LayerFrame, emote?: Emote, blink = false): LayerFrame {
  if (f.rear) return f;
  if (emote) return { ...f, face: emote === 'flinch' && isHers(f) ? 'lashesFlinch' : emote };
  return blink ? { ...f, face: restFace(f, true) } : f;
}

/** A pose's frame at cycle time t stacked into one image, hat and all (on a
 *  canvas reused every call, so draw it before stacking another), with the
 *  emote playing, if any, on its face, or else a `blink`. Stacking first lets a tint or fade
 *  wash the whole archer as one. `left` and `top` place the image from the
 *  archer's feet, facing right. She holds the named `weapon`'s crossbows
 *  (the plain pair without one). */
export function drawLayered(look: Look, t: number, pose = 'idle', since?: number, emote?: Emote, blink = false, weapon?: string): { img: HTMLCanvasElement; left: number; top: number } {
  if (pose === 'roll') {
    const frames = rollFrames(look, emote, weapon);
    return { img: frames[archerFrameIndex('roll', frames.length, t)], left: -LAYER_W / 2 - ROLL_OX, top: -LAYER_H - ROLL_OY };
  }
  if (!stackCv) { stackCv = document.createElement('canvas'); stackCv.width = LAYER_W + PAD * 2; stackCv.height = LAYER_H + PAD * 2; }
  const x = stackCv.getContext('2d') as CanvasRenderingContext2D;
  x.clearRect(0, 0, stackCv.width, stackCv.height);
  stackOnto(x, look, withFace(layerFrame(look, pose, t, since), emote, blink), PAD, PAD, weapon);
  return { img: stackCv, left: -LAYER_W / 2 - PAD, top: -LAYER_H - PAD };
}
