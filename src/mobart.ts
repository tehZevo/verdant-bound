/* ============================================================
   MOB ART
   Each area's enemies, painted from a handful of body plans
   (quadruped, bug, flier, blob, biped, candle; many critters
   are painted as their own species, mobcritters.ts) with their own
   colours and features. Four frames each (FRAMES): a stride or a wing beat, plus
   a hurt frame (HURT) for hitstun: eyes squeezed shut, mouth open, body
   recoiling, like a MapleStory mob's hit1. The walkers' plans also paint
   a 4-beat idle (IDLE on) for standing still: a look round, a blink.
   Facing right (drawMob mirrors them), feet on the bottom row, inside
   a w x h box that is also the enemy's hitbox (config.ts uses mobSize).
   Painters only record rectangles, so they run headless in tests;
   sprites.ts bakes them into canvases.
   ============================================================ */

import { VARIANT_ART } from './variantart';
import { badger, bat, bee, bird, blossom, doll, dragon, fox, frog, golem, grandfatherClock, hedgehog, horned, manta, mole, moth, mouse, otter, rabbit, shroom, snowman, teddy, whelp, type Pose } from './mobcritters';

export type MobPaint = (x: number, y: number, col: string, w?: number, h?: number) => void;

export interface Look {
  w: number; h: number;
  /** body, shade, light/belly, eye, accent */
  c: string; d: string; l: string; e: string; a: string;
}
/** A body plan's painter, tagged with which plan it is and its features (the
 *  death painters in mobdeath.ts draw the same body dying). */
export type PlanKind = 'quad' | 'bug' | 'hopper' | 'flier' | 'blob' | 'biped' | 'bloom' | 'candle';
export type Feats = Record<string, boolean | undefined>;
type Plan = ((p: MobPaint, f: number, L: Look) => void) & { kind: PlanKind; feat: Feats };
const plan = (kind: PlanKind, feat: Feats, paint: (p: MobPaint, f: number, L: Look) => void): Plan =>
  Object.assign(paint, { kind, feat });
export const OUT = '#141018';
/** A crumb of cheese, as a rat nibbles it. */
const CRUMB = '#f0d060';
/** Frames in each painted enemy's cycle, and the frame index of the hurt pose (shown during hitstun). */
export const FRAMES = 4, HURT = FRAMES;
/** The first idle frame's index, and how many idle frames a plan paints. */
export const IDLE = HURT + 1, IDLE_FRAMES = 4;
/** The body plans that paint an idle (the walkers'; fliers and floaters keep moving). */
export const IDLE_PLANS: readonly PlanKind[] = ['quad', 'bug', 'hopper', 'biped', 'bloom'];
/** The jump frame's index (rising and falling alike), and the plans that paint one. */
export const JUMP = IDLE + IDLE_FRAMES;
export const JUMP_PLANS: readonly PlanKind[] = ['hopper', 'quad'];
/** The first attack frame's index, and how many: the wind-up, the strike and
 *  the recovery (#889). Painted for every enemy, baked only for those with an
 *  attack (MobType.attack). */
export const ATK = JUMP + 1, ATK_FRAMES = 3;
/** Which beat of its attack frame f0 is (0-2), or -1 if it isn't an attack frame. */
const atkBeat = (f0: number): number => (f0 >= ATK ? f0 - ATK : -1);
/** Does this enemy's sheet carry idle frames, and a jump frame? Its plan
 *  decides, or a bouncing blob (it hops like a hopper). */
export const paintsIdle = (name: string): boolean => IDLE_PLANS.includes(MOB_ART[name].plan.kind) || !!MOB_ART[name].plan.feat.bounce;
export const paintsJump = (name: string): boolean => JUMP_PLANS.includes(MOB_ART[name].plan.kind) || !!MOB_ART[name].plan.feat.bounce;
/** Which beat of the idle frame f0 is (0-3), or -1 if it isn't an idle frame. */
const idleBeat = (f0: number): number => (f0 >= IDLE ? f0 - IDLE : -1);

/** An eye: open (sz x sz of the eye colour), or squeezed shut into a dark dash when hurt. */
export function eye(p: MobPaint, x: number, y: number, L: Look, hurt: boolean, sz = 1): void {
  if (!hurt) { p(x, y, L.e, sz, sz); if (sz > 1) p(x, y, '#ffffff'); return; } // a glint
  p(x - (sz > 1 ? 0 : 1), y + sz - 1, OUT, Math.max(2, sz), 1);
  p(x + Math.max(1, sz) - 1, y + sz - 2, OUT); // the outer corner pinched up
}

/** An eye closed for a blink: a 1px eye shows its lid, a bigger one a dark line along its bottom. */
export function blink(p: MobPaint, x: number, y: number, L: Look, sz = 1): void {
  if (sz > 1) p(x, y + sz - 1, OUT, sz, 1); else p(x, y, L.d);
}
/** An eye, open, or (shut) mid-blink. */
const lookEye = (p: MobPaint, x: number, y: number, L: Look, shut: boolean, sz = 1): void =>
  shut ? blink(p, x, y, L, sz) : eye(p, x, y, L, false, sz);

/** A filled oval with a 1px outline. */
export function oval(p: MobPaint, x0: number, y0: number, w: number, h: number, fill: string, out = OUT): void {
  const cx = x0 + w / 2, cy = y0 + h / 2, rx = w / 2, ry = h / 2;
  for (let y = 0; y < h; y++) {
    const t = (y + 0.5 - h / 2) / ry, half = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    if (half <= 0) continue;
    p(Math.round(cx - half), y0 + y, out, half * 2, 1);
    if (half > 1) p(Math.round(cx - half) + 1, y0 + y, fill, half * 2 - 2, 1);
  }
  void cy;
}
/** A box with a 1px outline. */
export function box(p: MobPaint, x: number, y: number, w: number, h: number, fill: string, out = OUT): void {
  p(x, y, out, w, h); if (w > 2 && h > 2) p(x + 1, y + 1, fill, w - 2, h - 2);
}

/* ---------------- body plans ---------------- */
/** Four legs, a long body and a head up front. Features: horns, ears, tail, mane, gnaw (its
 *  own idle: it nibbles a crumb held at its snout, head bobbing, then gulps it and flicks its tail),
 *  twitch (its own idle: wary, it flicks one ear flat, then the other, swishes its tail up, then blinks). */
const quad = (feat: { horns?: boolean; ears?: boolean; tail?: boolean; snout?: boolean; key?: boolean; gnaw?: boolean; twitch?: boolean }): Plan => plan('quad', feat, (p, f0, L) => {
  // a 4-step gait: one diagonal pair forward, passing (body up), the other pair, passing.
  // Idle, square on all four feet: it lowers its head to sniff, blinks, looks up and flicks its tail.
  // Its jump frame (rising and falling alike) is a leap: body up off the ground, front legs
  // tucked up under the chest, hind legs stretched out behind, head raised, tail streaming.
  const hurt = f0 === HURT, idle = idleBeat(f0), air = f0 === JUMP, f = hurt || idle >= 0 || air ? 0 : f0 % 2;
  const { w, h } = L, legH = 4, by = Math.round(h * 0.38), bh = h - legH - by + 1, up = air ? 2 : f;
  for (const [i, lx] of [3, 6, w - 10, w - 7].entries()) {
    if (air) { leapLeg(p, L, lx + (i % 2 ? 1 : -1), h - legH - 1 - up, i < 2); continue; }
    // diagonal pairs step together; hurt, the legs brace apart (back legs back, front legs forward)
    const s = hurt ? (i < 2 ? -1 : 1) : idle >= 0 || f ? 0 : (i % 2 === 0) === (f0 === 0) ? 0 : 1;
    box(p, lx + s, h - legH - 1, 3, legH + 1, L.d);
    p(lx + s + 1, h - 2, OUT); // a hoof
  }
  oval(p, 1, by - up, w - 6, bh, L.c);
  p(4, by + bh - 3 - up, L.l, w - 12, 1);
  // hurt: the head jerks back and up; leaping, it stretches up and forward
  const sniff = idle < 0 ? 0 : feat.gnaw ? [1, 0, 1, 0][idle] : feat.twitch ? 0 : idle === 1 || idle === 2 ? 1 : 0;
  const hx = w - 8 - (hurt ? 1 : 0), hy = Math.max(4, by - 4) - up - (hurt || air ? 1 : 0) + sniff;
  box(p, hx, hy, 7, 6, L.c);
  if (feat.snout) { box(p, hx + 5, hy + 2, 3, 3, L.l); p(hx + 6, hy + 3, L.d); } // with a nostril
  if (feat.gnaw && idle >= 0 && idle < 3) { p(hx + 6, hy + 4, OUT, 2, 2); p(hx + 6, hy + 4, CRUMB); } // a crumb held to its mouth
  if (idle >= 0) lookEye(p, hx + 4, hy + 2, L, idle === (feat.twitch ? 3 : 2)); else eye(p, hx + 4, hy + 2, L, hurt);
  if (hurt) p(hx + 5, hy + 4, OUT, 2, 1); // a yelp
  if (feat.horns) { p(hx + 1, hy - 2, L.a, 2, 2); p(hx, hy - 3, L.a, 1, 1); p(hx + 4, hy - 2, L.a, 1, 2); }
  if (feat.ears) {
    const back = air ? 1 : 0; // swept back by the leap
    for (const [i, ex] of [hx + 1 - back, hx + 4 - back].entries()) {
      const flat = feat.twitch && idle === i; // flicked flat back against its head
      if (flat) { p(ex - 1, hy - 2, OUT, 3, 2); p(ex - 1, hy - 1, L.a, 2, 1); }
      else { p(ex, hy - 3, OUT, 2, 3); p(ex, hy - 2, L.a, 1, 2); }
    }
  }
  if (feat.tail) { // wagging; leaping, it streams out level behind
    if (air) p(0, by - up, L.a, 3, 2);
    else p(0, by - 1 - up + (f0 === 1 || (idle === 3 && !feat.twitch) ? 1 : 0) - (feat.twitch && idle === 2 ? 1 : 0), L.a, 2, 3);
  }
  if (feat.key) { // a wind-up key in its back: the shaft, then the two bows
    const kx = Math.floor((w - 6) / 2);
    p(kx, by - 1 - up, OUT); p(kx - 2, by - 3 - up, L.a, 2, 2); p(kx + 1, by - 3 - up, L.a, 2, 2);
  }
});
/** A quad's leg mid-leap, from the hip at (x, y) down: a hind leg (back)
 *  stretches out behind, a front leg folds at the knee under the chest.
 *  Painted a row at a time, each row two pixels of the leg's colour between
 *  outline pixels, slid by that row's offset; the last row is the hoof. */
const LEAP_LEG = { back: [0, 0, -1, -2, -3], front: [0, 0, 1, 1, 0] };
function leapLeg(p: MobPaint, L: Look, x: number, y: number, back: boolean): void {
  const offs = back ? LEAP_LEG.back : LEAP_LEG.front;
  offs.forEach((o, r) => {
    p(x + o, y + r, OUT, 4, 1);
    if (r < offs.length - 1) p(x + o + 1, y + r, L.d, 2, 1);
  });
}

/** Low and wide on many legs: a shell or carapace with a shine. Features:
 *  spikes, and an idle of its own: bore (it digs its head into the ground,
 *  flicking shavings up, then lifts it and blinks), hide (it hunkers down flat
 *  as a stone, tucks its head in, then peeks out), yawn (it rears its head
 *  up and yawns, eyes shut, then settles), bubble (playful, it blows a
 *  bubble that swells and floats up off its mouth, then pops, and it blinks),
 *  wash (tidy, it lifts a front leg to its face and rubs it, eyes shut, then
 *  sets it down) or gleam (vain, it lifts its chin while a glint runs along
 *  its spikes from tail to head, then blinks). */
const bug = (feat: { spikes?: boolean; bore?: boolean; hide?: boolean; yawn?: boolean; bubble?: boolean; wash?: boolean; gleam?: boolean }): Plan => plan('bug', feat, (p, f0, L) => {
  // the legs scuttle every frame; the head bobs on every other.
  // Idle, its legs still: it dips its head, blinks, then taps a front foot.
  const hurt = f0 === HURT, idle = idleBeat(f0), f = hurt || idle >= 0 ? 0 : f0 % 2, { w, h } = L;
  const own = feat.bore || feat.hide || feat.yawn || feat.bubble || feat.wash || feat.gleam;
  const dip = feat.bore || feat.hide ? [0, 1, 2, 0][idle] : feat.yawn ? [0, -1, -2, 0][idle] : feat.wash ? [0, 1, 1, 0][idle] : feat.gleam ? [0, -1, -1, 0][idle] : !own && (idle === 1 || idle === 2) ? 1 : 0;
  const washing = feat.wash && (idle === 1 || idle === 2); // its front leg is up at its face
  const nod = idle >= 0 ? dip : !hurt && f0 >= 2 ? 1 : 0;
  const low = feat.hide && idle >= 0 ? [0, 1, 2, 1][idle] : 0; // hunkered down, its shell flattened over its legs
  const shutBeat = feat.bore || feat.bubble || feat.gleam ? 3 : 2;
  // hurt: the legs splay out flat and the head rears up a pixel
  for (let i = 0; i < 3; i++) {
    const lx = 3 + i * Math.floor((w - 8) / 2) + (hurt ? i - 1 : (i + f) % 2), tap = idle === 3 && i === 2 && !own ? 1 : 0;
    if (washing && i === 2) continue; // painted raised, over its face
    if (hurt) { p(lx, h - 2, OUT, 1, 2); p(lx + (i < 1 ? -1 : 1), h - 1, OUT, 1, 1); }
    else { p(lx, h - 3 - tap, OUT, 1, 3); p(lx + 1, h - 1 - tap, OUT, 1, 1); }
  }
  oval(p, 0, 1 + low, w - 3, h - 3, L.c);
  p(3, 3 + low, L.l, Math.max(2, Math.floor(w / 3)), 1);
  p(2, h - 5 + low, L.d, w - 7, 1);
  // the shell's seam down the middle, and a row of dots along the side
  p(Math.floor((w - 3) / 2), 2 + low, L.d, 1, h - 7);
  for (let x = 3; x < w - 7; x += 3) p(x, h - 6 + low, L.l);
  const ry = h - 8 - (hurt ? 1 : 0) + nod;
  box(p, w - 5, ry, 5, 5, L.d);
  if (idle >= 0) lookEye(p, w - 2, ry + 1, L, idle === shutBeat); else eye(p, w - 2, ry + 1, L, hurt);
  if (hurt || (feat.yawn && idle === 1)) p(w - 3, ry + 3, OUT, 2, 1);
  if (feat.yawn && idle === 2) { p(w - 4, ry + 2, OUT, 3, 3); p(w - 3, ry + 3, L.l); } // its jaw wide in the yawn
  if (feat.bore && idle === 2) { p(w - 4, ry - 2, L.a); p(w - 1, ry - 3, L.a); p(w - 2, ry - 1, L.a); } // shavings flicked up as it digs
  if (washing) { const up = idle === 2 ? 1 : 0; p(w - 6, ry + 2 - up, OUT, 1, h - 3 - ry); p(w - 5, ry + 1 - up, OUT, 2, 1); } // the foreleg up against the shell, its foot rubbing its face
  if (feat.spikes) for (let x = 3; x < w - 5; x += 3) p(x, low, L.a, 1, 2);
  if (feat.gleam && idle >= 0 && idle < 3) { // the glint, one spike further forward each beat
    const n = Math.ceil((w - 8) / 3), k = Math.min(n - 1, Math.round(idle * (n - 1) / 2));
    p(3 + k * 3, low, '#ffffff');
  }
  if (feat.bubble && idle >= 0 && idle < 3) { // a bubble at its mouth, swelling, then floating up
    const [bx, by, bs] = [[w - 2, ry + 2, 2], [w - 3, ry - 1, 3], [w - 3, ry - 4, 3]][idle];
    p(bx, by, L.l, bs, bs); if (bs === 3) p(bx + 1, by + 1, L.c); else p(bx, by, '#ffffff');
  }
  if (feat.bubble && idle === 3) { p(w - 4, ry - 5, L.l); p(w - 1, ry - 5, L.l); p(w - 3, ry - 6, L.l); } // popped
});

/** A body between two wings that beat up and down. Features: beak, stripes, antennae, gears. */
const flier = (feat: { beak?: boolean; stripes?: boolean; antennae?: boolean; gear?: boolean }): Plan => plan('flier', feat, (p, f0, L) => {
  // hurt: wings flung up in the V, head knocked back a pixel
  // wings up, level, down, level
  const hurt = f0 === HURT, f = hurt ? 0 : f0;
  const { w, h } = L, cx = Math.floor(w / 2), by = Math.floor(h / 2) - 2;
  // wings: raised in a V, or swept down
  for (const side of [-1, 1]) {
    for (let i = 0; i < cx - 2; i++) {
      const x = side < 0 ? cx - 3 - i : cx + 2 + i;
      const y = f === 2 ? by + 1 + Math.floor(i / 2) : f % 2 ? by : by - Math.floor(i / 1.5);
      p(x, y, OUT, 1, 4); p(x, y + 1, i % 3 === 2 ? L.l : i >= cx - 4 ? L.d : L.a, 1, 2); // the tips darker
    }
  }
  oval(p, cx - 4, by - 1, 9, 7, L.c);
  if (feat.stripes) { p(cx - 2, by, OUT, 1, 5); p(cx + 1, by, OUT, 1, 5); }
  if (feat.gear) { p(cx - 1, by + 1, L.l, 3, 3); p(cx, by + 2, OUT); }
  const hx = cx + 3 - (hurt ? 1 : 0);
  box(p, hx, by - 3, 4, 4, L.c);
  eye(p, hx + 2, by - 2, L, hurt);
  if (feat.beak) { if (hurt) { p(hx + 4, by - 2, L.d, 2, 1); p(hx + 4, by, L.d, 2, 1); } else p(cx + 7, by - 1, L.d, 2, 1); }
  else if (hurt) p(hx + 3, by - 1, OUT, 2, 1);
  if (feat.antennae) { p(cx + 4, by - 6, OUT, 1, 3); p(cx + 6, by - 6, OUT, 1, 3); }
  p(cx - 1, h - 2, OUT, 3, 1); // tail or stinger
});

/** A round floating or oozing body. Features: tentacles, drips, sparkle, hood;
 *  bounce makes it a see-through slime that hops (see bouncer). */
const blob = (feat: { tentacles?: boolean; drip?: boolean; sparkle?: boolean; hood?: boolean; spots?: boolean; bounce?: boolean; leaf?: boolean; vine?: boolean; motes?: boolean; doze?: boolean; burp?: boolean; tumble?: boolean; waggle?: boolean; dream?: boolean }): Plan => plan('blob', feat, (p, f0, L) => {
  if (feat.bounce) { bouncer(p, f0, L, feat); return; }
  // hurt: eyes screwed shut, mouth open (the body keeps its natural height)
  // drips and tentacles at half the rate of the sparkle
  const hurt = f0 === HURT, f = hurt ? 1 : f0 >> 1, tw = hurt ? 1 : f0;
  const { w, h } = L, bh = h - (feat.tentacles ? 5 : 2), squash = !hurt && feat.drip ? f : 0;
  oval(p, 0, squash, w, bh - squash, L.c);
  p(3, 2 + squash, L.l, 3, 2); p(7, 2 + squash, L.l); // a shine, and a glint beside it
  if (feat.spots) { p(w - 6, 3, L.a, 2, 2); p(4, bh - 5, L.a, 2, 1); }
  const ey = Math.floor(bh / 2);
  eye(p, w - 6, ey, L, hurt, 2); eye(p, w - 10, ey, L, hurt, 2);
  if (hurt) p(w - 8, ey + 3, OUT, 2, 2);
  if (feat.hood) { p(1, 0, L.d, w - 2, 2); }
  if (feat.tentacles) for (let i = 0; i < 4; i++) { const x = 2 + i * Math.floor((w - 4) / 4); p(x + ((i + tw) % 2), bh, L.d, 1, 4); p(x + ((i + tw + 1) % 2), h - 1, L.a); }
  if (feat.drip) { p(2, h - 2, L.d, w - 4, 2); }
  if (feat.sparkle) { const s = tw % 2; p(w - 2 - s, 0, L.a); p(1 + s, bh - 2, L.a); }
});

/** A bouncing slime (#714): a see-through jelly (its body and core colours
 *  carry alpha) that squashes and stretches as it hops. Its body fills the
 *  cell's width at rest with two rows of headroom; squashed it drops two more,
 *  stretched (in the air) it is narrower and reaches the top.
 *  Walk: squash, rest, stretch, rest. Hurt: squashed flat, eyes shut, mouth
 *  open. Features: a leaf caught inside it, a vine wound round it, glowing
 *  motes rising through its core, spots on its skin, or a drip of goo sliding
 *  down its back. Idle: a slow wobble, blinking on beat 2, unless it has its
 *  own: doze (it sags lower as its eyes droop shut, then jolts awake), burp
 *  (it swells, then lets a bubble out of its top with a contented blink),
 *  tumble (it watches the leaf inside it tumble along, then blinks), waggle
 *  (it waggles the sprout on its head side to side, then blinks) or dream (it
 *  watches a mote float up and out of its top). */
type BounceShape = 'rest' | 'sag' | 'swell' | 'squash' | 'stretch';
const BOUNCE_TOP: Record<BounceShape, number> = { rest: 2, sag: 3, swell: 1, squash: 4, stretch: 0 };
const BOUNCE_WALK: readonly BounceShape[] = ['squash', 'rest', 'stretch', 'rest'];
/** A slime's shape on beat 0-3 of its idle. */
function bounceIdleShape(beat: number, feat: Feats): BounceShape {
  if (feat.doze) return (['rest', 'sag', 'squash', 'rest'] as const)[beat];
  if (feat.burp) return beat === 1 ? 'swell' : 'rest';
  if (feat.dream) return 'rest';
  return beat % 2 ? 'sag' : 'rest';
}
/** How a slime's eyes sit on beat 0-3 of its idle: shut for a blink, half-lidded, or glancing up or down. */
function bounceIdleEyes(beat: number, feat: Feats): { shut: boolean; lid: boolean; dy: number } {
  if (feat.doze) return { shut: beat === 2, lid: beat === 1, dy: 0 };
  if (feat.tumble) return { shut: beat === 3, lid: false, dy: beat === 1 || beat === 2 ? 1 : 0 };
  if (feat.waggle) return { shut: beat === 3, lid: false, dy: 0 };
  if (feat.dream) return { shut: false, lid: false, dy: beat >= 2 ? -1 : 0 };
  return { shut: beat === 2, lid: false, dy: 0 };
}
function bouncer(p: MobPaint, f0: number, L: Look, feat: Feats): void {
  const hurt = f0 === HURT, idle = idleBeat(f0), { w, h } = L;
  const shape = hurt ? 'squash' : f0 === JUMP ? 'stretch' : idle >= 0 ? bounceIdleShape(idle, feat) : BOUNCE_WALK[f0];
  const top = BOUNCE_TOP[shape], inset = shape === 'stretch' ? 2 : 0;
  const bw = w - inset * 2, bh = h - top;
  oval(p, inset, top, bw, bh, L.c);
  oval(p, inset + 3, top + Math.floor(bh / 2), bw - 6, Math.ceil(bh / 2) - 1, L.d, L.d); // the denser core, settled low
  if (feat.leaf) { // a leaf caught inside; idling, it tumbles along and back
    const roll = feat.tumble && idle >= 0 ? [0, 1, 2, 1][idle] : 0, lx = inset + 4 + roll;
    if (roll === 1) { p(lx, h - 4, L.a, 2, 1); p(lx + 2, h - 5, L.a); } // tipped on its end
    else if (roll === 2) { p(lx, h - 4, L.a, 3, 1); p(lx + 1, h - 3, L.a); } // upside down
    else { p(lx, h - 4, L.a, 3, 1); p(lx + 1, h - 5, L.a); }
  }
  if (feat.vine) { // a vine wound round it, a leaf sprouting from the top; idling, the sprout waggles
    for (let x = 1; x < bw - 1; x++) p(inset + x, top + 2 + Math.floor((x * (bh - 4)) / bw), L.a);
    const lean = feat.waggle && idle >= 0 ? [0, -1, 1, 0][idle] : 0, sx = inset + bw - 4;
    if (lean < 0) { p(sx - 2, top - 1, L.a, 2, 1); p(sx - 1, top, L.a); }
    else if (lean > 0) { p(sx + 1, top - 1, L.a, 2, 1); p(sx, top, L.a); }
    else { p(sx - 1, top, L.a, 2, 1); p(sx, top + 1, L.a); }
  }
  if (feat.motes) { // two glowing motes rising through the core in turn, clear of the face
    const k = f0 % 2;
    if (feat.dream && idle >= 0) p(inset + Math.floor(bw / 2), top + [bh - 3, bh - 5, 2, -1][idle], L.a); // one floats up between its eyes and out
    else p(inset + 4, top + bh - 3 - k, L.a);
    p(inset + bw - 4, top + bh - 2 - (1 - k), L.a);
  }
  if (feat.spots) { p(inset + 5, top + 2, L.a, 2, 1); p(inset + 3, top + bh - 4, L.a, 2, 1); }
  if (feat.drip) { // a bead of goo sliding down its back, a pixel lower each frame
    const k = hurt || idle >= 0 ? 1 : f0 % 4;
    p(inset, top + Math.floor(bh / 2) - 1 + k, L.a, 1, 2);
  }
  if (feat.burp && idle === 2) { const bx = inset + Math.floor(bw / 2) - 1; p(bx, 0, L.l, 2, 1); p(bx, 1, L.c, 2, 1); } // a bubble breaking free of its top
  if (feat.burp && idle === 3) { const bx = inset + Math.floor(bw / 2) - 1; p(bx - 1, 0, L.l); p(bx + 2, 0, L.l); } // the bubble popped
  p(inset + 2, top + 2, L.l, 2, 1); p(inset + 2, top + 3, L.l); // a shine
  const look = idle >= 0 ? bounceIdleEyes(idle, feat) : { shut: false, lid: false, dy: 0 };
  const ey = top + Math.floor(bh / 2) - 2 + look.dy, ex = inset + bw - 6;
  for (const x of [ex, ex - 4]) {
    if (idle >= 0) lookEye(p, x, ey, L, look.shut, 2); else eye(p, x, ey, L, hurt, 2);
    if (look.lid) p(x, ey, L.d, 2, 1); // a heavy lid drooping over the top half
  }
  if (hurt) p(ex - 2, ey + 3, OUT, 2, 2);
}

/** Upright on two legs. Features: cap (mushroom), helm, key (wind-up), crystal, rocky, arms,
 *  ears (a bear's, round), studs (built of toy bricks), strings (a marionette's, up to its
 *  head and hands), joints (a wooden puppet's: pegged elbows and knees, a hinged jaw, a peg
 *  on its crown), hair (a reflection's: the archer's mop and scarf), comet (a blazing crown
 *  trailing back off its head), scratch (its own idle: it scratches its head,
 *  eyes shut in bliss, then settles), wobble (its own idle: its head slips
 *  a pixel, then two, and it blinks in relief as it settles back), wave (its
 *  own idle: it waves its near hand overhead), tap (its own idle: arms folded,
 *  it glares and taps its foot), gaze (its own idle: it looks up at the sky,
 *  then blinks), salute (its own idle: it snaps its near hand to its brow,
 *  holds it, then lowers it with a blink), crack (its own idle: it cracks
 *  its neck to one side, then the other, and its eye slit flares), sway (its
 *  own idle, for a capped one: content, it sways its cap one way, then the
 *  other, eyes squeezed shut, then settles), thump (its
 *  own idle: proud, it thumps its chest with one fist, then the other, then
 *  blinks), shrug (its own idle: it heaves its shoulders up, its head sinking
 *  between them, holds, then drops them with a blink), bow (its own idle, for
 *  a marionette: showy, it flourishes its near hand up on its string, bows low,
 *  then rises with a blink), chatter (its own idle, for a puppet: its hinged
 *  jaw clacks open and shut, twice, as it glances about, then it blinks). */
const biped = (feat: { cap?: boolean; helm?: boolean; key?: boolean; crystal?: boolean; rocky?: boolean; arms?: boolean; ears?: boolean; studs?: boolean; strings?: boolean; joints?: boolean; hair?: boolean; comet?: boolean; scratch?: boolean; wobble?: boolean; wave?: boolean; tap?: boolean; gaze?: boolean; salute?: boolean; crack?: boolean; sway?: boolean; thump?: boolean; shrug?: boolean; bow?: boolean; chatter?: boolean; nod?: boolean; dust?: boolean; march?: boolean; rundown?: boolean }): Plan => plan('biped', feat, (p, f0, L) => {
  // hurt: legs braced apart, head knocked back, arms flung up. Walking:
  // together, one stride, together, the other stride. Idle, feet together:
  // it glances back, blinks, then sinks a pixel on the out-breath, unless it
  // has its own (a guard nods off and jolts awake, a sentinel brushes dust off
  // its chest, a wind-up soldier marches in place or runs down and is rewound).
  // Its attack (#889), by its kit: a cap puffs out spores (squashed down,
  // then flung up); arms slam (raised overhead, then down at the ground); a
  // key-wound soldier jabs (crouched, winding, then a fist thrown forward).
  const hurt = f0 === HURT, atk = atkBeat(f0), idle = atk >= 0 ? -1 : idleBeat(f0), f = hurt || idle >= 0 || atk >= 0 ? 0 : [0, 1, 0, -1][f0];
  const own = feat.wobble || feat.wave || feat.tap || feat.gaze || feat.salute || feat.crack || feat.sway || feat.thump || feat.shrug || feat.bow || feat.chatter || feat.nod || feat.dust || feat.march || feat.rundown;
  const shutBeat = feat.wobble || feat.gaze || feat.salute || feat.dust || feat.thump || feat.shrug || feat.bow || feat.chatter ? 3 : feat.tap || feat.crack || feat.march || feat.sway ? -1 : 2;
  const glance = (idle === 1 && !own) || (feat.chatter && idle === 2) ? -1 : 0, shut = (idle >= 0 && idle === shutBeat) || (atk === 0 && !!feat.cap);
  const tap = feat.tap && idle % 2 === 1 ? 1 : feat.march && idle % 2 === 1 ? 2 : 0, lift = feat.march && idle % 2 === 0 ? 2 : 0, gaze = feat.gaze && (idle === 1 || idle === 2) ? 1 : 0;
  const slip = idle < 0 ? 0 : feat.wobble ? [0, -1, -2, 0][idle] : feat.bow ? [0, 0, 1, 0][idle] : feat.crack ? [0, -1, 1, 0][idle] : 0;
  const flare = feat.crack && idle === 3, wide = feat.nod && idle === 3; // its eye snapping wide as it jolts awake
  const neck = idle < 0 ? 0 : feat.crack ? [0, 1, 1, 0][idle] : feat.nod ? [0, 1, 2, 0][idle] : feat.shrug ? [0, 1, 1, 0][idle] : feat.bow ? [0, 0, 2, 0][idle] : feat.rundown ? [0, 0, 1, 0][idle] : 0; // the head dips
  const idleSink = feat.rundown ? [0, 1, 2, 0][idle] : feat.bow ? [0, 0, 1, 0][idle] : feat.nod || feat.march ? 0 : idle === 3 ? 1 : 0; // a run-down soldier slumps, then pops back up
  const sink = idle >= 0 ? idleSink : atk === 0 ? 2 : atk > 0 ? 1 : 0;
  const { w, h } = L, legH = 4, tx = Math.floor(w * 0.2), tw = w - tx * 2, ty = Math.floor(h * 0.35) + sink;
  const spread = hurt ? 1 : 0;
  box(p, tx + 1 + f - spread, h - legH - 1 - lift, 3, legH + 1, L.d); box(p, tx + tw - 4 - f + spread, h - legH - 1 - tap, 3, legH + 1, L.d); // a foot taps, or lifts marching in place
  if (feat.cap) {
    box(p, tx + 1, ty, tw - 2, h - legH - ty, L.l);
    const cy = (hurt ? 1 : 0) + (atk === 1 ? 0 : sink), sx = feat.sway && idle >= 0 ? [0, -1, 1, 0][idle] : 0; // the cap swaying
    oval(p, Math.max(0, sx), cy, w - Math.abs(sx), ty + 3 - cy, L.c); // kept inside its box, tipped toward the sway p(3 + sx, 2 + sink, L.a, 2, 2); p(w - 7 + sx, 1 + spread + sink, L.a, 2, 2); p(Math.floor(w / 2) + sx, 3 + sink, L.a, 2, 1);
    if (atk === 1) for (const [sx, sy] of [[1, ty + 4], [w - 3, ty + 3], [2, ty + 7], [w - 2, ty + 7]]) p(sx, sy, L.l, 2, 2); // spores puffing from under its cap
    const squeeze = !!feat.sway && (idle === 1 || idle === 2); // eyes squeezed shut, content
    if (idle >= 0 || shut) { lookEye(p, tx + tw - 6 + glance + sx, ty + 4, L, shut || squeeze, 2); lookEye(p, tx + 3 + glance + sx, ty + 4, L, shut || squeeze, 2); }
    else { eye(p, tx + tw - 6, ty + 4, L, hurt, 2); eye(p, tx + 3, ty + 4, L, hurt, 2); }
    if (hurt) p(tx + Math.floor(tw / 2) - 1, ty + 7, OUT, 2, 2);
    return;
  }
  box(p, tx, ty, tw, h - legH - ty, L.c);
  p(tx + 1, ty + 1, L.l, 2, h - legH - ty - 2);
  p(tx + 1, h - legH - 3, L.d, tw - 2, 1); p(tx + Math.floor(tw / 2), h - legH - 3, L.a); // a belt and its buckle
  if (feat.arms) {
    if (hurt) { box(p, tx - 3, ty - 3, 3, 6, L.d); box(p, tx + tw, ty - 3, 3, 6, L.d); }
    else if (atk === 0) { box(p, tx - 2, Math.max(0, ty - 8), 3, 8, L.d); box(p, tx + tw - 1, Math.max(0, ty - 8), 3, 8, L.d); } // raised overhead
    else if (atk === 1) { box(p, tx - 3, h - legH - 4, 3, 6, L.d); box(p, tx + tw, h - legH - 4, 3, 6, L.d); } // down on the ground
    else if (feat.wave && idle >= 0 && idle < 3) { box(p, tx - 3, ty + 2, 3, 6, L.d); box(p, tx + tw - 1 + (idle === 1 ? 1 : 0), Math.max(0, ty - 8), 3, 8, L.d); } // its near hand up, waving
    else if (feat.tap && idle >= 0) { box(p, tx - 1, ty + 2, tw + 2, 3, L.d); p(tx, ty + 3, L.c, tw, 1); } // arms folded across its chest
    else if (feat.salute && idle >= 0 && idle < 3) { box(p, tx - 3, ty + 2, 3, 6, L.d); box(p, tx + tw - 1, ty - 5, 3, 8, L.d); } // its near arm up, bent to its brow
    else if (feat.dust && idle >= 0 && idle < 3) { box(p, tx - 3, ty + 2, 3, 6, L.d); box(p, tx + tw - 1, ty + 2, 3, 5, L.d); box(p, tx + 3, ty + 4 + (idle === 1 ? 2 : 0), tw - 2, 3, L.d); } // its near arm bent, the forearm brushing down its chest
    else if (feat.scratch && idle >= 0 && idle < 3) { box(p, tx - 3, ty + 2, 3, 6, L.d); box(p, tx + tw - 1, ty - 6 + (idle === 1 ? 0 : 1), 3, 7, L.d); } // its near paw up, scratching its head
    else if (feat.thump && idle >= 0 && idle < 3) { // one fist bent in against its chest: the near one, the far one, the near one
      if (idle === 1) { box(p, tx - 3, ty + 2, 3, 4, L.d); box(p, tx - 1, ty + 3, 4, 3, L.d); box(p, tx + 2, ty + 2, 4, 4, L.d); box(p, tx + tw, ty + 3, 3, 6, L.d); }
      else { box(p, tx - 3, ty + 2, 3, 6, L.d); box(p, tx + tw, ty + 2, 3, 4, L.d); box(p, tx + tw - 3, ty + 3, 4, 3, L.d); box(p, tx + tw - 6, ty + 2, 4, 4, L.d); }
    }
    else if (feat.bow && idle === 1) { box(p, tx - 3, ty + 2, 3, 6, L.d); box(p, tx + tw, ty - 5, 3, 7, L.d); } // its near hand flourished up
    else if (feat.shrug && (idle === 1 || idle === 2)) { box(p, tx - 3, ty, 3, 6, L.d); box(p, tx + tw, ty + 1, 3, 6, L.d); } // its shoulders heaved up
    else { box(p, tx - 3, ty + 2 + f, 3, 6, L.d); box(p, tx + tw, ty + 2 - f + 1, 3, 6, L.d); }
  }
  const hw = Math.min(tw, 8), hx = tx + Math.floor((tw - hw) / 2) + 1 - spread + slip;
  box(p, hx, ty - 6 + neck, hw, 7, feat.helm ? L.d : L.c);
  if (hurt) { eye(p, hx + hw - 3, ty - 4, L, true, 2); p(hx + hw - 3, ty - 1, OUT, 2, 1); }
  else if (shut) p(hx + hw - 3, ty - 4 + neck + (feat.helm ? 0 : 1), OUT, 2, 1);
  else if (wide) p(hx + hw - 3, ty - 5 + neck, L.e, 2, 2);
  else if (flare) { p(hx + hw - 4, ty - 4, L.e, 3, 1); p(hx + hw - 3, ty - 5, L.e, 2, 1); } // the eye slit flaring up
  else p(hx + hw - 3 + glance, ty - 4 - gaze + neck, L.e, 2, feat.helm ? 1 : 2);
  if (feat.helm) { p(hx + 1, ty - 7 + neck, L.a, hw - 2, 1); p(hx + Math.floor(hw / 2) - 1, Math.max(0, ty - 8 + neck), L.a, 2, 1); } // its rim, and the crest's knob (if the box has room)
  if (feat.dust && (idle === 1 || idle === 2)) { p(tx + tw + 1, ty + 3 - idle, L.l); p(tx + tw + idle, ty + 1, L.l); } // dust puffing off its chest
  if (feat.salute && idle >= 0 && idle < 3) box(p, hx + hw - 3, ty - 7, 4, 3, L.d); // its hand flat across its brow
  if (feat.key) {
    // its key, over its arm in a narrow box (turned flat as it winds up for a jab)
    const flat = atk === 0 || (feat.march && idle % 2 === 1) || (feat.rundown && idle === 3); // turned flat: winding up, or turning
    if (flat) { p(tx - 2, ty + 3, L.a, 2, 1); box(p, Math.max(0, tx - 4), ty + 2, 4, 3, L.a); }
    else { p(tx - 2, ty + 3, L.a, 2, 1); box(p, Math.max(0, tx - 4), ty + 1 + f, 3, 5, L.a); }
    if (atk === 1 && !feat.arms) { box(p, tx + tw - 1, ty + 3, w - tx - tw + 1, 4, L.d); p(w - 3, ty + 4, L.a, 2, 2); } // the jab: a fist thrown forward
  }
  if (feat.crystal) { p(hx + 1, ty - 8, L.a, 2, 2); p(hx + hw - 3, ty - 8, L.a, 2, 2); p(tx + tw - 3, ty + 2, L.a, 2, 3); }
  if (feat.rocky) { p(tx + 3, ty + 3, L.d, 2, 1); p(tx + tw - 4, ty + 6, L.d, 2, 1); p(tx + 2, ty + 8, L.a, 2, 1); }
  if (feat.ears) { box(p, hx - 1, ty - 8, 3, 3, L.c); box(p, hx + hw - 2, ty - 8, 3, 3, L.c); p(hx, ty - 7, L.a); p(hx + hw - 1, ty - 7, L.a); }
  if (feat.studs) { // studs on its head, and its body stacked from bricks: a seam across, staggered seams down
    for (const sx of [hx + 1, hx + hw - 3]) { p(sx, ty - 8, OUT, 2, 1); p(sx, ty - 7, L.a, 2, 1); }
    const mid = ty + Math.floor((h - legH - ty) / 2);
    p(tx + 1, mid, L.d, tw - 2, 1); p(tx + Math.floor(tw / 2), ty + 1, L.d, 1, mid - ty - 1); p(tx + 3, mid + 1, L.d, 1, h - legH - mid - 4);
  }
  // the arms' tops (hurt, flung up), for the pegs and strings that hang from them
  const armY = (back: boolean): number => (hurt ? ty - 3 : !back && feat.bow && idle === 1 ? ty - 5 : back ? ty + 2 + f : ty + 3 - f);
  if (feat.joints) { // pegs at the elbows and knees, buttons down its chest; a dummy's hinged jaw and a rosy cheek
    p(tx - 2, armY(true) + 3, L.l); p(tx + tw + 1, armY(false) + 3, L.l);
    p(tx + 2 + f - spread, h - 3, L.l); p(tx + tw - 3 - f + spread, h - 3, L.l);
    for (const y of [ty + 3, ty + 6]) p(tx + Math.floor(tw / 2), y, L.a);
    const open = feat.chatter && idle % 2 === 0 && idle < 3; // the jaw dropped, chattering
    if (!hurt) { p(hx + hw - 5, ty - 2, L.d, 1, 2); p(hx + hw - 2, ty - 2, L.d, 1, 2); p(hx + hw - 4, ty - 2, OUT, 2, open ? 2 : 1); }
    if (open) { p(hx + hw - 5, ty, L.d, 4, 1); p(hx + hw - 4, ty, L.c, 2, 1); } // the chin hanging a row below the head
    p(hx + hw - 6, ty - 3, L.a);
    p(hx + Math.floor(hw / 2) - 1, ty - 8, OUT, 2, 1); p(hx + Math.floor(hw / 2) - 1, ty - 7, L.l, 2, 1); // the peg on its crown
  }
  if (feat.hair) { // the archer's mop, mirrored in glass: a fringe over the brow, a lock down the back; a glint across its chest
    p(hx, ty - 7, OUT, hw, 1); p(hx + 1, ty - 8, OUT, hw - 3, 1); p(hx + 1, ty - 7, L.d, hw - 2, 1);
    p(hx, ty - 6, L.d, hw - 3, 1); p(hx, ty - 5, L.d, 2, 2);
    for (let k = 0; k < 4; k++) p(tx + tw - 3 - k, ty + 2 + k, L.a);
  }
  if (feat.comet) { // a blazing crown, its streak trailing back off its head
    p(hx + 1, ty - 7, L.a, hw - 2, 1); p(hx + 3, ty - 8, L.e, 2, 1); p(hx - 1, ty - 8, L.a, 3, 1); p(hx - 2, ty - 7, L.a, 2, 1);
  }
  if (feat.strings) { // a harlequin lattice on its tunic; a ruff at its neck; pale strings from the top of the frame to its hands and head
    for (let y = ty + 3; y < h - legH - 3; y++) for (let x = tx + 1; x < tx + tw - 1; x++) {
      if ((x - tx + y - ty) % 4 === 0 || (x - tx - y + ty + 64) % 4 === 0) p(x, y, L.a);
    }
    p(tx, ty, L.a, tw, 2); p(tx + 1, ty + 2, L.a, tw - 2, 1);
    p(tx - 2, 0, STRING, 1, armY(true)); p(tx + tw + 1, 0, STRING, 1, armY(false));
    p(hx + Math.floor(hw / 2), 0, STRING, 1, ty - 6 + neck);
  }
});
/** A marionette's string: pale and half see-through. */
const STRING = '#e8e8f0a0';

/** A candelabra (the candle plan), floating `oy` px down its box: three candles
 *  on a brass stand with a face in its knob. `lit` says which flames still burn
 *  (left, centre, right), `null` that the candles are gone from their cups; a
 *  flame's `lean` blows it back (hurt). Its face: eyes open, squeezed shut
 *  (hurt) or X'd out (dead, see mobdeath.ts's snuff). */
export function paintCandelabra(p: MobPaint, L: Look, oy: number, flick: number, lit: readonly boolean[] | null, lean: number, face: 'open' | 'shut' | 'dead'): void {
  const { w } = L, cx = Math.floor(w / 2);
  const y = oy + 3; // the stand's rows start below the headroom for the centre flame's tip
  // the stand: a flat foot, a stem, the knob with the face, and the curved arms
  p(cx - 4, y + 19, OUT, 9, 2); p(cx - 3, y + 19, L.c, 7, 1); p(cx - 2, y + 19, L.l, 2, 1);
  p(cx - 1, y + 15, OUT, 3, 4); p(cx, y + 15, L.d, 1, 4);
  p(cx - 2, y + 17, OUT, 5, 1); p(cx - 1, y + 17, L.c, 3, 1); // a ring round the stem
  oval(p, cx - 4, y + 9, 9, 7, L.c);
  p(cx - 2, y + 10, L.l, 2, 1);
  for (const side of [-1, 1]) { // an arm sweeping out and up to its cup
    const x = side < 0 ? 1 : w - 5;
    p(side < 0 ? 2 : cx + 4, y + 12, OUT, cx - 5, 2); p(side < 0 ? 3 : cx + 4, y + 12, L.d, cx - 6, 1);
    p(x + 1, y + 9, OUT, 2, 4); p(x + 1, y + 10, L.c, 1, 2);
    p(x, y + 8, OUT, 4, 2); p(x + 1, y + 8, L.l, 2, 1);
  }
  p(cx - 2, y + 8, OUT, 5, 2); p(cx - 1, y + 8, L.l, 3, 1); // the centre cup
  // the candles, wax dripping down their fronts, each with its flame
  candleTops(w).forEach(([x, top], i) => {
    if (!lit) return;
    top += oy;
    p(x, top, WAX, 2, y + 8 - top); p(x + 1, top + 1, WAX_SHADE, 1, y + 7 - top); p(x, top + 1, '#ffffff');
    if (lit[i]) flame(p, L, x - lean, top, (flick + i) % 2, lean > 0);
    else p(x, top - 1, OUT, 1, 1); // a spent wick
  });
  // the face, looking ahead (right)
  const ey = y + 11;
  if (face === 'dead') { p(cx, ey, OUT); p(cx + 2, ey, OUT); p(cx + 1, ey + 1, OUT); p(cx, ey + 2, OUT); p(cx + 2, ey + 2, OUT); return; }
  eye(p, cx, ey, L, face === 'shut'); eye(p, cx + 2, ey, L, face === 'shut');
  if (face === 'shut') p(cx + 1, ey + 3, OUT, 2, 1); else p(cx + 1, ey + 3, L.d, 2, 1);
}
/** Each candle's left column and top (left, centre, right), in a candelabra
 *  floating at the top of its box. */
export const candleTops = (w: number): [number, number][] => [[2, 7], [Math.floor(w / 2) - 1, 5], [w - 4, 7]];
export const WAX = '#f4ecd8', WAX_SHADE = '#c8bca0';
/** A candle's flame above its top at (x, top): a tall orange tongue with a
 *  white-hot core, its tip flicking side to side; blown back, it streams low. */
function flame(p: MobPaint, L: Look, x: number, top: number, flick: number, blown: boolean): void {
  if (blown) { p(x, top - 2, L.a, 3, 2); p(x + 2, top - 1, '#ffffff'); return; }
  p(x, top - 4, L.a, 2, 4); p(x + flick, top - 5, L.a); p(x, top - 2, '#ffffff', 2, 1); p(x + (1 - flick), top - 1, L.e);
}

/** A haunted candelabra, floating and flickering. Its flames flick on alternate
 *  frames and it rises and sinks a pixel. Hurt: the flames blown back, eyes
 *  squeezed shut, mouth open. */
const candle: Plan = plan('candle', {}, (p, f0, L) => {
  const hurt = f0 === HURT;
  paintCandelabra(p, L, hurt ? 0 : (f0 & 3) >> 1, f0 % 2, [true, true, true], hurt ? 1 : 0, hurt ? 'shut' : 'open');
});

/** The brass of a candle's dish (the candelabra's own brass, whatever its look). */
const BRASS = '#c8a040', BRASS_SHADE = '#7a5a20';

/** A lone candle (#1555), floating `oy` px down its box: a stout candle of the
 *  look's wax in a brass dish, a drip down its front, a face on the wax, and
 *  one flame. `lit` false leaves a spent wick; `wax` is how many of its four
 *  wax rows still stand (it melts down as it dies, see mobdeath.ts). The
 *  face: eyes open, squeezed shut (hurt) or gone dark (dead). */
export function paintCandle(p: MobPaint, L: Look, oy: number, flick: number, lit: boolean, lean: number, face: 'open' | 'shut' | 'dead', wax = 4): void {
  const top = oy + 6 + (4 - wax); // the wax's top row: the flame's five rows and the rim above it
  // the dish: a brass saucer, a ring for a handle at its back
  p(0, oy + 10, OUT, 8, 2); p(1, oy + 10, BRASS, 6, 1); p(1, oy + 11, BRASS_SHADE, 6, 1); p(2, oy + 10, '#f0d880');
  if (wax > 0) {
    // the candle: outlined wax, lit from the left, a drip down its front
    p(1, top - 1, OUT, 6, wax + 1); p(2, top, L.c, 4, wax); p(2, top, L.l, 1, wax); p(5, top, L.d, 1, wax);
    p(2, top - 1, L.l, 4, 1); // the rim, a softer wax where it pools
    if (wax > 2) { p(0, top + 1, OUT, 1, 2); p(1, top + 3, OUT); p(1, top + 1, L.l, 1, 2); } // a drip, bulging out its back
  } else p(1, oy + 9, L.c, 6, 1); // a puddle of wax in the dish
  // its wick and flame
  if (wax > 0) {
    if (lit) flame(p, L, 3 - lean, top - 1, flick, lean > 0);
    else p(3, top - 2, OUT, 1, 1); // a spent wick
  }
  // the face, looking ahead (right): two eyes on the wax, a mouth under them
  if (wax < 3) return;
  const ey = top + 1;
  if (face === 'dead') { p(3, ey, OUT); p(5, ey, OUT); return; }
  eye(p, 3, ey, L, face === 'shut'); eye(p, 5, ey, L, face === 'shut');
  if (face === 'shut') p(3, ey + 2, OUT, 2, 1); else p(4, ey + 2, L.d);
}

/** A haunted lone candle (#1555): a smaller cousin of the candelabra,
 *  floating and flickering the same way. Hurt: its flame blown back, its
 *  eyes squeezed shut. */
const taper: Plan = plan('candle', { single: true }, (p, f0, L) => {
  const hurt = f0 === HURT;
  paintCandle(p, L, hurt ? 0 : (f0 & 3) >> 1, f0 % 2, true, hurt ? 1 : 0, hurt ? 'shut' : 'open');
});

/** A species painted on its own (mobcritters.ts): its fills, ringed in one
 *  outline round the whole silhouette (the empty pixels touching it, 4-way).
 *  It still names a body plan, which picks its idle, jump and death. */
const species = (kind: PlanKind, feat: Feats, paint: (q: MobPaint, s: Pose, L: Look) => void): Plan => plan(kind, feat, (p, f0, L) => {
  const s: Pose = { walk: f0 < FRAMES ? f0 : -1, hurt: f0 === HURT, idle: f0 < ATK ? idleBeat(f0) : -1, air: f0 === JUMP, atk: atkBeat(f0) };
  ringed(p, L.w, L.h, (q) => paint(q, s, L));
});
/** A bird (#1519): a flier painted side on (mobcritters.ts bird), its beak
 *  marked for the flier's death. */
const birdPlan = (f: Feats): Plan => species('flier', { beak: true, ...f }, (q, s, L) => bird(q, s, L, f));
/** A golem (#1519): a biped painted as a hulking boulder (mobcritters.ts
 *  golem), its arms marked for the biped's death. */
const golemPlan = (f: Feats): Plan => species('biped', { arms: true, ...f }, (q, s, L) => golem(q, s, L, f));
/** Paint fills (clipped to the w x h box), then ring the whole silhouette in
 *  one outline: the empty pixels touching it, 4-way. */
export function ringed(p: MobPaint, w: number, h: number, paint: (q: MobPaint) => void): void {
  const fill = new Map<number, string>();
  paint((x, y, col, gw = 1, gh = 1) => {
    for (let j = y; j < y + gh; j++) for (let i = x; i < x + gw; i++) if (i >= 0 && j >= 0 && i < w && j < h) fill.set(j * w + i, col);
  });
  const filled = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && fill.has(y * w + x);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) p(x, y, OUT);
  }
  fill.forEach((col, k) => p(k % w, Math.floor(k / w), col));
}

/* ---------------- the roster ---------------- */
const L = (w: number, h: number, c: string, d: string, l: string, e: string, a: string): Look => ({ w, h, c, d, l, e, a });

export const MOB_ART: Record<string, { look: Look; plan: Plan }> = {
  // Forest
  Beetle: { look: L(16, 11, '#3a7a4a', '#24402c', '#8ad89a', '#e8f0a0', '#5a9a6a'), plan: bug({ wash: true }) },
  // Meadow
  Rabbit: { look: L(13, 12, '#f4eee4', '#c8bcac', '#ffffff', '#1a1010', '#f0a0b0'), plan: species('hopper', { ears: true }, rabbit('munch')) },
  Bee: { look: L(18, 12, '#f0c030', '#2a2010', '#fff0a0', '#1a1010', '#d8ecff'), plan: species('flier', { stripes: true, antennae: true }, bee) },
  // Riverbank
  Frog: { look: L(18, 12, '#5aa84a', '#3a7a2a', '#e8e0a0', '#101010', '#8ad07a'), plan: species('hopper', { mouth: true }, frog({ idle: 'fly' })) },
  Otter: { look: L(22, 12, '#8a5a34', '#6a4024', '#e8d0b0', '#101010', '#6a4024'), plan: species('quad', { tail: true, snout: true }, otter) },
  // Hills (and the Mountain)
  Goooat: { look: L(31, 20, '#e8e4dc', '#8a7a5a', '#ffffff', '#101010', '#b8a888'), plan: species('quad', { horns: true }, horned({ idle: 'bleat' })) },
  Sheep: { look: L(32, 20, '#6e5e52', '#3e342c', '#f4f0e8', '#101010', '#d0ccc0'), plan: species('quad', {}, horned({ sheep: true, idle: 'chew' })) },
  Reindeeeer: { look: L(31, 23, '#8a5a34', '#5a3a20', '#b8885a', '#101010', '#d8c8a0'), plan: species('quad', { horns: true, antlers: true }, horned({ antlers: true, idle: 'noble' })) },
  Hawk: { look: L(18, 12, '#8a5a34', '#5a3a20', '#e8dcc8', '#101010', '#f0c040'), plan: birdPlan({ hook: true }) },
  // Cave
  Bat: { look: L(18, 12, '#5a3a6a', '#3a2048', '#8a6a9a', '#ffd070', '#3a2048'), plan: species('flier', {}, bat) },
  'Rock Crawler': { look: L(18, 12, '#6a6878', '#44424e', '#9a98a8', '#ffd070', '#8a8898'), plan: bug({ spikes: true, hide: true }) },
  // Swamp
  Slime: { look: L(13, 12, '#7ac04a', '#4a8a2a', '#c8f0a0', '#102010', '#a8e070'), plan: blob({ bounce: true, drip: true, doze: true }) },
  // Mushroom Grotto
  Mushling: { look: L(12, 12, '#b4508a', '#6a4a5a', '#e8dcc8', '#1a1010', '#f8c8e8'), plan: species('biped', { cap: true }, shroom) },
  'Spore Puff': { look: L(14, 14, '#c8a8f0', '#8a6ab8', '#f0e8ff', '#2a1a3a', '#9ff3ea'), plan: blob({ sparkle: true, spots: true }) },
  // Crystal Caverns
  'Crystal Golem': { look: L(26, 24, '#7a6ac8', '#4a3a8a', '#b8a8f0', '#e8f8ff', '#c8f0ff'), plan: golemPlan({ crystal: true, admire: true }) },
  Snowman: { look: L(18, 24, '#f0f6ff', '#a8c0dc', '#ffffff', '#1a1a24', '#f08a2a'), plan: species('biped', {}, snowman) },
  'Shard Bat': { look: L(18, 12, '#5a44b0', '#2a1a6a', '#d8ccff', '#a8e8ff', '#a890f0'), plan: flier({}) },
  // Sunken Ruins
  'Ruin Guardian': { look: L(17, 24, '#5a7a7a', '#3a5a5a', '#8aaaaa', '#7af0e0', '#c8a040'), plan: biped({ helm: true, arms: true, nod: true }) },
  Jellyfish: { look: L(12, 12, '#e8a0d8', '#b860a8', '#fff0fa', '#5a1a4a', '#f8d0f0'), plan: blob({ tentacles: true }) },
  // Clockwork Spire
  'Windup Soldier': { look: L(20, 24, '#a83a3a', '#6a2a2a', '#e86a5a', '#101010', '#d8b050'), plan: biped({ helm: true, key: true, march: true }) },
  'Clockwork Bird': { look: L(18, 12, '#a8803a', '#6a5030', '#e8c870', '#101010', '#c8a050'), plan: birdPlan({ gear: true }) },
  // Dreamwood
  'Dream Moth': { look: L(20, 12, '#c8b0e8', '#8a70b0', '#fff0fa', '#1a1030', '#ffc8e8'), plan: species('flier', { antennae: true }, moth) },
  'Shadow Fox': { look: L(20, 15, '#3a2e4a', '#241a30', '#6a5a8a', '#ffd070', '#8a6ab8'), plan: quad({ ears: true, tail: true, snout: true, twitch: true }) },
  // Mirror Lake
  Reflection: { look: L(16, 24, '#a8c8e8', '#6a8ab0', '#e8f4ff', '#1a2a40', '#ffffff'), plan: biped({ hair: true, arms: true, wave: true }) },
  'Ice Wisp': { look: L(14, 14, '#c8e8ff', '#7ab0e0', '#ffffff', '#1a3a5a', '#e8f8ff'), plan: blob({ sparkle: true }) },
  // Starfall Observatory
  'Star Sprite': { look: L(14, 14, '#fff0a0', '#d8b040', '#ffffff', '#3a2a10', '#ffffff'), plan: blob({ sparkle: true }) },
  'Meteor Golem': { look: L(20, 22, '#6a4a3a', '#3a2a20', '#a87a5a', '#ff8a3a', '#ff6a2a'), plan: biped({ rocky: true, arms: true, shrug: true }) },
  // Void Garden
  'Void Blossom': { look: L(22, 24, '#8a4ad8', '#3a1a5a', '#d8a0ff', '#f0d8ff', '#2a0e4a'), plan: species('bloom', {}, blossom({ motes: true, bask: true })) },
  'Null Wraith': { look: L(14, 18, '#2a1a3a', '#120a1a', '#5a3a7a', '#d8a0ff', '#8a4ad8'), plan: blob({ tentacles: true, hood: true }) },

  // Ember Wastes
  'Cinder Hound': { look: L(22, 12, '#3a2a26', '#1e1412', '#6a5a54', '#ff7a1a', '#ff9a40'), plan: species('quad', { ears: true, tail: true, snout: true }, fox({ embers: true, idle: 'pant' })) },
  'Ash Wisp': { look: L(14, 14, '#ff9a40', '#a8401a', '#ffe070', '#2a0e04', '#ffd070'), plan: blob({ sparkle: true, drip: true }) },
  // Old Keep
  'Armor Knight': { look: L(16, 24, '#8a8e9c', '#4e5262', '#c8ccd8', '#ff5a3a', '#a83a3a'), plan: biped({ helm: true, arms: true, salute: true }) },
  'Keep Rat': { look: L(16, 11, '#6a5a4a', '#3a2e24', '#a8988a', '#ff4a3a', '#d8a0a0'), plan: quad({ ears: true, tail: true, snout: true, gnaw: true }) },
  // Chapel Spire
  Gargoyle: { look: L(18, 12, '#7a7a84', '#4a4a54', '#a8a8b4', '#ff3a3a', '#5a5a64'), plan: birdPlan({ horns: true }) },
  'Choir Spirit': { look: L(14, 18, '#fff0c8', '#c8a860', '#ffffff', '#3a2a10', '#f0c860'), plan: blob({ hood: true, tentacles: true }) },
  // Sky Reef
  'Reef Ray': { look: L(22, 13, '#5ad8c8', '#2a8a8a', '#d8fff8', '#0a2a2a', '#ff9ab8'), plan: species('flier', {}, manta({ spots: true })) },
  'Coral Crawler': { look: L(18, 12, '#ff9ab8', '#c85a78', '#ffd8e4', '#1a0a10', '#5ad8c8'), plan: bug({ spikes: true, bubble: true }) },
  // Frozen Summit
  Yeti: { look: L(20, 24, '#f0f6ff', '#a8c0dc', '#ffffff', '#3a6ab8', '#7ab0e0'), plan: biped({ rocky: true, arms: true, thump: true }) },
  'Frost Wolf': { look: L(24, 12, '#c8dcf0', '#7a98bc', '#ffffff', '#3ad8ff', '#e8f8ff'), plan: species('quad', { ears: true, tail: true, snout: true }, fox({ ruff: true, idle: 'howl' })) },

  // variants: a cousin of an area's enemy, with its own look (see MOB_TYPES' `of`)
  'Horned Beetle': { look: L(18, 12, '#8a5a2a', '#4a2a10', '#e8b870', '#fff0a0', '#e8c040'), plan: bug({ spikes: true, gleam: true }) },
  'Brown Hare': { look: L(14, 12, '#a8784a', '#6a4a2a', '#e8d0b0', '#1a1010', '#f0b0a0'), plan: species('hopper', { ears: true }, rabbit('alert')) },
  'Poison Frog': { look: L(18, 12, '#3a6ae0', '#1a2a6a', '#f0e040', '#101010', '#f0e040'), plan: species('hopper', { mouth: true }, frog({ spots: true, idle: 'doze' })) },
  Raaaam: { look: L(34, 20, '#8a8478', '#4a4438', '#c8c0b0', '#101010', '#e8d8a0'), plan: species('quad', { horns: true }, horned({ wool: true, idle: 'shake' })) },
  'Ember Crawler': { look: L(18, 12, '#8a2a1a', '#4a140a', '#ff8a3a', '#ffe070', '#ffb040'), plan: bug({ spikes: true, yawn: true }) },
  // Canopy Climb (#714): see-through slimes, bouncing
  'Canopy Slime': { look: L(13, 12, '#6ae08ab0', '#2e9a54c0', '#f0fff4', '#0a2010', '#3a8a2a'), plan: blob({ bounce: true, leaf: true, tumble: true }) },
  'Vine Slime': { look: L(14, 12, '#3aa868b8', '#1a6a3ac8', '#d8ffe0', '#06180a', '#1e4a14'), plan: blob({ bounce: true, vine: true, waggle: true }) },
  // Heartwood Hollow (#715): lit by the tree's sap, so their glow is teal
  'Sap Slime': { look: L(13, 12, '#4ae0d0a8', '#1a9a90c0', '#e8fffc', '#04201e', '#d8fff8'), plan: blob({ bounce: true, motes: true, dream: true }) },
  'Borer Beetle': { look: L(18, 12, '#3a5a58', '#1e3634', '#7af0e0', '#9ff3ea', '#3fd8c8'), plan: bug({ spikes: true, bore: true }) },
  Glowmoth: { look: L(20, 12, '#3a8a84', '#1e5a56', '#d8fff8', '#04201e', '#4ae0d0'), plan: species('flier', { antennae: true }, moth) },
  // Toy Block Towers (#693): wind-up toys, plush and bricks
  // Rolling Hills (#1023)
  Mole: { look: L(18, 12, '#3a3440', '#24202a', '#6a6274', '#101010', '#f0a0a8'), plan: species('quad', { snout: true }, mole) },
  Hedgehog: { look: L(15, 12, '#c8a878', '#6a4a30', '#e8d8b8', '#101010', '#4a3020'), plan: species('quad', { snout: true }, hedgehog) },
  Badger: { look: L(22, 12, '#8a8a90', '#5a5a62', '#c8c8d0', '#101010', '#1a1a20'), plan: species('quad', { tail: true, snout: true }, badger) },
  'Windup Mouse': { look: L(18, 12, '#a8a8b8', '#6a6a7a', '#e8e8f0', '#101010', '#d8b050'), plan: species('quad', { ears: true, tail: true, snout: true, key: true }, mouse) },
  'Teddy Bear': { look: L(18, 24, '#b87a4a', '#7a4a2a', '#e8c098', '#101010', '#e8a0a0'), plan: species('biped', { ears: true, arms: true }, teddy) },
  'Brick Golem': { look: L(18, 24, '#e0402e', '#a82a1e', '#ff8a7a', '#ffffff', '#f0c020'), plan: biped({ studs: true, arms: true, wobble: true }) },
  // Haunted Mansion (#803): its puppets, and the candles that light it
  Candelabra: { look: L(18, 25, '#c8a040', '#7a5a20', '#f0d880', '#5af0c8', '#ff9a2a'), plan: candle },
  Candle: { look: L(8, 13, '#d8443a', '#8a2420', '#ff9a8a', '#5af0c8', '#ff9a2a'), plan: taper }, // red wax (#1555)
  Marionette: { look: L(15, 24, '#e8d8c0', '#8a6a4a', '#fff4e4', '#1a1018', '#8a2a5a'), plan: biped({ strings: true, arms: true, bow: true }) },
  'Jointed Puppet': { look: L(18, 24, '#a87a4a', '#6a4a2a', '#d8a878', '#5af0c8', '#e86a7a'), plan: biped({ joints: true, arms: true, chatter: true }) },
  // its plush dolls (#1536), which took the puppets' places
  'Stitched Doll': { look: L(28, 24, '#7ab8d8', '#4a7a9a', '#f0dcb0', '#2a4a5a', '#e89aa8'), plan: species('biped', { plush: true }, (q, s, L) => doll(q, s, L, 0, 'flap')) },
  'Patchwork Doll': { look: L(28, 24, '#b48ad8', '#7a5a9a', '#f4e0c0', '#3a2a4a', '#8ac87a'), plan: species('biped', { plush: true }, (q, s, L) => doll(q, s, L, 0, 'giggle')) },
  // its heavy walker (#1787): a walnut grandfather clock, ghost-eyed
  'Grandfather Clock': { look: L(22, 32, '#7a4a2a', '#4a2a18', '#a87048', '#7af0d0', '#e0b040'), plan: species('biped', { arms: true }, grandfatherClock) },
  // the Dragon Den's three dragons (#1661): one beast in three colours
  'Red Dragon': { look: L(46, 30, '#c8382a', '#7a1e18', '#f0c080', '#ffd040', '#e8803a'), plan: species('quad', {}, dragon) },
  'Blue Dragon': { look: L(46, 30, '#3a6ad0', '#1e3a7a', '#c8e0f0', '#ffffff', '#7ac8f0'), plan: species('quad', {}, dragon) },
  'Black Dragon': { look: L(46, 30, '#2a2a36', '#14141c', '#8a8a9a', '#c040f0', '#5a3a7a'), plan: species('quad', {}, dragon) },
  // Crystal Caverns' small dragon (#1661), amethyst like its crystals
  'Dragon Whelp': { look: L(22, 14, '#8a5ad8', '#3a2280', '#d8c0f8', '#ffe060', '#f8e8ff'), plan: species('flier', {}, whelp) },
  'Bog Slime': { look: L(15, 12, '#7a5a8a', '#4a3a5a', '#c8a8d8', '#1a1020', '#a8c060'), plan: blob({ bounce: true, drip: true, spots: true, burp: true }) },
  Toadstool: { look: L(22, 24, '#d83a3a', '#6a4a4a', '#f0e4d0', '#1a1010', '#ffffff'), plan: biped({ cap: true, sway: true }) },
  'Quartz Golem': { look: L(26, 24, '#e8dce8', '#a898b0', '#ffffff', '#ff70b0', '#ffb0d8'), plan: golemPlan({ crystal: true, doze: true }) },
  'Ruin Sentinel': { look: L(17, 24, '#8a7a4a', '#5a4a2a', '#c8b070', '#ff6a5a', '#7af0e0'), plan: biped({ helm: true, arms: true, dust: true }) },
  'Blue Jelly': { look: L(12, 12, '#70a8f0', '#3a6ac0', '#e0f0ff', '#1a2a5a', '#c8e0ff'), plan: blob({ tentacles: true }) },
  // the Clockwork Spire's boss (#1481): a steel golem with brass fittings and a furnace eye
  'Clockwork Golem': { look: L(26, 24, '#5a6070', '#2e3240', '#8a94a8', '#ff8a2a', '#d8b050'), plan: golemPlan({ clockwork: true }) },
  'Windup Captain': { look: L(17, 24, '#3a5aa8', '#1a2a6a', '#6a8ae8', '#101010', '#f0d060'), plan: biped({ helm: true, key: true, arms: true, rundown: true }) },
  'Ghost Fox': { look: L(22, 12, '#d8e4f0', '#8a9ab8', '#ffffff', '#5ac8ff', '#a8d8ff'), plan: species('quad', { ears: true, tail: true, snout: true }, fox({ idle: 'sniff' })) },
  'Dark Reflection': { look: L(16, 24, '#2a3a5a', '#141a2e', '#4a5a8a', '#ff4a5a', '#8a9ac8'), plan: biped({ hair: true, arms: true, tap: true }) },
  'Comet Golem': { look: L(18, 24, '#4a5a7a', '#2a3248', '#7a8ab0', '#7af0ff', '#5ad8ff'), plan: biped({ rocky: true, arms: true, comet: true, gaze: true }) },
  'Thorn Blossom': { look: L(22, 24, '#d83a5a', '#1a4a2a', '#ff90a8', '#fff0a0', '#5a1a2a'), plan: species('bloom', {}, blossom({ thorns: true, preen: true })) },
  'Magma Hound': { look: L(22, 12, '#a8401a', '#5a1a0a', '#ffb040', '#ffe070', '#ffe070'), plan: species('quad', { horns: true, tail: true, snout: true }, fox({ horns: true, embers: true, idle: 'yawn' })) },
  'Black Knight': { look: L(16, 24, '#2a2c34', '#14161c', '#4e5262', '#ff3a3a', '#8a1a1a'), plan: biped({ helm: true, arms: true, rocky: true, crack: true }) },
  'Bronze Gargoyle': { look: L(18, 12, '#a8803a', '#5a4418', '#f0c860', '#3ad8ff', '#6a4a20'), plan: birdPlan({ horns: true, gear: true }) },
  'Storm Ray': { look: L(22, 13, '#3a4a7a', '#1a2448', '#8a9ac8', '#ffe870', '#ffe870'), plan: species('flier', {}, manta({ bolts: true })) },
  'Ice Yeti': { look: L(20, 24, '#7ab0e0', '#3a6ab8', '#e8f8ff', '#ffffff', '#c8e8ff'), plan: biped({ crystal: true, arms: true, scratch: true }) },
};

/** Hand-drawn enemies (sprites.ts). Their variants are drawn too (variantart.ts). */
export const DRAWN = ['Garden Snail', 'Boar', 'Wisp', 'Iron Hog', 'Enemy Crab', 'Hermit Crab', 'Gull'];

/** Paint frame `f` of an enemy: 0 or 1 for its walk cycle, HURT for its hit pose. */
export function paintMob(name: string, f: number, p: MobPaint): void {
  const m = MOB_ART[name];
  if (m) m.plan(p, f, m.look);
}

/** An enemy's box (sprite and hitbox). */
export const mobSize = (name: string): { w: number; h: number } => ({ w: MOB_ART[name].look.w, h: MOB_ART[name].look.h });

/** Does this enemy have art (painted, hand-drawn, or a drawn variant)? */
export const hasMobArt = (name: string): boolean => !!MOB_ART[name] || DRAWN.includes(name) || !!VARIANT_ART[name];
