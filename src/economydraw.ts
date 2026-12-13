import { christmasOn } from './event';
import { ctx } from './canvas';
import { game, player } from './state';
import { pet, petOut } from './pets';
import { labelShadow, text } from './font';
import { keyName } from './input';
import { CARRY_T, carrying, gearDrops, weaponWatt, armorDef, baseWatt, gearDef, type GearItem } from './gear';
import { ICON, iconFrame, shadeIcon } from './icons';
import { labelBackdrop, TINY_H, tinyText, tinyWidth } from './tinyfont';
import { miniRect } from './minimap';
import { drawItemIcon, itemTile } from './itemicons';
import { foodCount, inventory, type FloorItem, type Item, type PotionKind } from './inventory';
import { affords, drops, FLY_T, flying, hatOwned, npcNear, potionPick, potionSweep, RESPEC_PRICE, SAGE_ITEMS, shop, shopCompare, shopRows, stockCount, trainer, wallet, type ShopCompare, type ShopRow } from './economy';
import { myLook } from './look';
import { board, boardRows, isDone, QUEST_MAX, questProgress, questTarget, quests, REROLL_PRICE } from './quests';
import type { Npc } from './types';
import { art } from './artsheets';
import { benchHere, chair } from './chairs';
import { chest, chestNear } from './chests';
import { DECOR_SIZE } from './towndecor';
import { npcFace, npcFrame, sageFor, sageName, type NpcLook } from './npcart';
import { advanceLabel, hereSage } from './sage';
import { clamp } from './util';

/* Coins, town NPCs and the shop window (drawing only; see economy.ts). */

const GOLD = '#ffd166', DARK_GOLD = '#c9952f', HI = '#eaf2ff', DIM = '#8ea3c2', BLUE = '#5fb8f0', SNOW = '#9ad8ff';
/** The dark plate behind a number that sits over a sprite, so light digits
 *  don't lose themselves in the potion's liquid (see hud.ts's bars). */
const PLATE = '#0a112090', PLATE_PAD = 2;

/** How long a drop's last warning lasts, and how long one in/out pulse takes. */
export const FADE_T = 30, FADE_CYCLE = 2;
/** A drop about to go: its alpha eases from full to a quarter and back, one
 *  full pulse every FADE_CYCLE seconds, so it breathes away rather than flashing. */
export const fadeAlpha = (t: number): number =>
  t >= FADE_T ? 1 : 0.25 + 0.75 * Math.abs(Math.sin((Math.PI * t) / FADE_CYCLE));

/** A slow 2px bob, each drop in its own phase (so a row of them doesn't
 *  breathe as one). Every landed drop floats this way, coin pile or loot.
 *  The world's clock by default: the bob holds still with the world (#1615). */
export const bob = (x: number, now = game.time): number =>
  Math.round((Math.sin(now * 2.2 + x * 0.37) - 1) * 1.5);

/** A coin pile: 1-3 stacked coins by value. Landed piles bob slowly up and
 *  down; a pile fades out over its last seconds; picked-up piles fly into you. */
export function drawCoins(): void {
  const now = game.time; // the world's clock (#1615)
  for (const c of drops) {
    ctx.globalAlpha = fadeAlpha(c.t);
    pile(c.x, c.y + (c.landed ? bob(c.x, now) : 0), c.v);
  }
  ctx.globalAlpha = 1;
  // flying: ease from where it lay to whoever picked it up — you for your own,
  // the pet for one it fetched — shrinking to one coin
  for (const f of flying) {
    const tx = f.byPet ? pet.x : player.x, ty = f.byPet ? pet.y : player.y + player.h / 2;
    const k = Math.min(1, f.t / FLY_T), e = k * k * (3 - 2 * k);
    pile(f.x + (tx - f.x) * e, f.y + (ty - f.y) * e - Math.sin(k * Math.PI) * 8, k > 0.5 ? 1 : f.v);
  }
}

function pile(px: number, py: number, v: number): void {
  const n = v >= 20 ? 3 : v >= 8 ? 2 : 1;
  const x = Math.round(px), y = Math.round(py);
  for (let i = 0; i < n; i++) {
    const cx = x - 3 + (i - (n - 1) / 2) * 4, cy = y - 4 - (i % 2) * 2;
    ctx.fillStyle = DARK_GOLD; ctx.fillRect(Math.round(cx), cy, 5, 4);
    ctx.fillStyle = GOLD; ctx.fillRect(Math.round(cx) + 1, cy, 3, 3);
  }
}

/** The tile a piece of loot is drawn as: the item's own glyph, unframed, with
 *  nothing behind it, centred on x with its bottom 2px under y (a 10x10
 *  glyph sits at x - 5, y - 8; a top-tier 12x12 one grows up and out). */
function crate(x: number, y: number, item: FloorItem): void {
  const tile = itemTile(item);
  ctx.drawImage(tile, x - tile.width / 2, y + 2 - tile.height);
}

/** Loot lying on the floor: the item's own icon, fading out the way a coin pile
 *  does and floating on the same bob. */
export function drawGearDrops(): void {
  for (const d of gearDrops) {
    ctx.globalAlpha = fadeAlpha(d.t);
    crate(Math.round(d.x), Math.round(d.y) + (d.landed ? bob(d.x) : 0), d.item);
  }
  ctx.globalAlpha = 1;
  // A piece just taken rides the air to whoever took it: the pet fetches its
  // find back to your shoulder, so it goes to the pet, not to you.
  for (const c of carrying) {
    const k = Math.min(1, c.t / CARRY_T), e = k * k * (3 - 2 * k);
    const tx = c.byPet ? pet.x : player.x, ty = c.byPet ? pet.y : player.y + player.h / 2;
    crate(Math.round(c.x + (tx - c.x) * e), Math.round(c.y + (ty - c.y) * e), c.item);
  }
}

/** The floor's treasure chest (#1767), shut or open, standing on its spot;
 *  beside a shut one, the key that opens it. */
export function drawChest(): void {
  if (!chest) return;
  const img = art(chest.open ? 'chest/open' : 'chest/closed');
  const x = Math.round(chest.x), y = Math.round(chest.y);
  ctx.drawImage(img, x - Math.floor(img.width / 2), y - img.height);
  if (!chestNear()) return;
  labelShadow(ctx);
  text(ctx, `${keyName('up')}: OPEN`, x, y - img.height - 8, 1, GOLD, 'center');
  labelShadow(ctx, false);
}

export function drawNpcs(): void {
  const near = npcNear();
  for (const n of game.floor.npcs ?? []) drawNpc(n, n === near);
  // a town bench you're standing at offers a seat
  const bench = chair.sitting ? undefined : benchHere();
  if (bench) {
    labelShadow(ctx);
    text(ctx, 'F: SIT', Math.round(bench.x), Math.round(bench.y - DECOR_SIZE.bench.h - 8), 1, GOLD, 'center');
    labelShadow(ctx, false);
  }
}

/** Town NPCs' bodies (see npcart.ts): idling, and waving at you when you can
 *  talk to them, each facing their own way (#1762); the quest board just
 *  stands there. Their names are a pass of their own over the rigging (see
 *  drawNpcLabels, #1526). */
function drawNpc(n: Npc, near: boolean): void {
  const sprite = npcSprite(n, near);
  const face = n.kind === 'board' ? 1 : npcFace(npcLook(n));
  ctx.save();
  ctx.translate(Math.round(n.x), Math.round(n.y) + 1);
  ctx.scale(face, 1);
  ctx.drawImage(sprite, -sprite.width / 2, -sprite.height);
  ctx.restore();
  if (n.kind === 'pets') drawBowl(n);
}

/** The NPC names, drawn as a pass over the baked rigging so a name standing
 *  behind a climb is still readable (#1526), below the NPC's feet rather than
 *  above its head (#1543). Tiny font (#1545), on one translucent backdrop
 *  behind the whole name (#1614). */
export function drawNpcLabels(): void {
  const near = npcNear();
  for (const n of game.floor.npcs ?? []) {
    const lines = nameLines(n.name); // the prompt rides the first line (#1527)
    if (n === near) lines[0] = `UP: ${lines[0]}`;
    const wpx = Math.max(...lines.map((l) => tinyWidth(l)));
    const bx = Math.round(Math.round(n.x) - wpx / 2), by = Math.round(n.y + 2);
    labelBackdrop(ctx, bx - 1, by - 1, wpx + 2, lines.length * (TINY_H + 2));
    lines.forEach((line, i) => {
      tinyText(ctx, line, Math.round(n.x), by + i * (TINY_H + 2), n === near ? GOLD : '#e6d6ff', 'center');
    });
  }
}

/** A name's label lines: long names (the sages' above all) break onto two
 *  lines at their space so the label stays a compact block (#1527); short
 *  names stay on the one line they have. */
export function nameLines(name: string): string[] {
  if (name.length <= 12) return [name];
  const at = name.indexOf(' ');
  return at < 0 ? [name] : [name.slice(0, at), name.slice(at + 1)];
}

/** A town NPC's sprite: idling, or waving when you can talk to them; the
 *  quest board just stands there. */
function npcSprite(n: Npc, near: boolean): ReturnType<typeof art> {
  return n.kind === 'board' ? art('npc/board')
    : art(`npc/${npcLook(n)}/${npcFrame(game.time, near, (n.x * 0.37) % 4)}`); // the world's clock (#1615)
}

/** A town NPC's look: its own, else its kind's (a sage's by the job on offer). */
function npcLook(n: Npc): NpcLook {
  return n.look ?? (n.kind === 'sage' ? sageFor(hereSage()!) : n.kind as Exclude<Npc['kind'], 'sage' | 'board'>);
}

/** The pet keeper's food bowl (#1130), on the ground by their left foot (the
 *  market stall's barrel stands on their right), so the stall shows the food
 *  it sells. */
function drawBowl(n: Npc): void {
  const bowl = art('misc/petbowl');
  ctx.drawImage(bowl, Math.round(n.x - 5 - bowl.width), Math.round(n.y - bowl.height + 1));
}

/** The sage's window (screen space): the job on offer, and the reset below it.
 *  Tiny font, so the rows run tight (#1461). */
export function drawTrainer(): void {
  const { w, h } = game.view;
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  const ROW = 12, head = 16, foot = 8;
  const bw = 208, bh = head + SAGE_ITEMS.length * ROW + foot, bx = Math.round((w - bw) / 2), by = Math.round((h - bh) / 2);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  const job = hereSage()!;
  tinyText(ctx, sageName(job), w / 2, by + 5, GOLD, 'center');
  tinyText(ctx, `${wallet.coins}G`, bx + bw - 6, by + 5, GOLD, 'right');
  SAGE_ITEMS.forEach((label, i) => {
    const y = by + head + i * ROW, sel = trainer.sel === i;
    const cost = label === 'ADVANCE' ? 0 : RESPEC_PRICE; // both resets cost the same
    const now = label === 'ADVANCE' ? advanceLabel(job) : label === 'RESKILL' ? `${player.sp} SP` : `${player.ap} AP`;
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(bx + 4.5, y - 3.5, bw - 9, ROW - 1); }
    tinyText(ctx, `${label}  > ${now}`, bx + 9, y, HI, 'left');
    tinyText(ctx, cost ? `${cost}G` : '', bx + bw - 9, y, wallet.coins >= cost ? GOLD : '#e07a8a', 'right');
  });
}

/** The quest board's window: your quests (with progress), then postings, then
 *  the paid re-roll. Tiny font, so the rows run tight (#1461). */
export function drawBoard(): void {
  const { w, h } = game.view;
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  const rows = boardRows();
  const ROW = 12, head = 16, foot = 8;
  const bw = 232, bh = head + rows.length * ROW + foot, bx = Math.round((w - bw) / 2), by = Math.round((h - bh) / 2);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  tinyText(ctx, 'QUEST BOARD', w / 2, by + 5, GOLD, 'center');
  tinyText(ctx, `${quests.length}/${QUEST_MAX}`, bx + bw - 6, by + 5, DIM, 'right');
  rows.forEach((row, i) => {
    const y = by + head + i * ROW;
    if (board.sel === i) { ctx.strokeStyle = GOLD; ctx.strokeRect(bx + 4.5, y - 3.5, bw - 9, ROW - 1); }
    if ('reroll' in row) {
      const afford = wallet.coins >= REROLL_PRICE;
      tinyText(ctx, 'REROLL', bx + 9, y, afford ? HI : DIM, 'left');
      tinyText(ctx, `${REROLL_PRICE}G`, bx + bw - 9, y, afford ? GOLD : '#e07a8a', 'right');
      return;
    }
    const { q, active } = row;
    const tag = active === null ? 'NEW' : isDone(q) ? 'DONE' : `${questProgress(q)}/${q.need}`;
    const col = active === null ? DIM : isDone(q) ? '#9be89b' : HI;
    tinyText(ctx, `${tag}  ${active === null ? `${q.need} ` : ''}${questTarget(q)}`, bx + 9, y, col, 'left');
    tinyText(ctx, `${q.exp}XP ${q.coins}G`, bx + bw - 9, y, GOLD, 'right');
  });
}

/** HUD lines for your active quests: [text, finished]. */
export const questLines = (): [string, boolean][] =>
  quests.map((q) => [isDone(q) ? `${questTarget(q)} DONE` : `${questTarget(q)} ${questProgress(q)}/${q.need}`, isDone(q)]);

/** The wallet line for the HUD: the gold. The potions have their own slots. */
/** Your coins, and while the Christmas event runs (or you still hold some) your snowflakes (#1580). */
export const walletLine = (): string => `${wallet.coins}G` + (christmasOn() || wallet.snow ? `  ${wallet.snow} SNOWFLAKES` : '');

/* The pet food and potion slots in the top-right corner, left of the minimap
   (#975): you can see what you're drinking, what your pet would eat, and how
   many are left without opening the bag. The layout is shared by the drawing
   and the click hit-test. */

/** One slot: a skill's icon, wearing the potion you'd drink, with how many you
 *  carry in the tiny font over its bottom-right corner. */
const SLOT = ICON, SLOT_GAP = 3;

/** The bar's block, hugging the minimap's left edge and lined up with its top. */
function potionBlock(): { x: number; y: number; w: number; h: number } {
  const m = miniRect(), w = 3 * SLOT + 2 * SLOT_GAP;
  return { x: m.x - w - 5, y: m.y, w, h: SLOT };
}

/** The pet food slot's rectangle (screen space): the bar's first slot (#1475). */
export function foodSlot(): { x: number; y: number; w: number; h: number } {
  const b = potionBlock();
  return { x: b.x, y: b.y, w: SLOT, h: SLOT };
}

/** A potion slot's rectangle (screen space), shared by the drawing and the tap. */
export function potionSlot(kind: PotionKind): { x: number; y: number; w: number; h: number } {
  const b = potionBlock();
  return { x: b.x + (kind === 'hp' ? 1 : 2) * (SLOT + SLOT_GAP), y: b.y, w: SLOT, h: SLOT };
}

/** How many of the potion the slot shows (the tier its key would drink right
 *  now, the most efficient for your bar's gap, #1384) are left. */
export const potionSlotCount = (kind: PotionKind): number => potionPick(kind)?.count ?? 0;

/** How much pet food the slot shows: what you carry, full stop. The slot is a
 *  readout — the pet eats on its own, there is nothing here to drink (#1475). */
export const foodSlotCount = (): number => foodCount();

/** The count plate under a slot's icon: how many you carry, below the icon so
 *  it clears the art entirely. The plate is sized to the digits, so a lone 3
 *  and a 99 both sit snugly. */
function slotCount(r: { x: number; y: number }, n: string): void {
  const w = tinyWidth(n), x = r.x + SLOT - w + 1, y = r.y + SLOT + PLATE_PAD + 1;
  ctx.fillStyle = PLATE;
  ctx.fillRect(x - PLATE_PAD, y - PLATE_PAD, w + PLATE_PAD * 2, TINY_H + PLATE_PAD * 2);
  tinyText(ctx, n, x, y, HI);
}

/** The bar you carry, side by side: pet food first — the biscuit icon and your
 *  count, no sweep, as it is never drunk (#1475) — then the two potions, each
 *  a skill-style icon wearing the potion its key drinks right now (the most
 *  efficient tier for your bar's gap, #1384), its liquid saying which kind it
 *  is, and how many of that tier are left sitting below it. The food slot only
 *  shows while a pet is out (#1523). Drinking sweeps the icon dark over the
 *  lockout, as a skill slot does. */
export function drawPotions(): void {
  // the food segment rides with the pet: with no pet out there is nothing to feed
  // and nothing to read out, so the slot hides (#1523)
  if (petOut()) {
    const food = foodSlot();
    iconFrame(ctx, food.x, food.y);
    ctx.drawImage(art('misc/petfood'), food.x, food.y);
    slotCount(food, String(foodSlotCount()));
  }
  for (const kind of ['hp', 'mp'] as PotionKind[]) {
    const r = potionSlot(kind), stack = potionPick(kind);
    iconFrame(ctx, r.x, r.y);
    ctx.drawImage(art(`potion/${kind}/${stack?.tier ?? 'tiny'}`), r.x, r.y);
    shadeIcon(ctx, r.x, r.y, potionSweep(kind));
    slotCount(r, String(potionSlotCount(kind)));
  }
}

/** The shop window's list: how many rows fit at once, and how tall each is.
 *  Seven is more than the stock's four, so a full bag scrolls; eight rows
 *  would grow the window to 182px, past the 180px screen (#1459). The rows
 *  run two pixels taller than the 12px icon each leads with (#1106), so the
 *  icons breathe instead of touching. */
export const LIST_ROWS = 7, ROW_H = 14;

/** How many of the list's rows are on screen: up to LIST_ROWS, and never
 *  fewer than four, so a short stock's window shrinks to fit it. */
const shopShown = (): number => Math.max(4, Math.min(LIST_ROWS, shopRows().length));

/** The list's top row: it starts scrolling once the cursor passes the middle
 *  of the rows on screen, the same rule the bag's list follows (#1542),
 *  instead of waiting for the cursor to reach the last visible row. */
export const shopListTop = (): number => {
  const count = shopRows().length, shown = shopShown();
  return clamp(shop.sel - (shown >> 1), 0, Math.max(0, count - shown));
};

/** The shop window's box (screen space), shared by the drawing and the
 *  click hit-test so a click lands where the window is drawn. Tiny font (#1461):
 *  the head holds the title and the tab bar, the foot one caption line. */
export function shopBox(): { bx: number; by: number; bw: number; bh: number } {
  const { w, h } = game.view;
  const shown = shopShown();
  const head = 30, foot = 24;
  const bw = 208, bh = head + shown * ROW_H + foot;
  return { bx: Math.round((w - bw) / 2), by: Math.round((h - bh) / 2), bw, bh };
}

/** Where a tab's label sits: BUY at the left, SELL a word-width past it. */
const shopTabX = (bx: number, selling: boolean): number => bx + 8 + (selling ? tinyWidth('BUY') + 12 : 0);

/** The BUY / SELL tab's rectangle: the tab bar is clickable. */
export function shopTabBox(selling: boolean): { x: number; y: number; w: number; h: number } {
  const { bx, by } = shopBox();
  const label = selling ? 'SELL' : 'BUY';
  return { x: shopTabX(bx, selling) - 3, y: by + 15 - 4, w: tinyWidth(label) + 6, h: 12 };
}

/** The item a row's icon wears (#1106): a sell row's own bag piece, or the
 *  piece a buy row offers — gear as it is, a potion stack built from its tier,
 *  or pet food. */
function rowItem(r: ShopRow): Item | undefined {
  if (r.slot !== undefined) return inventory[r.slot];
  if (r.item) return { what: 'gear', gear: r.item };
  if (r.tier && (r.kind === 'hp' || r.kind === 'mp')) return { what: 'potion', potion: r.kind, tier: r.tier, count: 1 };
  if (r.food) return { what: 'food', count: 1 };
  return undefined;
}

/** The shop window (screen space). One list, which is the shopkeeper's stock
 *  when buying and your whole bag when selling; Left/Right flip between them.
 *  Both sides read the same way: the item's icon, its name, how many you
 *  carry, and the price. Tiny font (#1461); the rows keep their 14px pitch
 *  because the 12px icons set it, the text centres inside it. */
export function drawShop(): void {
  const { w, h } = game.view;
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  const rows = shopRows(), shown = shopShown();
  const { bx, by, bw, bh } = shopBox();
  const head = 30;
  const buying = !shop.selling;
  ctx.fillStyle = '#101a2e'; ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  tinyText(ctx, 'SHOP', w / 2, by + 5, GOLD, 'center');
  tinyText(ctx, rows.some((r) => r.snow) ? `${wallet.snow} SNOW ${wallet.coins}G` : `${wallet.coins}G`, bx + bw - 6, by + 5, GOLD, 'right');

  // the two lists, shown as a tab bar under the title: the one showing wears
  // an underline, the same as the Esc menu's strip
  const ty = by + 15, tab = buying ? 'BUY' : 'SELL';
  tinyText(ctx, 'BUY', shopTabX(bx, false), ty, buying ? GOLD : DIM, 'left');
  tinyText(ctx, 'SELL', shopTabX(bx, true), ty, buying ? DIM : GOLD, 'left');
  ctx.fillStyle = GOLD; ctx.fillRect(shopTabX(bx, !buying) - 3, ty + 7, tinyWidth(tab) + 6, 1);

  // the list, scrolled once the cursor passes its middle (#1542)
  const top = shopListTop();
  rows.slice(top, top + shown).forEach((r, i) => {
    const y = by + head + i * ROW_H, sel = shop.sel === top + i;
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(bx + 4.5, y - 3.5, bw - 9, 13); }
    // the item's own bare icon leads the row, as the bag's rows wear it
    const item = rowItem(r);
    if (item) drawItemIcon(ctx, item, bx + 6, y - 3);
    if (r.gift) ctx.drawImage(art('misc/gift'), bx + 7, y - 2); // the gift box opens as it's bought: not an item (#1783)
    const name = buying && r.key ? `${r.name} - ${keyName(r.key)}` : r.name;
    // an owned hat's row greys out: it is yours already, not for sale (#1726)
    const owned = hatOwned(r);
    tinyText(ctx, name, bx + (item || r.gift ? 20 : 9), y + 1, owned ? DIM : HI, 'left');
    // a hat is worn and a gift box opened, not stacked: no count beside them (#1677, #1783)
    if (r.hat === undefined && !r.gift) tinyText(ctx, `x${r.count ?? stockCount(r)}`, bx + 140, y + 1, DIM, 'left');
    // the jolly hat you own reads WORN while you wear it, else OWNED, not a price (#1677, #1726)
    const worn = r.hat !== undefined && myLook().hat === r.hat;
    tinyText(ctx, owned ? (worn ? 'WORN' : 'OWNED') : r.snow ? `${r.price} SNOW` : `${r.price}G`, bx + bw - 9, y + 1,
      owned ? DIM : buying && !affords(r) ? '#e07a8a' : r.snow ? SNOW : GOLD, 'right');
  });
  if (!rows.length) tinyText(ctx, 'YOUR BAG IS EMPTY', w / 2, by + head + 6, DIM, 'center');

  const row = rows[Math.min(shop.sel, rows.length - 1)];
  tinyText(ctx, row ? row.desc : 'NOTHING TO SELL',
    w / 2, by + bh - 11, '#5d708f', 'center');

  drawShopCompare();
  if (shop.qtyOpen) drawQty(shop.selling ? 'SELL HOW MANY?' : 'BUY HOW MANY?', shop.qty);
}

/** The quantity dialog (#1516): a small panel over the shop window holding the
 *  two-digit count Z will trade. Up/Down step it (held repeats, wrapping at the
 *  row's caps), Z confirms, Esc backs out to the row. The pet keeper's food row
 *  trades through it too (#1710), and the blacksmith's rows (#1501), with their own labels. */
export function drawQty(label: string, qty: number): void {
  const { w, h } = game.view;
  const bw = 100, bh = 32;
  const x = Math.round((w - bw) / 2), y = Math.round((h - bh) / 2);
  ctx.fillStyle = '#050a14e0'; ctx.fillRect(x - 6, y - 6, bw + 12, bh + 12);
  ctx.fillStyle = '#101c30'; ctx.fillRect(x, y, bw, bh);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, bw - 1, bh - 1);
  tinyText(ctx, label, w / 2, y + 4, DIM, 'center');
  tinyText(ctx, String(Math.max(0, qty)).padStart(2, '0'), w / 2, y + 12, HI, 'center');
  tinyText(ctx, 'Z: OK ESC: BACK', w / 2, y + bh - 9, '#5d708f', 'center');
}

/** The compare readout's one line: the stat the row's piece changes and by how
 *  much — e.g. "WATT 14 (+2)" — or "No difference" when the two pieces tie
 *  (#1445). Blue when the piece raises the stat, red when it lowers it. */
export function compareLine(cmp: ShopCompare): { s: string; col: string } {
  const stat = cmp.kind === 'weapon' ? 'WATT' : 'DEF';
  // a bare slot counts as its bare value: bare fists as WATT_BASE, bare skin as 0 (see beatsEquipped)
  const val = (g: GearItem | null): number =>
    cmp.kind === 'weapon' ? (g ? weaponWatt(g) : baseWatt()) : (g ? armorDef(g) : gearDef());
  const mine = Math.round(val(cmp.equipped)), theirs = Math.round(val(cmp.offered));
  const d = theirs - mine;
  if (d === 0) return { s: 'No difference', col: DIM };
  return { s: `${stat} ${theirs} (${d > 0 ? '+' : ''}${d})`, col: d > 0 ? BLUE : '#e07a8a' };
}

/** The compare readout's box (screen space): a chip sized to its one line,
 *  docked in the top-right corner and held 8px off the edges (#1445). */
export function shopCompareBox(): { x: number; y: number; w: number; h: number } {
  const cmp = shopCompare();
  const line = cmp ? compareLine(cmp).s : '';
  const { w, h } = game.view;
  const pw = tinyWidth(line) + 10, ph = 11;
  return {
    x: clamp(w - 8 - pw, 2, w - pw - 2),
    y: clamp(8, 2, h - ph - 2),
    w: pw, h: ph,
  };
}

/** The compare readout (#1327, docked #1445): a one-line stat diff in the
 *  top-right corner — the stat the row's piece changes and by how much, or
 *  "No difference" — so the shop list stays readable. It draws nothing when
 *  the cursor is off gear. */
export function drawShopCompare(): void {
  const cmp = shopCompare();
  if (!cmp) return;
  const { x, y, w, h } = shopCompareBox();
  const { s, col } = compareLine(cmp);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  tinyText(ctx, s, x + w / 2, y + 3, col, 'center');
}
