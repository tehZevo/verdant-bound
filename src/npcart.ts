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

export type NpcLook = 'shop' | 'santa' | 'stylist' | 'trainer' | 'pets' | SageLook | 'chairs';
/** The three sages, one per job advancement (see sageFor). */
export const SAGE_LOOKS = ['sage-fleetfoot', 'sage-windrunner', 'sage-stormcaller'] as const;
export type SageLook = typeof SAGE_LOOKS[number];
export const NPC_W = 16, NPC_H = 24;
/** Frames: 0 standing, 1 breathing in, 2 blinking, 3 waving. */
export const NPC_FRAMES = 4;

const OUT = '#0d1424';

/* The merchant: stout, wide-brimmed hat with a gold band, a big
   moustache, a blue shirt under a white apron, a coin pouch at the hip. */
const SHOP = [
  '................',
  '......oooo......',
  '.....ohhhHo.....',
  '....ohhhhhHo....',
  '....oggggggo....',
  '..ooHhhhhhhHoo..',
  '.oHHHHHHHHHHHHo.',
  '..oossssssssoo..',
  '...osessssseso..',
  '...ossssSssssSo.',
  '...ommmmmmmmmo..',
  '....osssssssSo..',
  '.....oSSSSSo....',
  '...oocaaaaacoo..',
  '..occcaaaaacCco.',
  '..occaaaaaaaCco.',
  '..osoaaaaaaaoso.',
  '...oaaaaaaApApo.',
  '...oaAaaaaaAppo.',
  '...ooooooooooo..',
  '....olll.lllo...',
  '....olll.lllo...',
  '...obbbo.obbbo..',
  '...oooo...oooo..',
];
const SHOP_PAL: Record<string, string> = {
  h: '#7a4bb8', H: '#5a3590', g: '#ffd166', s: '#f2d0a9', S: '#d9a47c', e: OUT, m: '#6b4428',
  c: '#3f9fdc', C: '#2a6fa8', a: '#f4efe2', A: '#cfc6b0', p: '#c9952f', l: '#3d4f6e', b: '#5e3b1f',
};
/** The merchant's raised hand (cols 13-14, from the shoulder up), and the gap it leaves. */
const SHOP_WAVE: [number, number, string][] = [
  [14, 9, 'o'], [13, 10, 'o'], [14, 10, 's'], [15, 10, 'o'], [13, 11, 'o'], [14, 11, 'c'], [15, 11, 'o'],
  [13, 12, 'o'], [14, 12, 'c'], [15, 12, 'o'], [14, 13, 'c'], [15, 13, 'o'], [14, 14, 'C'], [15, 14, '.'],
  [12, 16, 'a'], [13, 16, 'o'], [14, 16, '.'], [14, 15, 'o'], [15, 15, '.'],
];

/* The stylist: slim and tall, pink hair piled into a bun with a comb
   through it, a violet dress with a sash, scissors at her side. */
const STYLIST = [
  '......oooo......',
  '.....ohhhHo.....',
  '.....ohhhHo.....',
  '...oooohHoooo...',
  '..ohhhhhhhhhHo..',
  '..ohhkkkkkkhHo..',
  '..ohsssssssshHo.',
  '..ohsesssssehHo.',
  '..ohssssSsssHHo.',
  '..oHsssrrsssHo..',
  '...oHsssssssHo..',
  '....ooSSSSSoo...',
  '....oddDDddddo..',
  '...odddDddddDdo.',
  '...osoyyyyyyoso.',
  '...oxodddddDoxo.',
  '....odddddddDo..',
  '...oddddddddDDo.',
  '...odddddddddDo.',
  '..oddddddddddDDo',
  '..ooooooooooooo.',
  '.....os...so....',
  '....obbo.obbo...',
  '....ooo...ooo...',
];
const STYLIST_PAL: Record<string, string> = {
  h: '#f29ac0', H: '#c46a92', k: '#ffd166', s: '#f2d0a9', S: '#d9a47c', e: '#3a1f4a', r: '#d0506a',
  d: '#b48ae6', D: '#7d5ab8', y: '#f4efe2', x: '#cfd8e6', b: '#5a3f8a',
};
const STYLIST_WAVE: [number, number, string][] = [
  [14, 9, 'o'], [13, 10, 'o'], [14, 10, 's'], [15, 10, 'o'], [13, 11, 'o'], [14, 11, 'd'], [15, 11, 'o'],
  [14, 12, 'd'], [15, 12, 'o'], [14, 13, 'D'], [15, 13, 'o'], [14, 14, 'o'], [15, 14, '.'],
  [13, 15, 'o'], [14, 15, '.'],
];

/* The trainer: broad and battle-worn, a red headband over cropped hair,
   a short beard, a green tunic with a leather belt and bracers, a
   wooden practice sword slung across his back. */
const TRAINER = [
  '.............ww.',
  '.....oooooo.owo.',
  '....ohhhhhhoowo.',
  '...ohhhhhhhhwo..',
  '...orrrrrrrrRo..',
  '...osessssesow..',
  '...ossssSssssw..',
  '...oBssssssBow..',
  '....oBBBBBBow...',
  '.....oSSSSow....',
  '..ooommmmmmooo..',
  '.ommmmMmmmmMmmo.',
  '.ommmmmMmmmmMmo.',
  '.oSbmmmmmmmmbSo.',
  '.oSbmmmmmmmmbSo.',
  '.oSoLLLgLLLLoSo.',
  '..o.mmmmmmmMo.o.',
  '....mmmmmmmMo...',
  '...oooooooooo...',
  '....oll..llo....',
  '....oll..llo....',
  '...obbbo.obbbo..',
  '...obbbo.obbbo..',
  '...oooo...oooo..',
];
const TRAINER_PAL: Record<string, string> = {
  h: '#4a3326', r: '#d04a3a', R: '#9a2a20', s: '#e0b48a', S: '#b8875e', e: OUT, B: '#5a3a26',
  m: '#3f8f5a', M: '#2a6a40', b: '#7a5232', L: '#5e3b1f', g: '#ffd166', l: '#3d4f6e', w: '#b08850',
};
const TRAINER_WAVE: [number, number, string][] = [
  [14, 8, 'o'], [13, 9, 'o'], [14, 9, 'S'], [15, 9, 'o'], [13, 10, 'o'], [14, 10, 'b'], [15, 10, 'o'],
  [14, 11, 'm'], [15, 11, 'o'], [14, 12, 'm'], [15, 12, 'o'],
  [13, 13, 'o'], [14, 13, 'o'], [13, 14, 'o'], [14, 14, '.'], [13, 15, 'o'], [14, 15, '.'],
];

/* The pet keeper: a green ranger's cap with a red feather, a long auburn
   braid, a brown vest over a cream shirt, a treat pouch on her belt, and
   a goldfinch perched on her shoulder. */
const PETS = [
  '................',
  '.......oooo..r..',
  '......occcco.rr.',
  '.....occccccor..',
  '....occccccccCo.',
  '...oCCCCCCCCCCCo',
  '....ohhhhhhhhho.',
  '....ohsssssshho.',
  '....ohsesssesho.',
  '....ohssssSsshho',
  '.oo.ohssrrssshho',
  'oyyo.oSSSSSSo.ho',
  'oykyooaaaaaaoo.o',
  '.yyyovaaaaaavvo.',
  '.oYovvaaaaaavvo.',
  '..osovvaaaavvoso',
  '...osovvvvvvoso.',
  '...oommLmmLmmo..',
  '....ommmppmmmo..',
  '....ommmppmmmo..',
  '....ommo..ommo..',
  '....omm....mmo..',
  '...obbbo..obbbo.',
  '...oooo....oooo.',
];
const PETS_PAL: Record<string, string> = {
  c: '#4f9a44', C: '#2e6a30', r: '#e0503a', h: '#a8522a', s: '#f2d0a9', S: '#d9a47c', e: OUT,
  a: '#f4efe2', v: '#8a5a34', m: '#3f6a5a', L: '#ffd166', p: '#c9952f', b: '#5e3b1f',
  y: '#ffd166', Y: '#e0a83a', k: OUT,
};
/** The keeper's raised hand (the right arm lifted off the vest). */
const PETS_WAVE: [number, number, string][] = [
  [14, 8, 'o'], [15, 8, 'o'], [14, 9, 's'], [15, 9, 'o'], [14, 10, 'a'], [15, 10, 'o'], [14, 11, 'a'], [15, 11, 'o'],
  [14, 12, 'v'], [15, 12, 'o'], [14, 13, 'o'], [14, 15, 'o'], [15, 15, '.'], [13, 16, 'o'], [14, 16, '.'],
];

/* The Fleetfoot Sage (the Lv.10 advancement): a lean young runner with
   spiky red hair under a green headband whose tails flutter behind him,
   a short green tunic, bare arms, wrapped shins and a wide stance. */
const FLEET = [
  '................',
  '.....o.o.o......',
  '....ohohohoo....',
  '...ohhhhhhhhho..',
  '...ohhhhhhhhho..',
  '...oGGGGGGGGGoo.',
  '...ohsssssssoGGo',
  '...osesssseso.oo',
  '...osssssSsso...',
  '....osssssso....',
  '.....oossoo.....',
  '....oTttttTo....',
  '...osTttttTso...',
  '...osTttttTso...',
  '...osTttttTso...',
  '...osbbbbbbso...',
  '...ooTttttToo...',
  '....oooooooo....',
  '....olloollo....',
  '....olloollo....',
  '....owwoowwo....',
  '....owwoowwo....',
  '...oBBBooBBBo...',
  '...oooo..oooo...',
];
const FLEET_PAL: Record<string, string> = {
  h: '#d8542c', G: '#3fa34d', s: '#f2d0a9', S: '#d9a47c', e: OUT, t: '#6cc46a', T: '#3d8a44',
  b: '#7a4a2a', l: '#5a4030', w: '#e8dcc0', B: '#4a2f1a',
};
/** He throws his left arm up, high over his head. */
const FLEET_WAVE: [number, number, string][] = [
  [1, 6, 'o'], [0, 7, 'o'], [1, 7, 's'], [2, 7, 'o'], [0, 8, 'o'], [1, 8, 's'], [2, 8, 'o'],
  [1, 9, 'o'], [2, 9, 's'], [3, 9, 'o'], [1, 10, 'o'], [2, 10, 's'], [3, 10, 'o'], [2, 11, 'o'], [3, 11, 's'],
  [4, 12, 'o'], [3, 13, '.'], [4, 13, 'o'], [3, 14, '.'], [4, 14, 'o'], [3, 15, '.'], [4, 15, 'o'], [3, 16, '.'],
];

/* The Windrunner Sage (the Lv.30 advancement): a tall woman whose long
   silver hair streams out to one side in a wind only she feels, in a teal
   robe with a white sash down the front, its skirt blown the same way,
   and a gold hem. */
const WIND = [
  '................',
  '....oooooo......',
  '...ohhhhhhoo....',
  '..ohhhhhhhhhoo..',
  '..ohhhhhhhhhhhoo',
  '..ohhssssshhhhho',
  '..ohsessseshhho.',
  '..ohsssSssshhhho',
  '..ohhssssshhhho.',
  '..ohhhosohhhhho.',
  '..oRrrrrrRhhhho.',
  '.oRrrrwrrrRhhho.',
  '.oRRrrwrrrRRo...',
  '.oRRrrwrrrRRo...',
  '.oRRrrwrrrRRo...',
  '.ossggggggsso...',
  '..oRrrwrrrRo....',
  '..oRrrwrrrRo....',
  '.oRrrrwrrrrRo...',
  '.oRrrrwrrrrRo...',
  '.oRrrrwrrrrRRo..',
  'oRrrrrwrrrrrRRo.',
  'oggggggggggggggo',
  '..ooBBoooBBoo...',
];
const WIND_PAL: Record<string, string> = {
  h: '#cfe0ee', s: '#f2d0a9', S: '#d9a47c', e: OUT, r: '#2f9c9a', R: '#1d6a6e', w: '#f4f4f0',
  g: '#ffd166', B: '#3a3040',
};
/** She lifts her left hand beside her face. */
const WIND_WAVE: [number, number, string][] = [
  [1, 6, 'o'], [0, 7, 'o'], [1, 7, 's'], [0, 8, 'o'], [1, 8, 's'], [0, 9, 'o'], [1, 9, 'R'],
  [0, 10, 'o'], [1, 10, 'R'], [0, 11, 'o'], [1, 11, 'R'],
  [2, 12, 'o'], [1, 13, '.'], [2, 13, 'o'], [1, 14, '.'], [2, 14, 'o'], [1, 15, '.'], [2, 15, 'o'], [3, 15, 'R'],
];

/* The Stormcaller Sage (the Lv.60 advancement): an old man in a deep
   storm-blue hooded robe with a gold-trimmed front and hem, a long white
   beard, leaning on a gnarled staff topped with a crackling yellow crystal. */
const SAGE = [
  '.oo.............',
  'oaao.....oo.....',
  'oaAo....occo....',
  '.oo....occcco...',
  '.oWo..occcccco..',
  '.oWo.occcccccco.',
  '.oWo.ocssssssco.',
  '.oWo.ocesssesco.',
  '.oWo.ocssSsssco.',
  '.oWo.ocwwwwwwco.',
  '.oWo.oowwwwwwoo.',
  'osWsocCowwwwoCco',
  'osWsocCcowwocCco',
  '.oWo.oCccgccCco.',
  '.oWo.oCccgccCco.',
  '.oWo.oCccgcccCo.',
  '.oWo.oCccgcccCo.',
  '.oWooCcccgcccCo.',
  '.oWooCcccgccccCo',
  '.oWoCccccgccccCo',
  '.oWoCccccgccccCo',
  '.oWoCccccgccccCo',
  '.oWoGGGGGGGGGGGo',
  '.ooo.ooooooooooo',
];
const SAGE_PAL: Record<string, string> = {
  a: '#fff6b0', A: '#ffd23a', W: '#8a5f2a', c: '#3a3f8a', C: '#232660', s: '#f2d0a9', S: '#d9a47c',
  e: OUT, w: '#f4f4f0', g: '#ffd166', G: '#c9952f',
};
/** The Stormcaller lifts his free hand in greeting. */
const SAGE_WAVE: [number, number, string][] = [
  [14, 7, 'o'], [15, 7, 'o'], [14, 8, 's'], [15, 8, 'o'], [14, 9, 'C'], [15, 9, 'o'], [14, 10, 'C'], [15, 10, 'o'],
];

/* The chair merchant: a carpenter in a red bandana, a bushy brown beard,
   a tan work shirt under a leather apron with a pocket for his tools. */
const CHAIRS = [
  '................',
  '.....oooooo.....',
  '....orrrrrro....',
  '...orrrrrrrRo...',
  '...oRRRRRRRRo...',
  '...ohsssssssho..',
  '...ohsssssssho..',
  '...osessssseso..',
  '...ossssSsssso..',
  '...osbbbbbbbso..',
  '....obbbbbbbo...',
  '.....obbbbbo....',
  '...oottttttoo...',
  '..otttttttttto..',
  '..otaaaaaaaaato.',
  '..otaaaaaaaaato.',
  '..osaaaaAaaaaso.',
  '...oaaaaaaaaao..',
  '...oaaaaAAAaao..',
  '...ooooooooooo..',
  '....olll.lllo...',
  '....olll.lllo...',
  '...oBBBo.oBBBo..',
  '...oooo...oooo..',
];
const CHAIRS_PAL: Record<string, string> = {
  r: '#c8443a', R: '#8f2a22', h: '#6a4024', s: '#f2d0a9', S: '#d9a47c', e: OUT, b: '#8a5a34',
  t: '#d9c08a', a: '#7a4a2a', A: '#5a3420', l: '#3d4f6e', B: '#4a2f1a',
};
/** The carpenter lifts his right hand off the apron. */
const CHAIRS_WAVE: [number, number, string][] = [
  [14, 7, 'o'], [13, 8, 'o'], [14, 8, 's'], [15, 8, 'o'], [14, 9, 't'], [15, 9, 'o'],
  [13, 10, 'o'], [14, 10, 't'], [15, 10, 'o'], [13, 11, 'o'], [14, 11, 't'], [15, 11, 'o'],
  [13, 12, 't'], [14, 12, 't'], [15, 12, 'o'],
  [13, 14, 'o'], [14, 14, '.'], [13, 15, 'o'], [14, 15, '.'], [13, 16, 'o'], [14, 16, '.'],
];

/* The Christmas shopkeeper (#1580): Santa, the event town's merchant. A red
   cap flopped over to one side with a white bobble, rosy cheeks, a big white
   beard over a red coat trimmed in fur, a black belt with a gold buckle. */
const SANTA = [
  '.........ooo....',
  '.......oowWwo...',
  '.....oorroWWo...',
  '....orrrrrooo...',
  '...orrrrrrRo....',
  '..owwwwwwwwwwo..',
  '..oWwwwwwwwwWo..',
  '...osssssssso...',
  '...osesssseso...',
  '...owsscncssWo..',
  '..owwWWWWWWwwwo.',
  '..owwwwwwwwwwwo.',
  '...owwwwwwwwwo..',
  '..oorwwwwwwwroo.',
  '.orrrrwwwwwrrrro',
  '.orrrrrwwwrrrrro',
  '.osorrrrrrrrroso',
  '..oBBBBBgBBBBo..',
  '..orrrrrwrrrrro.',
  '..owwwwwwwwwwwo.',
  '...ooooooooooo..',
  '....oKKo.oKKo...',
  '...oKKKo.oKKKo..',
  '...oooo...oooo..',
];
const SANTA_PAL: Record<string, string> = {
  r: '#d8303a', R: '#9a1e28', w: '#f4f0e8', W: '#c8c4bc', s: '#f2d0a9', S: '#d9a47c', c: '#e8a090', n: '#e86a6a', e: OUT,
  B: '#22222e', g: '#ffd166', K: '#2a1e1a',
};
/** Santa raises his right mitten from his belt. */
const SANTA_WAVE: [number, number, string][] = [
  [14, 9, 'o'], [13, 10, 'o'], [14, 10, 's'], [15, 10, 'o'], [14, 11, 'r'], [15, 11, 'o'],
  [14, 12, 'r'], [15, 12, 'o'], [14, 13, 'r'], [15, 13, 'o'],
  [13, 16, 'r'], [14, 16, 'o'], [15, 16, '.'], [15, 15, 'o'],
];

const ART: Record<NpcLook, { rows: string[]; pal: Record<string, string>; wave: [number, number, string][]; eyes: number }> = {
  shop: { rows: SHOP, pal: SHOP_PAL, wave: SHOP_WAVE, eyes: 8 },
  santa: { rows: SANTA, pal: SANTA_PAL, wave: SANTA_WAVE, eyes: 8 },
  stylist: { rows: STYLIST, pal: STYLIST_PAL, wave: STYLIST_WAVE, eyes: 7 },
  trainer: { rows: TRAINER, pal: TRAINER_PAL, wave: TRAINER_WAVE, eyes: 5 },
  pets: { rows: PETS, pal: PETS_PAL, wave: PETS_WAVE, eyes: 8 },
  'sage-fleetfoot': { rows: FLEET, pal: FLEET_PAL, wave: FLEET_WAVE, eyes: 7 },
  'sage-windrunner': { rows: WIND, pal: WIND_PAL, wave: WIND_WAVE, eyes: 6 },
  'sage-stormcaller': { rows: SAGE, pal: SAGE_PAL, wave: SAGE_WAVE, eyes: 7 },
  chairs: { rows: CHAIRS, pal: CHAIRS_PAL, wave: CHAIRS_WAVE, eyes: 7 },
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
    // breathing in: head and shoulders sink a pixel into the neck
    const neck = a.eyes + 5;
    for (let r = neck; r > 0; r--) rows[r] = a.rows[r - 1];
    rows[0] = '.'.repeat(NPC_W);
  }
  if (frame === 2) rows[a.eyes] = rows[a.eyes].replace(/e/g, 'S'); // eyelids down
  if (frame === 3) {
    const g = rows.map((r) => [...r]);
    for (const [x, y, ch] of a.wave) g[y][x] = ch;
    return g.map((r) => r.join(''));
  }
  return rows;
}

/** An NPC's frame as pixels. */
export function npcGrid(kind: NpcLook, frame: number): Grid {
  const pal: Record<string, string> = { o: OUT, ...ART[kind].pal }, g = newGrid(NPC_W, NPC_H);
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
