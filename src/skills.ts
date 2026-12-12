import { LINKED_SKILLS, P, SKILLS } from './config';
import { game, player, USE_FLASH } from './state';
import { airborneInBox } from './combat';
import { surfaceBetween, surfaceYAt } from './physics';
import { activeSkill, isLearned, skillCd, skillStats } from './progress';
import type { SkillKey, SkillRank } from './types';
import { chainsZ, linkable, linkHeld, startLinks } from './links';
import { AIR_FORM, AIR_MIN_H, aimDir, aimsAfresh, FREEZE_CAST, castTime, cdSlot, delayTime, rushHolding } from './castrules';
import { CASTS } from './skillcasts';
import { armRapid } from './rapid';
import { chainToss, quickToss } from './rush';


/** Airborne enemies Skyward Assault can reach: around and below the player. */
export function barrageTargets() {
  return airborneInBox(player.x, player.y + player.h, 120, 140);
}

/** How far the player's feet are above the platform directly beneath them
 *  (0 when standing; the ground slab when airborne over nothing else). */
function heightBelow(): number {
  const under = surfaceBetween(player.x, player.w, player.y + player.h, Infinity);
  const floorY = under ? surfaceYAt(under, player.x) : game.floor.platforms[0].y;
  return floorY - (player.y + player.h);
}

/** How a cast that got through fires: as a link (skips the last cast's
 *  recovery) and/or chained off a Q rush. */
interface Fire { linked: boolean; chained: boolean }

/** A press of `kind` that links off the cast you're in and waits for its
 *  recovery to begin. The buffer stores the key, so it fires re-resolved as
 *  the ground skill (a low mid-air W queued off a Dive is the Assault). */
const linkQueued = (kind: SkillKey): boolean => linkable(kind) && linkHeld(kind);

/**
 * The air form a key fires right now, if any. In the air the key fires its own
 * skill (Talon Dive, Cyclone Sweep, Ember Rain), with its own stats, MP cost and
 * use time. Skyward Assault is W's ground-only upgrade: W in the air is always
 * Cyclone Sweep. A cast that holds you airborne but links only into the ground
 * form (Talon Dive into Crystal Tide) queues the ground form instead: it
 * fires once the cast lands you.
 */
function airForm(key: SkillKey, airborne: boolean): SkillKey | undefined {
  const air = airborne ? AIR_FORM[key] : undefined;
  if (air && !linkable(air) && linkQueued(activeSkill(key).id)) return undefined;
  return air;
}

/**
 * Press a skill key. `chained`: fired off the end of a Q rush (see gate), so
 * the rush's use time doesn't hold it. `buffered`: fired off the input
 * buffer, which has already settled its facing (see update's fireBuffered).
 */
export function cast(key: SkillKey, chained = false, buffered = false): void {
  const airborne = !player.onGround && !player.climb;
  const airKey = airForm(key, airborne);
  const kind = airKey ?? activeSkill(key).id;
  if (!isLearned(kind)) return;
  // no Feather Step out of a dodge roll: the roll is its own evasive move
  if (kind === 'feather-step' && player.rolling) return;
  // Talon Dive, Cyclone Sweep and Ember Rain want you properly airborne:
  // at least ~2/3 of a full jump's peak above the platform under your feet,
  // not the map's ground slab (a high deck is as good a launch pad). A press
  // that's only being queued doesn't: it re-resolves once it fires.
  const queued = linkQueued(kind);
  if (airKey && !queued && heightBelow() < AIR_MIN_H) return;
  const r = skillStats(kind);
  const fire = gate(key, kind, airborne, chained, r);
  if (!fire) return;
  // The facing stays put through a cast's recovery, so a press that fires
  // during it aims the way you're holding, like a buffered one (see aimDir).
  if (!buffered && player.casting.useT <= 0 && player.casting.recoverT > 0) player.face = aimDir(kind);
  pay(key, kind, airborne, r, fire.linked);
  chainToss(kind); // a held rush carry: another rush keeps it, anything else tosses it
  if (quickTosses(kind, airborne)) quickToss(); // no rush to toss off: throw one now
  CASTS[kind]?.(r);
}

/** Whether this press is a Quick Toss: a ground W with no rush to link off,
 *  which throws its own toss and then fires (#1625). */
function quickTosses(kind: SkillKey, airborne: boolean): boolean {
  return LINKED_SKILLS.includes(kind) && !airborne && !linkable(kind) && isLearned('quick-toss');
}

/** Put a key on the input buffer: it fires on the first free frame (see update),
 *  facing the direction held right now (see Casting.queuedFace). A W chained off
 *  a Q locks in the Q's direction instead. */
function buffer(key: SkillKey): null {
  player.casting.queued = key;
  player.casting.queuedFace = aimDir(key);
  player.casting.queuedLocked = !aimsAfresh(key);
  return null;
}

/**
 * Whether a key press fires now, and how: null when it's blocked, or
 * buffered to fire once the skill it links off finishes.
 */
function gate(key: SkillKey, kind: SkillKey, airborne: boolean, chained: boolean, r: SkillRank): Fire | null {
  // Whether this press links off the cast you're in (see links.ts).
  const linked = linkable(kind);
  // Link skills only work as a link (right after Rush Toss, once per Rush Toss),
  // unless Quick Toss throws their toss on the ground (see quickTosses).
  if (LINKED_SKILLS.includes(kind) && !linked && !quickTosses(kind, airborne)) return null;
  // A link waits for the cast it links off to reach its recovery, then fires
  // at once (Rush Toss's strike, the Assault's peak, the end of an animation).
  if (linkQueued(kind)) return buffer(key);
  // Q rushes chain into the Z shot (Quick Shot or Double Shot): Z pressed during the rush fires the moment
  // it ends, and right after it at once. The chain skips the rush's ending lag
  // once: one quick shot, not repeated uses.
  const shot = kind === 'quick-shot' || kind === 'double-shot';
  if (shot && !chained && (player.rush.t > 0 || rushHolding())) return buffer('quick-shot');
  if (shot && chainsZ()) chained = true;

  // A link doesn't skip the skill's cooldown.
  if (player.cd[cdSlot(key, airborne)] > 0) return null;
  // Electric Blitz spends a banked charge.
  if (kind === 'electric-blitz' && !airborne && player.blitz.charges <= 0) return null;
  if (player.mp < r.mp) return null;
  // Trefoil Tempest spends Fervor on top of its cooldown
  if (kind === 'trefoil-tempest' && player.fervor < P.TEMPEST_FERVOR) return null;
  // An attack skill's use time (and its recovery) blocks every other skill;
  // a link bypasses it. Only a skill the current cast links into is buffered to
  // fire as that cast ends; anything else is dropped.
  const busy = player.casting.useT > 0 || player.casting.recoverT > 0;
  if (busy && !linked && !chained) return null;

  // Attack skills need both hands on the bow: on a ladder only Feather Step works.
  if (player.climb && kind !== 'feather-step') return null;
  if (kind === 'feather-step' && !airborne) return null;
  if (kind === 'feather-step' && player.glides >= P.GLIDE_MAX) return null; // twice per jump
  return { linked, chained };
}

/** Spend the cast's MP, start its cooldown and use time, and cash in a link. */
function pay(key: SkillKey, kind: SkillKey, airborne: boolean, r: SkillRank, linked: boolean): void {
  const slot = cdSlot(key, airborne);
  // A link also shaves the long cooldowns and refills a Blitz, and cuts into
  // Rush Toss's own cooldown, so working the combo brings the launcher back.
  // The air forms cool on their ground form's ".air" slot (see cdSlot), so the
  // Dive's 3s timer is the Q.air one, not one named after it. This happens
  // before the cast's own cooldown starts, so a linked skill is not shortened.
  if (linked && !SKILLS[kind].noShave) {
    player.cd['crystal-tide'] = Math.max(0, player.cd['crystal-tide'] - 1);
    player.cd['rising-arrows.air'] = Math.max(0, player.cd['rising-arrows.air'] - 1);
    player.cd['rush-toss'] = Math.max(0, player.cd['rush-toss'] - 1);
    player.cd['rush-toss.air'] = Math.max(0, player.cd['rush-toss.air'] - 1);
    player.cd['trefoil-tempest'] = Math.max(0, player.cd['trefoil-tempest'] - 1);
    if (player.blitz.charges < P.BLITZ_MAX) player.blitz.t += 1;
  }
  player.usedT[slot] = USE_FLASH; // the bar flashes the key you just pressed
  player.mp -= r.mp;
  player.cd[slot] = player.cdMax[slot] = skillCd(kind);
  player.casting.key = kind; // the use time belongs to this skill (see castrules)
  // A rush's cast is its slide plus the toss that ends it (see castTime), so
  // the move commits the player for both and the recovery starts after the toss.
  player.casting.useT = castTime(kind);
  player.casting.recoverT = delayTime(kind);
  player.casting.freeze = FREEZE_CAST.has(kind);
  // A pure move (no damage at all — Feather Step) does not start combat:
  // the combat timer stays down so HP regen and sitting still are unaffected.
  if (SKILLS[kind].dmg > 0) player.combatT = P.COMBAT_TIME;
  player.skillPose = null; // the spin / vanish of the last cast is over
  startLinks(kind); // presses now link off this cast (so one link ends the last one's combo)
  armRapid(kind); // a Z shot with Z still held streams on (see rapid.ts)
  // Fervor (once learned): a link that touches an enemy adds a stack (see
  // landFervor). Every cast clears a pending one, so only this cast's hits count.
  player.fervorPending = linked && isLearned('fervor');
}
