import { beforeEach, describe, expect, it } from 'vitest';
import { climb, ground, release, step, tap } from './helpers';
import { setKey } from '../src/input';
import { DUMMY_DPS, FLOOR_W, REST_W, TILE, WORLD } from '../src/config';
import { dpsHit, dpsNow, dpsTick } from '../src/dummydps';
import { fmtDpsPct } from '../src/drawentities';
import { damage } from '../src/combat';
import { festivePortal, portalTint } from '../src/drawworld';
import { LAYOUTS } from '../src/floor';
import { net } from '../src/net';
import { game, gotoPlace, player, ARRIVE_SPREAD } from '../src/state';
import { TOWN_PLANS } from '../src/townfloor';
import { BASE_H, BASE_W } from '../src/viewsize';
import type { DecorKind, Floor, Mob, Platform, Portal } from '../src/types';
import { isPathEnd, isTown, roomOf, mobLevel, nextPlace, PATHS, pathsFrom, pathsInto, placeKey, placeName, placeWithFloor, SAGE_ROOMS, sageJob, START, TOWNS, townById, townDepth, townLevel } from '../src/world';
import { sageFor } from '../src/npcart';
import { floorOverlaps } from '../src/overlap';
import { AREA_STYLE, decorKey } from '../src/towndecor';

/** The rooms the sages keep (not the shop or the stylist's salon). */
const SAGE_ROOM_LIST = Object.values(SAGE_ROOMS);

const SALTWICK = { town: 'saltwick' };
/** The decor that reads as a building in a town's skyline. */
const BUILDINGS: DecorKind[] = ['house', 'tower', 'shop', 'hall', 'library', 'sanctum', 'salon'];
const here = (): string => placeKey(game.floor.place);

/** A town's ways up and down, ignoring the warp pedestal in its square. */
/** A floor's ways in and out: not the warp, nor a castle town's portals between its wards. */
const ways = (f: Floor): Portal[] => f.portals.filter((p) => !p.warp && !p.gate);

/** Put the player standing still at a point (a portal's foot, say). */
function standAt(pt: { x: number; y: number }): void {
  player.x = pt.x;
  player.y = pt.y - player.h;
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
  player.climb = null;
}

describe('Saltwick Port', () => {
  beforeEach(() => {
    release();
    gotoPlace(SALTWICK);
  });

  it('is a designed layout, the same on every channel', () => {
    const layout = JSON.stringify(game.floor.platforms);
    net.channel = 3;
    gotoPlace(SALTWICK);
    net.channel = 1;
    expect(JSON.stringify(game.floor.platforms)).toBe(layout);
  });

  it('has one way up, no way down, and only training dummies', () => {
    const [up] = ways(game.floor);
    expect(ways(game.floor).length).toBe(1);
    expect(placeKey(up.to)).toBe('woods-1');
    expect(up.down).toBeFalsy();
    // a full town's way back is its warp pedestal, not a free-standing door (#1476)
    expect(game.floor.portals.some((p) => p.warp)).toBe(true);
    for (const m of game.mobs) expect(m.training).toBe(true);
  });


  it('the plaza deck is reached by a ladder and a rope from the ground', () => {
    const deckTop = Math.min(...game.floor.platforms.filter((p) => p.block === 1 && !p.inner).map((p) => p.y));
    expect(game.floor.ladders[0].y1).toBe(deckTop);
    expect(game.floor.ladders[0].y2).toBe(game.floor.platforms[0].y);
    expect(game.floor.ropes[0].y1).toBe(deckTop);
  });

  it('a loft over the deck has headroom under it', () => {
    const f = game.floor;
    const deck = f.platforms.filter((p) => p.block === 1), loft = f.platforms.filter((p) => p.block === 2);
    const deckTop = Math.min(...deck.map((p) => p.y));
    const loftTop = Math.min(...loft.map((p) => p.y)), loftBottom = Math.max(...loft.map((p) => p.y + p.h));
    const ladder = f.ladders[1];
    expect(f.layout).toBe('loft');
    expect(ladder.y1).toBe(loftTop);
    expect(ladder.y2).toBe(deckTop);
    expect(deckTop - loftBottom).toBeGreaterThanOrEqual(player.h + 4);
  });

  it('the way up leads into the Woods, without refilling HP or MP', () => {
    player.hp = 5;
    player.mp = 1;
    standAt(game.floor.portals[0]);
    tap('up');
    expect(here()).toBe('woods-1');
    expect(player.hp).toBe(5);
    expect(player.mp).toBe(1);
  });

  it('the Woods are a different layout from the Shore', () => {
    gotoPlace({ path: 'woods', floor: 1 });
    const woods = JSON.stringify(game.floor.platforms);
    gotoPlace({ path: 'shore', floor: 1 });
    expect(JSON.stringify(game.floor.platforms)).not.toBe(woods);
  });

  it('skills work in town', () => {
    player.cd['double-shot'] = 0;
    player.mp = 99;
    player.casting.useT = 0;
    tap('z');
    expect(player.casting.useT).toBeGreaterThan(0);
  });
});

describe('other towns', () => {
  beforeEach(() => release());

  it('a rest\'s way down goes to the town its path started from, not the floor below', () => {
    gotoPlace({ town: 'fernwick' });
    standAt(game.floor.portals.find((q) => q.down)!);
    tap('up');
    expect(here()).toBe('reedmouth');
    expect(game.floor.town).toBeTruthy();
  });
});

describe('toy town decor', () => {
  it('a town wearing Toy Block Towers takes the toy style', () => {
    expect(AREA_STYLE['Toy Block Towers']).toBe('toy');
  });

  it('a toy town builds its houses from bricks', () => {
    expect(decorKey('house', 2, 'toy', 0)).toBe('decor/toy/house/0');
  });

  it('a toy town keeps the palette pieces it has no toy version of', () => {
    expect(decorKey('bench', 2, 'toy', 0)).toBe('decor/bench/2/0');
  });

  it('a town with no style uses its palette', () => {
    expect(decorKey('house', 2, undefined, 0)).toBe('decor/house/2/0');
  });
});

describe('every town', () => {
  const towns = TOWNS.map((t) => t.id);
  const tops = (f: Floor): Platform[] => f.platforms.filter((p) => !p.inner);

  /** The block (level) standing at a point: 0 for the ground, undefined for mid-air.
   *  Every tile of a level carries the same block, so the inner ones count too:
   *  the warp pedestal's top tile is one of them. */
  function blockAt(f: Floor, x: number, y: number): number | undefined {
    const top = f.platforms.find((p) => p.y === y && x >= p.x && x <= p.x + p.w);
    return top ? top.block ?? 0 : undefined;
  }

  /** The levels you can reach from the ground by walking along levels and climbing. */
  function reachable(f: Floor): Set<number> {
    const reach = new Set<number>([0]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const c of [...f.ladders, ...f.ropes]) {
        const low = blockAt(f, c.x, c.y2), high = blockAt(f, c.x, c.y1);
        if (low === undefined || high === undefined) continue;
        if (reach.has(low) && !reach.has(high)) { reach.add(high); grew = true; }
        if (reach.has(high) && !reach.has(low)) { reach.add(low); grew = true; }
      }
      // a hop: a level whose edge stands at most a tile over a reached level beside it
      for (const t of f.platforms) {
        if (t.block === undefined || reach.has(t.block) || t.inner) continue;
        const beside = [t.x - TILE, t.x + TILE].some((x) => f.platforms.some((q) =>
          reach.has(q.block ?? 0) && !q.inner && q.y >= t.y && q.y - t.y <= TILE && x >= q.x && x < q.x + q.w));
        if (beside) { reach.add(t.block); grew = true; }
      }
    }
    return reach;
  }

  it.each(TOWNS.map((t) => t.id))('in %s, no rope, ladder, portal or person overlaps another', (id) => {
    gotoPlace({ town: id });
    expect(floorOverlaps(game.floor)).toEqual([]);
  });

  it('no two ladders share a column, in any town or ward (#1520)', () => {
    const stacked: string[] = [];
    for (const t of TOWNS) {
      for (const ward of [undefined, ...(t.wards ?? []).map((w) => w.id)]) {
        gotoPlace(ward ? { town: t.id, ward } : { town: t.id });
        const seen = new Set<number>();
        for (const l of game.floor.ladders) {
          if (seen.has(l.x)) stacked.push(`${t.id}${ward ? '/' + ward : ''}: column ${l.x}`);
          seen.add(l.x);
        }
      }
    }
    expect(stacked).toEqual([]);
  });

  it('towns come in every layout', () => {
    const plans = new Set<string>();
    for (const id of towns) {
      gotoPlace({ town: id });
      plans.add(game.floor.layout ?? '');
    }
    // the plans the towns cycle through (the terrace is spare since the top
    // town became Banneret Keep, which builds its own); a town marked as a
    // rest takes the last
    for (const plan of TOWN_PLANS.slice(0, 3)) expect(plans).toContain(plan);
    expect(plans).toContain('castle-gate');
    expect(TOWN_PLANS).toContain('rest');
  });

  it('a rest keeps the shop and drops the rest of the town, the quest board included (#1462)', () => {
    const t = TOWNS.find((x) => x.id === 'saltwick')!;
    t.rest = true;
    gotoPlace({ town: 'saltwick' });
    expect(game.floor.layout).toBe('rest');
    expect(game.floor.npcs?.map((n) => n.kind)).toEqual(['shop']); // the shopkeeper out in the open (#1666)
    expect(game.floor.portals.some((p) => roomOf(p.to) === 'shop')).toBe(false); // no shop building (#1666)
    t.rest = false;
  });

  it("a rest's shop building stands on the ground (#1479)", () => {
    // the plain rests keep the shopkeeper out in the open instead (#1666);
    // the event town's Santa stands outdoors (#1580)
    for (const t of TOWNS.filter((q) => q.rest && q.wreck)) {
      gotoPlace({ town: t.id });
      const door = game.floor.portals.find((p) => roomOf(p.to) === 'shop');
      expect(door?.y, t.name).toBe(ground().y);
    }
  });

  it('a plain rest keeps it simple: no training ground, its ways at the edges (#1666)', () => {
    for (const t of TOWNS.filter((q) => q.rest && !q.gate && !q.wreck)) {
      gotoPlace({ town: t.id });
      const f = game.floor;
      expect(f.dummy, t.name).toBeUndefined();
      expect(f.npcs?.map((n) => n.kind), t.name).toEqual(['shop']); // the shopkeeper out in the open
      expect(f.portals.some((p) => roomOf(p.to) === 'shop'), t.name).toBe(false); // no shop building
      const [up] = ways(f).filter((p) => !p.down);
      const [down] = ways(f).filter((p) => p.down);
      expect(Math.min(...f.arrive!.map((p) => p.x)), t.name).toBe(TILE); // the dais hard by the left edge
      expect(down.x, t.name).toBe(3 * TILE); // its way down on the dais
      expect(WORLD.w - up.x - up.w / 2, t.name).toBe(TILE); // its way up hard by the right edge
    }
  });

  it('every ladder and rope joins two levels', () => {
    const bad: string[] = [];
    for (const id of towns) {
      gotoPlace({ town: id });
      const f = game.floor;
      for (const c of [...f.ladders, ...f.ropes]) {
        if (blockAt(f, c.x, c.y1) === undefined || blockAt(f, c.x, c.y2) === undefined) bad.push(`${id}: x ${c.x}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every portal and person can be reached by walking and climbing', () => {
    const bad: string[] = [];
    for (const id of towns) {
      gotoPlace({ town: id });
      const f = game.floor, reach = reachable(f);
      // the pedestal has no climb of its own: you jump up onto it from the ground
      const ped = f.portals.find((q) => q.warp);
      if (ped) reach.add(blockAt(f, ped.x, ped.y)!);
      for (const q of f.portals) {
        const b = blockAt(f, q.x, q.y);
        if (b === undefined || !reach.has(b)) bad.push(`${id}: portal ${q.label}`);
      }
      for (const npc of f.npcs ?? []) {
        const b = blockAt(f, npc.x, npc.y);
        if (b === undefined || !reach.has(b)) bad.push(`${id}: ${npc.kind}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('wherever one level is over another, you can walk under it', () => {
    const bad: string[] = [];
    for (const id of towns) {
      gotoPlace({ town: id });
      const f = game.floor;
      // the training dummy's ledge stands against the wall, up its own step and
      // ladder; nothing walks under it, so it is exempt (#1477)
      const perch = f.dummy && f.platforms.find((p) => p.block && !p.inner && p.y === f.dummy.y && f.dummy.x >= p.x && f.dummy.x < p.x + p.w);
      for (const upper of tops(f)) {
        for (const lower of tops(f)) {
          const overlaps = upper.x < lower.x + lower.w && lower.x < upper.x + upper.w;
          if (upper === lower || upper.block === lower.block || !overlaps || upper.y >= lower.y) continue;
          if (perch && upper.block === perch.block) continue;
          const underside = Math.max(...f.platforms.filter((p) => p.block === upper.block && p.x === upper.x).map((p) => p.y + p.h));
          const restsOnIt = underside === lower.y; // a step resting on the level below is fine
          if (lower.y - underside < player.h + 4 && !restsOnIt) bad.push(`${id}: x ${lower.x}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('climbing off a ladder or rope never lands you in a portal', () => {
    const bad: string[] = [];
    for (const id of towns) {
      gotoPlace({ town: id });
      const f = game.floor;
      for (const q of f.portals) {
        for (const c of [...f.ladders, ...f.ropes]) {
          const endsAtPortal = c.y1 === q.y || c.y2 === q.y;
          if (endsAtPortal && Math.abs(c.x - q.x) < q.w / 2 + 17) bad.push(`${id}: by ${q.label}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });


  it('no two portals share the ground they stand on', () => {
    const bad: string[] = [];
    for (const id of towns) {
      gotoPlace({ town: id });
      const f = game.floor, ps = f.portals;
      for (let i = 0; i < ps.length; i++)
        for (let j = i + 1; j < ps.length; j++)
          if (ps[i].y === ps[j].y && Math.abs(ps[i].x - ps[j].x) < (ps[i].w + ps[j].w) / 2)
            bad.push(`${id}: ${ps[i].label} on ${ps[j].label}`);
    }
    expect(bad).toEqual([]);
  });

  it('no one is standing in a portal', () => {
    const bad: string[] = [];
    for (const id of towns) {
      gotoPlace({ town: id });
      const f = game.floor;
      for (const npc of f.npcs ?? [])
        for (const q of f.portals)
          if (npc.y === q.y && Math.abs(npc.x - q.x) < q.w / 2) bad.push(`${id}: ${npc.kind} in ${q.label}`);
    }
    expect(bad).toEqual([]);
  });

  it('players arrive on the dais in every town and rest stop (#1547)', () => {
    for (const id of towns) {
      gotoPlace({ town: id });
      const dais = game.floor.arrive!;
      const feet = player.x + player.w / 2;
      const onIt = dais.some((t) => feet >= t.x && feet < t.x + t.w);
      expect(onIt, id).toBe(true);
      expect(player.y + player.h, id).toBe(dais[0].y);
    }
  });

  it('arrivals land near the centre of the dais, not on its edge tiles (#1662)', () => {
    const bad: string[] = [];
    for (const id of towns)
      for (let i = 0; i < 8; i++) {
        gotoPlace({ town: id });
        const dais = game.floor.arrive!;
        const centre = (Math.min(...dais.map((t) => t.x)) + Math.max(...dais.map((t) => t.x + t.w))) / 2;
        if (Math.abs(player.x + player.w / 2 - centre) > ARRIVE_SPREAD)
          bad.push(`${id}: feet at ${player.x + player.w / 2}, centre at ${centre}`);
      }
    expect(bad).toEqual([]);
  });

  it('a rest is half the width of a full town, and a combat floor keeps the full width (#1538)', () => {
    for (const t of TOWNS) {
      gotoPlace({ town: t.id });
      // Driftwood's wreck adds 15 tiles of beach on the west, rest or full (#1304)
      const width = (t.rest ? REST_W : FLOOR_W) + (t.wreck ? 15 * TILE : 0);
      expect(game.floor.w, t.id).toBe(width);
      expect(ground().w, t.id).toBe(width);
    }
    gotoPlace(climb(2)); // the first path's first floor
    expect(game.floor.w).toBe(FLOOR_W);
  });

  it('the ways up stand on the right of the map, except where a plan places them (#1530)', () => {
    const bad: string[] = [];
    for (const t of TOWNS) {
      if (t.wards) continue; // Banneret Keep's wards place their ways up specifically
      gotoPlace({ town: t.id });
      for (const q of game.floor.portals)
        if (!q.warp && !q.gate && !q.down && q.x <= WORLD.w / 2) bad.push(`${t.id}: ${q.label} at ${q.x}`);
    }
    expect(bad).toEqual([]);
  });


  it('decorations stand on something, and every town but a rest has buildings', () => {
    const bad: string[] = [];
    for (const id of towns) {
      gotoPlace({ town: id });
      const decor = game.floor.decor ?? [];
      for (const d of decor) if (blockAt(game.floor, d.x, d.y) === undefined) bad.push(`${id}: ${d.kind} in mid-air at ${d.x}`);
      // a house, a tower, or one of the buildings that lead indoors (#1479, #1480)
      if (!townById(id).rest && !decor.some((d) => BUILDINGS.includes(d.kind))) bad.push(`${id}: no buildings`);
    }
    expect(bad).toEqual([]);
  });
});

describe('the map of towns and paths', () => {
  it('every path runs between two known towns', () => {
    const ids = TOWNS.map((t) => t.id);
    for (const p of PATHS) {
      for (const from of p.from) expect(ids).toContain(from);
      for (const to of p.to) expect(ids).toContain(to);
    }
  });

  it('every town but the start is reached by a path', () => {
    for (const t of TOWNS) {
      if (t.id === START.town || t.gate) continue; // the event town is reached by its portal (#1580)
      expect(pathsInto(t.id).length).toBeGreaterThan(0);
      expect(townDepth(t.id)).toBeGreaterThan(0);
    }
  });

  it('every path has its own mix of the shared floor layouts', () => {
    for (const p of PATHS) {
      expect(Object.keys(p.layouts).length).toBeGreaterThan(0);
      for (const [layout, weight] of Object.entries(p.layouts)) {
        expect(Object.keys(LAYOUTS)).toContain(layout);
        expect(weight).toBeGreaterThan(0);
      }
    }
  });

  it('a town has a way up per area starting there; only a rest keeps a way down', () => {
    for (const t of TOWNS) {
      gotoPlace({ town: t.id });
      const doors = ways(game.floor);
      expect(doors.filter((p) => !p.down).length, t.name).toBe(pathsFrom(t.id).filter((p) => !p.next).length);
      // a full town's way back is its warp pedestal (#1476), so it keeps no free-standing
      // door; a rest keeps one per town its paths lead into — the start keeps none (#1640),
      // and an event town one to the town its portal stands in (#1580)
      const gate = townById(t.id).gate;
      expect(doors.filter((p) => p.down).length, t.name)
        .toBe(gate ? 1 : t.rest ? new Set(pathsInto(t.id).map((p) => p.from[0])).size : 0);
    }
  });

  it('every way down wears the red look, and no other town door does (#1313)', () => {
    for (const t of TOWNS) {
      gotoPlace({ town: t.id });
      for (const p of game.floor.portals) {
        if (p.warp) continue; // the pedestal warps: neither a way up nor a way down
        // town floors hold no boss, so nothing here stands sealed — except
        // Jollyville's festive way down, snowcapped in its own art (#1677)
        const red = p.down && !festivePortal(p);
        expect(portalTint(p), `${t.name}: ${p.label}`).toBe(red ? 'hue-rotate(150deg)' : 'none');
      }
    }
  });

  it('a rest has no warp: its way down stands on the dais, and the start keeps none (#1547, #1640)', () => {
    for (const t of TOWNS.filter((q) => q.rest && !q.gate)) { // the event town: see its own tests (#1580)
      gotoPlace({ town: t.id });
      const f = game.floor;
      expect(f.portals.some((p) => p.warp), t.name).toBe(false);
      const downs = f.portals.filter((p) => p.down);
      // one door per town its paths lead into; the start town has no town below it (#1640)
      const below = [...new Set(pathsInto(t.id).map((p) => p.from[0]))];
      expect(downs.length, t.name).toBe(below.length);
      for (const [i, d] of downs.entries()) {
        expect(d.y, t.name).toBe(f.arrive![0].y); // it stands on the dais, like every way down
        expect(placeKey(d.to), t.name).toBe(placeKey({ town: below[i] }));
      }
    }
  });
});

describe('places (a town, or a path and a floor)', () => {
  it('the climb runs the Shore to the port, then the Woods to the next town', () => {
    expect(isTown(climb(1))).toBe(true);   // Driftwood Rest
    expect(isTown(climb(2))).toBe(false);  // Sunlit Shore 1
    expect(isTown(climb(3))).toBe(false);  // Sunlit Shore 2
    expect(isTown(climb(4))).toBe(true);   // Saltwick Port
    expect(isTown(climb(5))).toBe(false);  // Whispering Woods 1
    expect(isTown(climb(6))).toBe(false);  // Whispering Woods 2
    expect(isTown(climb(7))).toBe(true);   // Reedmouth Village
  });

  it('a place reads as its area (no floor number) or its town', () => {
    expect(placeName({ path: 'shore', floor: 1 })).toBe('Sunlit Shore');
    expect(placeName({ path: 'woods', floor: 2 })).toBe('Whispering Woods');
    expect(placeName({ town: 'mossgate' })).toBe('Mossgate Village');
    expect(placeName({ town: 'banneret' })).toBe('Banneret Keep');
  });

  it('the HUD shows a floor with its number', () => {
    expect(placeWithFloor({ path: 'woods', floor: 2 })).toBe('Whispering Woods 2');
  });

  it('the HUD shows a town by its name alone', () => {
    expect(placeWithFloor({ town: 'mossgate' })).toBe('Mossgate Village');
  });

  it('paths only lead upward, to a deeper town', () => {
    for (const p of PATHS) expect(townDepth(p.to[0])).toBeGreaterThan(townDepth(p.from[0]));
  });

  it('a path ending at several towns gives each rest a way down; a full town keeps none (#1476)', () => {
    const p = PATHS.find((x) => x.id === 'caves')!;
    expect(pathsInto('fernwick').map((x) => x.id)).toEqual(['meadows', 'caves']);
    p.to.push('mossgate'); // the Caves now end at Mossgate as well as Bower
    gotoPlace({ town: 'fernwick' });
    const downs = game.floor.portals.filter((q) => q.down);
    expect(downs.map((q) => placeKey(q.to))).toEqual(['reedmouth']);
    expect(downs.every((q) => q.x > 0 && q.x < WORLD.w)).toBe(true); // it stands on the ground
    gotoPlace({ town: 'mossgate' }); // a full town: its warp pedestal is the way back
    expect(game.floor.portals.filter((q) => q.down).length).toBe(0);
    expect(game.floor.portals.some((q) => q.warp)).toBe(true);
    p.to.pop();
  });

  it('a town\'s two ways up go to different areas', () => {
    for (const t of TOWNS) {
      const up = pathsFrom(t.id);
      if (up.length === 2) expect(up[0].name).not.toBe(up[1].name);
    }
  });

  it('only the ends of the two branches top out with no way up', () => {
    const leafless = TOWNS.filter((t) => !t.gate && pathsFrom(t.id).length === 0).map((t) => t.id);
    expect(leafless).toEqual(['hollowmere', 'bellcourt']);
  });

  it('the last floor of a path is its end (the boss floor)', () => {
    expect(isPathEnd({ path: 'shore', floor: 2 })).toBe(true);
    expect(isPathEnd({ path: 'shore', floor: 1 })).toBe(false);
    expect(isPathEnd({ path: 'woods', floor: 2 })).toBe(true);
    expect(isPathEnd({ path: 'woods', floor: 1 })).toBe(false);
    expect(isPathEnd(START)).toBe(false);
  });

  it('a path leads on across its seam; a town leads up its first area', () => {
    expect(placeKey(nextPlace({ path: 'shore', floor: 1 }))).toBe('shore-2');
    expect(placeKey(nextPlace({ path: 'shore', floor: 2 }))).toBe('saltwick'); // the Shore ends at the port
    expect(placeKey(nextPlace({ path: 'meadows', floor: 2 }))).toBe('caves-1'); // across the seam
    expect(placeKey(nextPlace({ town: 'reedmouth' }))).toBe('meadows-1');
  });


  it('a town at the end of a branch has only its warp, and nothing lies past it', () => {
    release();
    gotoPlace({ town: 'hollowmere' });
    // no way up (nothing leads on) and no free-standing way down: the warp
    // pedestal is its only door (#1476)
    expect(ways(game.floor).length).toBe(0);
    expect(game.floor.portals.some((p) => p.warp)).toBe(true);
    gotoPlace(nextPlace(game.floor.place)); // a warp past it stays in the town
    expect(game.floor.town).toBeTruthy();
    expect(placeName(game.floor.place)).toBe('Hollowmere Town');
  });
});

describe('training dummy', () => {
  // every town has one on its own ledge against the right wall: it shows your
  // damage numbers but never dies, moves, dodges or fights back
  const dummyHere = () => game.mobs.find((m) => m.training)!;

  beforeEach(() => release());

  it('stands on its own perch at the right wall, up a ladder from a step you can hop onto', () => {
    gotoPlace(START);
    const d = dummyHere(), feet = d.y + d.h;
    const perch = game.floor.platforms.filter((p) => p.block && p.y === feet && d.x >= p.x - d.w && d.x <= p.x + p.w);
    expect(perch.length).toBeGreaterThan(0);
    // the dummy stands on top of the ledge, not inside it: the perch's highest
    // tile is exactly at its feet (#1477)
    const blockTop = Math.min(...game.floor.platforms.filter((p) => p.block === perch[0].block).map((p) => p.y));
    expect(blockTop).toBe(feet);
    const perchRight = Math.max(...game.floor.platforms.filter((p) => p.block === perch[0].block).map((p) => p.x + p.w));
    expect(perchRight).toBe(WORLD.w);
    const perchLeft = Math.min(...game.floor.platforms.filter((p) => p.block === perch[0].block).map((p) => p.x));
    expect(game.floor.npcs?.some((n) => n.y === feet && n.x >= perchLeft)).toBe(false); // nobody else up there

    const ladder = game.floor.ladders.find((l) => l.y1 === feet && l.x > WORLD.w - 16)!;
    expect(ladder).toBeTruthy();
    const hop = game.floor.platforms.find((p) => p.block && p.y === ladder.y2 && ladder.x >= p.x && ladder.x <= p.x + p.w)!;
    expect(hop).toBeTruthy();
    expect(ground().y - hop.y).toBeLessThanOrEqual(16);
  });

  it('its perch sits low, with the way up beside it on the ground', () => {
    gotoPlace(SALTWICK);
    const d = game.mobs.find((m) => m.training)!;
    expect(ground().y - (d.y + d.h)).toBeLessThanOrEqual(6 * 16); // a few storeys, not seven
    const wayUp = game.floor.portals.find((q) => !q.down && !q.warp)!;
    expect(wayUp.y).toBe(ground().y);
  });

  it('takes hits and shows every number, but never dies, dodges, moves or gets angry', () => {
    gotoPlace(START);
    const d = dummyHere(), x = d.x, y = d.y, hp = d.hp;
    game.dmgNums.length = 0;
    player.level = 50;
    for (let i = 0; i < 40; i++) damage(d, 1e6, { more: i < 39, first: i === 0, launch: true });
    step(1); // every cast's hit lands on its own beat
    const shown = game.dmgNums.length, missed = game.dmgNums.some((n) => n.txt === 'MISS');
    step(120);
    player.level = 1;
    expect(game.mobs).toContain(d);
    expect(d.hp).toBe(hp);
    expect(shown).toBe(40);
    expect(missed).toBe(false);
    expect(d.x).toBe(x);
    expect(d.y).toBe(y);
    expect(d.aggro).toBeFalsy();
    expect(d.airTime).toBe(0);
  });
});


describe('training dummy DPS meter', () => {
  // a combo runs from the first hit until DUMMY_DPS.GAP s pass with no hits
  let d: Mob;
  const hit = (dmg: number): void => dpsHit(d, dmg);
  const wait = (secs: number): void => { game.time += secs; dpsTick(d); };
  /** Three hits of `dmg`, 1.5s apart: a 3s combo at dmg/s, then the gap that ends it. */
  const combo = (dmg: number): void => {
    hit(dmg);
    wait(1.5);
    hit(dmg);
    wait(1.5);
    hit(dmg);
    wait(DUMMY_DPS.GAP);
  };

  beforeEach(() => {
    release();
    gotoPlace(START);
    d = game.mobs.find((m) => m.training)!;
  });

  it('counts a real hit', () => {
    damage(d, 1);
    step(1);
    expect(d.dps!.dmg).toBeGreaterThan(0);
  });

  it('reads damage so far over the time since the first hit, waits included', () => {
    hit(1000);
    wait(1);
    hit(1000);
    wait(1.5);
    const now = dpsNow(d.dps!);
    expect(d.dps!.live).toBe(true);
    expect(now.dps).toBeCloseTo(800);
    expect(now.len).toBeCloseTo(2.5);
  });

  it('reads the same damage as a % of your attack (#1705)', () => {
    player.war = 200;
    hit(100);
    expect(fmtDpsPct(dpsNow(d.dps!))).toBe('50%/S');
  });

  it('ends GAP s after the last hit, frozen as LAST over first to last hit', () => {
    combo(1000);
    wait(10);
    expect(d.dps!.live).toBe(false);
    expect(dpsNow(d.dps!).dps).toBeCloseTo(1000);
    expect(d.dps!.last!.dps).toBeCloseTo(1000);
    expect(d.dps!.last!.len).toBeCloseTo(3);
  });

  it('starts a fresh combo on the next hit, keeping LAST', () => {
    combo(1000);
    hit(300);
    expect(d.dps!.live).toBe(true);
    expect(d.dps!.dmg).toBe(300);
    expect(d.dps!.last!.dps).toBeCloseTo(1000);
  });

  it('BEST ignores combos shorter than BEST_MIN', () => {
    hit(1e6);
    wait(DUMMY_DPS.BEST_MIN - 1);
    hit(1e6);
    wait(DUMMY_DPS.GAP);
    expect(d.dps!.last).toBeDefined();
    expect(d.dps!.best).toBeUndefined();
  });

  it('BEST only goes up', () => {
    combo(1000);
    combo(100);
    expect(d.dps!.last!.dps).toBeCloseTo(100);
    expect(d.dps!.best!.dps).toBeCloseTo(1000);
  });

  it('resets when you leave the floor', () => {
    combo(1000);
    gotoPlace(START);
    const fresh = game.mobs.find((m) => m.training)!;
    expect(fresh.dps).toBeUndefined();
  });
});

describe('each sage in his own town', () => {
  /** The sage in a town, if any: in the room his building's door leads into (#1480). */
  const sageIn = (town: string) => {
    gotoPlace({ town });
    const door = game.floor.portals.find((p) => SAGE_ROOM_LIST.includes(roomOf(p.to)!));
    if (!door) return undefined;
    gotoPlace(door.to);
    return game.floor.npcs!.find((n) => n.kind === 'sage');
  };

  it('the Fleetfoot trainer stands in Reedmouth', () => {
    expect(sageIn('reedmouth')?.name).toBe('FLEETFOOT TRAINER');
  });

  it('the Windrunner sage stands in Mossgate', () => {
    expect(sageIn('mossgate')?.name).toBe('WINDRUNNER SAGE');
  });

  it('the Stormcaller expert stands in Banneret Keep', () => {
    expect(sageIn('banneret')?.name).toBe('STORMCALLER EXPERT');
  });

  it('Driftwood has no sage', () => {
    expect(sageIn('driftwood')).toBeUndefined();
  });

  it('Saltwick has no sage', () => {
    expect(sageIn('saltwick')).toBeUndefined();
  });

  it('each sage wears his own job\'s look', () => {
    expect(sageFor(2)).toBe('sage-fleetfoot');
    expect(sageFor(3)).toBe('sage-windrunner');
    expect(sageFor(4)).toBe('sage-stormcaller');
  });

  it('each sage gives the job of the town he stands in', () => {
    expect(sageJob('reedmouth')).toBe(2);
    expect(sageJob('mossgate')).toBe(3);
    expect(sageJob('banneret')).toBe(4);
  });
});

describe('the Driftwood shipwreck (#1304)', () => {
  /** The wreck's tiles: bare blocks west of the town. */
  const wreckTiles = (): Platform[] => game.floor.platforms.filter((p) => p.bare && p.x < 15 * TILE);
  /** The hull's top in column `col` (the ground's top if none). The hull
   *  stands at most 3 tiles high; anything over that is the crow's nest. */
  const topAt = (col: number): number => {
    const hull = wreckTiles().filter((p) => p.x === col * TILE && p.y >= ground().y - 3 * TILE);
    return hull.length ? Math.min(...hull.map((p) => p.y)) : ground().y;
  };
  /** The crow's nest's top: the wreck's highest tile. */
  const nestTop = (): number => Math.min(...wreckTiles().map((p) => p.y));

  beforeEach(() => gotoPlace({ town: 'driftwood' }));

  it('only Driftwood has a wreck', () => {
    const withWreck = TOWNS.filter((t) => t.wreck).map((t) => t.id);
    expect(withWreck).toEqual(['driftwood']);
  });

  it('the wreck is drawn as one piece of decor', () => {
    const wrecks = (game.floor.decor ?? []).filter((d) => d.kind === 'wreck');
    expect(wrecks.length).toBe(1);
  });

  it('its stern steps up one tile at a time', () => {
    const G = ground().y;
    expect(topAt(2)).toBe(G - TILE);
    expect(topAt(3)).toBe(G - 2 * TILE);
    expect(topAt(4)).toBe(G - 3 * TILE);
  });

  it('its bow is a slope up from the sand', () => {
    const slopes = wreckTiles().filter((p) => p.slope);
    expect(slopes.length).toBe(4);
    const allRise = slopes.every((p) => p.dir === 1);
    expect(allRise).toBe(true);
  });

  it('a rope runs from the sand up to the crow\'s nest', () => {
    const rope = game.floor.ropes.find((r) => r.x < TILE);
    expect(rope).toBeDefined();
    expect(rope!.y2).toBe(ground().y);
    expect(rope!.y1).toBe(nestTop());
  });

  it('the crow\'s nest stands well over the stern and the bow', () => {
    const highestDeck = topAt(13);
    expect(highestDeck - nestTop()).toBe(4 * TILE);
  });

  it('players arrive just east of the wreck, on the dais', () => {
    expect(player.x).toBeGreaterThanOrEqual(15 * TILE);
    expect(player.x).toBeLessThan(15 * TILE + 200);
  });
});


describe('shop buildings (#1479)', () => {
  beforeEach(() => release());

  /** The door into a place's shop, if it has one. */
  const shopDoor = (): Portal | undefined => game.floor.portals.find((p) => roomOf(p.to) === 'shop');

  it('every town keeps its shopkeeper indoors, behind a door in its square', () => {
    // but Santa, outdoors (#1580), and the plain rests' shopkeepers (#1666)
    for (const t of TOWNS.filter((q) => !q.gate && !(q.rest && !q.wreck))) {
      const place = t.wards ? { town: t.id, ward: 'market' } : { town: t.id };
      gotoPlace(place);
      expect(game.floor.npcs?.some((n) => n.kind === 'shop'), t.name).toBe(false);
      expect(shopDoor()?.gate, t.name).toBe(true); // the blue spiral, free to use
      expect(game.floor.decor?.some((d) => d.kind === 'shop' && d.x === shopDoor()!.x), t.name).toBe(true);
    }
  });

  it("the castle's gate and keep wards have no shop", () => {
    for (const ward of [undefined, 'keep']) {
      gotoPlace(ward ? { town: 'banneret', ward } : { town: 'banneret' });
      expect(shopDoor(), ward ?? 'gate').toBeUndefined();
    }
  });

  it('Up in the doorway goes in, to the shopkeeper; the exit brings you back to the door', () => {
    gotoPlace(SALTWICK);
    const door = shopDoor()!;
    standAt(door);
    tap('up');
    expect(here()).toBe('saltwick@shop');
    expect(game.floor.npcs?.map((n) => n.kind)).toEqual(['shop']);
    const exit = game.floor.portals[0];
    expect(exit.to).toEqual(SALTWICK);
    expect(Math.abs(player.x + player.w / 2 - exit.x)).toBeLessThan(2); // you come in at the exit
    tap('up');
    expect(here()).toBe('saltwick');
    expect(Math.abs(player.x + player.w / 2 - door.x)).toBeLessThan(2); // and leave by the door
  });

  it("a ward's shop leads back to that ward", () => {
    gotoPlace({ town: 'banneret', ward: 'market' });
    standAt(shopDoor()!);
    tap('up');
    expect(here()).toBe('banneret~market@shop');
    expect(game.floor.portals[0].to).toEqual({ town: 'banneret', ward: 'market' });
  });

  it('the shop is one room, the size of the screen', () => {
    gotoPlace({ town: 'saltwick', room: 'shop' });
    expect(game.floor.w).toBe(BASE_W);
    expect(game.floor.h).toBeGreaterThanOrEqual(BASE_H);
    expect(game.floor.h - BASE_H).toBeLessThan(TILE);
  });
});

/** The top you can stand on of the room's piece of furniture `kind`. */
function topOf(kind: DecorKind): Platform {
  const piece = game.floor.decor!.find((d) => d.kind === kind)!;
  return game.floor.platforms.find((p) => p.bare && p.x < piece.x && piece.x < p.x + p.w)!;
}

/** Jump, then wait to land: where your feet come down. */
function jumpAndLand(): number {
  tap('jump');
  for (let i = 0; i < 90 && !player.onGround; i++) step(1);
  return player.y + player.h;
}

describe('standing on the shop furniture (#1698)', () => {
  beforeEach(() => {
    release();
    gotoPlace({ town: 'saltwick', room: 'shop' });
  });

  /** Stand on `from`, then jump while holding left: where you land. */
  function jumpLeftFrom(from: Platform): number {
    standAt({ x: from.x + 2, y: from.y });
    setKey('left', true);
    const landed = jumpAndLand();
    setKey('left', false);
    return landed;
  }

  it('the counter is a jump up from the floor', () => {
    standAt({ x: topOf('counter').x + 10, y: ground().y });
    expect(jumpAndLand()).toBe(topOf('counter').y);
  });

  it('the crates are a jump up from the counter', () => {
    expect(jumpLeftFrom(topOf('counter'))).toBe(topOf('cratestack').y);
  });

  it('the shelves are a jump up from the crates', () => {
    expect(jumpLeftFrom(topOf('cratestack'))).toBe(topOf('shelves').y);
  });

  it('down and jump drops through the counter to the floor', () => {
    const counter = topOf('counter');
    standAt({ x: counter.x + 10, y: counter.y });
    setKey('down', true);
    tap('jump');
    for (let i = 0; i < 90 && !(player.onGround && player.y + player.h > counter.y); i++) step(1);
    setKey('down', false);
    expect(player.y + player.h).toBe(ground().y);
  });
});

describe("standing on the Training Hall's haybale (#1699)", () => {
  beforeEach(() => {
    release();
    gotoPlace({ town: 'reedmouth', room: 'hall' });
  });

  it('the haybale is a jump up from the floor', () => {
    standAt({ x: topOf('haybale').x + 10, y: ground().y });
    expect(jumpAndLand()).toBe(topOf('haybale').y);
  });

  it('down and jump drops through it to the floor', () => {
    standAt({ x: topOf('haybale').x + 10, y: topOf('haybale').y });
    setKey('down', true);
    tap('jump');
    for (let i = 0; i < 90 && !(player.onGround && player.y + player.h > topOf('haybale').y); i++) step(1);
    setKey('down', false);
    expect(player.y + player.h).toBe(ground().y);
  });
});

describe("standing on the Storm Sanctum's legend case (#1702)", () => {
  beforeEach(() => {
    release();
    gotoPlace({ town: 'banneret', room: 'sanctum' });
  });

  it('the legend case is a jump up from the floor', () => {
    standAt({ x: topOf('legendcase').x + 10, y: ground().y });
    expect(jumpAndLand()).toBe(topOf('legendcase').y);
  });

  it('down and jump drops through it to the floor', () => {
    standAt({ x: topOf('legendcase').x + 10, y: topOf('legendcase').y });
    setKey('down', true);
    tap('jump');
    for (let i = 0; i < 90 && !(player.onGround && player.y + player.h > topOf('legendcase').y); i++) step(1);
    setKey('down', false);
    expect(player.y + player.h).toBe(ground().y);
  });
});

describe("standing on the salon's wig shelf (#1713)", () => {
  beforeEach(() => {
    release();
    gotoPlace({ town: 'saltwick', room: 'salon' });
  });

  it('the wig shelf is a jump up from the floor', () => {
    standAt({ x: topOf('wigshelf').x + 10, y: ground().y });
    expect(jumpAndLand()).toBe(topOf('wigshelf').y);
  });
});

describe('sage buildings (#1480)', () => {
  beforeEach(() => release());

  /** The door in a place that leads into a room other than the shop. */
  const sageDoor = (): Portal | undefined => game.floor.portals.find((p) => SAGE_ROOM_LIST.includes(roomOf(p.to)!));

  it('no sage stands outdoors', () => {
    for (const t of TOWNS) {
      gotoPlace({ town: t.id });
      expect(game.floor.npcs?.some((n) => n.kind === 'sage'), t.name).toBe(false);
    }
  });

  it('each sage keeps his own room: the Training Hall, the Archive, the Storm Sanctum', () => {
    const rooms = ['reedmouth', 'mossgate', 'banneret'].map((town) => {
      gotoPlace({ town });
      return roomOf(sageDoor()!.to);
    });
    expect(rooms).toEqual(['hall', 'library', 'sanctum']);
  });

  it("the Windrunner sage's room is called the Archive (#1700)", () => {
    expect(placeName({ town: 'mossgate', room: 'library' })).toBe('Mossgate Village Archive');
  });

  it("the Archive's bookcases, reading desk and bow case are steps you can stand on (#1700)", () => {
    gotoPlace({ town: 'mossgate', room: 'library' });
    const tops = game.floor.platforms.filter((p) => p.block !== undefined && p.block > 0);
    expect(tops.length).toBe(4);
  });

  it("a sageless town has no sage's building", () => {
    gotoPlace(SALTWICK);
    expect(sageDoor()).toBeUndefined();
  });

  it("the Sanctum's exit brings you back to its door in Banneret Keep's square", () => {
    gotoPlace({ town: 'banneret' });
    const door = sageDoor()!;
    standAt(door);
    tap('up');
    expect(here()).toBe('banneret@sanctum');
    tap('up');
    expect(here()).toBe('banneret');
    expect(Math.abs(player.x + player.w / 2 - door.x)).toBeLessThan(2);
  });
});
