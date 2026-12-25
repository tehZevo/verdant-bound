/* ============================================================
   CRITTERS (#1322)
   The Lv.1-30 plan enemies, each painted as its own species at its
   size tier (#1292): fills only, which mobart.ts's `species` rings in
   one outline, so a body reads as a single silhouette. Light comes from
   the top left: a highlight up there, the shade colour along the
   bottom and back. Facing right, inside the w x h box, one pixel in
   from every edge (the outline takes that row and column).
   ============================================================ */

import { eye, OUT, type Feats, type Look, type MobPaint } from './mobart';

/** Which frame a painter is drawing: a walk/flap beat (0-3), the hurt pose,
 *  an idle beat (0-3), the jump, or an attack beat (0-2: wind-up, strike,
 *  recovery, #889). Exactly one is set. */
export interface Pose { walk: number; hurt: boolean; idle: number; air: boolean; atk: number }

/** A filled oval, no outline. */
function ell(q: MobPaint, x0: number, y0: number, w: number, h: number, col: string): void {
  const rx = w / 2, cx = x0 + rx;
  for (let y = 0; y < h; y++) {
    const t = (y + 0.5 - h / 2) / (h / 2), half = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    if (half > 0) q(Math.round(cx - half), y0 + y, col, half * 2, 1);
  }
}
const MOUTH = '#5a1a2a', PINK = '#e8a0a0', CLOVER = '#5ab84a', FLY = '#7a7a8a', WING = '#e8f4ff';
/** A 1px eye: open, mid-blink (its lid), or squeezed shut when hurt. */
function eye1(q: MobPaint, x: number, y: number, L: Look, s: Pose): void {
  if (s.idle === 2) q(x, y, L.d);
  else eye(q, x, y, L, s.hurt);
}

/* ---------------- hoppers ---------------- */

/** Rabbit and hare: a round body on its haunches, a round head, two tall ears
 *  (the far one in shade, the near one pink inside) and a cotton tail. It hops:
 *  crouch, push off, up, land. Its idle is its own character: `munch` (it
 *  chews a clover leaf down to nothing, nose wiggling, and blinks) or `alert`
 *  (it sits up tall, ears straight, glances back over its shoulder, then
 *  drops down and twitches an ear). */
export const rabbit = (idle: 'munch' | 'alert') => (q: MobPaint, s: Pose, L: Look): void => {
  const { w } = L, alert = idle === 'alert' && (s.idle === 1 || s.idle === 2);
  const up = s.air || s.walk === 1 || s.walk === 2 || alert ? 1 : 0, y = 1 - up;
  const puff = idle === 'alert' && alert ? 1 : 0, hx = w - 7;
  // ears: upright, folded flat back (hurt) or swept back (leaping)
  if (s.hurt) { q(hx - 3, y + 3, L.d, 4, 1); q(hx - 2, y + 2, L.c, 4, 1); q(hx - 1, y + 2, L.a, 2, 1); }
  else if (s.air) { q(hx, y + 1, L.d, 1, 3); q(hx + 1, y, L.c, 2, 2); q(hx + 2, y + 2, L.c, 1, 2); q(hx + 1, y + 1, L.a); }
  else {
    const twitch = idle === 'alert' && s.idle === 3 ? 1 : 0;
    q(hx + 1, y + 1, L.d, 1, 3);
    q(hx + 3, y + 1 + twitch, L.c, 2, 3 - twitch); q(hx + 3, y + 2 + twitch, L.a, 1, 2 - twitch);
  }
  q(1, y + 5, L.l, 2, 2); // the tail
  ell(q, 2 - puff, y + 4 - puff, w - 6 + puff, 6 + puff, L.c);
  q(3, y + 5, L.l, 2, 1); // the light on its back
  q(3, y + 9, L.d, w - 9, 1);
  ell(q, hx, y + 3, 6, 5, L.c);
  q(hx + 1, y + 4, L.l);
  if (alert) q(hx + 2, y + 4, L.e); // glancing back over its shoulder
  else eye1(q, hx + 3, y + 4, L, s);
  const wiggle = idle === 'munch' && s.idle % 2 === 1 ? 1 : 0;
  q(hx + 5, y + 5 - wiggle, L.a); // the nose
  if (s.hurt) q(hx + 3, y + 6, MOUTH, 2, 1);
  if (idle === 'munch' && s.idle >= 0 && s.idle < 3) q(hx + 4, y + 6, CLOVER, 3 - s.idle, 1 + (s.idle === 0 ? 1 : 0)); // the clover, shrinking
  // feet: tucked under, the hind one pushing off, or kicked out behind
  if (s.air) { q(1, 9, L.d, 3, 1); q(hx + 2, 9, L.d, 2, 1); }
  else if (up) { q(2, 10, L.d, 3, 1); q(hx + 1, 9, L.d, 2, 1); }
  else { q(3, 10, L.d, 4, 1); q(hx + 1, 10, L.d, 2, 1); }
};

/** Frogs: a flat wide body, an eye bulging on top, a long mouth line, a big
 *  folded hind leg. Walking, it hops low: crouch, push off with the hind leg
 *  unfolding behind, stretched out mid-hop (hind legs trailing, front feet
 *  reaching), then land on the front feet with the hind leg folding back in.
 *  The body squashes and stretches inside its box rather than leaving it. Its
 *  idle is its own character: `fly` (a fly buzzes overhead, it eyes it, snaps
 *  its tongue up and catches it, then gulps with a blink) or `doze` (sleepy,
 *  its throat swelling slow, its lid droops half, then shut, then it jolts
 *  awake, eye wide). Feature `spots`: dark warning spots. */
export function frog(feat: { spots?: boolean; idle: 'fly' | 'doze' }) {
  return (q: MobPaint, s: Pose, L: Look): void => {
    // its spit (#889): the throat swells into a sac, then the mouth gapes, then it settles
    const { w } = L, hx = w - 9, fly = feat.idle === 'fly';
    const puff = fly ? (s.idle === 3 ? 1 : 0) : s.idle === 1 || s.idle === 2 ? 1 : 0;
    // body top and bottom per beat: crouched, pushing, stretched, landing; at rest otherwise
    const beat = s.hurt || s.air ? -1 : s.walk;
    const [top, bot] = beat === 0 || beat === 3 ? [5, 10] : beat === 1 ? [4, 9] : beat === 2 ? [4, 8] : [4, 10];
    const dip = top - 4;
    // the hind leg
    if (beat === 1) { ell(q, 2, top + 1, 5, 4, L.c); q(1, bot - 1, L.d, 2, 1); q(0, 10, L.d, 3, 1); } // unfolding, foot pushing off
    else if (beat === 2 || s.air) { q(1, top + 3, L.d, 4, 2); q(0, top + 5, L.d, 3, 1); } // trailing behind
    else if (beat === 3) { ell(q, 1, top, 6, 5, L.c); q(0, 10, L.d, 5, 1); } // folding in, the foot still out behind
    else { ell(q, 1, top + 1, 6, 6 - dip, L.c); q(1, 10, L.d, 6, 1); } // folded
    // the body and head, squashed or stretched
    ell(q, 3, top, w - 6, bot - top + 1, L.c);
    ell(q, hx, top - 1, 8, bot - top + 1, L.c);
    q(5, top + 1, L.a, 3, 1); q(4, top + 2, L.a); // the light along its back
    if (feat.spots) { q(7, top + 1, OUT); q(10, top, OUT); q(5, top + 3, OUT, 2, 1); q(10, top + 3, OUT); }
    q(5, bot - 1, L.l, w - 11, 1); // its pale belly
    const ey = top - 3;
    ell(q, hx + 2, ey, 5, 4, L.c); // the eye's bulge
    const shut = s.idle === (fly ? 3 : 2), lid = !fly && s.idle === 1, wide = !fly && s.idle === 3;
    if (s.hurt) eye(q, hx + 3, ey + 1, L, true, 2);
    else if (shut) q(hx + 3, ey + 2, OUT, 2, 1);
    else if (wide) { q(hx + 2, ey, L.e, 3, 3); q(hx + 3, ey, '#ffffff'); } // jolted awake
    else {
      const look = fly && (s.idle === 1 || s.idle === 2) ? 1 : 0; // its eye rolled up and forward, on the fly
      q(hx + 3, ey + 1, L.e, 2, 2); q(hx + 3 + look, ey + 1, '#ffffff');
      if (lid) q(hx + 3, ey + 1, L.c, 2, 1); // the lid drooping
    }
    if (fly && s.idle >= 0 && s.idle < 2) { const fx = s.idle === 0 ? w - 3 : w - 2, fy = s.idle === 0 ? 2 : 1; q(fx, fy, FLY); q(fx - 1, fy - 1, WING); } // the fly, buzzing
    if (fly && s.idle === 2) { q(hx + 7, 1, PINK, 1, top + 1); q(hx + 7, 0, FLY); q(hx + 8, 0, WING); } // the tongue snapped up onto it
    if (s.hurt) q(hx + 4, top + 2, MOUTH, 3, 2);
    else if (s.atk === 1) { q(hx + 3, top + 1, OUT, 5, 1); q(hx + 4, top + 2, MOUTH, 4, 2); } // gaping
    else q(hx + 3, top + 2, OUT, 5, 1); // the mouth
    if (s.atk === 0) ell(q, hx + 1, top + 2, 6, 5, L.l); // the throat, swollen
    else q(hx + 2, top + 3 + puff, L.l, 4, 1 + puff); // the throat
    // the front legs: planted, reaching forward mid-hop, or braced out front on landing
    if (beat === 1) { q(hx + 5, bot, L.d, 2, 1); q(hx + 6, bot + 1, L.d, 2, 10 - bot); }
    else if (beat === 2) { q(hx + 4, bot, L.d, 3, 1); q(hx + 6, bot + 1, L.d, 2, 1); }
    else if (beat === 3) { q(hx + 4, bot - 1, L.d, 2, 2); q(hx + 5, 10, L.d, 2, 1); }
    else q(hx + 2 + (s.idle === 3 ? 1 : 0), 9, L.d, 2, 2);
  };
}

/* ---------------- quadrupeds ---------------- */

/** Otter: long and low, a thick tapering tail, a small round head with a pale
 *  muzzle, short legs. Idle, fussy, it washes its face: it lifts a front paw
 *  to its muzzle and rubs, eyes shut, then sets it down and flicks its tail. */
export function otter(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L;
  const step = s.walk >= 0 ? s.walk % 2 : 0, hump = s.walk === 1 || s.walk === 3 ? 1 : 0;
  const sniff = s.idle === 1 || s.idle === 2 ? 1 : 0, flick = s.idle === 3 ? 1 : 0;
  // legs, diagonal pairs together; leaping, stretched fore and aft
  const legs = [5, 8, w - 9, w - 6];
  const wash = s.idle === 1 || s.idle === 2; // its front paw is up at its face
  legs.forEach((x, i) => {
    if (s.air) { q(x + (i < 2 ? -2 : 2), 8, L.d, 2, 2); return; }
    if (wash && i === 3) return; // painted raised, after the head
    const off = s.hurt ? (i < 2 ? -1 : 1) : step && i % 2 ? 1 : 0;
    q(x + off, 9, L.d, 2, 2);
  });
  // the tail, tapering back and down (flicked up on the idle's last beat)
  q(1, 6 - flick, L.d, 2, 1); q(2, 5 - flick, L.c, 3, 2); q(4, 4, L.c, 2, 3);
  ell(q, 4, 3 - hump, w - 9, 7 + hump, L.c);
  q(6, 4 - hump, L.l, 4, 1); // the light on its back
  q(7, 8, L.l, w - 16, 1); // the pale belly
  const hx = w - 7 - (s.hurt ? 1 : 0), hy = 2 + sniff - (s.hurt ? 1 : 0);
  ell(q, hx, hy, 6, 5, L.c);
  q(hx + 1, hy - 1, L.d); // the ear
  q(hx + 4, hy + 2, L.l, 2, 2); q(hx + 5, hy + 2, OUT); // the muzzle and nose
  eye1(q, hx + 3, hy + 1, L, s);
  if (s.hurt) q(hx + 4, hy + 4, MOUTH, 2, 1);
  if (wash) { const rub = s.idle === 2 ? 1 : 0; q(hx + 2, hy + 4 - rub, L.d, 2, 3 + rub); q(hx + 3, hy + 3 - rub, L.d, 2, 1); } // the paw, rubbing its muzzle
}

/** Goat and ram, the standard-size (M) quadrupeds: a barrel body with a
 *  deeper chest, a raised rump, four legs growing out from under it (the hind
 *  ones bent at the hock), a thick neck up to a long head. A goat has ridged
 *  horns swept back, a beard and a flicked-up tail; a ram (`wool`) a fleece
 *  scalloped along its back and a horn curled round its ear; a sheep (`sheep`)
 *  a thick white fleece, a dark hornless face with a tuft on top and a droopy
 *  ear. Walking, the
 *  diagonal pairs stride together, swinging from the hip so a leg never parts
 *  from the body. Idle it grazes, unless it has a character of its own
 *  (`idle`, one of HORN_IDLES). */
export function horned(feat: { antlers?: boolean; sheep?: boolean; wool?: boolean; idle?: keyof typeof HORN_IDLES }) {
  return (q0: MobPaint, s: Pose, L: Look): void => {
    const beat = s.idle >= 0 ? HORN_IDLES[feat.idle ?? 'graze'][s.idle] : undefined;
    // a reindeer's antlers need headroom: it stands lower in a taller box
    // its butt (#889): it rears back, head down and horns forward, then
    // drives ahead on a stride, then lifts its head again
    const deer = !!feat.antlers, oy = deer ? 3 : 0, ox = s.atk === 0 ? -1 : s.atk === 1 ? 1 : 0;
    const q: MobPaint = (x, y, col, gw, gh) => q0(x + ox, y + oy, col, gw, gh);
    const { w } = L, h = L.h - oy, sheep = !!feat.sheep, wool = !!feat.wool || sheep;
    const up = s.air ? 2 : s.walk === 1 || s.walk === 3 ? 1 : 0;
    const sniff = beat ? beat.dip : s.atk === 0 ? 3 : s.atk === 1 ? 2 : s.atk === 2 ? 1 : 0, flick = beat?.flick ?? 0;
    const fur = wool ? L.l : L.c, by = 8 - up, chest = w - 15, light = wool ? '#ffffff' : L.l;
    // legs: [x, hind, near]; far ones first and in shade, so the near ones overlap them
    const legs: [number, boolean, boolean][] = [[8, true, false], [chest + 2, false, false], [5, true, true], [chest + 4, false, true]];
    const stance: Pose = s.atk === 0 ? { ...s, walk: 2 } : s.atk === 1 ? { ...s, walk: 0 } : s; // braced back, then striding in
    for (const [x, hind, near] of legs) leg(q, stance, L, x, by + 4, h, hind, near);
    // the body: barrel, raised rump, deep chest
    ell(q, 3, by, w - 11, 7, fur);
    ell(q, 2, by - 1, 9, 7, fur);
    ell(q, chest, by - 1, 8, 8, fur);
    q(4, by, light, 5, 1); q(9, by + 1, light, w - 26, 1); // the light along its rump and back
    q(2, by + 2, L.d, 1, 3); q(6, by + 6, L.d, w - 20, 1); // the shade behind its haunch and under its belly
    if (sheep) { // a fleece puffed up all round, with a few shaded curls
      for (let x = 3; x < w - 8; x += 4) { ell(q, x, by - 3, 4, 3, fur); q(x + 1, by - 3, light, 2, 1); }
      for (let x = 4; x < w - 10; x += 3) q(x, by + 7, fur, 2, 1);
      for (let x = 6; x < w - 12; x += 5) q(x, by + 3, L.a, 2, 1);
    } else if (wool) for (let x = 4; x < w - 9; x += 3) { q(x, by - 2, fur, 2, 1); q(x + 1, by + 7, fur); } // the fleece's curls
    else if (deer) { q(1, by - flick, '#f0e8dc', 2, 2); q(5, by + 5, '#d8c0a0', w - 22, 1); } // a white scut, and a pale belly
    else { q(1, by - 1 - flick, L.c, 2, 2); q(1, by - 2 - flick, L.d); } // a goat's tail, flicked up
    // the neck and head
    const hurt = s.hurt ? 1 : 0, hx = w - 8 - hurt + (beat?.dx ?? 0), hy = (wool ? 3 : 4) + sniff - up - hurt;
    q(hx - 1, hy + 4, fur, 4, Math.max(0, by + 1 - hy - 4));
    ell(q, hx, hy, 6, 5, L.c);
    q(hx + 4, hy + 2, L.c, 3, 3); q(hx + 4, hy + 5, L.c, 2, 1); // the muzzle
    q(hx + 6, hy + 2, OUT); // the nostril
    q(hx + 1, hy + 1, L.l);
    q(hx - 3, hy + 2, L.c, 3, 1); q(hx - 2, hy + 3, L.d, 2, 1); // the ear, sticking back
    if (s.hurt) { eye(q, hx + 2, hy + 2, L, true, 2); q(hx + 5, hy + 4, MOUTH, 2, 1); }
    else {
      if (beat?.shut) q(hx + 2, hy + 3, OUT, 2, 1);
      else { q(hx + 2, hy + 2, L.e, 2, 2); q(hx + 2, hy + 2, '#ffffff'); }
      const jaw = beat?.jaw ?? 0;
      if (jaw === 2) q(hx + 4, hy + 4, MOUTH, 3, 2); // wide open, bleating
      else q(hx + 5, hy + 4, jaw ? MOUTH : L.d, 2, 1); // the mouth
    }
    if (sheep) { // a woolly tuft on top, and an ear drooping out the side
      q(hx, hy - 1, fur, 4, 2); q(hx + 1, hy - 2, fur, 2, 1); q(hx + 1, hy - 1, light);
      q(hx - 3, hy + 2, L.d, 3, 2); // the ear covers the swept-back one
    } else if (wool) { // a horn curled round the ear: back, down, forward
      q(hx, hy - 1, L.a, 3, 1); q(hx - 2, hy, L.a, 3, 1); q(hx - 3, hy + 1, L.a, 1, 3); q(hx - 2, hy + 4, L.a, 2, 1);
      q(hx - 1, hy, OUT); // the ridge on the curl
    } else if (deer) { // branching antlers, a red nose, and a bell on its collar
      const a = L.a, t = s.hurt ? 1 : 0;
      q(hx + 1, hy - 1, a); q(hx, hy - 2, a); q(hx, hy - 3, a); q(hx - 1, hy - 4, a); q(hx - 2, hy - 5, a); q(hx - 3, hy - 5, a); // the beam, swept back
      q(hx + 1, hy - 3, a); q(hx + 2, hy - 4 + t, a); // the brow tine, forward
      q(hx, hy - 5, a); q(hx, hy - 6, a); // the top tine
      q(hx - 3, hy - 4, a); // the back tine
      q(hx - 1, hy - 2, L.d); q(hx - 2, hy - 1, a); q(hx - 3, hy - 2, a); // the far antler, behind
      q(hx + 6, hy + 2, '#ff3a3a', 2, 2); q(hx + 6, hy + 2, '#ffb0a0'); // the nose, aglow
      q(hx - 1, hy + 5, '#c8302a', 4, 1); q(hx + 1, hy + 6, '#ffd84a', 2, 2); q(hx + 1, hy + 7, '#b8901a'); // the collar and its bell
    } else { // horns swept up and back, ridged, and a beard
      q(hx + 1, hy - 1, L.a, 2, 1); q(hx, hy - 2, L.a, 2, 1); q(hx - 1, hy - 3, L.a, 2, 1); q(hx - 2, hy - 3, L.a);
      q(hx + 1, hy - 1, L.d); q(hx, hy - 3, L.d);
      const drop = beat?.jaw === 2 ? 1 : 0; // the beard drops with its jaw
      q(hx + 4, hy + 6 + drop, L.a, 2, 1); q(hx + 4, hy + 7 + drop, L.a);
    }
  };
}

/** One beat of a goat's idle: its head dipped `dip` (negative raises it) and
 *  shifted `dx`, its jaw dropped `jaw` (0 shut, 1 open, 2 wide), its eye shut,
 *  its tail flicked up `flick`. */
interface HornBeat { dip: number; dx: number; jaw: number; shut: boolean; flick: number }
const hb = (dip: number, dx: number, jaw: number, shut: boolean, flick: number): HornBeat => ({ dip, dx, jaw, shut, flick });
/** The goats' idles, four beats each: graze (head down to the grass, a blink,
 *  a tail flick), bleat (head up, mouth wide, eyes shut, the beard dropping),
 *  chew (a nibble at the grass, then chewing with a blink), shake (the head
 *  shaken side to side, eyes shut) and noble (antlers lifted high, standing
 *  tall, a tail flick and a blink). */
const HORN_IDLES = {
  graze: [hb(0, 0, 0, false, 0), hb(2, 0, 0, false, 0), hb(2, 0, 0, true, 0), hb(0, 0, 0, false, 1)],
  bleat: [hb(0, 0, 0, false, 0), hb(-1, 0, 1, false, 0), hb(-1, 0, 2, true, 0), hb(0, 0, 0, false, 1)],
  chew: [hb(3, 0, 0, false, 0), hb(0, 0, 1, false, 0), hb(0, 0, 0, false, 0), hb(0, 0, 1, true, 0)],
  shake: [hb(0, 0, 0, false, 0), hb(0, -1, 0, true, 0), hb(0, 1, 0, true, 0), hb(0, 0, 0, false, 1)],
  // noble: it lifts its antlers high and stands tall, flicks its tail, blinks, then lowers its head
  noble: [hb(-1, 0, 0, false, 0), hb(-1, 0, 0, false, 1), hb(-1, 0, 0, true, 0), hb(0, 0, 0, false, 0)],
} satisfies Record<string, HornBeat[]>;

/** One of a goat's legs, from under the body at `top` down to its hoof on the
 *  ground: a thigh three wide, then a two-wide shank swung forward or back on
 *  the stride (or splayed when hurt); a hind leg kinks back at the hock. In the
 *  air the fore legs tuck and the hind ones stretch out behind. */
function leg(q: MobPaint, s: Pose, L: Look, x: number, top: number, h: number, hind: boolean, near: boolean): void {
  const col = near ? L.c : L.d, ground = h - 2;
  q(x, top, col, 3, 3);
  if (s.air) {
    if (hind) { q(x - 1, top + 3, col, 2, 2); q(x - 3, top + 4, col, 2, 2); q(x - 4, top + 5, OUT, 1, 2); }
    else { q(x + 1, top + 3, col, 2, 2); q(x, top + 5, col, 2, 1); q(x - 1, top + 5, OUT); }
    return;
  }
  // which way the shank swings: the near hind and far fore step together
  const lead = hind === near ? 1 : -1;
  const swing = s.hurt ? (hind ? -1 : 1) : s.walk === 0 ? lead : s.walk === 2 ? -lead : 0;
  const knee = top + 3;
  if (hind) { // the shank down to the hock, then the cannon bone kinked back (or swung forward)
    const hock = Math.floor((knee + ground) / 2), u = x + (swing < 0 ? 0 : 1), l = swing > 0 ? u + 1 : u - 1;
    q(u, knee, col, 2, hock - knee);
    q(l, hock, col, 2, ground - hock);
    q(l, ground, OUT, 2, 1); // the hoof
  } else {
    const l = x + 1 + swing;
    q(l, knee, col, 2, ground - knee);
    q(l, ground, OUT, 2, 1); // the hoof
  }
  if (near) q(x + 1, knee, L.d); // the knee
}

/* ---------------- fliers ---------------- */

/** One wing out from the body's side at (x, y): `dir` -1 left, 1 right; its
 *  rows rise (up), lie level, or droop (down) with the beat. `len` columns
 *  long, `deep` rows deep at the root, tapering. */
function wing(q: MobPaint, x: number, y: number, dir: -1 | 1, len: number, deep: number, beat: number, col: string, tip: string): void {
  for (let i = 0; i < len; i++) {
    const rise = beat === 0 ? -Math.round(i * 0.6) : beat === 2 ? Math.round(i * 0.6) : 0;
    const d = Math.max(1, deep - Math.floor(i / 2));
    q(x + dir * i, y + rise, i >= len - 2 ? tip : col, 1, d);
  }
}

/** Bee: a fat striped abdomen with a stinger, a dark fuzzy thorax, a round
 *  head with a big eye and an antenna; two pale wings buzzing over its back. */
export function bee(q: MobPaint, s: Pose, L: Look): void {
  // its sting (#889): the abdomen cocked up behind it, then swung down and
  // under so the stinger points ahead, then back to level
  const beat = s.hurt ? 0 : s.atk === 0 ? 0 : s.atk === 1 ? 2 : s.atk === 2 ? 1 : s.walk;
  const wy = beat === 0 ? 1 : beat === 2 ? 3 : 2;
  if (s.atk === 0) {
    q(0, 3, L.d); // the stinger, cocked
    ell(q, 1, 2, 10, 7, L.c);
    for (const x of [4, 7]) q(x, 3, L.d, 2, 5);
    q(2, 3, L.l, 2, 1);
  } else if (s.atk === 1) {
    ell(q, 4, 6, 9, 6, L.c);
    for (const x of [6, 9]) q(x, 7, L.d, 2, 4);
    q(12, 11, L.d, 3, 1); // the stinger, thrust ahead under it
  } else {
    q(1, 7, L.d); // the stinger
    ell(q, 2, 4, 10, 7, L.c);
    for (const x of [5, 8]) q(x, 5, L.d, 2, 5); // the stripes
    q(3, 5, L.l, 2, 1); // the light
  }
  ell(q, 10, 4, 4, 6, L.d); // the thorax
  ell(q, 12, 3, 5, 6, L.c);
  q(13, 4, L.l);
  eye(q, 14, 5, L, s.hurt, 2);
  if (s.hurt) q(14, 8, MOUTH, 2, 1);
  q(14, 2, L.d); q(15, 1, L.d); // the antenna
  q(10, 10, L.d); q(12, 10, L.d); // dangling legs
  // the wings, the far one behind the near one
  ell(q, 6, wy, 5, 3, L.a); ell(q, 8, wy + 1, 5, 3, L.a); q(9, wy + 1, '#ffffff', 2, 1);
}

/** Bat: a small furry body between two webbed wings ribbed with fingers, big
 *  ears and glowing eyes. The wings beat up, level, down, level. */
export function bat(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, beat = s.hurt ? 0 : s.walk, cx = Math.floor(w / 2);
  wing(q, cx - 3, 4, -1, cx - 3, 4, beat, L.d, L.c);
  wing(q, cx + 2, 4, 1, cx - 3, 4, beat, L.d, L.c);
  ell(q, cx - 3, 3, 6, 7, L.c);
  q(cx - 2, 1, L.c, 1, 2); q(cx + 1, 1, L.c, 1, 2); // the ears
  q(cx - 2, 4, L.l); // the light
  eye(q, cx - 1, 5, L, s.hurt); eye(q, cx + 1, 5, L, s.hurt);
  if (s.hurt) q(cx, 7, MOUTH); else q(cx, 7, '#ffffff'); // a fang
  q(cx - 1, 10, L.d); q(cx + 1, 10, L.d); // the feet
}

/** A filled polygon through `pts` (pixel corners), no outline; returns the
 *  pixels it covered as `x,y` keys. */
function poly(q: MobPaint, pts: [number, number][], col: string): Set<string> {
  const got = new Set<string>();
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
    for (let x = Math.min(...xs); x < Math.max(...xs); x++) {
      const px = x + 0.5, py = y + 0.5;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > py) !== (yj > py) && px < xi + ((py - yi) * (xj - xi)) / (yj - yi)) inside = !inside;
      }
      if (inside) { q(x, y, col); got.add(`${x},${y}`); }
    }
  }
  return got;
}

/** Moth, side on: a fuzzy striped abdomen trailing behind, a furry thorax,
 *  a round head with a big dark eye and a feathered antenna swept forward.
 *  Its wings hinge at the thorax and beat up, level, down, level: raised, the
 *  far wing shows behind the near one; level, they lie swept back over the
 *  body; down, the near wing sweeps under it. The body bobs against the beat. */
export function moth(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, beat = s.hurt ? 1 : s.walk >= 0 ? s.walk : 1;
  const by = beat === 2 ? 4 : 6, hx = w - 6, r = hx - 2; // body top, head's left, the wing root
  // the far wings (shade), behind the body: the forewing's edge past the near one, the hindwing
  if (beat === 0) poly(q, [[r + 2, by + 1], [r + 1, by + 1], [r + 2, 1], [r + 4, 2]], L.d);
  else if (beat === 2) poly(q, [[r + 2, by + 2], [r + 1, by + 2], [r + 2, 11], [r + 4, 10]], L.d);
  else poly(q, [[r + 1, by], [r - 9, by - 4], [r - 6, by - 5], [r + 1, by - 1]], L.d);
  poly(q, [[r - 2, by + 2], [r - 6, by + 2], [r - 9, by + 5], [r - 4, by + 5]], L.d); // the hindwing
  // the body: a dark furry abdomen with pale bands, a pale furry collar, the head
  ell(q, 3, by + 1, r - 2, 3, L.d);
  for (let x = 5; x < r - 1; x += 2) q(x, by + 1, L.c);
  ell(q, r - 1, by, 4, 4, L.l);
  ell(q, hx, by, 4, 4, L.c);
  if (s.hurt) { q(hx + 1, by + 1, OUT, 2, 1); q(hx + 3, by + 3, MOUTH); }
  else if (s.idle === 2) q(hx + 1, by + 2, OUT, 2, 1);
  else { q(hx + 1, by + 1, L.e, 2, 2); q(hx + 2, by + 1, '#ffffff'); }
  // the antenna: a feathered stalk swept up and forward
  q(hx + 1, by - 1, L.d); q(hx + 2, by - 2, L.d); q(hx + 3, by - 3, L.d, 2, 1); q(hx + 3, by - 2, L.c);
  q(r, by + 4, L.d); q(r + 2, by + 4, L.d); // dangling legs
  // the near forewing: raised over the body, swept back level along it, or down under it
  const pts: [number, number][] = beat === 0 ? [[r + 2, by + 1], [r - 1, by + 1], [r - 7, 3], [r - 5, 1], [r + 1, 1]]
    : beat === 2 ? [[r + 2, by + 2], [r - 1, by + 2], [r - 7, 10], [r - 5, 11], [r + 1, 11]]
      : [[r + 2, by + 1], [r - 11, by], [r - 10, by - 3], [r - 2, by - 3]];
  const wing = poly(q, pts, L.c);
  // its edge drawn dark where it lies over the body, so the two don't merge
  const over = (x: number, y: number): boolean => y > by && y < by + 4 && x > 2 && x < w - 2;
  wing.forEach(k => {
    const [x, y] = k.split(',').map(Number);
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !wing.has(`${x + dx},${y + dy}`) && over(x + dx, y + dy));
    if (edge) q(x, y, OUT);
  });
  const [sx, sy] = beat === 0 ? [r - 4, 3] : beat === 2 ? [r - 4, 8] : [r - 7, by - 2];
  q(sx, sy, L.a, 2, beat === 0 || beat === 2 ? 2 : 1); // the eyespot
  if (beat === 0) q(r - 4, 1, L.l, 4, 1); else if (beat !== 2) q(r - 9, by - 2, L.l, 2, 1); // the light on its leading edge
}

/* ---------------- the Lv.31-60 batch (#1323) ---------------- */

/** Fox and its kin (the hounds and the wolf): slim and quick, pointed ears,
 *  a long snout, a bushy tail held up behind with a pale tip, a pale chest.
 *  The diagonal pairs of legs step together; idle it sniffs, blinks and
 *  swishes its tail, unless it has a character of its own (`idle`, one of
 *  FOX_IDLES). Features: `horns` (a magma hound's, swept back in place
 *  of its ears), `embers` (cracks glowing along its back), `ruff` (a wolf's
 *  shaggy pale mane round its neck). */
export function fox(feat: { horns?: boolean; embers?: boolean; ruff?: boolean; idle?: keyof typeof FOX_IDLES }) {
  return (q: MobPaint, s: Pose, L: Look): void => {
    const { w } = L;
    const own = feat.idle && s.idle >= 0 ? FOX_IDLES[feat.idle][s.idle] : undefined;
    const step = s.walk >= 0 ? s.walk % 2 : 0, hump = s.walk === 1 || s.walk === 3 ? 1 : 0;
    const sniff = own ? 0 : s.idle === 1 || s.idle === 2 ? 1 : 0, swish = own ? own.tail : s.idle === 3 || s.walk === 2 ? 1 : 0;
    [6, 9, w - 10, w - 7].forEach((x, i) => {
      if (s.air) { q(x + (i < 2 ? -2 : 2), 8, L.d, 2, 2); return; }
      const off = s.hurt ? (i < 2 ? -1 : 1) : step && i % 2 ? 1 : 0;
      q(x + off, 8, i % 2 ? L.c : L.d, 1, 3); // a slim leg, the far one of each pair in shade
    });
    // the tail: a plume curving up behind, its tip pale
    ell(q, 1, 3 - swish, 6, 4, L.c); q(1, 3 - swish, L.l, 2, 2);
    ell(q, 5, 4 - hump, w - 12, 5, L.c);
    q(7, 4 - hump, L.l, 3, 1); // the light on its back
    if (feat.embers) { // glowing cracks along its flank, flickering on alternate beats
      const k = (s.walk + 4) % 2;
      q(8 + k, 6 - hump, L.a, 2, 1); q(11 - k, 5 - hump, L.a); q(w - 12, 6 - hump, L.a, 1, 2);
    }
    const hx = w - 9 - (s.hurt ? 1 : 0), hy = 2 + sniff - (s.hurt ? 1 : 0) - (own ? own.lift : 0);
    if (feat.ruff) { q(hx - 2, hy + 2, L.l, 4, 4); q(hx - 1, hy + 6, L.l, 2, 1); } // the mane, shaggy under the chin
    else q(hx, hy + 3, L.l, 3, 3); // the pale chest
    ell(q, hx + 1, hy, 5, 5, L.c);
    if (feat.horns) { q(hx + 2, hy - 1, L.l, 2, 1); q(hx, hy - 1, L.l, 2, 1); q(hx - 1, hy, L.l); } // horns swept back
    else { q(hx + 2, hy - 1, L.c); q(hx + 4, hy - 1, L.c); } // the ears
    if (own) { foxMuzzle(q, hx, hy, L, own); return; }
    q(hx + 5, hy + 2, L.c, 3, 2); q(hx + 5, hy + 3, L.l, 3, 1); q(hx + 7, hy + 2, OUT); // the snout, pale under, the nose
    eye1(q, hx + 4, hy + 1, L, s);
    if (s.hurt) q(hx + 5, hy + 4, MOUTH, 2, 1);
    else if (feat.horns || feat.embers || feat.ruff) q(hx + 6, hy + 4, '#ffffff'); // a fang
  };
}
/** One beat of a fox's own idle: its head raised `lift`, its snout tipped up
 *  `tilt` (0 level, 1 raised, 2 pointed at the sky), its jaw dropped `jaw`
 *  (0 shut, 1 open, 2 agape), its tongue out, its eye shut, its tail up. */
interface FoxBeat { lift: number; tilt: number; jaw: number; tongue: boolean; shut: boolean; tail: number }
const beat = (lift: number, tilt: number, jaw: number, tongue: boolean, shut: boolean, tail = 0): FoxBeat => ({ lift, tilt, jaw, tongue, shut, tail });
/** The fox kin's idles, each its own character. */
export const FOX_IDLES = {
  // a lone wolf: it lifts its head, points its snout at the sky and howls,
  // eyes shut, then lowers it
  howl: [beat(0, 1, 0, false, false), beat(0, 2, 1, false, true), beat(0, 2, 2, false, true), beat(0, 1, 0, false, false)],
  // a happy hound: it pants, tongue lolling, wagging, and blinks
  pant: [beat(0, 0, 1, true, false, 1), beat(0, 0, 2, true, false), beat(0, 0, 1, true, false, 1), beat(0, 0, 2, true, true)],
  // a bored hound: its eyes droop, it yawns wide, then snaps its jaw shut
  yawn: [beat(0, 0, 0, false, true), beat(0, 1, 1, false, true), beat(0, 1, 2, true, true), beat(0, 0, 0, false, false, 1)],
  // a wistful ghost: it lifts its head and sniffs the air, eyes shut,
  // its tail swishing slowly, then looks about again
  sniff: [beat(1, 1, 0, false, false), beat(1, 2, 0, false, true, 1), beat(1, 1, 0, false, true), beat(0, 0, 0, false, false, 1)],
} satisfies Record<string, FoxBeat[]>;
/** A fox's muzzle and eye on an idle beat of its own: the snout (pale under,
 *  its nose at the tip) tipped up by `tilt`, the jaw hanging open beneath. */
function foxMuzzle(q: MobPaint, hx: number, hy: number, L: Look, b: FoxBeat): void {
  if (b.tilt === 2) { // pointed at the sky: the snout runs up and out from the brow
    q(hx + 5, hy + 1, L.c, 2, 1); q(hx + 6, hy, L.c, 2, 1); q(hx + 7, hy - 1, OUT); // the snout's top, up to the nose
    q(hx + 5, hy + 2, MOUTH, 1 + b.jaw, 1); q(hx + 7, hy + 1, MOUTH, 1, b.jaw ? 1 : 0); // the mouth, open in a wedge
    q(hx + 5, hy + 3, L.l, 2 + b.jaw, 1); // the jaw, hanging
  } else {
    const y = hy + 2 - b.tilt;
    q(hx + 5, y, L.c, 3, 1); q(hx + 7, y, OUT); // the snout's top and nose
    if (b.jaw) { q(hx + 5, y + 1, MOUTH, 3, b.jaw); q(hx + 5, y + 1 + b.jaw, L.l, 3, 1); } // open: the mouth, the jaw under it
    else q(hx + 5, y + 1, L.l, 3, 1);
    if (b.tongue) q(hx + 6 + (b.jaw > 1 ? 0 : 1), y + 1 + b.jaw, PINK, 1, 2 - (b.jaw > 1 ? 1 : 0)); // the tongue, hanging past the jaw
  }
  if (b.shut) q(hx + 3, hy + 1, OUT, 2, 1); else q(hx + 4, hy + 1, L.e); // the eye: shut tight, or open
}

/** Mushling: a little walking mushroom, a spotted dome of a cap over a pale
 *  stem with its face on it, on two stubby feet. Idle, it shakes its cap
 *  like a wet dog, one way then the other, blinking, puffing out spores
 *  that drift up and away. */
export function shroom(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, step = s.walk === 1 ? 1 : s.walk === 3 ? -1 : 0;
  const shake = s.idle === 1 ? -1 : s.idle === 2 ? 1 : 0, cy = s.hurt ? 0 : 1;
  q(3 + step, 10, L.d, 2, 1); q(w - 5 - step, 10, L.d, 2, 1); // the feet
  q(3, 5, L.l, w - 6, 5); q(w - 4, 6, L.d, 1, 4); // the stem, shaded on its back... facing right, its far side
  const cx = 1 + shake;
  ell(q, cx, cy, w - 2, 5, L.c); q(cx, cy + 3, L.c, w - 2, 1);
  q(cx + 2, cy + 1, '#ffffff', 2, 1); q(cx + w - 6, cy + 1, L.a); q(cx + 5, cy, L.a); // the light and the cap's spots
  q(cx + 1, cy + 4, L.d, w - 4, 1); // the gills under the cap
  // the spores shaken off: a puff off the cap's rim, then drifting up and apart
  if (s.idle === 2) { q(0, 2, L.a); q(w - 1, 1, L.a); q(w - 2, 3, L.a); }
  if (s.idle === 3) { q(1, 0, L.a); q(w - 2, 0, L.a); q(6, 0, L.a); }
  if (s.hurt) { eye(q, 6, 7, L, true); eye(q, 8, 7, L, true); q(7, 8, MOUTH); return; }
  eye1(q, 6, 6, L, s); eye1(q, 8, 6, L, s);
}

/** A blossom on a stem: six petals round a disc with one eye in it, two
 *  leaves low on the stem. Its petals sway round on the walk; hurt they
 *  clench in. Features: `thorns` on its stem, `motes` (a void flower) dark
 *  sparks drifting round its head. Its idle is its own character: `bask`
 *  (content, it spreads its petals wide, shuts its eye and sways a little in
 *  the warmth, then folds back and looks up) or `preen` (vain, it turns its
 *  head one way then the other as if at a mirror, smooths its petals with a
 *  leaf, then blinks). */
export function blossom(feat: Feats) {
  return (q: MobPaint, s: Pose, L: Look): void => {
    const { w, h } = L, cx = Math.floor(w / 2), cy = 9, idle = s.idle;
    const spread = feat.bask && idle >= 0 && idle < 3, primp = feat.preen && idle === 2;
    const idleTurn = idle < 0 ? 0 : feat.bask ? [0, 0, 0.26, 0][idle] : feat.preen ? [0.26, -0.26, 0, 0][idle] : 0;
    const turn = s.hurt ? 0 : idle >= 0 ? idleTurn : [0, 0.26, 0, -0.26][s.walk] ?? 0;
    const r = s.hurt ? 4 : spread ? 7 : 6;
    q(cx - 1, cy + 3, L.d, 2, h - cy - 5); // the stem
    q(cx - 3, h - 2, L.d, 6, 1); // its roots
    ell(q, 1, 18, 10, 4, L.d); q(3, 18, L.l, 3, 1); // the leaves (the near one raised to its petals as it preens)
    if (!primp) { ell(q, w - 11, 17, 10, 4, L.d); q(w - 9, 17, L.l, 3, 1); }
    if (feat.thorns) for (const [x, y] of [[cx - 2, 16], [cx + 1, 19], [cx - 2, 21]]) q(x, y, L.l);
    for (let k = 0; k < 6; k++) {
      const a = turn + (k * Math.PI) / 3;
      ell(q, Math.round(cx - 2.5 + Math.cos(a) * r), Math.round(cy - 2.5 + Math.sin(a) * r), 5, 5, L.c);
    }
    q(cx - 5 - (spread ? 1 : 0), cy - 6 - (spread ? 1 : 0), L.l, 2, 1); // the light on the top-left petal
    if (primp) { q(cx + 1, cy + 6, L.d, 2, 1); ell(q, w - 9, 11, 8, 4, L.d); q(w - 7, 11, L.l, 3, 1); } // its near leaf stroking its petals
    ell(q, cx - 3, cy - 3, 7, 7, L.a); // the disc
    const glance = feat.preen && idle >= 0 && idle < 2 ? (idle === 0 ? -1 : 1) : 0; // looking itself over
    const shut = s.hurt || s.walk === 3 || (feat.bask && (idle === 1 || idle === 2)) || (feat.preen && idle === 3);
    if (shut) eye(q, cx - 1, cy - 1, L, true, 2);
    else { q(cx - 1 + glance, cy - 1, L.e, 2, 2); q(cx - 1 + glance, cy - 1, '#ffffff'); }
    if (feat.motes) { const k = (s.walk + 4) % 2; q(2 + k, 3, L.e); q(w - 3 - k, 6, L.e); q(3, 11 - k, L.e); }
  };
}

/* ---------------- the Lv.61+ batch (#1324) ---------------- */

/** Wind-up mouse: a tin mouse, a round body on little wheels for feet, a big
 *  round ear, a pointed snout with whiskers, a curled wire tail and a wind-up
 *  key turning in its back (its bows swap from side-on to face-on each beat).
 *  Idle, curious: it lifts its nose to sniff the air, flicks its ear back,
 *  sniffs again and blinks, its key winding down. */
export function mouse(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L;
  const roll = s.walk >= 0 ? s.walk % 2 : 0, nose = s.idle === 0 || s.idle === 2 ? 1 : 0, flick = s.idle === 1 ? 1 : 0;
  const up = s.air ? 1 : 0;
  // the wheels, their spokes turning
  for (const x of [4, w - 8]) { q(x, 8 - up, L.d, 3, 3); q(x + 1, 9 - up, roll ? L.l : OUT); }
  // the tail: a wire curling back and up
  q(1, 6 - up, L.a, 2, 1); q(0, 4 - up, L.a, 1, 2); q(1, 3 - up, L.a);
  ell(q, 2, 3 - up, w - 7, 7, L.c);
  q(5, 4 - up, L.l, 4, 1); // the shine on its tin back
  q(4, 8 - up, L.d, w - 11, 1); // the seam along its belly
  // the key, turning: side-on (a bar) then face-on (two bows)
  const kx = Math.floor(w / 2) - 3, turn = s.idle >= 0 ? s.idle >> 1 : (s.walk + 4) % 2;
  q(kx + 1, 2 - up, L.a, 1, 2);
  if (turn) { q(kx, -up, L.a, 3, 1); q(kx, 1 - up, L.a); q(kx + 2, 1 - up, L.a); }
  else q(kx - 1, 1 - up, L.a, 5, 1);
  // the head: round, a big ear behind, a pointed snout
  const hx = w - 8 - (s.hurt ? 1 : 0), hy = 3 - (s.hurt ? 1 : 0) - up;
  ell(q, hx - 1 - flick, hy - 3 + flick, 5, 5, L.d); q(hx - flick, hy - 2 + flick, PINK, 3, 3); // the ear, pink inside (flicked back)
  ell(q, hx, hy, 6, 5, L.c);
  q(hx + 5, hy + 2 - nose, L.c, 2, 2); q(hx + 7, hy + 2 - nose, PINK); // the snout and its nose (lifted to sniff)
  q(hx + 1, hy + 1, L.l); // the light
  eye1(q, hx + 4, hy + 1, L, s);
  if (s.hurt) q(hx + 4, hy + 4, MOUTH, 2, 1);
}

/** Manta ray: a flat body between two broad wings that ripple up and down,
 *  horn-like fins at its head, and a long whip of a tail trailing behind. Features: `spots`
 *  (a reef ray's pale back spots), `bolts` (a storm ray's lightning stripes,
 *  flickering). */
export function manta(feat: Feats) {
  return (q: MobPaint, s: Pose, L: Look): void => {
    const { w } = L, beat = s.hurt ? 0 : s.walk, cx = Math.floor(w / 2);
    // the wings: rows from the body out to the tips, raised, level or lowered
    const lift = [-1, 0, 1, 0][beat] ?? 0;
    for (let i = 0; i < 7; i++) {
      const rise = Math.round(lift * i * 0.6), deep = Math.max(1, 4 - (i >> 1));
      for (const x of [cx - 3 - i, cx + 2 + i]) {
        q(x, 5 + rise, L.c, 1, deep);
      }
    }
    ell(q, cx - 4, 3, 9, 6, L.c); // the body
    q(cx - 2, 4, L.l, 3, 1); // the light on its back
    // the tail, a thin whip trailing behind and down
    q(cx - 8, 7, L.d, 4, 1); q(cx - 10, 8, L.d, 2, 1); q(cx - 11, 9, L.d, 1, 2);
    // the head fins, curling forward
    const hx = cx + 4 - (s.hurt ? 1 : 0);
    q(hx, 3, L.d, 2, 1); q(hx + 2, 4, L.d); q(hx, 7, L.d, 2, 1); q(hx + 2, 6, L.d);
    eye(q, hx, 4, L, s.hurt); eye(q, hx, 6, L, s.hurt);
    if (s.hurt) q(hx + 1, 5, MOUTH);
    if (feat.spots) { q(cx - 3, 6, L.l); q(cx + 2, 6, L.l); q(cx - 7, 5 + Math.round(lift * 2.4), L.l); q(cx + 6, 5 + Math.round(lift * 2.4), L.l); }
    if (feat.bolts && (beat + 1) % 2) { q(cx - 1, 3, L.a, 1, 2); q(cx, 5, L.a, 1, 2); q(cx - 6, 4 + Math.round(lift * 1.8), L.a, 2, 1); q(cx + 5, 4 + Math.round(lift * 1.8), L.a, 2, 1); }
  };
}

/** Teddy bear: a plush toy come to life, a big round head with round ears
 *  (pink inside), a pale muzzle and a button nose, a round tummy with a pale
 *  patch and a stitched seam, stubby arms and feet with pale pads. It
 *  waddles, swinging its arms. Idle, sleepy: it rubs its eye with its paw,
 *  then yawns, eyes shut, and slumps. */
export function teddy(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, step = s.walk === 1 ? 1 : s.walk === 3 ? -1 : 0;
  const rub = s.idle === 0 || s.idle === 1, sink = s.idle === 3 ? 1 : 0, back = s.hurt ? 1 : 0;
  // the feet, stepping in turn, and their pale pads
  q(4 + step, 19, L.d, 4, 4); q(w - 8 - step, 19, L.c, 4, 4);
  q(w - 7 - step, 21, L.l, 2, 1);
  // the far arm behind, the tummy, the near arm in front
  const swing = s.hurt ? -3 : step;
  ell(q, 1, 12 + swing, 4, 6, L.d);
  ell(q, 3, 10 + sink, w - 6, 11 - sink, L.c);
  ell(q, 6, 13 + sink, w - 12, 6, L.l); // the tummy patch
  q(Math.floor(w / 2), 11 + sink, L.d, 1, 2); // the seam's stitches
  if (!rub) ell(q, w - 5, 12 - swing, 4, 6, L.c);
  // the head: round ears, a big round face, the muzzle up front
  const hx = 3 - back, hy = 3 + sink + back;
  ell(q, hx, hy - 2, 5, 5, L.c); ell(q, hx + 8, hy - 2, 5, 5, L.c);
  q(hx + 1, hy - 1, L.a, 2, 2); q(hx + 10, hy - 1, L.a, 2, 2);
  ell(q, hx + 1, hy, 12, 9, L.c);
  q(hx + 3, hy + 1, L.l, 3, 1); // the light on its brow
  ell(q, hx + 7, hy + 4, 6, 4, L.l); // the muzzle
  q(hx + 9, hy + 4, OUT, 2, 1); // the button nose
  if (s.hurt) { eye(q, hx + 5, hy + 3, L, true, 2); eye(q, hx + 10, hy + 2, L, true); q(hx + 9, hy + 6, MOUTH, 2, 1); return; }
  if (s.idle === 2) { q(hx + 5, hy + 3, OUT, 2, 1); q(hx + 11, hy + 3, OUT); q(hx + 9, hy + 6, MOUTH, 2, 2); return; } // a yawn
  if (rub) { // the near paw up at its eye, rubbing (the eye under it squeezed)
    q(hx + 5, hy + 3, OUT, 2, 1);
    ell(q, w - 6, hy + 4, 4, 8, L.c); ell(q, hx + 9, hy + 1 + (s.idle === 1 ? 1 : 0), 4, 4, L.c); q(hx + 10, hy + 2 + (s.idle === 1 ? 1 : 0), L.l, 2, 1);
  } else { eye(q, hx + 5, hy + 2, L, false, 2); eye(q, hx + 11, hy + 2, L, false); }
  q(hx + 9, hy + 6, L.d); // the stitched mouth
}

/* ---------------- dolls (#1536) ---------------- */

const FELT = '#ffffff', SHINE = '#ffffff60';

/** A patchwork plush doll: a round cloth ball with its face sewn on in another
 *  cloth, long soft arms reaching out to the sides (their fat ends sewn on)
 *  and two stubby feet. Its eyes are white felt ringed in thread, its mouth a
 *  short stitched line; a seam runs down its back and a patch is stitched on
 *  its front. Colours: c its body cloth, d that cloth's shade (the far arm and
 *  foot), l its face and feet, a its arms and patch, e the thread.
 *  It waddles, bobbing a pixel, its arms rocking as its feet step in turn.
 *  Idle it looks back, tips over a pixel, then squashes down on its stuffing,
 *  unless it has a mood of its own: `flap` (it flaps both floppy arms up and
 *  down, happy) or `giggle` (it shakes side to side, eyes squeezed into happy
 *  arcs and mouth open).
 *  Hurt: knocked back, arms flung up, eyes squeezed into lines, mouth open.
 *  Dying (limp, 0-1), the stuffing goes out of it: it sags down onto its feet,
 *  its arms droop to the floor and its eyes are crossed out in thread. */
export function doll(q: MobPaint, s: Pose, L: Look, limp = 0, mood: 'look' | 'flap' | 'giggle' = 'look'): void {
  const step = s.walk === 1 ? 1 : s.walk === 3 ? -1 : 0, bob = step ? 1 : 0;
  const looks = mood === 'look', idle = s.idle;
  const squash = looks && idle === 3 ? 1 : 0, back = s.hurt ? 1 : 0, look = looks && idle === 1 ? -1 : 0;
  const flap = mood === 'flap' && idle % 2 === 1 ? -3 : 0, giggle = mood === 'giggle' && (idle === 1 || idle === 2);
  const shift = idle < 0 ? 0 : looks ? (idle === 2 ? 1 : 0) : mood === 'giggle' ? [0, -1, 1, 0][idle] : 0;
  const sag = Math.round(limp * 6), dead = limp > 0;
  const top = 2 + bob + squash * 2 + sag, cx = 14 - back + shift;
  // stubby feet, stepping in turn
  ell(q, cx - 7 + step, 17 - Math.max(0, step), 6, 6, L.d);
  ell(q, cx + 1 - step, 17 - Math.max(0, -step), 6, 6, L.l);
  // an arm: a soft tube reaching out, its fat end drooping a pixel (flung up when hurt)
  const arm = (left: boolean, dy: number, col: string): void => {
    const y = top + 9 + dy + flap - Math.round(sag / 2), droop = s.hurt ? -2 : dead ? 1 + sag : flap ? -1 : 1; // flapped up, its end flips up
    const x0 = left ? 0 : cx + 4, len = left ? cx - 4 : L.w - (cx + 4);
    q(left ? x0 + 3 : x0, y, col, len - 3, 4);
    ell(q, left ? x0 : x0 + len - 6, y - 1 + droop, 6, 5, col);
    q(left ? x0 + 5 : x0 + len - 6, y + droop, L.e, 1, 3); // the seam where its end is sewn on
  };
  arm(true, -step, L.d);
  // the body: a round ball, a gentle point on top
  ell(q, cx - 3, top - 1, 6, 3, L.c);
  ell(q, cx - 7, top, 14, 17 - squash * 2 - sag, L.c);
  q(cx - 5, top + 2, SHINE, 3, 1);
  for (let y = top + 3; y < 17; y += 2) q(cx - 5 + (y > top + 12 ? 1 : 0), y, L.e); // a seam down its back
  ell(q, cx - 3, top + 2, 10, 9, L.l); // the face, sewn on in another cloth
  for (let y = top + 3; y < top + 10; y += 2) q(cx - 3, y, L.e);
  if (top + 11 < 17) { q(cx - 4, top + 11, L.a, 3, 3); q(cx - 5, top + 12, L.e); q(cx - 1, top + 11, L.e); } // a patch, stitched on
  arm(false, step, L.a);
  // the face: white felt eyes ringed in thread, and a stitched mouth
  const ex = cx - 2 + look, ey = top + 3, my = ey + 6;
  for (const x of [ex, ex + 5]) {
    if (dead) { q(x, ey + 1, L.e); q(x + 2, ey + 1, L.e); q(x + 1, ey + 2, L.e); q(x, ey + 3, L.e); q(x + 2, ey + 3, L.e); continue; }
    if (s.hurt) { q(x, ey + 2, L.e, 3, 1); continue; }
    if (giggle) { q(x, ey + 2, L.e); q(x + 1, ey + 1, L.e); q(x + 2, ey + 2, L.e); continue; } // squeezed into happy arcs
    q(x + 1, ey, L.e); q(x, ey + 1, L.e, 3, 2); q(x + 1, ey + 3, L.e); q(x + 1, ey + 1, FELT, 1, 2);
  }
  if (s.hurt || giggle) { q(ex + 2, my - 1, MOUTH, 4, 2); return; }
  if (dead) { q(ex + 1, my, L.e, 6, 1); return; } // its stitches gone slack
  q(ex + 1, my, L.e, 6, 1);
  for (let x = ex + 2; x < ex + 7; x += 2) q(x, my - 1, L.e, 1, 3);
}

/** Snowman (#1580), the Crystal Golem's Christmas stand-in: three packed
 *  snowballs, a coal-eyed head with a carrot nose under a top hat, a red
 *  scarf, twig arms. It shuffles: the upper balls rock and bob on the
 *  bottom one. Hurt, its head and hat knock back and its arms fling up.
 *  Idle, polite, it tips its hat: its near arm reaches up and lifts the hat
 *  off its head as it bows, eyes shut, then sets it back down. */
export function snowman(q: MobPaint, s: Pose, L: Look): void {
  const SCARF = '#c83a3a', SCARF_D = '#8a2228', HAT = '#2a2a3a', HAT_L = '#4a4a5e', TWIG = '#6a4a2a', COAL = '#1a1a24';
  const rock = s.walk === 1 ? 1 : s.walk === 3 ? -1 : 0, bob = s.walk === 1 || s.walk === 3 ? 1 : 0;
  const back = s.hurt ? -1 : 0, tip = s.idle === 1 || s.idle === 2;
  const bow = s.idle === 1 ? 1 : s.idle === 2 ? 2 : 0; // its head bowing out from under the held-up hat
  // the bottom ball, packed on the ground
  ell(q, 2, 14, 14, 9, L.c); q(4, 15, L.l, 4, 1); q(3, 21, L.d, 12, 1); q(2, 18, L.d, 1, 3);
  // the middle ball, rocking on it, with coal buttons
  const my = 10 + bob, mx = 4 + rock;
  ell(q, mx, my, 10, 7, L.c); q(mx + 1, my + 1, L.l, 3, 1); q(mx, my + 3, L.d, 1, 2);
  q(mx + 6, my + 2, COAL); q(mx + 6, my + 4, COAL);
  // twig arms: up on the stride, flung up when hurt
  const ay = my + 2, lift = s.hurt ? 3 : rock !== 0 ? 1 : 0;
  q(mx - 1, ay, TWIG); q(mx - 2, ay - 1 - lift, TWIG, 1, 1 + lift); q(mx - 3, ay - 2 - lift, TWIG); q(mx - 3, ay - lift, TWIG);
  if (!tip) { q(mx + 10, ay, TWIG); q(mx + 11, ay - 1 - lift, TWIG, 1, 1 + lift); q(mx + 12, ay - 2 - lift, TWIG); q(mx + 12, ay - lift, TWIG); }
  // the head
  const hx = 5 + rock + back, hy = 5 + bob + bow;
  ell(q, hx, hy, 8, 6, L.c); q(hx + 1, hy + 1, L.l, 2, 1);
  if (s.hurt) { eye(q, hx + 4, hy + 2, L, true); eye(q, hx + 6, hy + 2, L, true); q(hx + 5, hy + 4, COAL); }
  else if (s.idle === 2) { q(hx + 4, hy + 2, L.d); q(hx + 6, hy + 2, L.d); }
  else { q(hx + 4, hy + 2, COAL); q(hx + 6, hy + 2, COAL); }
  q(hx + 7, hy + 3, L.a, 2, 1); q(hx + 9, hy + 3, '#c86a1a'); // the carrot
  // the top hat, cocked back when hurt
  const ty = hy - bow;
  q(hx, ty - 1, HAT, 8, 1); q(hx + 1, ty - 4, HAT, 6, 3); q(hx + 2, ty - 4, HAT_L, 1, 3); q(hx + 1, ty - 2, SCARF, 6, 1);
  // tipping it: the near twig arm bent up from its shoulder to the brim
  if (tip) { q(mx + 10, ay, TWIG); q(mx + 11, ty, TWIG, 1, ay - ty); q(hx + 8, ty - 1, TWIG, mx + 12 - hx - 8, 1); }
  // the scarf round its neck, a tail hanging down its front
  q(hx, hy + 5, SCARF, 8, 2); q(hx + 1, hy + 6, SCARF_D, 6, 1); q(hx + 1 - rock, hy + 7, SCARF, 2, 3); q(hx + 1 - rock, hy + 9, SCARF_D, 2, 1);
}

/** Bird (#1519), side on: a plump body, a raised round head with a beak, a
 *  fanned tail behind, and a broad wing beating up, level, down, level (the
 *  body dips as the wing lifts, rises as it pushes down); its talons tucked
 *  under. Features: hook (a hawk's hooked beak and barred wing), gear (a
 *  clockwork bird's brass gear in its breast and riveted wing), horns (a
 *  gargoyle's stone horns and scalloped, bat-like wing). Hurt: the wing flung
 *  up, the head knocked back, the beak open. */
export function bird(q: MobPaint, s: Pose, L: Look, f: Feats): void {
  const beat = s.hurt ? 0 : s.walk >= 0 ? s.walk : 1;
  const by = beat === 0 ? 7 : beat === 2 ? 5 : 6; // the body's middle row
  const back = s.hurt ? 1 : 0, hx = 11 - back, hy = by - 4;
  // the tail, fanned out behind and tipped up
  q(1, by - 2, L.d, 2, 1); q(1, by - 1, L.d, 4, 1); q(2, by, L.d, 3, 1); q(3, by + 1, L.c, 2, 1);
  // the body, with its pale breast
  ell(q, 4, by - 2, 9, 5, L.c);
  q(10, by, L.l, 3, 2);
  if (f.gear) { q(9, by - 1, L.a, 2, 2); q(10, by - 1, L.l); }
  // the talons, tucked under
  const claw = f.horns ? L.d : L.a;
  q(8, by + 3, claw); q(10, by + 3, claw);
  // the head, raised on the breast, and its beak
  ell(q, hx, hy, 5, 5, L.c);
  q(hx + 1, hy + 1, L.l);
  eye(q, hx + 3, hy + 1, L, s.hurt);
  const beak = f.horns ? L.d : L.a;
  if (s.hurt) { q(hx + 5, hy + 1, beak); q(hx + 5, hy + 3, beak); }
  else { q(hx + 5, hy + 2, beak); q(hx + 5, f.hook ? hy + 3 : hy + 1, beak); }
  if (f.horns) { q(hx + 1, hy - 1, L.l); q(hx + 3, hy - 1, L.l); }
  // the wing, from its root on the shoulder sweeping back: up, level or down
  for (let i = 0; i < 6; i++) {
    const x = 9 - i, deep = (i < 2 ? 3 : i < 4 ? 2 : 1) + (beat === 0 && i > 1 ? 1 : 0); // raised, it shows its full spread
    const top = beat === 0 ? by - 2 - Math.round(i * 0.8) : beat === 2 ? by + Math.round(i * 0.5) : by - 2;
    const nick = f.horns && i % 2 === 1 ? 1 : 0; // a gargoyle's scalloped edge
    q(x, top, i === 0 ? L.l : L.d, 1, deep - nick);
    if (f.hook && i % 2 === 0 && deep > 1) q(x, top + deep - 1, L.l); // the barring
    if (f.gear && i === 2) q(x, top, L.a); // a rivet
  }
}

/** Golem (#1519): a hulking mass of rock - a great boulder of a torso, a
 *  small head sunk between its shoulders, arms so heavy its fists hang near
 *  the ground, two stubby legs. Walking it lumbers, the legs stomping and the
 *  arms swinging against them; idle it glances back, blinks, then settles a
 *  pixel, unless it has its own: admire (it lifts its fist to its face, turns
 *  it over to look at its knuckles, then lowers it with a blink) or doze (its
 *  head nods lower, eye shut, then it jolts awake, eye wide) or clockwork
 *  (it stands and ticks over: the key in its back turns a quarter each
 *  beat, the gear in its chest ticks round with it, and its eye dims for a
 *  beat). Features: crystal (crystals jutting from its shoulders and back),
 *  clockwork (#1481: plated, a riveted seam across its chest and a gear set
 *  in it, a wind-up key in its back that turns as it walks; no cracks).
 *  Hurt: arms flung up, head knocked back, eye shut. */
export function golem(q: MobPaint, s: Pose, L: Look, f: Feats): void {
  // its slam (#889): both fists raised high, then brought down on the ground
  // as it sinks into the blow, then it straightens
  const { w, h } = L, stride = s.walk >= 0 ? [0, 1, 0, -1][s.walk] : 0;
  const own = f.admire || f.doze || f.clockwork, lift = f.admire && s.idle >= 0 && s.idle < 3; // its fist raised to its face
  const sink = (s.idle === 3 && !own) || s.atk === 2 ? 1 : s.atk === 1 ? 2 : 0, glance = s.idle === 1 && !own ? -1 : lift ? 1 : 0, back = s.hurt || s.atk === 0 ? -1 : 0;
  const legY = h - 6, ty = 6 + sink, cx = Math.floor(w / 2);
  // the legs: short and thick, stomping (the stepping one a pixel up)
  q(cx - 6, legY - (stride > 0 ? 1 : 0), L.d, 4, 5 + (stride > 0 ? 0 : 0)); q(cx + 2, legY - (stride < 0 ? 1 : 0), L.d, 4, 5);
  q(cx - 6, h - 2, L.d, 4, 1); q(cx + 2, h - 2, L.d, 4, 1);
  // the back arm, behind the torso
  const swing = s.hurt ? 0 : -stride;
  if (s.hurt) q(1, 3, L.d, 4, 8);
  else if (s.atk === 0) q(2, 0, L.d, 4, 10);
  else q(1, 8 + sink + swing, L.d, 4, 9);
  // a clockwork golem's key, standing up from its back behind the head
  const tick = s.idle >= 0 ? s.idle : s.walk >= 0 ? s.walk : 0;
  if (f.clockwork) clockKey(q, 8, ty, L, tick);
  // the torso: a boulder, lit from the top left, shade along its bottom
  ell(q, 3, ty, w - 6, h - 11, L.c);
  q(6, ty + 2, L.l, 4, 1); q(5, ty + 3, L.l, 2, 2);
  q(7, h - 7, L.d, w - 14, 1);
  if (f.clockwork) clockChest(q, cx, ty, w, L, tick);
  else { // cracks in the stone
    q(cx + 3, ty + 5, L.d, 1, 2); q(cx + 4, ty + 7, L.d, 1, 1); q(8, ty + 8, L.d, 2, 1);
  }
  // the head, sunk between the shoulders, a single glowing eye
  const nod = f.doze && s.idle >= 0 ? [0, 1, 2, 0][s.idle] : 0; // the head nodding off
  const hy = 2 + sink + nod + (s.hurt ? 1 : 0), hx = cx - 2 + back;
  q(hx, hy, L.c, 6, 5); q(hx + 1, hy, L.l, 2, 1); q(hx, hy + 4, L.d, 6, 1); // its brow lit, its jaw in shade
  if (s.hurt) q(hx + 3, hy + 2, L.d, 2, 1);
  else if (f.doze && s.idle === 3) q(hx + 3, hy + 1, L.e, 2, 2); // jolted awake, its eye wide
  else if (f.doze ? s.idle === 1 || s.idle === 2 : f.admire ? s.idle === 3 : s.idle === 2) q(hx + 3 + glance, hy + 2, L.d, 2, 1); // a clockwork golem's eye dims here too
  else q(hx + 3 + glance, hy + 2, L.e, 2, 1);
  // the front arm and its great fist, hanging near the ground (flung up when hurt)
  if (s.hurt) { q(w - 6, 2, L.d, 4, 9); q(w - 6, 1, L.c, 4, 2); }
  else if (s.atk === 0) { q(w - 7, 3, L.d, 4, 8); q(w - 8, 0, L.c, 5, 4); q(w - 7, 0, L.l, 2, 1); } // the fist raised high
  else if (lift) { const turn = s.idle === 1 ? 1 : 0; q(w - 6, 7, L.d, 4, 7); q(w - 7, 3 + turn, L.c, 5, 4); q(w - 6 + turn * 2, 3 + turn, L.l, 2, 1); } // its fist held up before its eye, turned over
  else if (s.atk === 1) { q(w - 6, 9, L.d, 4, h - 13); q(w - 7, h - 5, L.c, 6, 4); q(w - 6, h - 5, L.l, 2, 1); } // the fist on the ground
  else { q(w - 6, 8 + sink + stride, L.d, 4, 8); q(w - 7, 15 + sink + stride, L.c, 5, 4); q(w - 6, 15 + sink + stride, L.l, 2, 1); }
  if (f.crystal) { // crystals jutting from the shoulders and the back
    q(7, ty - 1, L.a, 2, 3); q(7, ty - 5, L.a, 1, 4); q(9, ty, L.a, 1, 2);
    q(w - 9, ty - 1, L.a, 2, 3); q(w - 8, ty - 2, L.a, 1, 1);
    q(4, ty + 6, L.a, 1, 2);
  }
}

/** The bow of a wind-up key seen turning, a quarter turn a beat: face on,
 *  half turned, edge on, half turned. */
const KEY_BOW = [5, 3, 1, 3];

/** A clockwork golem's wind-up key (#1481), its shaft standing up from the
 *  top of the torso at column x, its bow turning with `tick`. */
function clockKey(q: MobPaint, x: number, ty: number, L: Look, tick: number): void {
  const bw = KEY_BOW[tick % KEY_BOW.length];
  q(x, ty - 3, L.d, 1, 3); // the shaft
  q(x - Math.floor(bw / 2), ty - 6, L.a, bw, 3); // the bow
  if (bw >= 3) q(x, ty - 5, L.d); // the hole through it, seen face on
}

/** A gear, 5px across, in two positions an eighth of a turn apart. */
const GEAR = [
  ['a...a', '.aaa.', '.aDa.', '.aaa.', 'a...a'],
  ['..a..', '.aaa.', 'aaDaa', '.aaa.', '..a..'],
];

/** A clockwork golem's chest (#1481): a riveted seam across its plates
 *  and a gear set below it, ticking round with `tick`. */
function clockChest(q: MobPaint, cx: number, ty: number, w: number, L: Look, tick: number): void {
  q(5, ty + 3, L.d, w - 10, 1); // the seam
  for (const x of [7, cx, w - 8]) q(x, ty + 3, L.l); // its rivets
  GEAR[tick % 2].forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.') q(cx - 3 + x, ty + 5 + y, ch === 'D' ? L.d : L.a);
  }));
}

/* ---------------- the grandfather clock (#1787) ---------------- */

const DIAL = '#f0e6c8', GLASS = '#2a1e2a', ROD = '#a07830';

/** A grandfather clock come to life, the Haunted Mansion's heavy walker: a
 *  tall walnut case on two stubby feet, its hood crowned with an arch and
 *  its brass-ringed dial for a face, two ghostly eyes glowing in it under
 *  hands set like scowling brows. Through the glass of its trunk a brass
 *  pendulum swings; its arms are the clock's chains, each ending in a heavy
 *  brass weight. Colours: c the case, d its shade (and the far arm), l its
 *  highlight, e the eye glow, a the brass.
 *  It stomps, a foot up in turn, its weights swinging against them and its
 *  pendulum keeping time. Idle it chimes: its eyes shut and rings spread
 *  off its hood, then its pendulum swings on. Hurt: knocked back, weights flung up, eyes shut, the pendulum
 *  knocked to the side. */
export function grandfatherClock(q: MobPaint, s: Pose, L: Look): void {
  const stride = s.walk >= 0 ? [0, 1, 0, -1][s.walk] : 0, back = s.hurt ? -1 : 0, x0 = 4 + back;
  const chime = s.idle === 1 || s.idle === 2;
  // the feet: stubby blocks, the stepping one a pixel up
  q(x0 + 1, 28 - (stride > 0 ? 1 : 0), L.d, 4, 3);
  q(x0 + 9, 28 - (stride < 0 ? 1 : 0), L.d, 4, 3);
  // the far arm: a chain down to its weight (flung up when hurt)
  const weight = (x: number, y: number, col: string, shade: string): void => {
    q(x + 1, y - 7, shade, 1, 7); // the chain
    q(x, y, col, 3, 4); q(x, y + 3, shade, 3, 1); // the weight, its base in shade
  };
  if (s.hurt) weight(1, 4, L.d, OUT); else weight(1, 16 - stride, L.d, OUT);
  // the case: plinth, trunk and hood, lit from the top left, shade down its back
  q(x0, 23, L.c, 14, 5); q(x0, 27, L.d, 14, 1); q(x0, 23, L.l, 14, 1); // the plinth
  q(x0 + 2, 12, L.c, 10, 11); q(x0 + 2, 12, L.d, 1, 11); // the trunk
  q(x0 + 1, 3, L.c, 12, 9); q(x0 + 1, 3, L.d, 1, 9); q(x0, 11, L.d, 14, 1); // the hood, a ledge under it
  q(x0, 2, L.l, 14, 1); q(x0 + 4, 1, L.c, 6, 1); q(x0 + 5, 1, L.l, 3, 1); // the cornice and its crown
  // the glass of the trunk, and the pendulum swinging in it
  q(x0 + 3, 13, GLASS, 8, 9);
  const swing = s.hurt ? 3 : s.walk >= 0 ? [-2, 0, 2, 0][s.walk] : [-1, 0, 1, 0][Math.max(0, s.idle)];
  const px = x0 + 6;
  for (let i = 0; i < 5; i++) q(px + Math.round((swing * i) / 5), 13 + i, ROD);
  q(Math.max(x0 + 3, Math.min(x0 + 8, px - 1 + swing)), 18, L.a, 3, 3);
  // the dial: a brass ring, a pale face, two ghostly eyes under scowling hands
  ellRing(q, x0 + 2, 3, 10, 8, L.a, DIAL);
  const ey = 7 + (s.hurt ? 1 : 0);
  for (const ex of [x0 + 4, x0 + 8]) {
    if (s.hurt || chime) q(ex, ey, OUT, 2, 1);
    else { q(ex, ey, L.e, 2, 1); q(ex + (ex < x0 + 6 ? 1 : 0), ey + 1, L.e); } // narrowed under the brows
  }
  q(x0 + 4, 5, OUT, 2, 1); q(x0 + 5, 6, OUT); // the hands, set like brows
  q(x0 + 8, 5, OUT, 2, 1); q(x0 + 8, 6, OUT);
  // the near arm and its weight
  if (s.hurt) weight(17 + back, 4, L.a, L.d); else weight(17, 16 + stride, L.a, L.d);
  // the chime: rings spreading off its hood, one and then two
  if (chime) { q(x0 + 15, 3, L.a, 1, 4); q(x0 + 14, 2, L.a); q(x0 + 14, 7, L.a); }
  if (s.idle === 2) { q(x0 + 17, 2, L.a, 1, 6); q(x0 + 16, 1, L.a); q(x0 + 16, 8, L.a); }
}

/** An oval in `ring`, filled inside with `fill` a pixel in. */
function ellRing(q: MobPaint, x0: number, y0: number, w: number, h: number, ring: string, fill: string): void {
  ell(q, x0, y0, w, h, ring);
  ell(q, x0 + 1, y0 + 1, w - 2, h - 2, fill);
}

/* ---------------- the dragons (#1661) ---------------- */

const FANG = '#ffffff', SMOKE = '#8a8490';

/** A dragon, the Dragon Den's walkers (red, blue and black share it, each in
 *  its own colours): a scaled body on four thick clawed legs, a long tail
 *  ending in a spade, a horned head reared up on its neck, spines down its
 *  back and a bat wing half-raised over it. Colours: c the scales, d their
 *  shade (the far legs, the wing's bones), l the belly and horns, e the eye,
 *  a the wing's membrane and the spines.
 *  It prowls, legs stepping in pairs, its wing lifting and settling with the
 *  stride. Idle it puffs smoke from its nostrils, blinks, then swishes its
 *  tail. Hurt: its head thrown back, eyes shut, jaw open, wing flung up. */
export function dragon(q: MobPaint, s: Pose, L: Look): void {
  const step = s.walk >= 0 ? s.walk % 2 : 0, bob = s.walk === 1 || s.walk === 3 ? 1 : 0;
  const back = s.hurt ? -1 : 0, rear = s.hurt ? -2 : 0, swish = s.idle === 3 ? -2 : 0;
  const lift = s.hurt ? 3 : s.walk >= 0 ? [0, 1, 2, 1][s.walk] : s.idle === 3 ? 1 : 0;
  // a leg: a thigh (or shoulder) bulge, a shin down to a clawed foot; tucked when airborne
  const leg = (x: number, thigh: number, col: string, up: number): void => {
    ell(q, x - 2, 15 - bob, thigh, 8, col);
    if (s.air) { q(x - 1, 22 - bob, col, 4, 2); return; }
    q(x, 21 - bob, col, 3, 7 - up + bob);
    q(x, 28 - up, col, 5, 1); q(x + 5, 28 - up, OUT); // the foot, a claw ahead
  };
  const pace = (i: number): number => (step && i % 2 ? 1 : 0);
  leg(18 + back, 6, L.d, pace(1)); leg(32 + back, 5, L.d, pace(0)); // the far pair, in shade
  // the tail: thick at the hip, tapering in a smooth sweep down to a spade tip
  const ty = swish - bob;
  poly(q, [[12 + back, 14 - bob], [12 + back, 20 - bob], [7 + back, 21 + ty], [2 + back, 22 + ty], [2 + back, 20 + ty], [7 + back, 18 + ty]], L.c);
  q(back, 20 + swish - bob, L.a, 2, 3); q(back + 1, 19 + swish - bob, L.a);
  // the body: long and low, lit along the back, its belly a pale curve
  ell(q, 9 + back, 13 - bob, 24, 10, L.c);
  q(14 + back, 21 - bob, L.l, 12, 1); q(17 + back, 22 - bob, L.l, 6, 1);
  q(13 + back, 14 - bob, L.l, 5, 1);
  leg(12 + back, 7, L.c, pace(0)); leg(27 + back, 5, L.c, pace(1)); // the near pair
  // the neck: a slim curve up from the chest to the head
  for (let i = 0; i < 7; i++) q(29 + back + Math.round(i * 0.7), 14 - i - bob + (i > 3 ? rear : 0), L.c, 3, 3);
  const hx = 33 + back * 2, hy = 3 + rear - bob;
  // the head: a round skull and a long wedge of a snout, pale along the jaw
  ell(q, hx, hy, 6, 6, L.c);
  poly(q, [[hx + 4, hy + 1], [hx + 10, hy + 3], [hx + 10, hy + 6], [hx + 3, hy + 6]], L.c);
  q(hx + 4, hy + 5, L.l, 6, 1);
  q(hx + 9, hy + 3, OUT); // the nostril
  // the horns: two swept back over the neck
  q(hx, hy, L.l, 2, 1); q(hx - 1, hy - 1, L.l, 2, 1); q(hx - 2, hy - 2, L.l);
  q(hx + 2, hy - 1, L.l, 2, 1); q(hx + 1, hy - 2, L.l);
  // the eye: a narrowed glare under its brow, a blink, or shut tight
  if (s.hurt || s.idle === 2) q(hx + 2, hy + 2, OUT, 2, 1);
  else { q(hx + 2, hy + 2, L.e, 2, 1); q(hx + 2, hy + 1, OUT, 2, 1); }
  // the jaw: dropped open when hurt (or breathing in), else a fang over the lip
  if (s.hurt || s.atk === 1) { q(hx + 4, hy + 6, MOUTH, 5, 1); q(hx + 4, hy + 7, L.l, 4, 1); }
  else q(hx + 7, hy + 6, FANG);
  if (s.idle === 1) { q(hx + 10, hy + 1, SMOKE, 2, 1); q(hx + 11, hy - 1, SMOKE); q(hx + 12, hy - 2, SMOKE); } // a puff of smoke
  // the spines down its back, in membrane
  for (const x of [12, 16, 20, 24]) q(x + back, 12 - bob, L.a, 2, 1);
  q(28 + back, 11 - bob, L.a);
  // the wing: a membrane between three long bones, raised from the shoulder,
  // its trailing edge scalloped between them
  const sx = 21 + back, sy = 13 - bob, up = 2 - lift;
  const tips: [number, number][] = [[sx - 3, up], [sx - 9, up + 2], [sx - 15, up + 7]];
  poly(q, [[sx, sy], tips[0], tips[1], [sx - 9, up + 6], tips[2], [sx - 11, up + 10], [sx - 5, sy]], L.a);
  for (const [ex, ey] of tips) {
    const n = Math.max(Math.abs(ex - sx), Math.abs(ey - sy));
    for (let i = 0; i <= n; i++) q(Math.round(sx + ((ex - sx) * i) / n), Math.round(sy + ((ey - sy) * i) / n), L.d);
  }
}

/** A dragon whelp, Crystal Caverns' flier: a small round-bellied dragon with
 *  stubby horns, a curling tail and two bat wings beating over its back.
 *  Colours as the dragon's: c scales, d shade, l belly and horns, e eye,
 *  a the wings. Hurt: wings dropped, eyes shut, mouth open. */
export function whelp(q: MobPaint, s: Pose, L: Look): void {
  const beat = s.hurt ? 2 : s.walk >= 0 ? s.walk : 0, bob = beat === 1 || beat === 3 ? 1 : 0;
  // its wings' tips by beat: raised high, level, swept down, level
  const TIPS: [number, number][][] = [
    [[9, 0], [5, 1], [2, 4]], [[8, 2], [4, 4], [1, 7]], [[8, 11], [4, 12], [2, 10]], [[8, 2], [4, 4], [1, 7]],
  ];
  const wingAt = (dx: number, col: string, bone: string): void => {
    const sx = 10 + dx, sy = 6 + bob, t = TIPS[beat].map(([x, y]) => [x + dx, y + bob] as [number, number]);
    poly(q, [[sx, sy], t[0], t[1], t[2], [sx - 2, sy + 1]], col);
    const n = Math.max(Math.abs(t[0][0] - sx), Math.abs(t[0][1] - sy));
    for (let i = 0; i <= n; i++) q(Math.round(sx + ((t[0][0] - sx) * i) / n), Math.round(sy + ((t[0][1] - sy) * i) / n), bone);
  };
  wingAt(2, L.d, L.d); // the far wing, in shade
  // the tail curling behind, its spade tip in the wing colour
  poly(q, [[7, 7 + bob], [7, 10 + bob], [2, 11 + bob], [3, 9 + bob]], L.c);
  q(0, 10 + bob, L.a, 3, 2);
  // the body and pale belly, the head and snout
  ell(q, 5, 5 + bob, 10, 7, L.c);
  q(7, 10 + bob, L.l, 6, 1);
  ell(q, 12, 2 + bob, 6, 6, L.c);
  q(16, 4 + bob, L.c, 4, 3); q(16, 6 + bob, L.l, 4, 1); q(19, 4 + bob, OUT);
  q(12, 1 + bob, L.l, 2, 1); q(11, 0 + bob, L.l); // a stubby horn
  q(8, 12, L.d, 2, 2); q(12, 12, L.d, 2, 2); // its tucked feet
  if (s.hurt) { q(14, 4 + bob, OUT, 2, 1); q(17, 7 + bob, MOUTH, 2, 1); }
  else { q(14, 4 + bob, L.e, 2, 1); q(17, 7 + bob, FANG); }
  wingAt(0, L.a, L.d); // the near wing over its back
}

/* ---------------- the hill animals (Rolling Hills, #1023) ---------------- */

const SOIL = '#6a4a2a', SNOUT = '#f0a0a8', CLAW = '#f0e8d0', BADGER_WHITE = '#f0f0ea', TUSK = '#f0e8c8', BOAR_NOSE = '#d89a8a';

/** Mole: a plump velvet body, low to the ground, a long pink snout, pink
 *  spade hands out front and eyes so small they are a dark dot. Walking, it
 *  shuffles, hands paddling in turn. Idle it digs: hands scoop, flicking clods
 *  of soil up behind it, then it sniffs the air. */
export function mole(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, step = s.walk >= 0 ? s.walk % 2 : 0, up = s.air ? 1 : 0;
  const dig = s.idle === 0 || s.idle === 1, sniff = s.idle === 3 ? 1 : 0;
  // the back feet and the stub of a tail
  q(3, 10 - up, L.d, 2, 1); q(1, 7 - up, L.a, 2, 1);
  ell(q, 2, 3 - up, w - 5, 8, L.c);
  q(4, 4 - up, L.l, 4, 1); // the sheen on its velvet
  q(4, 10 - up, L.d, w - 9, 1);
  // the snout, lifted to sniff, and its nose
  const hx = w - 4 - (s.hurt ? 1 : 0), hy = 6 - sniff - up;
  q(hx, hy, SNOUT, 3, 2); q(hx + 2, hy - 1 + (sniff ? 0 : 1), L.a);
  if (s.hurt) q(w - 6, 9 - up, MOUTH, 2, 1);
  else q(w - 6, 5 - up, L.e); // the tiny eye
  // the spade hands: paddling in turn, scooping (idle), or flung wide (hurt)
  const near = s.hurt ? -2 : dig ? (s.idle === 0 ? -1 : 1) : step ? 1 : 0;
  q(w - 7 + near, 9 - up, SNOUT, 3, 2); q(w - 5 + near, 10 - up, CLAW);
  q(w - 9 - near, 9 - up, SNOUT, 2, 2);
  // soil flicked up behind it while it digs
  if (s.idle === 1) { q(0, 4, SOIL, 2, 1); q(1, 2, SOIL); }
  if (s.idle === 2) { q(0, 1, SOIL); q(2, 0, SOIL); }
}

/** Hedgehog: a dome of spines over a small brown body, a pale pointed face
 *  and a black button nose, little feet scurrying under it. The spines are a
 *  saw-edged back, tipped light. Hurt, it balls up, spines all round. Idle it
 *  snuffles, nose down to the grass, then lifts its head and blinks. */
export function hedgehog(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, step = s.walk >= 0 ? s.walk % 2 : 0, up = s.air ? 1 : 0;
  if (s.hurt) {
    // curled into a spiky ball
    ell(q, 3, 1, w - 6, 10, L.d);
    for (let x = 4; x < w - 4; x += 2) { q(x, 0, L.c); q(x + 1, 3, L.c); }
    for (let y = 2; y < 9; y += 2) { q(2, y, L.c); q(w - 3, y + 1, L.c); }
    q(2, 5, L.l); q(w - 3, 5, L.l); q(Math.floor(w / 2), 6, L.a); // a glimpse of its nose
    return;
  }
  // feet scurrying
  for (const [i, x] of [5, w - 7].entries()) q(x + (step && i ? 1 : 0), 10 - up, L.a, 2, 1);
  // the face, pale, pointing forward (nose down while it snuffles)
  const down = s.idle === 1 || s.idle === 2 ? 1 : 0, hx = w - 7, hy = 5 + down - up;
  ell(q, hx, hy, 6, 5, L.l);
  q(hx + 5, hy + 2 + down, L.l); q(w - 1, hy + 2 + down, OUT); // the snout and nose
  eye1(q, hx + 3, hy + 1, L, s);
  // the dome of spines, saw-edged, tipped light
  const dw = w - 6, top = 2 - up;
  ell(q, 1, top, dw, 9, L.d);
  // a spike every other column, standing up off the dome's curve, tipped light
  for (let x = 2; x < dw; x += 2) {
    const t = (x + 0.5 - 1 - dw / 2) / (dw / 2), y = top + Math.round(4.5 * (1 - Math.sqrt(Math.max(0, 1 - t * t))));
    q(x, y - 1, L.d); q(x, y - 2, L.c);
  }
  for (let x = 3; x < dw - 1; x += 3) q(x, top + 3 + (x % 2), L.c, 1, 2);
  q(w - 7, 3 - up, L.d, 1, 3); // the spines' front edge, over its brow
}

/** Badger: a low, broad grey body on short black legs, a white head with a
 *  black stripe back through each eye, a stubby tail. Walking, it trundles,
 *  the diagonal pairs together. Idle it lowers its head and roots at the
 *  ground, then looks up with a snort. */
export function badger(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, step = s.walk >= 0 ? s.walk % 2 : 0, up = s.air ? 1 : 0;
  const root = s.idle === 1 || s.idle === 2 ? 1 : 0;
  [4, 7, w - 10, w - 7].forEach((x, i) => {
    if (s.air) { q(x + (i < 2 ? -1 : 1), 8, L.a, 2, 2); return; }
    q(x + (step && i % 2 ? 1 : 0), 9, L.a, 2, 2);
  });
  q(1, 4 - up, L.d, 2, 2); // the stub of a tail
  ell(q, 2, 2 - up, w - 8, 8, L.c);
  q(5, 3 - up, L.l, 6, 1); // the silver on its back
  q(4, 9 - up, L.d, w - 12, 1);
  // the head: white, a black stripe back through the eye, the snout dipped to root
  const hx = w - 8 - (s.hurt ? 1 : 0), hy = 2 + root * 2 - up;
  ell(q, hx, hy, 7, 6, BADGER_WHITE);
  q(hx + 1, hy + 2, L.a, 5, 2); // the stripe
  q(hx + 6, hy + 3, OUT); // the nose
  q(hx + 1, hy - 1, L.a, 2, 1); // the ear
  if (s.hurt) { q(hx + 3, hy + 2, BADGER_WHITE); q(hx + 4, hy + 4, MOUTH, 2, 1); }
  else if (s.idle !== 2) q(hx + 3, hy + 2, BADGER_WHITE); // a glint in the stripe
  if (s.idle === 3) q(w - 1, hy + 1, L.l); // the snort
}

/* ---------------- the returning singletons (#1860) ---------------- */

const SHADE = '#3a2a5a', CRYSTAL = '#c8f0ff', CRYSTAL_D = '#6ab0e0', HALO = '#ffe890', CORAL = '#ff8a7a', CORAL_L = '#ffc0a8';

/** Shadow Fox: a fox of dusk, wisps of shadow peeling off its back and tail
 *  and drifting up behind it, a beat apart. */
export function shadowFox(q: MobPaint, s: Pose, L: Look): void {
  const t = s.walk >= 0 ? s.walk : s.idle >= 0 ? s.idle : 0;
  // the wisps, rising and fading behind it
  q(1 + (t % 2), 2 - (t % 2), SHADE); q(3, (t + 1) % 3, SHADE); q(6 + (t % 2), (t + 2) % 3, SHADE);
  fox({ idle: 'sniff' })(q, s, L);
}

/** Shard Bat: a cave bat grown over with crystal, a cluster of shards on
 *  its crown and a shard at each wing's elbow, catching the light. */
export function shardBat(q: MobPaint, s: Pose, L: Look): void {
  bat(q, s, L);
  const { w } = L, cx = Math.floor(w / 2), up = s.walk === 0 || s.walk === 3 ? 1 : 0;
  // the crown: three shards, the middle one tallest
  q(cx - 1, 0, CRYSTAL, 1, 2); q(cx, 0, CRYSTAL_D, 1, 3); q(cx + 1, 1, CRYSTAL, 1, 2);
  if (!s.hurt) { q(3, 4 - up * 2, CRYSTAL); q(w - 4, 4 - up * 2, CRYSTAL); } // the elbow shards
}

/** Choir Spirit: a floating hooded singer, a pale face in a deep hood, mouth
 *  open in an O, a halo over it, the robe trailing away to a wisp. It sways
 *  as it drifts; idle it sings, a note rising off it. */
export function choirSpirit(q: MobPaint, s: Pose, L: Look): void {
  const { w, h } = L, sway = s.walk === 1 ? 1 : s.walk === 3 ? -1 : 0, cx = Math.floor(w / 2) + sway;
  q(cx - 2, 0, HALO, 4, 1); // the halo
  // the robe: a hood narrowing to a trailing wisp
  ell(q, cx - 5, 2, 10, 7, L.c);
  q(cx - 4, 7, L.c, 8, 2); q(cx - 3, 9, L.c, 6, 1); q(cx - 1 - sway, 10, L.d, 2, 1); q(cx - sway * 2, h - 1, L.d);
  q(cx - 4, 3, L.l, 1, 3); // the light on the hood
  q(cx + 3, 6, L.d, 1, 3); // the fold down its robe
  // the face, deep in the hood's shadow
  q(cx - 3, 3, L.d, 6, 5);
  q(cx - 2, 4, '#f8e8d8', 4, 3);
  eye(q, cx - 1, 4, L, s.hurt); eye(q, cx + 1, 4, L, s.hurt);
  const sing = s.idle === 1 || s.idle === 2 || s.walk === 2;
  q(cx, 6, sing || s.hurt ? MOUTH : L.d); // the mouth, an O when it sings
  if (s.idle === 2) { q(w - 2, 1, L.a); q(w - 1, 0, L.a); q(w - 2, 0, L.a); } // a note
}

/** Coral Crawler: a low reef crab whose shell has grown into coral, branches
 *  of it standing up off its back, six legs scuttling under it, a stalked eye
 *  and a raised claw at the front. */
export function coralCrawler(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, step = s.walk >= 0 ? s.walk % 2 : 0, wave = s.idle === 1 || s.idle === 2 ? 1 : 0;
  // the legs, alternate ones lifted
  [4, 7, 10, w - 9].forEach((x, i) => q(x + (step && i % 2 ? 1 : 0), 10 - (step && i % 2 ? 1 : 0), L.d, 1, 2));
  // the shell
  ell(q, 2, 5, w - 6, 6, L.c);
  q(4, 6, L.l, 5, 1);
  q(3, 9, L.d, w - 8, 1);
  // the coral, branching up off its back
  q(5, 2, CORAL, 1, 4); q(4, 2, CORAL); q(6, 1, CORAL_L);
  q(9, 3, CORAL, 1, 3); q(10, 2, CORAL, 1, 2); q(8, 3, CORAL_L);
  q(12, 3, CORAL_L, 1, 3);
  // the eye on its stalk and the claw, raised to wave or to pinch
  const ex = w - 6;
  q(ex, 4, L.d, 1, 2); eye(q, ex, 3, L, s.hurt);
  const cy = 6 - wave * 2 - (s.atk === 1 ? 1 : 0);
  q(w - 4, cy, L.a, 3, 2); q(w - 2, cy - 1, L.a); q(w - 4, cy + 2, L.d, 1, 2);
}

/* ---------------- Boar (Tusker Grove, #797) ---------------- */

/** Boar: a barrel of a body, high at the shoulder and sloping to the rump,
 *  a bristly ridge along its back, a long head ending in a flat snout with a
 *  pale tusk curling up, a pointed ear and a little curled tail. It trots,
 *  diagonal pairs together, head low. Idle it roots: snout down into the
 *  litter, a toss of soil, then it lifts its head and huffs. */
export function boar(q: MobPaint, s: Pose, L: Look): void {
  const { w } = L, step = s.walk >= 0 ? s.walk % 2 : 0, up = s.air ? 1 : 0;
  const root = s.idle === 1 || s.idle === 2 ? 1 : 0;
  [3, 6, w - 10, w - 7].forEach((x, i) => {
    if (s.air) { q(x + (i < 2 ? -1 : 1), 9, L.d, 2, 2); return; }
    q(x + (step && i % 2 ? 1 : 0), 10, L.d, 2, 3);
  });
  q(0, 4 - up, L.d); q(1, 3 - up, L.d); // the curled tail
  ell(q, 1, 3 - up, w - 7, 8, L.c);
  q(w - 10, 2 - up, L.c, 4, 2); // the shoulder hump
  for (let x = 3; x < w - 6; x += 2) q(x, 2 - up + (x < 6 ? 1 : 0), L.a); // the bristles
  q(4, 4 - up, L.l, 6, 1); // the light on its flank
  q(3, 10 - up, L.d, w - 10, 1);
  // the head, dipped low (lower still while it roots)
  const hx = w - 8 - (s.hurt ? 1 : 0), hy = 4 + root * 2 - up;
  ell(q, hx, hy, 6, 5, L.c);
  q(hx + 5, hy + 1, L.c, 2, 3); q(w - 1, hy + 1, BOAR_NOSE, 1, 3); // the snout and its flat, pink end
  q(hx + 1, hy + 4, L.d, 5, 1); // the jaw's shadow
  q(hx + 1, hy - 1, L.a, 2, 1); q(hx + 1, hy - 2, L.a); // the ear, pricked back
  eye1(q, hx + 3, hy + 1, L, s);
  q(hx + 5, hy + 3, TUSK); q(hx + 5, hy + 2, TUSK); // the tusk
  if (s.hurt) q(hx + 3, hy + 4, MOUTH, 2, 1);
  if (s.idle === 2) { q(w - 2, hy + 5, SOIL); q(w - 4, hy + 3, SOIL); } // soil tossed up
  if (s.idle === 3) q(w - 1, hy - 1, L.l); // the huff
}

/** Iron Hog (Keep Undercroft, #800): a boar gone to seed in the keep's
 *  cellars, strapped into scavenged plate: riveted bands over its back and a
 *  dented brow plate, its own bristles poking through between them. */
export function ironHog(q: MobPaint, s: Pose, L: Look): void {
  boar(q, s, L);
  const { w } = L, up = s.air ? 1 : 0, root = s.idle === 1 || s.idle === 2 ? 1 : 0;
  // the bands, riveted, across its back
  for (const x of [4, 8, 12]) { q(x, 3 - up, L.a, 2, 6); q(x, 3 - up, L.l, 1, 1); q(x + 1, 5 - up, OUT); }
  // the brow plate, over the head
  const hx = w - 8 - (s.hurt ? 1 : 0), hy = 4 + root * 2 - up;
  q(hx + 1, hy, L.a, 4, 1); q(hx + 1, hy, L.l, 2, 1);
}
