import { fillRect, newGrid, type Grid } from './grid';

/* ============================================================
   TOWN NPC ART
   The shopkeeper, the stylist, the trainer and the rest: 16 x 24 figures (the
   archer's size), each its own build, facing the viewer. Every NPC has
   four frames: standing, breathing (head and shoulders sunk a pixel),
   blinking, and waving at you when you're close enough to talk (see
   drawNpc). The quest board is a prop, one frame. Baked to PNG with the
   rest of the scenery (artsheets.ts: npc/<kind>/<frame>).
   ============================================================ */

export type NpcLook = 'shop' | 'santa' | 'stylist' | 'trainer' | 'pets' | SageLook | 'chairs' | 'smith';
/** The three sages, one per job advancement (see sageFor). */
export const SAGE_LOOKS = ['sage-fleetfoot', 'sage-windrunner', 'sage-stormcaller'] as const;
export type SageLook = typeof SAGE_LOOKS[number];
export const NPC_W = 16, NPC_H = 24;
/** Frames: 0 standing, 1 breathing in, 2 blinking, 3 waving. */
export const NPC_FRAMES = 4;

/* Every NPC is drawn to the archer's detail (#1704): a big round head, a face
   laid out like hers (brows, 2x3 eyes with a pupil, a white glint, the
   iris's dark top and a dark corner, a small mouth a row below), three
   tones per material lit from the top left, and each part edged in its
   own darkest shade inside the navy silhouette. */

/** Letters every NPC shares: the outline, the face and the skin. */
const BASE: Record<string, string> = {
  o: '#1b2235', // outline, the archer's navy
  e: '#000000', w: '#ffffff', K: '#1b2235', // pupil, glint, the eye's dark corner
  m: '#6a3a2a', u: '#f0a49a', // mouth, blush
  s: '#f2d0a9', S: '#d9a47c', D: '#9a6446', // skin, shadow, its own edge
};
/** The eye's letters, which the blink frame paints over (see npcRows). */
const EYE = /[ewJIK]/g;

/** A frame's changed pixels: rows laid over the sprite from (x, y), where a
 *  space keeps the pixel underneath. */
interface Patch { x: number; y: number; rows: string[] }
interface NpcArt {
  rows: string[];
  pal: Record<string, string>;
  /** the eyes' top row (the eye is three rows: pupil and glint, the iris's dark top, the iris and corner) */
  eyes: number;
  /** the first body row under the head: breathing in sinks everything above it a pixel */
  neck: number;
  /** waving: the raised hand */
  wave: Patch;
}

/* The merchant: stout, a wide-brimmed purple hat with a gold band, a big
   handlebar moustache, a blue shirt under a white apron, a coin pouch. */
const SHOP: NpcArt = {
  rows: [
    '................',
    '.....oooooo.....',
    '....oiihhhHo....',
    '....oihhhhHo....',
    '....oyggggGo....',
    '.ooiihhhhhhHHoo.',
    'oHHHHHHHHHHHHHHo',
    '..oSSSSSSSSSSo..',
    '..ossnnssnnsso..',
    '..ossewssewsso..',
    '..ossJessJesso..',
    '..oSsIKssIKsSo..',
    '.oMMMMnssnMMMMo.',
    '..onMSsmmsSMno..',
    '...oSSssssSSo...',
    '..ookcaaaacCoo..',
    '.okkcaaaaaacCCo.',
    '.okcCaaaaaaACCo.',
    '.okcCaaaaaaACCo.',
    '.osSCaaaapPCsSo.',
    '..ooAaaaaPPAoo..',
    '...oAAAAAAAAo...',
    '...obbBo.obbBo..',
    '...oooo...oooo..',
  ],
  pal: {
    h: '#7a4bb8', H: '#4e2e80', i: '#a07ad8', y: '#ffe48a', g: '#ffd166', G: '#c9952f',
    n: '#6b4428', M: '#8a5a34', I: '#4a8ad8', J: '#2a5a9a',
    k: '#7cc4f0', c: '#3f9fdc', C: '#2a6fa8', a: '#f4efe2', A: '#c8bea6',
    p: '#c9952f', P: '#8a6420', b: '#6a4428', B: '#3a2410',
  },
  eyes: 9, neck: 15,
  wave: { x: 12, y: 12, rows: ['  o.', ' sSo', ' sSo', ' cCo', ' cCo', ' cCo', 'Ao..', 'Co..', 'o...'] },
};

/* The stylist: slim, pink hair piled into a bun with a gold comb through
   it, a sweeping fringe, red lips, a violet dress with a cream sash and
   a pair of scissors hung at her hip. */
const STYLIST: NpcArt = {
  rows: [
    '......oooo......',
    '.....oihhHo.....',
    '.....okkkko.....',
    '...oooohHoooo...',
    '..ohhiihhhhhHo..',
    '.ohhihhhhhhhhHo.',
    '.ohhsssshhhhhHo.',
    '.ohssnnssnnshHo.',
    '.ohssewssewshHo.',
    '.ohssJessJeshHo.',
    '.oHsuIKssIKuhHo.',
    '.oHHsssrrsssHHo.',
    '..oHHSssssSHHo..',
    '...oHoSSSSoHo...',
    '....oddDDddo....',
    '...oddddddDDo...',
    '..oddoddddoDDo..',
    '..odoyyyyyyoDo..',
    '..osodddddDoso..',
    '..oxoddddddDox..',
    '...odddddddDDo..',
    '..odddddddddDDo.',
    '..oooooooooooo..',
    '....obo..obo....',
  ],
  pal: {
    h: '#f29ac0', H: '#b85c88', i: '#ffd0e4', k: '#ffd166',
    n: '#b85c88', I: '#3fa06a', J: '#1f6a44', r: '#d0506a',
    d: '#b48ae6', D: '#6e4aa8', y: '#f4efe2', x: '#cfd8e6', b: '#4a2f6a',
  },
  eyes: 8, neck: 14,
  wave: { x: 11, y: 10, rows: ['   o', '  osS', '  oSo', '  odo', '  odo', 'ooDo.', 'Do...', 'oDo..', 'Do...', 'Do...'] },
};

/* The trainer: broad and battle-worn, a red headband over cropped hair,
   a scar and a short beard, a green tunic with a leather belt and
   bracers, a wooden practice sword slung across his back. */
const TRAINER: NpcArt = {
  rows: [
    '.............oo.',
    '....oooooooo.oxo',
    '...ohhihhhhhHoXo',
    '..ohhhhhhhhhhHXo',
    '..orrrrrrrrrrRo.',
    '..oRRRRRRRRRRRo.',
    '..ossnnsssnnsox.',
    '..ossexssexssox.',
    '..ossJessJesSox.',
    '..oSsIKssIKsSox.',
    '..oBssssssssBoX.',
    '...oBBBmmBBBoXo.',
    '....oBBBBBBoXo..',
    '..oooSSSSSSooo..',
    '.ottaaaAaaaaTTo.',
    '.otaaaaAaaaaaTo.',
    '.oLLaaaaAaaaLLo.',
    '.oLLaaaaaaaaLLo.',
    '.osSobbbgbbbosSo',
    '..oo.aaaaaAo.oo.',
    '....oaAaaaAAo...',
    '...ooooooooooo..',
    '...ollbo.ollbo..',
    '...ooooo.ooooo..',
  ],
  pal: {
    h: '#4a3326', H: '#2e1e14', i: '#6a4a36', r: '#d04a3a', R: '#8a241c',
    n: '#2e1e14', I: '#7a5a3a', J: '#4a3220', B: '#5a3a26',
    t: '#6cb47e', a: '#3f8f5a', A: '#245a38', T: '#2a6a40',
    L: '#7a5232', b: '#5e3b1f', g: '#ffd166', l: '#3d4f6e', x: '#c49a5a', X: '#8a6638',
  },
  eyes: 7, neck: 13,
  wave: { x: 12, y: 9, rows: ['ooo.', 'osSo', 'oSSo', 'oLLo', ' LLo', ' aao', ' aTo', ' aTo', ' oo.', '  ..', ' o..'] },
};

/* The pet keeper: a green ranger's cap with a red feather, a long auburn
   braid over her shoulder, freckles, a brown vest over a cream shirt, a
   treat pouch on her belt, and a goldfinch perched on her shoulder. */
const PETS: NpcArt = {
  rows: [
    '..........o.....',
    '.....ooooorro...',
    '....occiccorRo..',
    '...occicccccCo..',
    '..oCCCCCCCCCCCo.',
    '..ohhhhhhhhhhhHo',
    '..ohhssssssshhHo',
    '..ohsnnssnnsshHo',
    '..ohsewssewsshHo',
    '..ohsJessJessHHo',
    '..oHuIKssIKusHHo',
    '..oHssssmmsssHHo',
    'oo..oSSssSSoohHo',
    'yyo.ooaaaaaoohHo',
    'ykyovvaaaavvohho',
    'oYYovvaaaavvoHo.',
    '.osovvaaaavvoso.',
    '..osovvvvvvoso..',
    '...ooqqpLqqqo...',
    '....oqPPqqqqo...',
    '....oqqqqqqQo...',
    '....oqqo.oQQo...',
    '...obbbo.obbbo..',
    '...oooo...oooo..',
  ],
  pal: {
    c: '#4f9a44', C: '#2e6a30', i: '#86c86a', r: '#e0503a', R: '#9a2a20',
    h: '#b0582c', H: '#7a3416', n: '#7a3416', I: '#4f9a44', J: '#2e6a30',
    a: '#f4efe2', v: '#8a5a34', q: '#3f6a5a', Q: '#284a3e', L: '#ffd166',
    p: '#c9952f', P: '#8a6420', b: '#5e3b1f',
    y: '#ffd166', Y: '#d08a2a', k: '#000000',
  },
  eyes: 8, neck: 12,
  wave: { x: 12, y: 9, rows: ['', '', '', '', '', '', ' os.', ' sSo', ' aao', ' vvo', 'ooo.', '...'] },
};

/* The Fleetfoot Sage (the Lv.10 advancement): a lean young runner with
   spiky red hair under a green headband whose tails flutter behind him,
   a grin, a short green tunic, bare arms, wrapped shins and a wide stance. */
const FLEET: NpcArt = {
  rows: [
    '....o.o.o.......',
    '...oioioio......',
    '..ohihhhhhho....',
    '..ohhhhhhhhhHo..',
    '..oGgGGGGGGGGooo',
    '..oGGGGGGGGGGGgo',
    '..ohsnnssnnshoGo',
    '..ohsewssewsho..',
    '..oSsJessJeso...',
    '..oSsIKssIKsSo..',
    '...oSssmmmsSo...',
    '....oSSSSSSo....',
    '...ooTttttToo...',
    '..osoTttttToso..',
    '..osoTttttToso..',
    '..oSoTttttToSo..',
    '..osobbybbboso..',
    '...ooTttttToo...',
    '....oTTTTTTo....',
    '....olloollo....',
    '....owwoowwo....',
    '....oWwoowWo....',
    '...oBBBooBBBo...',
    '...oooo..oooo...',
  ],
  pal: {
    h: '#d8542c', H: '#9a3018', i: '#f08a4a', G: '#3fa34d', g: '#7ad06a',
    n: '#9a3018', I: '#d07a2a', J: '#8a4a10',
    t: '#6cc46a', T: '#3d8a44', b: '#7a4a2a', y: '#ffd166',
    l: '#5a4030', w: '#e8dcc0', W: '#b8a88a', B: '#4a2f1a',
  },
  eyes: 7, neck: 12,
  wave: { x: 0, y: 5, rows: ['.oo', 'osso', 'oSso', '.osso', '.oSso', '..oso', '..oso', '..oo', '..o', '..o', '..o', '..o.'] },
};

/* The Windrunner Sage (the Lv.30 advancement): a tall woman whose long
   silver hair streams out to one side in a wind only she feels, calm
   eyes, a teal robe with a white sash down the front, its skirt blown the
   same way, and a gold hem. */
const WIND: NpcArt = {
  rows: [
    '....oooooo......',
    '...oiiihhhoo....',
    '..oihhhhhhhhoo..',
    '..ohhhhhhhhhhhoo',
    '..ohhssssshhhhHo',
    '..ohsnnsnnshhHHo',
    '..ohsewsewshhhHo',
    '..ohsJesJeshhHo.',
    '..oHuIKsIKuhhhHo',
    '..oHhssmsshhHHo.',
    '..oHHoSSSohhHHo.',
    '..oRrrrwrrRHHo..',
    '.oRrrrrwrrrRo...',
    '.oRRrrrwrrrRRo..',
    '.osRrrrwrrrRso..',
    '.oDggggggggggo..',
    '..oRrrrwrrrRo...',
    '..oRrrrwrrrRRo..',
    '.oRrrrrwrrrrRo..',
    '.oRrrrrwrrrrRRo.',
    '.oRrrrrwrrrrrRo.',
    'oRrrrrrwrrrrrRRo',
    'oggggggggggggggo',
    '..ooBBoooBBoo...',
  ],
  pal: {
    h: '#cfe0ee', H: '#8aa0b8', i: '#ffffff', n: '#8aa0b8', I: '#3a9ab8', J: '#1d5a78',
    r: '#2f9c9a', R: '#1d6a6e', w: '#f4f4f0', g: '#ffd166', B: '#3a3040',
  },
  eyes: 6, neck: 11,
  wave: { x: 0, y: 5, rows: ['.oo', 'osso', 'oSSo', 'oRRo', 'oRRo', 'oRo', 'oRo', '.oo', '', ' ', ' o'] },
};

/* The Stormcaller Sage (the Lv.60 advancement): an old man in a deep
   storm-blue hooded robe with a gold-trimmed front and hem, bushy white
   brows over old eyes, a long white beard, leaning on a gnarled staff
   topped with a crackling yellow crystal. */
const SAGE: NpcArt = {
  rows: [
    '.oo.............',
    'oaao.....oo.....',
    'oaAo...occco....',
    '.oo...occccco...',
    '.oWo.occcccccco.',
    '.oWo.oCssssssCo.',
    '.oWo.oCwwsswwCo.',
    '.oWo.oCewsewsCo.',
    '.oWo.oCJesJesCo.',
    '.oWo.oCIKSIKSCo.',
    '.oWo.oCwwmmwwCo.',
    '.oWooCcwwwwwwcCo',
    'osWsoCcwwwwwwcCo',
    'oSWSoCcowwwwocCo',
    '.oWo.oCccgcccCo.',
    '.oWo.oCccgcccCo.',
    '.oWo.oCccgcccCo.',
    '.oWooCcccgccccCo',
    '.oWooCcccgccccCo',
    '.oWoCccccgccccCo',
    '.oWoCccccgcccccC',
    '.oWoCccccgccccCo',
    '.oWoGGGGGGGGGGGo',
    '.ooo.ooooooooooo',
  ],
  pal: {
    a: '#fff6b0', A: '#ffd23a', W: '#8a5f2a', c: '#3a3f8a', C: '#232660',
    w: '#f4f4f0', I: '#7a8ab8', J: '#3a4a7a', g: '#ffd166', G: '#c9952f',
  },
  eyes: 7, neck: 11,
  wave: { x: 13, y: 7, rows: ['oo.', 'oso', 'sSo', 'CCo', 'Cco', 'cCo', 'cco'] },
};

/* The chair merchant: a carpenter in a red bandana, a bushy brown beard,
   a pencil behind one ear, a tan work shirt rolled at the sleeves under a
   leather apron with a pocket for his tools. */
const CHAIRS: NpcArt = {
  rows: [
    '................',
    '.....oooooo.....',
    '....orrirrro....',
    '...orrrrrrrRo...',
    '..oRRRRRRRRRRo..',
    '..ohhsssssssho..',
    '..ohssnnssnnso..',
    '..ossewssewsso..',
    '..ossJessJesso..',
    '..oSsIKssIKsSo..',
    '..obbssssssbbo..',
    '..obbbbmmbbbbo..',
    '...obbbbbbbbo...',
    '...ootbbbbtoo...',
    '..otttttttTTTo..',
    '..otAaaaaaaaTo..',
    '..otAaaaaaaaTo..',
    '..osAaaxxaaaso..',
    '..oDAaaxxaaaDo..',
    '...oAaaaaaaao...',
    '...oAAAAAAAAo...',
    '....olllolllo...',
    '...oBBBo.oBBBo..',
    '...oooo...oooo..',
  ],
  pal: {
    r: '#c8443a', R: '#8f2a22', i: '#e87a6a', h: '#6a4024', n: '#4a2a14',
    I: '#5a7a3a', J: '#3a5020', y: '#ffd166', q: '#3a2414',
    b: '#8a5a34', t: '#d9c08a', T: '#a88a58', a: '#7a4a2a', A: '#5a3420', x: '#a8743c',
    l: '#3d4f6e', B: '#4a2f1a',
  },
  eyes: 7, neck: 13,
  wave: { x: 12, y: 10, rows: [' oo.', ' sSo', 'osSo', 'osSo', 'TtTo', 'Too.', 'To..', 'ao..', 'Ao..'] },
};

/* The Christmas shopkeeper (#1580): Santa, the event town's merchant. A red
   cap flopped over to one side with a white bobble, rosy cheeks and
   twinkling eyes, a big white beard over a red coat trimmed in fur, a
   black belt with a gold buckle. */
const SANTA: NpcArt = {
  rows: [
    '.........ooo....',
    '.......oowiwo...',
    '.....oorroWWo...',
    '....orrirrooo...',
    '...orrrrrrRo....',
    '..owwiwwwwwwwo..',
    '..oWWWWWWWWWWo..',
    '..oswwsssswwso..',
    '..ossewssewsso..',
    '..ossJessJesso..',
    '..ouwIKsnIKwuo..',
    '.owwwwwwwwwwwwo.',
    '.owwwwmmmmwwwWo.',
    '..owwwwwwwwwWo..',
    '..oowwwwwwwWoo..',
    '.orrroWwWWorrRo.',
    '.orrrrrrrrrrRRo.',
    '.owworrrrrrRowwo',
    '.oWwoBBBgBBBoWwo',
    '..oorrrrwrrrRoo.',
    '..owwwwwwwwwwWo.',
    '...ooooooooooo..',
    '...obbbo.obbbo..',
    '...oooo...oooo..',
  ],
  pal: {
    r: '#d8303a', R: '#9a1e28', i: '#f06a6a', w: '#f4f0e8', W: '#c8c4bc', n: '#e86a6a',
    I: '#4a8ad8', J: '#2a5a9a', B: '#22222e', g: '#ffd166', b: '#2a1e1a',
  },
  eyes: 8, neck: 15,
  wave: { x: 12, y: 11, rows: [' oo.', 'ooro', ' wWo', ' rRo', ' rro', ' rRo', 'o...', 'Woo.', 'o...'] },
};

/* The blacksmith (#1501): broad and bare-armed, a soot-grey cap over a
   red-brown fringe, a full beard, a leather apron with a brass buckle over
   a dark vest, and his hammer hanging from his right hand. Waving, he lifts
   his free hand. */
const SMITH: NpcArt = {
  rows: [
    '................',
    '.....oooooo.....',
    '....ocicccCo....',
    '...occcccccCo...',
    '..oCCCCCCCCCCo..',
    '..ohssssssssho..',
    '..ohssnnssnnso..',
    '..ossewssewsso..',
    '..ossJessJesso..',
    '..oSsIKssIKsSo..',
    '..obbssssssbbo..',
    '..obbbbmmbbbbo..',
    '..obbbbbbbbbBo..',
    '...obbbbbbbBo...',
    '.osssgobbogssSo.',
    '.osSgaaaaaagsSo.',
    '.osSoaaaaaaosSo.',
    '.osSoaaxxaaosSo.',
    '.oSSoaaaaaaoSSo.',
    '..oooaaaaaaoqo..',
    '...oAaaaaaAoqo..',
    '...oAAAAAAozzzzo',
    '...oBBBo..oZZZZo',
    '...oooo...oooooo',
  ],
  pal: {
    c: '#555b68', C: '#30343e', i: '#7a8190', h: '#8a3a20', n: '#6a2a14',
    I: '#5a7a3a', J: '#3a5020', b: '#b8562e', B: '#7e3418',
    g: '#3d4250', a: '#8a5a34', A: '#5e3b1f', x: '#ffd166',
    q: '#6a4428', z: '#b4bec9', Z: '#6a7280',
  },
  eyes: 7, neck: 13,
  wave: { x: 0, y: 8, rows: ['.oo ', 'oSso', 'oSso', 'oSso', 'oSso', 'oSso', '.oss', '..os', '...o', '....', '....', '....'] },
};

const ART: Record<NpcLook, NpcArt> = {
  shop: SHOP, santa: SANTA, stylist: STYLIST, trainer: TRAINER, pets: PETS,
  'sage-fleetfoot': FLEET, 'sage-windrunner': WIND, 'sage-stormcaller': SAGE, chairs: CHAIRS, smith: SMITH,
};

/** A sage's look, by the job he advances you to (the 2nd: Fleetfoot, the
 *  3rd: Windrunner, the 4th: Stormcaller). */
export const sageFor = (job: number): SageLook => SAGE_LOOKS[job - 2];

/** The name the sage goes by, the same tier as his look (see sageFor). */
const SAGE_NAME: Record<SageLook, string> = {
  'sage-fleetfoot': 'FLEETFOOT TRAINER',
  'sage-windrunner': 'WINDRUNNER SAGE',
  'sage-stormcaller': 'STORMCALLER EXPERT',
};
/** The name of the sage who advances you to `job`. */
export const sageName = (job: number): string => SAGE_NAME[sageFor(job)];

/** The rows of an NPC's frame (see NPC_FRAMES). */
export function npcRows(kind: NpcLook, frame: number): string[] {
  const a = ART[kind], rows = a.rows.slice();
  if (frame === 1) {
    // breathing in: the head and everything above the neck sink a pixel
    for (let r = a.neck; r > 0; r--) rows[r] = a.rows[r - 1];
    rows[0] = '.'.repeat(NPC_W);
  }
  if (frame === 2) {
    // eyelids down: the eye's top and bottom rows go to skin, a dark line across the middle
    rows[a.eyes] = rows[a.eyes].replace(EYE, 's');
    rows[a.eyes + 1] = rows[a.eyes + 1].replace(EYE, 'K');
    rows[a.eyes + 2] = rows[a.eyes + 2].replace(EYE, 's');
  }
  return frame === 3 ? patched(rows, a.wave) : rows;
}

/** Rows with a patch laid over them (a space keeps the pixel underneath). */
function patched(rows: string[], p: Patch): string[] {
  return rows.map((row, y) => {
    const over = p.rows[y - p.y];
    if (!over) return row;
    const cells = [...row];
    [...over].forEach((ch, i) => { if (ch !== ' ') cells[p.x + i] = ch; });
    return cells.join('');
  });
}

/** An NPC's frame as pixels. */
export function npcGrid(kind: NpcLook, frame: number): Grid {
  const pal: Record<string, string> = { ...BASE, ...ART[kind].pal }, g = newGrid(NPC_W, NPC_H);
  npcRows(kind, frame).forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) fillRect(g, x, y, 1, 1, pal[ch]); }));
  return g;
}

/** Which frame an NPC shows at time t (s): waving while you're near, else
 *  breathing slowly and blinking now and then (each in its own phase). */
export function npcFrame(t: number, near: boolean, phase: number): number {
  if (near) return Math.floor(t * 3) % 2 ? 3 : 0;
  const blink = (t + phase) % 3.7;
  if (blink < 0.14) return 2;
  return Math.floor((t + phase) / 0.9) % 2;
}

/** The quest board: a wooden notice board on two posts, notes pinned up (12 x 18). */
const BOARD = [
  'WWWWWWWWWWWW',
  'WwwwwwwwwwwW',
  'WwrppwwrppwW',
  'WwpiiwwpiiwW',
  'WwppiwwpppwW',
  'WwpiiwwpiiwW',
  'WwwwwrppwwwW',
  'WwwwwpiiwwwW',
  'WwwwwpppwwwW',
  'WwwwwwwwwwwW',
  'WWWWWWWWWWWW',
  '.WW......WW.',
  '.WW......WW.',
  '.WW......WW.',
  '.WW......WW.',
  '.WW......WW.',
  '.WW......WW.',
  'WWWW....WWWW',
];
const BOARD_PAL: Record<string, string> = { w: '#9a6a3a', W: '#5e3b1f', p: '#efe6c8', r: '#e05a5a', i: '#7d735c' };
export function boardGrid(): Grid {
  const g = newGrid(BOARD[0].length, BOARD.length);
  BOARD.forEach((r, y) => [...r].forEach((ch, x) => { if (BOARD_PAL[ch]) fillRect(g, x, y, 1, 1, BOARD_PAL[ch]); }));
  return g;
}
