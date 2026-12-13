import type { PetArt, PetKind } from './petart';

/* ============================================================
   EVOLVED PET ART
   The grown form each pet takes on at its second stage (#1586): the same
   creature, bigger and more detailed along a theme that fits it. The Fox
   Kit grows a modest quarter; the small flyers up to about half again.
   Same frames as the base form (petart.ts), facing right.
   ============================================================ */

const OUT = '#0d1424';

/** The grown goldfinch perched, its eye open ('k') or shut ('o'). */
const goldfinchPerch = (eye: string): string[] => [
  '..................',
  '..................',
  '..................',
  '..................',
  '..........odddo...',
  '.........oddddyo..',
  `........oyyyyy${eye}yo.`,
  '.......oyyyyyyyybb',
  '......odwwddyyyyo.',
  '.....odwddddyyyYo.',
  '....odwdddddyyYYo.',
  '...oddddddYYYYYo..',
  '..dd.d.ooooooo....',
  '.dd.....b...b.....',
];

/* Goldfinch -> in full plumage: a black cap, black wings barred in white,
   and a long forked black tail. */
const GOLDFINCH: PetArt = {
  pal: { o: '#7a5414', y: '#ffd166', Y: '#e0a83a', k: OUT, b: '#ff8a3a', w: '#ffffff', W: '#c8d4e8', d: '#2a2a3a' },
  frames: [[
    '..................',
    '.dd...............',
    '.dwd..............',
    '..dwd.....odddo...',
    '..dWwd...oddddyo..',
    '...dwWd.oyyyyykyo.',
    '....dwWdyyyyyyyybb',
    '.....dWyyyyyyyyyo.',
    'dd...oyyyyyyyyyYo.',
    '.ddd.oYyyyyyyyYYo.',
    '..dddYYYyyyyyYYo..',
    '.dd.ddYYYYYYYYo...',
    '.......ooooooo....',
    '..................',
  ], [
    '..................',
    '..................',
    '..................',
    '..........odddo...',
    '.........oddddyo..',
    '........oyyyyykyo.',
    '.......oyyyyyyyybb',
    '..ddddddyyyyyyyyo.',
    'ddwwwwwwdyyyyyyYo.',
    '.ddddWwwdyyyyyYYo.',
    '..dddddWwdyyyYYo..',
    '.dd.dd.ddYYYYYo...',
    '.......ddoooooo...',
    '..................',
  ]],
  // perched on the ground, barred wings folded and its forked tail tipped down; it nods off
  rest: [goldfinchPerch('k'), goldfinchPerch('o')],
  perch: true,
  hat: { idle: [[12, 3], [12, 3]], rest: [[12, 4], [12, 4]] },
};

/** The grown owl perched, its eyes' two rows open or shut. */
const owlPerch = (upper: string, lower: string): string[] => [
  '..................',
  '....o........o....',
  '....oBo....oBo....',
  '....obBooooBbo....',
  '...oBBBBBBBBBBo...',
  '...oBffffBffffBo..',
  `...of${upper}fo..`,
  `...of${lower}fo..`,
  '...oBfffnnnfffBo..',
  '...owBbFBbBFbBwo..',
  '...owWFbBFbBFWwo..',
  '...owwBbBbBbBwwo..',
  '....owwBBBBBwwo...',
  '.....nnn....nnn...',
];

/* Swift Owl -> a great horned owl: tall ear tufts, a barred chest, a gold
   rim round each eye and broad banded wings. */
const OWL: PetArt = {
  pal: { o: '#1a2236', B: '#5a6e9a', b: '#3e4e74', f: '#e8e0d0', F: '#c8bca8', y: '#ffd84a', g: '#e0a020', k: OUT, n: '#e0a83a', w: '#8a9cc4', W: '#b4c4e4' },
  frames: [[
    'w................w',
    'Ww..o........o..wW',
    'WWw.oBo....oBo.wWW',
    '.WWwobBooooBbowWW.',
    '..wwBBBBBBBBBBww..',
    '...oBffffBffffBo..',
    '...ofgyyfffyygfo..',
    '...ofgykfnfkygfo..',
    '...oBfffnnnfffBo..',
    '...oBBbFBbBFbBBo..',
    '...obBFbBFbBFBbo..',
    '....oBbBbBbBbBo...',
    '.....obBBBBBbo....',
    '......oo....oo....',
  ], [
    '..................',
    '....o........o....',
    '....oBo....oBo....',
    '....obBooooBbo....',
    '...oBBBBBBBBBBo...',
    '...oBffffBffffBo..',
    'w..ofgyyfffyygfo..w',
    'WwwofgykfnfkygfowwW',
    '.WwwBfffnnnfffBwwW.',
    '..WwwBbFBbBFbBwwW..',
    '...wwbFbBFbBFBww...',
    '....oBbBbBbBbBo....',
    '.....obBBBBBbo.....',
    '......oo....oo.....',
  ]],
  // perched on the ground, its banded wings folded at its sides; it nods off
  rest: [owlPerch('gyyfffyyg', 'gykfnfkyg'), owlPerch('gfffffffg', 'bbbfnfbbb')],
  perch: true,
  hat: { idle: [[9, 4], [9, 4]], rest: [[9, 4], [9, 4]] },
};

/** The grown sprite dozing, the tip of its closed bud `tip`. */
const spriteDoze = (tip: string): string[] => [
  '..................',
  '..................',
  tip,
  '........pPp.......',
  '.......lLPLl......',
  '.......ooooo......',
  '.....oggggggo.....',
  '.....oggggLgLo....',
  '.ww..ogcgggcgo....',
  'wWWw.oGggggggo....',
  '.wWWwoGGgggGGo....',
  '..wWWwoGGGGGo.....',
  '...ww..ooooo......',
  '..................',
];

/* Leaf Sprite -> a blossom sprite: a pink flower opened on its head over a
   ring of leaves, and a second pair of wings. */
const SPRITE: PetArt = {
  pal: { o: '#1e3a1e', g: '#7ed46a', G: '#4fa84a', l: '#b8f070', L: '#3a8a3a', k: OUT, c: '#ff9ab0', w: '#c8f4ff', W: '#8ad8f0', p: '#ffb8d8', P: '#f07ab0', y: '#ffe14d' },
  frames: [[
    '.........pp.......',
    '.......ppPPpp.....',
    '.ww....pPyyPp.....',
    'wWWw....pPPp......',
    '.wWWw..lLLLl......',
    '..wWWw.ooooo......',
    '...wwoggggggo.....',
    '.ww..oggggkgko....',
    'wWWw.ogcgggcgo....',
    '.wWWwoGggggggo....',
    '..ww.oGGgggGGo....',
    '......oGGGGGo.....',
    '.......ooooo......',
    '..................',
  ], [
    '..................',
    '.........pp.......',
    '.......ppPPpp.....',
    '.......pPyyPp.....',
    '........pPPp......',
    '.......lLLLl......',
    '..wwwwooooooo.....',
    '.wWWWWggggggo.....',
    'wWWw.oggggkgko....',
    '.ww..ogcgggcgo....',
    '..wwwwGggggggo....',
    '.wWWWwoGGgggGGo...',
    'wWWw...oGGGGGo....',
    '.ww.....ooooo.....',
  ]],
  // dozing: its flower closed to a bud, eyes shut, wings folded down
  rest: [spriteDoze('.........p........'), spriteDoze('........p.........')],
  restDim: true,
  hat: { idle: [[10, 1], [10, 2]], rest: [[9, 2], [8, 2]] },
};

/** The grown puff dozing under its crown of stars (its top five rows). */
const puffDoze = (stars: string[]): string[] => [
  ...stars,
  '....oppppppppppo....',
  '...opppppppppppPo...',
  '..oppppppppppppPPo..',
  '..opppoopppoopppPo..',
  '..oppccpppppccpPpo..',
  '..oPpppppppppppPPo..',
  '..oPPpppppppppPPPo..',
  '...oPPPPPPPPPPPPo...',
  '....oooooooooooo....',
  '....................',
];

/* Star Puff -> a nova puff: a bigger cloud crowned with three stars, a
   blush, and twinkles circling it. */
const PUFF: PetArt = {
  pal: { o: '#7a4a6a', p: '#ffd8ec', P: '#f0a8cc', s: '#ffe14d', S: '#d9a400', k: OUT, c: '#ff7aa8', t: '#ffffff', T: '#bfe8ff' },
  frames: [[
    '.........s..........',
    '...s....sSs.....s...',
    '..sSs..ssSss...sSs..',
    '...s.....s......s...',
    't....oooooooooo.....',
    '....oppppppppppo...T',
    '...opppppppppppPo...',
    '..oppppkpppkppppPo..',
    '..oppppkpppkppppPo..',
    '..oppccpppppccpPpo..',
    '..oPpppppppppppPPo..',
    '..oPPpppppppppPPPo..',
    '...oPPPooPPPPoPPo...',
    'T...ooo..oooo.oo....',
    '..................t.',
  ], [
    '...........t........',
    '.........s..........',
    '...s....sSs.....s...',
    '..sSs..ssSss...sSs..',
    '...s.....s......s...',
    '.....oooooooooo.....',
    '....oppppppppppo....',
    '..Topppppppppppo....',
    '..oppppkpppkppppPo..',
    '..oppppkpppkppppPo..',
    '..oppccpppppccpPpo.t',
    '..oPpppppppppppPPo..',
    '..oPPpppppppppPPPo..',
    '...oPPPPPPPPPPPPo...',
    '....oooooooooooo....',
  ]],
  // dozing: eyes shut, no twinkles, its side stars nodding down
  rest: [puffDoze([
    '.........s..........',
    '...s....sSs.....s...',
    '..sSs..ssSss...sSs..',
    '...s.....s......s...',
    '.....oooooooooo.....',
  ]), puffDoze([
    '.........s..........',
    '........sSs.........',
    '...s...ssSss.....s..',
    '..sSs....s......sSs.',
    '...s.oooooooooo..s..',
  ])],
  restDim: true,
  hat: { idle: [[9, 4], [9, 5]], rest: [[9, 4], [9, 4]] },
};

/* Fox Kit -> a grown fox, a quarter bigger: a fuller cream ruff, a gold
   blaze on the brow and a big brush tipped in gold like a flame. Its trot
   and leap are the kit's, the legs in diagonal pairs. */
const FOX_PAL = { o: '#4a2412', O: '#f0802e', R: '#c25a1e', c: '#fff4e0', C: '#e0c4a0', k: OUT, d: '#3a2014', y: '#ffd166', g: '#ffb03a' };
/** The head and ruff (columns 12 on), rows 0-8 of the body. */
const FOX_HEAD = [
  '..o...o...',
  '.oRo.oRo..',
  '.oRRoRRo..',
  '.oOOyOOo..',
  'oOOOOOOOo.',
  'oOOOOOkOOo',
  'oOOOOcccOk',
  'ooOcccccco',
  'cccccccco.',
];
/** The brush (columns 0-11), rows 0-8, upright or swayed a pixel back. */
const FOX_TAIL = [[
  '............',
  '............',
  '.oo.........',
  'oyyo........',
  'oyggo.......',
  'ogccgo......',
  'occccco.....',
  'oOcccOo.....',
  'oOOcOOOo...o',
], [
  '............',
  '............',
  '..oo........',
  '.oyyo.......',
  '.oyggo......',
  '.ogccgo.....',
  '.occccco....',
  '.oOcccOo....',
  'oOOOcOOOo..o',
]];
/** The fox's body above its legs, its tail upright (0) or swayed (1). */
const foxBody = (sway: 0 | 1): string[] => [
  ...FOX_HEAD.map((h, y) => FOX_TAIL[sway][y] + h),
  'oOOcOOOOoooOOccccccco.',
  '.oOOOOOOOOOOOOOOcccco.',
  '..oOOOOOOOOOOOOOOcCo..',
  '...ooORCCCCCCCCCCRo...',
];
const LEGS = {
  stand: ['.....oRRo....oRRo.....', '.....oRdo....oRdo.....', '.....oddd....oddd.....'],
  /** the hind legs apart, the fore together */
  hind: ['....oRo.oRo..oRRo.....', '...oRo...oRo.oRdo.....', '...odd...odd.oddd.....'],
  /** the fore legs apart, the hind together */
  fore: ['.....oRRo...oRo.oRo...', '.....oRdo..oRo...oRo..', '.....oddd..odd...odd..'],
  /** passing, legs straight under it as it rides high */
  pass: ['.....oRRo....oRRo.....', '.....oRRo....oRRo.....', '.....oRdo....oRdo.....', '.....oddd....oddd.....'],
  /** leaping: the forepaws reaching ahead, the hind kicked back */
  leap: ['...oRRo........oRRo...', '..oddo..........oddo..', '......................', '......................'],
};
const BLANK = '......................';
/** The grown fox sitting, its eye open ('k') or shut ('R'). */
const foxSit = (eye: string): string[] => [
  BLANK,
  ...FOX_HEAD.slice(0, 8).map((h, y) => '.'.repeat(12) + (y === 5 ? h.slice(0, 6) + eye + h.slice(7) : h)),
  '..........oOOccccccco.',
  '.........oOOOOcccccco.',
  '........oOOOOOOccccco.',
  '.......oOOOOOOOOcccco.',
  '...oo.oOOOOOOROOcCcco.',
  '.oyggooOOOOOROOoRRoRRo',
  'oygccOOOOOOOROOoRdoRdo',
  'occcOOOOOOOOOoodddoddd',
];
const FOX: PetArt = {
  pal: FOX_PAL,
  frames: [[BLANK, ...foxBody(0), ...LEGS.stand], [BLANK, ...foxBody(1), ...LEGS.stand]],
  walk: [
    [BLANK, ...foxBody(0), ...LEGS.hind],
    [...foxBody(0), ...LEGS.pass],
    [BLANK, ...foxBody(0), ...LEGS.fore],
    [...foxBody(0), ...LEGS.pass],
  ],
  jump: [...foxBody(0), ...LEGS.leap],
  // sitting up, its big brush laid along the ground behind it; it blinks, drowsy
  rest: [foxSit('k'), foxSit('R')],
  // the top of its head, between the ears (a row higher while it rides high)
  hat: { idle: [[16, 4], [16, 4]], trot: [[16, 4], [16, 3], [16, 4], [16, 3]], jump: [16, 3], rest: [[16, 4], [16, 4]] },
};

/* White Snail -> a pearl snail: a bigger spiralled shell with a pearly
   lilac swirl, a sprig of moss with a little flower on top, a bigger head
   and longer feelers. */
const SNAIL_SHELL = [
  '.....ff.....',
  '....fGf.....',
  '...ooGoooo..',
  '..oWWWWWWWo.',
  '.oWWwwwwwWWo',
  'oWWwppppwwWo',
  'oWwpwWWWpwWW',
  'oWpwWppWpwWW',
  'oWpwpWwpwWWW',
  'oWpwWWWpwWWo',
  'oWwpppppwWWo',
  '.oWwwwwwWWo.',
];
/** Its head beside the shell (columns 12 on), from the shell's row 4 down. */
const PEARL_HEAD = ['.oooo.', 'oBBBBo', 'oBBBBo', 'oBBkBo', 'oBBBco', 'BBBBo.', 'BBBBo.', 'BBBBo.'];
/** A frame of its glide: the feeler tips leaning `sway` px, the foot rippling on `ripple`. */
function pearlGlide(sway: number, ripple: number): string[] {
  const feelers = (ch: string, lean: number): string => [...'......'].map((c, x) => (x === 1 + lean || x === 4 + lean ? ch : c)).join('');
  const side = (y: number): string => {
    if (y === 1) return feelers('k', sway);
    if (y === 2 || y === 3) return feelers('b', y === 2 ? sway : 0);
    return y >= 4 ? PEARL_HEAD[y - 4] : '......';
  };
  return [
    ...SNAIL_SHELL.map((r, y) => r + side(y)),
    'oBBBBBBBBBBBBBBBo.',
    'o' + Array.from({ length: 15 }, (_, x) => (x % 2 === ripple ? 'b' : 'B')).join('') + 'o.',
    '.ooooooooooooooo..',
  ];
}
/** Its rest: feelers tucked down out of sight, the eye open ('k') or shut ('o'). */
function pearlRest(eye: string): string[] {
  const head = PEARL_HEAD.map((r) => r.replace('k', eye));
  return [
    ...SNAIL_SHELL.map((r, y) => r + (y >= 4 ? head[y - 4] : '......')),
    'oBBBBBBBBBBBBBBBo.',
    'o' + 'bB'.repeat(7) + 'bo.',
    '.ooooooooooooooo..',
  ];
}
const SNAIL: PetArt = {
  pal: { o: '#5a5a72', W: '#f8f8fc', w: '#d0d2e0', p: '#c8b8f0', B: '#f0e8e0', b: '#c8bab0', k: OUT, c: '#f4b8c4', f: '#ff9ab0', G: '#7ed46a' },
  frames: [pearlGlide(0, 0), pearlGlide(-1, 0)],
  walk: [pearlGlide(0, 0), pearlGlide(1, 1), pearlGlide(0, 0), pearlGlide(-1, 1)],
  // pulled into its shell for a hop, just the eye peeking out
  jump: [
    ...SNAIL_SHELL.slice(0, 6).map((r) => r + '......'),
    'oWwpwWWWpwWWo.....',
    'oWpwWppWpwWWoo....',
    'oWpwpWwpwWWWoko...',
    'oWpwWWWpwWWoo.....',
    'oWwpppppwWWo......',
    '.oWwwwwwWWo.......',
    '..oooooooo........',
    '..................',
    '..................',
  ],
  // resting: feelers tucked down, a slow blink
  rest: [pearlRest('k'), pearlRest('o')],
  walkFps: 5,
  // the hat rides on top of its shell, beside the sprig
  hat: { idle: [[8, 3], [8, 3]], trot: [[8, 3], [8, 3], [8, 3], [8, 3]], jump: [8, 3], rest: [[8, 3], [8, 3]] },
};

/** Every pet's grown form. */
export const PET_EVO: Record<PetKind, PetArt> = { goldfinch: GOLDFINCH, owl: OWL, sprite: SPRITE, puff: PUFF, fox: FOX, snail: SNAIL };
