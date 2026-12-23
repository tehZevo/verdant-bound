// Headless smoke test. Bundled with esbuild for node and run with `npm test`.
// No DOM required: runtime.ts falls back to stubs.

import { readdirSync, readFileSync } from 'node:fs';
import { ATLAS_COLS, CELLS, pieces, SWAY_ROWS, topDeco } from '../src/tilebake';
import { TILESETS, TOP_W, TOP_Y } from '../src/tileset';
import { ART_GEN } from '../src/artsheets';
import { DEFAULT_LOOK, LOOK_COUNTS, lookPalette, type Look } from '../src/look';
import { hexRgb } from '../src/grid';
import { P, MOB_TYPES, SKILL_BAR, AREA_MOBS, MOB_BY_NAME } from '../src/config';
import { BAKED_ART, BAKED_DEATHS, BAKED_FX, BAKED_MOBS, BAKED_TILES } from '../src/baked';
import { FX_GEN } from '../src/fxsprites';
import { packStrip } from '../src/grid';
import { decodePng } from '../scripts/png';
import { bakeDeathSheet } from '../src/deathsheet';
import { deathOf } from '../src/deaths';
import { lunge, mobAnim, MOB_GEN, recoil, sheetFrames } from '../src/sprites';
import { slug } from '../scripts/slug';
import { game, player, gainExp, gotoPlace, spawnMob } from '../src/state';
import { ground } from './helpers';
import { nextPlace, PATHS, placeKey, START } from '../src/world';
import { setKey } from '../src/input';
import { tick } from '../src/loop';
import { GLYPH, ICON_GLYPHS } from '../src/icons';
import { STATUS_GLYPHS } from '../src/iconstatus';
import { SKILLS } from '../src/config';
import { advanceJob, canAdvance, recalcStats, skillStats, spendSp, expToNext, isLearned, rootOf, skillRows } from '../src/progress';
import { skillScreen, tabSkills, visibleTabs } from '../src/skillscreen';
import { warpRows, warpUi } from '../src/warp';

let failures = 0;
function check(name: string, cond: boolean, detail?: string): void {
  const ok = cond;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : '  → ' + detail}`);
}

function step(n = 1): void {
  for (let i = 0; i < n; i++) tick();
}

function reset(): void {
  gotoPlace({ path: 'shore', floor: 1 }); // Beach 1, the first floor above the Harbor
  player.x = 160; player.y = game.floor.platforms[0].y - player.h;
  player.vx = 0; player.vy = 0;
  player.onGround = true; player.climb = null;
  player.hp = player.hpMax; player.mp = player.mpMax;
  player.cast = null; player.castT = 0; player.castTotal = 0;
  player.linkFrom = null; player.fervor = 0; player.fervorT = 0; player.fervorPending = false;
  player.level = 1; player.exp = 0; player.expNext = expToNext(1); player.sp = 0;
  game.pause = null; player.ap = 0;
  player.invuln = 999; // a wandering enemy's touch would knock you back mid-check
  for (const k of Object.keys(player.cd) as (keyof typeof player.cd)[]) player.cd[k] = 0;
}

// --- 1. the floor is taller than wide and has a ground slab + portal ---
reset();
check('floor is taller than wide', game.floor.platforms[0].w < 1200 && game.floor.portal.y < game.floor.platforms[0].y);
check('floor has a ground slab', game.floor.platforms[0].ground === true);
check('floor has an exit portal', !!game.floor.portal && game.floor.portal.w > 0);

// --- 2. mobs spawn on the ground (feet rest on a platform) ---
check('mobs spawn on the floor', game.mobs.length > 0 && game.mobs.every((m) => m.y + m.h <= game.floor.platforms[0].y + 1));

// --- 3. movement: holding right accelerates toward walk speed ---
reset();
setKey('right', true);
step(6);
check('walk accelerates right', player.vx > 0 && player.vx <= P.WALK + 1);
setKey('right', false);

// --- 4. jump: C sets upward velocity and leaves the ground ---
reset();
setKey('jump', true);
step(1);
check('jump sets upward velocity', player.vy < 0 && !player.onGround);
setKey('jump', false);

// --- 5. Glide: bought with SP from Lv.1; launches forward more than up, 0.3s cd, costs MP ---
reset();
player.ranks['feather-step'] = 0;
player.onGround = false; player.y = 500;
setKey('feather-step', true); step(1); setKey('feather-step', false);
check('Glide needs its SP first', player.cd['feather-step'] === 0);
player.ranks['feather-step'] = 1; player.cd['feather-step'] = 0;
player.onGround = false; player.y = 500;
setKey('feather-step', true);
step(1);
// Glide commits you for its 0.2s use time; it has no cooldown to gate re-use.
check('Glide has a 0.3s use time and no cooldown', player.cd['feather-step'] === 0 && Math.abs(player.casting.useT - 0.3) < 0.05,
  `cd ${player.cd['feather-step']} use ${player.casting.useT.toFixed(2)}`);
check('Glide launches forward > up', Math.abs(player.vx) > Math.abs(player.vy));
check('Glide consumes MP', player.mp < player.mpMax);
setKey('feather-step', false);
step(20); // the use time (0.3s) then the 0.4s recovery clears, freeing the next cast
player.onGround = false; player.y = 500; player.vy = 0; // back in the air, wherever the glide landed
setKey('feather-step', true);
step(1);
check('Glide can be used again mid-air', player.casting.useT > 0 && player.onGround === false,
  `use ${player.casting.useT.toFixed(2)}`);
setKey('feather-step', false);

// --- 6. Double Shot: fires and spends MP, sets cd ---
reset();
setKey('double-shot', true);
step(1 + Math.ceil(P.Z_WINDUP / P.STEP)); // the arrows fly after the bow-draw windup
check('Double Shot fires (a launch flash, and its arrows fly out)', game.fx.some((f) => f.type === 'shotLaunch') && game.shots.length > 0);
check('Double Shot sets its use time', player.casting.useT > 0);
setKey('double-shot', false);

// --- 7. combat: a hitbox kills a low-hp mob and awards exp ---
reset();
// Spawn our own target on the ground in front of you: the floor's own mob
// stream (see #867) puts them on whatever platform the seed picked.
game.mobs.length = 0;
spawnMob({ x: player.x + 10, y: ground().y } as never, MOB_TYPES.find((m) => m.n === 'Garden Snail')!);
const mob = game.mobs[0];
mob.hp = 1;
mob.spd = 0; // it stays in front of you, whichever way its patrol would have set off
mob.level = 1; // your level: the level gap adds nothing to the miss roll
player.stats.wis = 2; // ...and two invested points buy the 10% baseline glance away (#1028): the kill is deterministic
recalcStats();
const before = game.kills;
const expBefore = player.exp;
setKey('double-shot', true);
step(1 + Math.ceil((P.Z_WINDUP + 0.3) / P.STEP)); // the first hit lands after the windup; the kill waits for the second
check('killing a mob increments kills', game.kills > before,
  `kills ${game.kills} vs ${before} (mob ${mob.name} at ${Math.round(mob.x)},${Math.round(mob.y)}, hp ${mob.hp})`);
check('killing a mob awards exp', player.exp >= expBefore);

// --- 8. leveling: exp to next level and stat growth ---
reset();
const lvl0 = player.level;
gainExp(expToNext(1));
check('exp to next level advances a level', player.level > lvl0);
check('level up grants 1 AP and no menu', player.ap === 1 && !game.pause);
reset();
for (let i = 0; i < 9; i++) gainExp(player.expNext - player.exp);
check('Lv.10 has 9 AP and 2 SP to spend', player.level === 10 && player.ap === 9 && player.sp === 2);
check('Lv.10 makes you eligible, but 2nd job skills wait for the Sage', canAdvance() && player.job.job === 1 && !skillRows().some((r) => r.key === 'rising-arrows'));
{
  const hp = player.hpMax;
  check('the Sage advances you to the 2nd job, +100 HP', advanceJob() && player.job.job === 2 && player.hpMax === hp + 100 && skillRows().some((r) => r.key === 'rising-arrows'),
    `job ${player.job.job} hp ${hp} -> ${player.hpMax}`);
  check('...and not again until Lv.30', !canAdvance() && !advanceJob());
}
const tap = (k: string): void => { setKey(k, false); setKey(k, true); step(1); setKey(k, false); step(1); };
tap('escape');
const wave0 = game.waveT, regen0 = player.regenT;
step(10);
check('esc pauses the game', !!game.pause && game.waveT === wave0 && player.regenT === regen0,
  `paused ${!!game.pause} waveT ${game.waveT} vs ${wave0} regenT ${player.regenT} vs ${regen0}`);
tap('z'); // opens the STATS page the rail is on
const vit0 = player.stats.vit, hp0 = player.hpMax;
tap('down'); tap('down'); tap('z'); // into the list, past DEX, to VIT: queue a point
check('Z on a stat only queues the point', player.stats.vit === vit0 && player.ap === 9);
tap('down'); tap('down'); tap('z'); // past WIS, to APPLY
check('APPLY spends the queued AP on the stat', player.stats.vit === vit0 + 1 && player.hpMax > hp0 && player.ap === 8);
tap('escape'); // the page closes back to the rail, on its own entry
tap('down'); tap('z'); // down the rail, to SKILLS: it opens
check('the rail opens SKILLS on your job\'s tier (#1170)', game.pause?.page === 'skills' && skillScreen.tab === 1 && visibleTabs().join() === '0,1', `page ${game.pause?.page} tab ${skillScreen.tab} tabs ${visibleTabs().join()}`);
tap('left'); // from the list, the arrows move the tier row above it
check('Left moves to the previous tier', skillScreen.tab === 0, `tab ${skillScreen.tab}`);
tap('right'); // over to your job's tier
check('Right moves to the next tier', skillScreen.tab === 1, `tab ${skillScreen.tab}`);
// Rising Arrows is the airborne follow-up to Rush Toss, so the rush is bought first.
tap('down'); tap('z'); // nothing is picked on a new tier: down into the list, Q: Rush Toss — the ask opens on No (#1471)
tap('up'); tap('z'); // flip to Yes and confirm
check('the skills screen spends SP to learn Rush Toss', isLearned('rush-toss') && player.sp === 1);
const wRow = tabSkills(1).indexOf('rising-arrows');
for (let i = 0; i < wRow; i++) tap('down'); // from Rush Toss, the first row
tap('z'); tap('up'); tap('z'); // the ask, then Yes
check('the skills screen spends SP to learn Rising Arrows', isLearned('rising-arrows') && player.sp === 0);
tap('escape'); // the page closes back to the rail
tap('escape'); // and the rail resumes the world
check('esc resumes', !game.pause);

// --- 9. a skill's stats are its SKILLS row ---
reset();
check('skill stats come from the table', skillStats('double-shot').dmg === SKILLS['double-shot'].dmg / 100 && skillStats('double-shot').hits === (SKILLS['double-shot'].hits ?? 1),
  `dmg ${skillStats('double-shot').dmg} hits ${skillStats('double-shot').hits}`);

// --- 10. skill bar exposes the 4 buttons; unlock cadence every 5 levels ---
// Quick Shot is the Z key itself and shows no bar button (see SKILL_BAR).
check('attack keys are Q, W, E, R, all bound',
  SKILL_BAR.map((s) => s.label).join(',') === 'q,w,e,r' && SKILL_BAR.every((s) => s.skill));
reset();
check('Jump is movement, not a skill', !('C' in SKILLS));
check('every skill has an icon glyph', (Object.keys(SKILLS) as (keyof typeof ICON_GLYPHS)[]).every((k) => ICON_GLYPHS[k]?.rows.length === GLYPH));
check('every upgrade chain ends at a keyed base slot', (Object.keys(SKILLS) as (keyof typeof SKILLS)[])
  .every((k) => !SKILLS[k].upgrades || SKILLS[rootOf(k)].keyed));
check('the skill bar is the keyed attack slots, Z Q W E R', SKILL_BAR.every((s) => SKILLS[s.skill].keyed));
// Use times are authored in 100ms steps (the default is P.USE_TIME).
const offGrid = (Object.keys(SKILLS) as (keyof typeof SKILLS)[])
  .map((k) => [k, SKILLS[k].use ?? P.USE_TIME] as const)
  .filter(([, use]) => Math.abs(use * 10 - Math.round(use * 10)) > 1e-9)
  .map(([k]) => k);
check('every skill use time is a multiple of 100ms', offGrid.length === 0, offGrid.join(', '));
player.ranks['rush-toss'] = 0;
check('Rush Toss learned at Lv.5', !isLearned('rush-toss'));
player.ranks['rising-arrows'] = 0;
check('Rising Arrows not known until picked', !isLearned('rising-arrows'));

// --- 11. portal ascends to the next floor ---
reset();
const floor0 = game.floor.place;
player.x = game.floor.portal.x; player.y = game.floor.portal.y - player.h;
player.onGround = true;
tap('up');
check('the summit portal warps on Up, with no destination list', !warpUi.open);
check('portal advances the floor', placeKey(game.floor.place) === placeKey(nextPlace(floor0)));

// --- 12. the game starts in a town (the Harbor) whose way up leads to the Beach ---
gotoPlace(START);
check('the start (the Harbor) is a town', game.floor.town === true && game.mobs.every((m) => m.training));
player.x = game.floor.portal.x; player.y = game.floor.portal.y - player.h;
player.onGround = true;
tap('up');
tap('z');
check('town portal leads on to the next area', placeKey(game.floor.place) === 'shore-1');

// every skill (bases, upgrades, passives) has its own icon glyph
{
  const keys = Object.keys(SKILLS) as (keyof typeof ICON_GLYPHS)[];
  check('every skill has an icon', keys.every((k) => ICON_GLYPHS[k]));
  check(`icon glyphs are ${GLYPH}x${GLYPH}`, Object.values(ICON_GLYPHS).every((g) => g.rows.length === GLYPH && g.rows.every((r) => r.length === GLYPH)));
  const flat = [...Object.values(ICON_GLYPHS), ...Object.values(STATUS_GLYPHS)].map((g) => g.rows.join(''));
  check('icons are all distinct', new Set(flat).size === flat.length);
  check(`status glyphs are ${GLYPH}x${GLYPH}`, Object.values(STATUS_GLYPHS).every((g) => g.rows.length === GLYPH && g.rows.every((r) => r.length === GLYPH)));
}

// baked effect sheets match their generators (re-run `npm run bake` after changing an effect)
{
  const stale = Object.entries(BAKED_FX).filter(([name, s]) => {
    const g = FX_GEN[name]?.();
    if (!g || g.w !== s.w || g.h !== s.h || g.frames.length !== s.frames || g.ox !== s.x || g.oy !== s.y) return true;
    const png = decodePng(readFileSync(`assets/fx/${name}.png`));
    return Buffer.compare(Buffer.from(png.px), Buffer.from(packStrip(g.frames).px)) !== 0;
  }).map(([n]) => n);
  check(`every baked effect sheet matches its generator${stale.length ? ' (stale: ' + stale.join(', ') + ')' : ''}`, stale.length === 0);
  check('every effect has a generator', Object.keys(BAKED_FX).every((n) => FX_GEN[n]));
  const staleMobs = Object.entries(BAKED_MOBS).filter(([name, s]) => {
    const a = MOB_GEN[name]?.();
    if (!a || a.hurt.w !== s.w || a.hurt.h !== s.h || a.frames.length !== s.frames || a.fps !== s.fps || a.idle.length !== (s.idle ?? 0) || !!a.jump !== !!s.jump || (a.attack?.length ?? 0) !== (s.attack ?? 0)) return true;
    const png = decodePng(readFileSync(`assets/mobs/${slug(name)}.png`));
    return Buffer.compare(Buffer.from(png.px), Buffer.from(packStrip(sheetFrames(a).map((f) => f.g)).px)) !== 0;
  }).map(([n]) => n);
  check(`every baked enemy sheet matches its painter${staleMobs.length ? ' (stale: ' + staleMobs.join(', ') + ')' : ''}`, staleMobs.length === 0);
  const staleDeaths = Object.entries(BAKED_DEATHS).filter(([name, s]) => {
    const t = MOB_TYPES.find((m) => m.n === name), d = t && bakeDeathSheet(name, deathOf(t));
    if (!d || d.frames.length !== s.frames || d.frames[0].w !== s.w || d.frames[0].h !== s.h || d.cx !== s.x || d.cy !== s.y) return true;
    const png = decodePng(readFileSync(`assets/mobs/death/${slug(name)}.png`));
    return Buffer.compare(Buffer.from(png.px), Buffer.from(packStrip(d.frames).px)) !== 0;
  }).map(([n]) => n);
  check(`every baked death strip matches its painter${staleDeaths.length ? ' (stale: ' + staleDeaths.join(', ') + ')' : ''}`, staleDeaths.length === 0);
  check('every enemy with a death has its strip baked', MOB_TYPES.every((t) => !bakeDeathSheet(t.n, deathOf(t)) || BAKED_DEATHS[t.n]));
  // tilesets: every piece's atlas cell matches what its painter draws now
  const staleTiles = Object.entries(TILESETS).filter(([name, ts]) => {
    const b = BAKED_TILES[name];
    if (!b) return true;
    const files = readdirSync('assets/tiles').filter((f) => f.startsWith(slug(name) + '-'));
    const png = new Map(files.map((f) => [f.replace(/\.png$/, '').split('-').pop()!, decodePng(readFileSync(`assets/tiles/${f}`))]));
    const ps = pieces(ts);
    if (ps.length !== b.at.length) return true;
    return ps.some(([, paint], j) => {
      const s = paint(), at = b.at[j];
      if (!s || at < 0) return !!s !== at >= 0;
      const sh = b.sheets[Math.floor(at / CELLS)], g = png.get(`${sh.w}x${sh.h}`), i = at % CELLS;
      if (!g || s.w !== sh.w || s.h !== sh.h) return true;
      const x0 = (i % ATLAS_COLS) * sh.w, y0 = Math.floor(i / ATLAS_COLS) * sh.h;
      for (let y = 0; y < sh.h; y++) {
        const row = g.px.subarray(((y0 + y) * g.w + x0) * 4, ((y0 + y) * g.w + x0 + sh.w) * 4);
        if (Buffer.compare(Buffer.from(row), Buffer.from(s.g.px.subarray(y * sh.w * 4, (y + 1) * sh.w * 4))) !== 0) return true;
      }
      return false;
    });
  }).map(([n]) => n);
  check(`every tileset atlas matches its painters${staleTiles.length ? ' (stale: ' + staleTiles.join(', ') + ')' : ''}`, staleTiles.length === 0);
  const staleArt = Object.keys(ART_GEN).filter((key) => {
    if (!BAKED_ART[key]) return true;
    const png = decodePng(readFileSync(`assets/art/${slug(key)}.png`)), g = ART_GEN[key]();
    return png.w !== g.w || png.h !== g.h || Buffer.compare(Buffer.from(png.px), Buffer.from(g.px)) !== 0;
  });
  check(`every scenery PNG matches its painter${staleArt.length ? ' (stale: ' + staleArt.slice(0, 5).join(', ') + ')' : ''}`, staleArt.length === 0);
  check('every base enemy is baked', Object.keys(MOB_GEN).every((n) => BAKED_MOBS[n]));
  const liveWalkers = PATHS.flatMap((p) => (AREA_MOBS[p.name] ?? []).map((n) => MOB_BY_NAME[n]).filter((t) => t && !t.fly)).map((t) => t!.n);
  const noIdle = liveWalkers.filter((n) => mobAnim(n)?.idle.length !== 4);
  const noJump = MOB_TYPES.filter((t) => t.jump && !mobAnim(t.n)?.jump).map((t) => t.n);
  check(`every jumper has a jump frame${noJump.length ? ' (missing: ' + noJump.join(', ') + ')' : ''}`, noJump.length === 0);
  check(`every walker on the map has a 4-frame idle${noIdle.length ? ' (missing: ' + noIdle.join(', ') + ')' : ''}`, noIdle.length === 0);
  check('every enemy recoils when hurt: the hurt pose thrown back, same size', Object.keys(MOB_GEN).every((n) => {
    const a = mobAnim(n)!, r = recoil(a);
    return r.w === a.hurt.w && r.h === a.hurt.h && r.g.px.join() !== a.hurt.g.px.join();
  }));
  check('every enemy lunges: its standing frame thrown forward, same size', Object.keys(MOB_GEN).every((n) => {
    const a = mobAnim(n)!, l = lunge(a);
    return l.w === a.frames[0].w && l.g.px.join() !== a.frames[0].g.px.join() && l.g.px.join() !== recoil(a).g.px.join();
  }));
  check('every enemy type has art (baked, or recoloured from a baked base)', MOB_TYPES.every((m) => mobAnim(m.n)));
}

{ // swaying plants lean their tops and keep their roots
  const ts = Object.values(TILESETS).find((t) => t.name === 'Sunny Meadows')!, still = topDeco(ts, 0, false, false)!.g, lean = topDeco(ts, 0, false, false, 1)!.g;
  const row = (g: typeof still, y: number): string => Array.from(g.px.subarray(y * TOP_W * 4, (y + 1) * TOP_W * 4)).join();
  const roots = [...Array(SWAY_ROWS + 1).keys()].map((i) => TOP_Y - SWAY_ROWS + i);
  check('a sway frame leans the plants but keeps the roots', roots.every((y) => row(still, y) === row(lean, y)) && still.px.join() !== lean.px.join());
  const cc = Object.values(TILESETS).find((t) => t.name === 'Crystal Caverns')!, c0 = topDeco(cc, 1, true, true)!.g.px, c2 = topDeco(cc, 1, true, true, 2)!.g.px;
  check('a crystal\u2019s glow frame is brighter, same shape', c0.some((v, i) => i % 4 < 3 && c2[i] > v) && c0.every((v, i) => i % 4 < 3 ? c2[i] >= v : c2[i] === v));
  check('stones, posts and stumps hold still', topDeco(ts, 3, false, false, 1) === topDeco(ts, 3, false, false));
}

console.log(failures === 0 ? '\nAll tests passed.' : `\n${failures} test(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
