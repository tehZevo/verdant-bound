import { ctx } from './canvas';
import { game } from './state';
import { tinyText } from './tinyfont';
import { art } from './artsheets';
import { wallet } from './economy';
import { drawQty } from './economydraw';
import { isGround, PET_WALK_FRAMES, petHatSpot, petWalkFps, type PetMotion } from './petart';
import { PET_HAT_PRICE, PET_HATS } from './pethatart';
import { foodCount } from './inventory';
import { CUSTOM_PRICE, FOOD_PRICE, LICENSE_PRICE, nextStageXp, PET_SHOP_ROWS, pet, PET_KINDS, petEvolved, petOut, petCustoms, petShop, petShopRows, petShopScroll, petStage, petXp, type PetKind, type ShopRow } from './pets';

/* The pet following you, and the pet keeper's window (drawing only; see pets.ts). */

const GOLD = '#ffd166', HI = '#eaf2ff', DIM = '#8ea3c2', POOR = '#e07a8a', MINE = '#9be89b';

/** How fast a resting pet's two frames turn over (frames/s): a drowsy blink. */
const REST_FPS = 0.75;

/** The pet's frame for this moment: a flyer's two frames flap (or bob) in
 *  turn; a ground pet trots (at its own frame rate) while it moves, holds its leap in the air, and
 *  sways its tail, slower, standing. Any pet resting turns its rest over slowest. */
function petFrameAt(kind: PetKind, t: number, motion: PetMotion, evo: boolean): { motion: PetMotion; frame: number } {
  if (motion === 'rest') return { motion, frame: Math.floor(t * REST_FPS) % 2 };
  if (!isGround(kind)) return { motion: 'idle', frame: Math.floor(t * 8) % 2 };
  if (motion === 'trot') return { motion, frame: Math.floor(t * petWalkFps(kind, evo)) % PET_WALK_FRAMES };
  if (motion === 'jump') return { motion, frame: 0 };
  return { motion: 'idle', frame: Math.floor(t * 2) % 2 };
}

/** The sheet key of a pet's frame (its grown form's under evo/). */
function petKey(kind: PetKind, motion: PetMotion, frame: number, evo: boolean): string {
  const at = evo ? `pet/${kind}/evo` : `pet/${kind}`;
  if (motion === 'trot') return `${at}/walk/${frame}`;
  if (motion === 'jump') return `${at}/jump`;
  if (motion === 'rest') return `${at}/rest/${frame}`;
  return `${at}/${frame}`;
}

/** The pet's sprite for this moment (see petFrameAt), in its base or grown form. */
export function petSprite(kind: PetKind, t: number, flip = false, motion: PetMotion = 'idle', evo = false): HTMLCanvasElement {
  const f = petFrameAt(kind, t, motion, evo);
  return art(petKey(kind, f.motion, f.frame, evo), flip);
}

/** The pet following you, centred on where it flies, facing its way. */
export function drawPet(): void {
  if (!pet.kind || !petOut()) return;
  drawPetKind(pet.kind, pet.x, pet.y, pet.anim, pet.face, pet.motion, pet.hat, petEvolved(pet.kind));
}

/** Draw a pet of `kind` at a spot: ours, or another player's as the network
 *  tells us it moved (its flap runs off the local clock, so it needn't be sent).
 *  A flyer is centred on the spot; a ground pet stands on it. */
export function drawPetKind(kind: PetKind, x: number, y: number, t = game.time, face = 1, motion: PetMotion = 'idle', hat = 0, evo = false): void {
  const s = petSprite(kind, t, face < 0, motion, evo);
  const top = isGround(kind) ? y - s.height : y - s.height / 2;
  const sx = Math.round(x - s.width / 2), sy = Math.round(top);
  ctx.drawImage(s, sx, sy);
  if (PET_HATS[hat - 1]) drawPetHat(kind, t, motion, evo, face, hat, sx, sy, s.width); // 0 (or a bad one off the wire): none
}

/** A pet's hat, on its head spot for this frame (so it rides the bob and the
 *  trot), mirrored with the pet when it faces left. `sx`/`sy` is the pet
 *  sprite's top-left, `sw` its width. */
function drawPetHat(kind: PetKind, t: number, motion: PetMotion, evo: boolean, face: number, hat: number, sx: number, sy: number, sw: number): void {
  const h = art(`pethat/${hat}`, face < 0);
  const f = petFrameAt(kind, t, motion, evo), [ax, ay] = petHatSpot(kind, f.frame, f.motion, evo);
  const left = ax - (h.width >> 1); // in the pet's frame, facing right
  const x = face < 0 ? sw - left - h.width : left;
  ctx.drawImage(h, sx + x, sy + ay - h.height + 1);
}

/** A pet row's status: what you'd pay, or that you own it (and whether it's with you). */
function status(kind: PetKind): [string, string] {
  if (pet.kind === kind) return ['WITH YOU', MINE];
  if (pet.owned.includes(kind)) return [pet.licensed ? 'OWNED' : 'NO LICENSE', DIM];
  const price = PET_KINDS[kind].price;
  return [`${price}G`, wallet.coins >= price ? GOLD : POOR];
}

/** An owned pet's growth this run (#1586): its stage, and its XP toward the next. */
function growth(kind: PetKind): string {
  const next = nextStageXp(kind);
  return `STAGE ${petStage(kind)}  ${next === null ? `${petXp(kind)} XP` : `${petXp(kind)}/${next} XP`}`;
}

/** The line under the list: what the highlighted row is / does. */
function caption(row: ShopRow): string {
  if (row.type === 'license') return 'LETS YOUR PETS OUT, FOR THIS RUN';
  if (row.type === 'pet') return PET_KINDS[row.kind].desc;
  if (row.type === 'hat') return PET_HATS[row.n - 1].event ? 'A JOLLY HAT - DECEMBER ONLY' : 'A HAT FOR WHICHEVER PET IS OUT';
  if (row.type === 'food') return 'A MINUTE OUT OF TOWN FOR YOUR PET';
  return row.desc;
}

/** A hat row's status: its price, or that you own it (and whether it's on). */
function hatStatus(n: number): [string, string] {
  if (pet.hat === n) return ['WEARING', MINE];
  if (pet.hats.includes(n)) return ['OWNED', DIM];
  return [`${PET_HAT_PRICE}G`, wallet.coins >= PET_HAT_PRICE ? GOLD : POOR];
}

/** The pet keeper's window (screen space): one scrollable list — the license, every pet
 *  (sprite, price/owned) then the global customizations — navigated with
 *  up/down; Z acts on the highlighted row. Tiny font (#1461); the rows keep
 *  their sprite-driven pitch and the text centres inside each. */
export function drawPetShop(): void {
  const { w, h } = game.view;
  ctx.fillStyle = '#050a14c8'; ctx.fillRect(0, 0, w, h);
  const rows = petShopRows(), row = rows[petShop.sel];
  const ROW = 18, bw = 196, bh = 36 + PET_SHOP_ROWS * ROW;
  const bx = Math.round((w - bw) / 2), by = Math.round((h - bh) / 2);
  ctx.fillStyle = '#101a2e'; ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  tinyText(ctx, 'PET KEEPER', w / 2, by + 5, GOLD, 'center');
  tinyText(ctx, `${wallet.coins}G`, bx + bw - 6, by + 5, GOLD, 'right');
  const now = performance.now() / 1000, c = petCustoms();
  const top = petShopScroll();
  rows.slice(top, top + PET_SHOP_ROWS).forEach((r, vi) => {
    const i = top + vi, y = by + 20 + vi * ROW, sel = petShop.sel === i;
    if (sel) { ctx.strokeStyle = GOLD; ctx.strokeRect(bx + 4.5, y - 1.5, bw - 9, ROW - 1); }
    if (r.type === 'license') {
      tinyText(ctx, 'PET LICENSE', bx + 14, y + 6, HI, 'left');
      if (pet.licensed) tinyText(ctx, 'LICENSED', bx + bw - 9, y + 6, MINE, 'right');
      else tinyText(ctx, `${LICENSE_PRICE}G`, bx + bw - 9, y + 6, wallet.coins >= LICENSE_PRICE ? GOLD : POOR, 'right');
    } else if (r.type === 'pet') {
      // the selected pet flaps; the rest hold still
      // in the form it has grown into
      const s = petSprite(r.kind, sel ? now : 0, false, 'idle', petEvolved(r.kind));
      ctx.drawImage(s, Math.round(bx + 16 - s.width / 2), Math.round(y + (ROW - 2 - s.height) / 2));
      // an owned pet's stage and XP sit on a second line, under its name and status
      const owned = pet.owned.includes(r.kind), ty = owned ? y + 2 : y + 6;
      const [label, col] = status(r.kind);
      tinyText(ctx, PET_KINDS[r.kind].name, bx + 30, ty, HI, 'left');
      tinyText(ctx, label, bx + bw - 9, ty, col, 'right');
      if (owned) tinyText(ctx, growth(r.kind), bx + 30, y + 9, DIM, 'left');
    } else if (r.type === 'food') {
      const s = art('misc/petfood');
      ctx.drawImage(s, Math.round(bx + 16 - s.width / 2), Math.round(y + (ROW - 2 - s.height) / 2));
      tinyText(ctx, `PET FOOD x${foodCount()}`, bx + 30, y + 6, HI, 'left');
      tinyText(ctx, `${FOOD_PRICE}G`, bx + bw - 9, y + 6, wallet.coins >= FOOD_PRICE ? GOLD : POOR, 'right');
    } else if (r.type === 'hat') {
      const s = art(`pethat/${r.n}`);
      ctx.drawImage(s, Math.round(bx + 16 - s.width / 2), Math.round(y + (ROW - 2 - s.height) / 2));
      tinyText(ctx, PET_HATS[r.n - 1].name, bx + 30, y + 6, HI, 'left');
      const [label, col] = hatStatus(r.n);
      tinyText(ctx, label, bx + bw - 9, y + 6, col, 'right');
    } else {
      const on = c[r.key], price = CUSTOM_PRICE[r.key];
      tinyText(ctx, r.label, bx + 14, y + 6, on ? MINE : DIM, 'left');
      if (pet.bought.includes(r.key)) tinyText(ctx, on ? 'ON' : 'OFF', bx + bw - 12, y + 6, on ? MINE : POOR, 'right');
      else tinyText(ctx, `${price}G`, bx + bw - 12, y + 6, wallet.coins >= price ? GOLD : POOR, 'right');
    }
  });
  // little arrows show there are more rows above / below the list
  ctx.fillStyle = DIM;
  if (top > 0) for (let k = 0; k < 3; k++) ctx.fillRect(bx + bw - 7 - k, by + 18 - k, 2 * k + 1, 1);
  if (top + PET_SHOP_ROWS < rows.length) for (let k = 0; k < 3; k++) ctx.fillRect(bx + bw - 7 - k, by + 20 + PET_SHOP_ROWS * ROW - 2 + k, 2 * k + 1, 1);
  tinyText(ctx, caption(row), w / 2, by + bh - 10, '#5d708f', 'center');
  if (petShop.qtyOpen) drawQty('BUY HOW MANY?', petShop.qty); // the food row's how-many dialog (#1710)
}
