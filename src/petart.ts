import { fillRect, newGrid, type Grid } from './grid';
import { PET_EVO } from './petevoart';

/* ============================================================
   PET ART
   The pets the pet keeper sells, each its own little creature facing
   right: the flyers have two frames of flapping / floating, the ground
   pet two idle frames, a trot and a leap. And the keeper herself.
   Every pet also has two frames of rest (#1307), played once it has sat
   idle a while: the Fox Kit sits, the White Snail tucks its feelers down
   and blinks slowly, the birds perch on the ground, and the floaters doze
   in mid-air, eyes closed and dimmed. Character grids: a palette key per pixel, '.' clear.
   Each also has a grown form it evolves into (#1586, petevoart.ts),
   bigger and more detailed, with the same frames.
   Baked to PNG with the rest of the scenery (artsheets.ts:
   pet/<kind>/<frame>, pet/<kind>/walk/<frame>, pet/<kind>/jump, the grown
   form's under pet/<kind>/evo/, its rest under pet/<kind>/rest/<frame>,
   npc/pets/<frame>).
   ============================================================ */

export type PetKind = 'goldfinch' | 'owl' | 'sprite' | 'puff' | 'fox' | 'snail';
/** Frames of a pet's flap / float (or, on the ground, its idle). */
export const PET_FRAMES = 2;
/** Frames of a ground pet's trot. */
export const PET_WALK_FRAMES = 4;

export const OUT = '#0d1424';

export interface PetArt {
  pal: Record<string, string>;
  /** the flap / float, or a ground pet's idle */
  frames: string[][];
  /** a ground pet's trot (only ground pets have one: it walks instead of flying) */
  walk?: string[][];
  /** ... and its one leaping frame, held through a hop or a fall */
  jump?: string[];
  /** how fast its trot frames turn over (frames/s; 10 if unset) */
  walkFps?: number;
  /** its rest (#1307): a ground pet sits, a bird perches (drawn standing on
   *  the grid's bottom row), a floater dozes */
  rest: string[][];
  /** a floater: its rest is drawn dimmed, as it dozes */
  restDim?: boolean;
  /** a bird: it lands on the ground to rest, instead of dozing in the air */
  perch?: boolean;
  /** Where a hat sits on each frame (see petHatSpot): the head's top middle,
   *  per frame so the hat rides the bob and the trot. */
  hat: { idle: Spot[]; trot?: Spot[]; jump?: Spot; rest: Spot[] };
}

/** A pixel on a pet's frame, [x, y], facing right. */
export type Spot = [number, number];

/** What a pet is doing, which picks its frames: hovering or standing, trotting, leaping, or resting. */
export type PetMotion = 'idle' | 'trot' | 'jump' | 'rest';
/** The motions by their index on the wire (see PetSample's `m`). */
export const PET_MOTIONS: PetMotion[] = ['idle', 'trot', 'jump', 'rest'];

/** The goldfinch perched, its eye open ('k') or shut ('o'). */
const goldfinchPerch = (eye: string): string[] => [
  '............',
  '............',
  '............',
  '......oooo..',
  '.....oyyyyo.',
  `....oyyyy${eye}yb`,
  '...owwWyyyyo',
  '..owWWyyyyYo',
  '.ow.oYYYYYo.',
  '......b.b...',
];

/* Goldfinch: a round gold bird with a white wing beating over its back. */
const GOLDFINCH: PetArt = {
  pal: { o: '#7a5414', y: '#ffd166', Y: '#e0a83a', k: OUT, b: '#ff8a3a', w: '#ffffff', W: '#c8d4e8' },
  frames: [[
    '............',
    '.ww.........',
    '.wWw..oooo..',
    '..wWwoyyyyo.',
    '...wWyyyykyb',
    '....oyyyyyyo',
    '....oYyyyyYo',
    '.....oYYYYo.',
    '............',
    '............',
  ], [
    '............',
    '............',
    '......oooo..',
    '.....oyyyyo.',
    '....oyyyykyb',
    '.wwwwyyyyyyo',
    '..wWWWyyyyYo',
    '...wWoYYYYo.',
    '....w.......',
    '............',
  ]],
  // perched on the ground, its wing folded and its tail tipped down; it nods off
  rest: [goldfinchPerch('k'), goldfinchPerch('o')],
  perch: true,
  hat: { idle: [[8, 2], [8, 2]], rest: [[8, 3], [8, 3]] },
};

/** The owl perched, its eyes open ('ykfyk') or shut ('bbfbb'). */
const owlPerch = (eyes: string): string[] => [
  '.............',
  '...o....o....',
  '...Bo..oB....',
  '..oBBBBBBo...',
  '..oBffBffBo..',
  `..of${eyes}fo..`,
  '..oBffnffBo..',
  '..owBbBbBwo..',
  '..owwBBBwwo..',
  '....nn.nn....',
];

/* Swift Owl: slate blue with ear tufts, a pale face disc round big yellow
   eyes, and broad wings swept up and down. */
const OWL: PetArt = {
  pal: { o: '#1a2236', B: '#5a6e9a', b: '#3e4e74', f: '#e8e0d0', y: '#ffd84a', k: OUT, n: '#e0a83a', w: '#8a9cc4' },
  frames: [[
    'w..........w',
    'ww.o....o.ww',
    '.wwBo..oBww.',
    '.wbBBBBBBbw.',
    '..oBffBffBo.',
    '..ofykfykfo.',
    '..oBffnffBo.',
    '..oBBbBbBBo.',
    '...obBBBbo..',
    '....oo.oo...',
  ], [
    '............',
    '...o....o...',
    '...Bo..oB...',
    '..oBBBBBBo..',
    '..oBffBffBo.',
    'w.ofykfykfo.w',
    'wwoBffnffBoww',
    '.wwBBbBbBBww.',
    '..wobBBBbow..',
    '....oo.oo...',
  ]],
  // perched on the ground, wings folded at its sides; it nods off
  rest: [owlPerch('ykfyk'), owlPerch('bbfbb')],
  perch: true,
  hat: { idle: [[6, 3], [6, 3]], rest: [[6, 3], [6, 3]] },
};

/* Leaf Sprite: a little green bud of a creature with a leaf sprouting
   from its head and a pair of glassy dragonfly wings. */
const SPRITE: PetArt = {
  pal: { o: '#1e3a1e', g: '#7ed46a', G: '#4fa84a', l: '#b8f070', L: '#3a8a3a', k: OUT, c: '#ff9ab0', w: '#c8f4ff', W: '#8ad8f0' },
  frames: [[
    '.......ll...',
    '.ww...lLl...',
    'wWWw...L....',
    '.wWWw.ooo...',
    '..wwoggggo..',
    '....oggkgko.',
    '....oggcgco.',
    '....oGggggo.',
    '.....oGGGo..',
    '......ooo...',
  ], [
    '......ll....',
    '.....lLl....',
    '.......L....',
    '......ooo...',
    '..wwoggggo..',
    '.wWWwggkgko.',
    'wWWw.ggcgco.',
    '.ww.oGggggo.',
    '.....oGGGo..',
    '......ooo...',
  ]],
  // dozing: eyes shut, wings folded down, its leaf drooping
  rest: [[
    '............',
    '.........l..',
    '.......LLl..',
    '......ooo...',
    '....oggggo..',
    '....oggLgLo.',
    '..wwoggcgco.',
    '.wWWoGggggo.',
    '..ww.oGGGo..',
    '......ooo...',
  ], [
    '............',
    '............',
    '.......LLll.',
    '......ooo...',
    '....oggggo..',
    '....oggLgLo.',
    '..wwoggcgco.',
    '.wWWoGggggo.',
    '..ww.oGGGo..',
    '......ooo...',
  ]],
  restDim: true,
  hat: { idle: [[7, 3], [7, 3]], rest: [[7, 3], [7, 3]] },
};

/* Star Puff: a soft pink cloud with a gold star on top, rosy cheeks and a
   twinkle orbiting it as it bobs. */
const PUFF: PetArt = {
  pal: { o: '#7a4a6a', p: '#ffd8ec', P: '#f0a8cc', s: '#ffe14d', S: '#d9a400', k: OUT, c: '#ff7aa8', t: '#ffffff' },
  frames: [[
    '.....s......',
    '....sSs.....',
    '.t...s......',
    '...oooooo...',
    '..oppppppo..',
    '.opppkppkpo.',
    '.oppcppppco.',
    '.oPpppppPpo.',
    '..oPPoPPPo..',
    '...oo.ooo...',
  ], [
    '............',
    '.....s.....t',
    '....sSs.....',
    '...oosooo...',
    '..oppppppo..',
    '.opppkppkpo.',
    '.oppcppppco.',
    '.oPpppppPpo.',
    '..oPPPPPPo..',
    '...oooooo...',
  ]],
  // dozing: eyes shut, no twinkle, its star nodding to one side
  rest: [[
    '............',
    '.....s......',
    '....sSs.....',
    '...oosooo...',
    '..oppppppo..',
    '.oppoopoopo.',
    '.oppcppppco.',
    '.oPpppppPpo.',
    '..oPPPPPPo..',
    '...oooooo...',
  ], [
    '............',
    '......s.....',
    '.....sSs....',
    '...ooosoo...',
    '..oppppppo..',
    '.oppoopoopo.',
    '.oppcppppco.',
    '.oPpppppPpo.',
    '..oPPPPPPo..',
    '...oooooo...',
  ]],
  restDim: true,
  hat: { idle: [[6, 3], [6, 3]], rest: [[6, 3], [6, 3]] },
};

/** The Fox Kit sitting, its eye open ('k') or shut ('R'). */
const foxSit = (eye: string): string[] => [
  '.................',
  '...........o..o..',
  '..........oRooRo.',
  '..........oOOOOo.',
  `.........oOOO${eye}OOo`,
  '.........oOOcccOk',
  '.........ooccccco',
  '........oOOcccco.',
  '.......oOOOOccco.',
  '......oOOOOOccco.',
  '....oooOOOOOcCco.',
  '..ooccoOOROoRoRo.',
  '.occcOOOOROodddd.',
];

/* Fox Kit: a little orange fox with a cream chest and a white-tipped brush
   held up behind it. It stands on the ground: the idle sways the tail;
   the trot moves its legs in diagonal pairs, riding high as they pass; the
   leap stretches out, forepaws reaching ahead and hind legs kicked back. */
const FOX: PetArt = {
  pal: { o: '#4a2412', O: '#f0802e', R: '#c25a1e', c: '#fff4e0', C: '#e0c4a0', k: OUT, d: '#3a2014' },
  frames: [[
    '.................',
    '...........o..o..',
    '..........oRooRo.',
    '.oo.......oOOOOo.',
    'occo.....oOOOkOOo',
    'occco....oOOcccOk',
    'oOcOo....ooccccco',
    'oOOOOo.oooOcccco.',
    '.oOOOOoOOOOOccco.',
    '..oOOOOOOOOOOCo..',
    '...ooRCCCCCCRo...',
    '....oRoO..oRoO...',
    '....oddd..oddd...',
  ], [
    '.................',
    '...........o..o..',
    '..........oRooRo.',
    '..oo......oOOOOo.',
    '.occo....oOOOkOOo',
    '.occco...oOOcccOO',
    '.oOcOo...ooccccco',
    '.oOOOOooooOcccco.',
    '.oOOOOoOOOOOccco.',
    '..oOOOOOOOOOOCo..',
    '...ooRCCCCCCRo...',
    '....oRoO..oRoO...',
    '....oddd..oddd...',
  ]],
  walk: [[
    '.................',
    '...........o..o..',
    '..........oRooRo.',
    '.oo.......oOOOOo.',
    'occo.....oOOOkOOo',
    'occco....oOOcccOk',
    'oOcOo....ooccccco',
    'oOOOOo.oooOcccco.',
    '.oOOOOoOOOOOccco.',
    '..oOOOOOOOOOOCo..',
    '...ooRCCCCCCRo...',
    '...oRooO..oRO....',
    '...od..d..odd....',
  ], [
    '...........o..o..',
    '..........oRooRo.',
    '..oo......oOOOOo.',
    '.occo....oOOOkOOo',
    '.occco...oOOcccOk',
    '.oOcOo...ooccccco',
    '.oOOOOooooOcccco.',
    '.oOOOOoOOOOOccco.',
    '..oOOOOOOOOOOCo..',
    '...ooRCCCCCCRo...',
    '....oRO...oRO....',
    '....oRO...oRO....',
    '....odd...odd....',
  ], [
    '.................',
    '...........o..o..',
    '..........oRooRo.',
    '.oo.......oOOOOo.',
    'occo.....oOOOkOOo',
    'occco....oOOcccOk',
    'oOcOo....ooccccco',
    'oOOOOo.oooOcccco.',
    '.oOOOOoOOOOOccco.',
    '..oOOOOOOOOOOCo..',
    '...ooRCCCCCCRo...',
    '....oRO..oRooO...',
    '....odd..od..d...',
  ], [
    '...........o..o..',
    '..........oRooRo.',
    '..oo......oOOOOo.',
    '.occo....oOOOkOOo',
    '.occco...oOOcccOk',
    '.oOcOo...ooccccco',
    '.oOOOOooooOcccco.',
    '.oOOOOoOOOOOccco.',
    '..oOOOOOOOOOOCo..',
    '...ooRCCCCCCRo...',
    '....oRO...oRO....',
    '....oRO...oRO....',
    '....odd...odd....',
  ]],
  jump: [
    '...........o..o..',
    '..........oRooRo.',
    '.oo.......oOOOOo.',
    'occo.....oOOOkOOo',
    'occco....oOOcccOk',
    'oOcOo....ooccccco',
    'oOOOOo.oooOcccco.',
    '.oOOOOoOOOOOccco.',
    '..oOOOOOOOOOOCo..',
    '...ooRCCCCCCRo...',
    '..oRRo......oRRo.',
    '.odd.........odd.',
    '.................',
  ],
  // sitting up, its brush laid along the ground behind it; it blinks, drowsy
  rest: [foxSit('k'), foxSit('R')],
  hat: { idle: [[13, 3], [13, 3]], trot: [[13, 3], [13, 2], [13, 3], [13, 2]], jump: [13, 2], rest: [[13, 3], [13, 3]] },
};

/* White Snail: a pale snail under a round white shell with a pink swirl,
   one big eye on its head, a blush, and two feelers. It glides on the
   ground: the foot ripples and the feelers sway, slowly (a crawl, not a
   trot). For a hop it pulls into its shell, just the eye peeking out. */
const SNAIL_BODY = [
  '..oooooo.......',
  '.oWWWWWWo......',
  'oWWwwwwWWo.ooo.',
  'oWwppppwWooBBBo',
  'oWpwWWpwWoBBkBo',
  'oWpwpWpwWoBBBco',
  'oWwpWWpwWoBBBo.',
  '.oWwppwWo.BBBo.',
  'oBBBBBBBBBBBBo.',
];
/** A frame of its glide: the feelers' tips leaning `sway` px, the foot rippling on `ripple`. */
const snailGlide = (sway: number, ripple: number): string[] => {
  const feelers = (row: string, at: number, ch: string): string => [...row].map((c, x) => (x === 11 + at || x === 13 + at ? ch : c)).join('');
  return [
    feelers('.'.repeat(15), sway, 'k'),
    ...SNAIL_BODY.map((r, y) => (y < 2 ? feelers(r, 0, 'b') : r)),
    'o' + Array.from({ length: 12 }, (_, x) => (x % 2 === ripple ? 'b' : 'B')).join('') + 'o.',
    '.oooooooooooo..',
  ];
};
/** Its rest: feelers tucked down out of sight, the eye open ('k') or shut ('o'). */
const snailRest = (eye: string): string[] => [
  '.'.repeat(15),
  ...SNAIL_BODY.map((r, y) => (y === 4 ? r.slice(0, 12) + eye + r.slice(13) : r)),
  'o' + 'bB'.repeat(6) + 'o.',
  '.oooooooooooo..',
];
const SNAIL: PetArt = {
  pal: { o: '#5a5a72', W: '#f8f8fc', w: '#d0d2e0', p: '#f0a8c0', B: '#f0e8e0', b: '#c8bab0', k: OUT, c: '#f4b8c4' },
  frames: [snailGlide(0, 0), snailGlide(-1, 0)],
  walk: [snailGlide(0, 0), snailGlide(1, 1), snailGlide(0, 0), snailGlide(-1, 1)],
  jump: [
    '...............',
    '..oooooo.......',
    '.oWWWWWWo......',
    'oWWwwwwWWo.....',
    'oWwppppwWo.....',
    'oWpwWWpwWoo....',
    'oWpwpWpwWoko...',
    'oWwpWWpwWoo....',
    '.oWwppwWo......',
    '..oooooo.......',
    '...............',
    '...............',
  ],
  // resting: feelers tucked down, a slow blink
  rest: [snailRest('k'), snailRest('o')],
  walkFps: 5,
  // the hat rides on top of its shell
  hat: { idle: [[4, 1], [4, 1]], trot: [[4, 1], [4, 1], [4, 1], [4, 1]], jump: [4, 1], rest: [[4, 1], [4, 1]] },
};

const PET_ART: Record<PetKind, PetArt> = { goldfinch: GOLDFINCH, owl: OWL, sprite: SPRITE, puff: PUFF, fox: FOX, snail: SNAIL };
/** Every pet, in the keeper's order (cheapest first). */
export const PET_LIST = Object.keys(PET_ART) as PetKind[];

/** Does this pet walk on the ground (rather than fly)? */
export const isGround = (kind: PetKind): boolean => !!PET_ART[kind].walk;

/** Does this flyer land on the ground to rest (a bird), rather than doze in the air? */
export const perches = (kind: PetKind): boolean => !!PET_ART[kind].perch;

/** A pet's art: its base form, or the grown form it evolves into. */
const artOf = (kind: PetKind, evo: boolean): PetArt => (evo ? PET_EVO[kind] : PET_ART[kind]);

/** How fast a ground pet's trot frames turn over (frames/s). */
export const petWalkFps = (kind: PetKind, evo = false): number => artOf(kind, evo).walkFps ?? 10;

/** The rows of a pet's frame in a motion (a flyer only has its flap). */
function petFrame(kind: PetKind, frame: number, motion: PetMotion, evo: boolean): string[] {
  const { frames, walk, jump, rest } = artOf(kind, evo);
  if (motion === 'trot' && walk) return walk[frame % PET_WALK_FRAMES];
  if (motion === 'jump' && jump) return jump;
  if (motion === 'rest') return rest[frame % PET_FRAMES];
  return frames[frame % PET_FRAMES];
}

/** Where a hat sits on a pet's frame (facing right): the middle of the hat's
 *  bottom row goes on this pixel, the top middle of the pet's head. */
export function petHatSpot(kind: PetKind, frame: number, motion: PetMotion = 'idle', evo = false): Spot {
  const { hat } = artOf(kind, evo);
  if (motion === 'trot' && hat.trot) return hat.trot[frame % PET_WALK_FRAMES];
  if (motion === 'jump' && hat.jump) return hat.jump;
  if (motion === 'rest') return hat.rest[frame % PET_FRAMES];
  return hat.idle[frame % PET_FRAMES];
}

/** A hex colour darkened to `k` of its brightness. */
function dim(hex: string, k: number): string {
  const c = (i: number): string => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0');
  return `#${c(1)}${c(3)}${c(5)}`;
}

/** How bright a dozing floater is drawn. */
const DOZE_DIM = 0.75;

/** The size every frame of a pet form is drawn at (the widest, the tallest),
 *  so the pet doesn't jitter between them. */
export function petSize(kind: PetKind, evo = false): { w: number; h: number } {
  const all = petRows(kind, evo);
  return { w: Math.max(...all.flat().map((r) => r.length)), h: Math.max(...all.map((f) => f.length)) };
}

/** A pet's frame as pixels: its flap / idle, its trot, its leap, or its rest. */
export function petGrid(kind: PetKind, frame: number, motion: PetMotion = 'idle', evo = false): Grid {
  const { pal, restDim } = artOf(kind, evo);
  const rows = petFrame(kind, frame, motion, evo);
  const { w, h } = petSize(kind, evo);
  const g = newGrid(w, h);
  const dimmed = motion === 'rest' && restDim;
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) fillRect(g, x, y, 1, 1, dimmed ? dim(pal[ch], DOZE_DIM) : pal[ch]); }));
  return g;
}

/** Every pet's rows (for checks: sizes, palettes). */
export function petRows(kind: PetKind, evo = false): string[][] {
  const { frames, walk, jump, rest } = artOf(kind, evo);
  return [...frames, ...(walk ?? []), ...(jump ? [jump] : []), ...rest];
}
export const petPal = (kind: PetKind, evo = false): Record<string, string> => artOf(kind, evo).pal;
