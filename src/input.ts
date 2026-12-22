const KEY_MAP: Record<string, string> = {
  arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down',
};

/** Keys we consume on keydown so the page doesn't scroll. */
const PREVENT = new Set(['a', 's', 'z', 'x', 'c', 'v', 'b', 'q', 'w', 'e', 'r', 't', 'f', 'd', 'g', '1', '2', '3', '4', '5', '6', '7', '8', '9', ' ', 'enter', 'escape', 'tab', '[', ']', '\\', '`',
  'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8']); // F1-F8 are emotes (not help, find, reload...)

const keys: Record<string, boolean> = Object.create(null);

interface KeyEv extends Event { key: string; code?: string }

/* Keys are matched by physical position (KeyboardEvent.code), not the typed
   letter, so the controls sit in the same place on any layout: on AZERTY
   the key in QWERTY's Z spot types W but still attacks. Ids stay the
   QWERTY names ('z', 'q', '1', ...); keyName() gives the layout's letter. */
const CODE_IDS: Record<string, string> = {
  Space: ' ', Enter: 'enter', NumpadEnter: 'enter', Escape: 'escape',
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Slash: '/',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
};

/** The input id for a key event: by physical key where the browser says, else by the typed key. */
export function normalize(e: KeyEv): string {
  const c = e.code ?? '';
  if (/^Key[A-Z]$/.test(c)) return c.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(c)) return c.slice(5);
  if (CODE_IDS[c]) return CODE_IDS[c];
  const k = e.key.toLowerCase();
  return KEY_MAP[k] || k;
}

/* ---------------- rebinding ----------------
   Each action is named by the skill it drives (the skill table's slug: 'z' is
   Double Shot's slot, 'q' is Rush Toss's), and `key` is the key it answers to
   out of the box. `binds` says which physical key drives each one; the layout
   is saved in localStorage. A key that's been bound away from its default does
   nothing (unless another action was moved onto it). */
export interface Action { id: string; name: string; key: string }
export const ACTIONS: Action[] = [
  { id: 'left', name: 'LEFT', key: 'left' }, { id: 'right', name: 'RIGHT', key: 'right' },
  { id: 'up', name: 'UP', key: 'up' }, { id: 'down', name: 'DOWN', key: 'down' },
  { id: 'escape', name: 'MENU', key: 'escape' },
  { id: 'double-shot', name: 'MAIN ATTACK', key: 'z' }, { id: 'jump', name: 'JUMP', key: 'c' }, { id: 'feather-step', name: 'GLIDE', key: 'd' },
  { id: 'rush-toss', name: 'RUSH TOSS', key: 'q' }, { id: 'rising-arrows', name: 'RISING ARROWS', key: 'w' },
  { id: 'crystal-tide', name: 'CRYSTAL TIDE', key: 'e' }, { id: 'trefoil-tempest', name: 'TREFOIL TEMPEST', key: 'r' },
  { id: 'pick-up', name: 'PICK UP', key: 'x' }, { id: 'hp-potion', name: 'HP POTION', key: 'a' }, { id: 'bolt-flurry', name: 'MP POTION', key: 's' },
];
const ACTION_IDS = new Set(ACTIONS.map((a) => a.id));
/** The keys those actions answer to by default. */
const DEFAULT_KEYS = new Set(ACTIONS.map((a) => a.key));
/** The action id for a key: an action's default key is a shorthand for it. */
const actionId = (k: string): string => ACTIONS.find((a) => a.key === k || a.id === k)?.id ?? k;
/** The keys named by word rather than by the letter they type. */
const NAMED_KEYS = new Set(['left', 'right', 'up', 'down', 'enter', 'escape']);
/** Keys an action can be bound to: letters, digits, space, a few marks, and
 *  the arrows and Enter/Esc (not the dev keys). */
export const bindable = (k: string): boolean => /^[a-z0-9]$/.test(k) || [' ', ',', '.', '/', ';', "'", '-', '='].includes(k) || NAMED_KEYS.has(k);

const KEYS_STORE = 'verdant-bound:keys';
/** action id -> physical key id. */
export const binds: Record<string, string> = {};
const defaults = (): Record<string, string> => Object.fromEntries(ACTIONS.map((a) => [a.id, a.key]));
export function defaultBinds(): void { Object.assign(binds, defaults()); }

/** Validate a stored layout: each action gets a bindable key, no key twice
 *  (anything else falls back to the defaults). A layout saved while the actions
 *  were named by their key (`{ z: 'j', ... }`) reads as the slug's own key. */
export function cleanBinds(v: unknown): Record<string, string> {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const out: Record<string, string> = {}, used = new Set<string>();
  for (const a of ACTIONS) {
    const k = o[a.id] ?? o[a.key];
    if (typeof k !== 'string' || !bindable(k) || used.has(k)) return defaults();
    out[a.id] = k; used.add(k);
  }
  return out;
}
defaultBinds();
try { Object.assign(binds, cleanBinds(JSON.parse(localStorage.getItem(KEYS_STORE) ?? 'null') ?? defaults())); } catch { /* no storage: defaults */ }
function saveBinds(): void {
  try { localStorage.setItem(KEYS_STORE, JSON.stringify(binds)); } catch { /* no storage */ }
}

/** Put an action on a physical key. Whatever action had that key takes this
 *  one's old key (a swap), so every action always has exactly one key. */
export function bindKey(action: string, key: string): boolean {
  const id = actionId(action);
  if (!ACTION_IDS.has(id) || !bindable(key)) return false;
  // the key's current owner, named by its id or by the key it answers to
  const mine = binds[id];
  const other = ACTIONS.find((a) => a.id !== id && binds[a.id] === key);
  if (other) binds[other.id] = mine;
  binds[id] = key;
  for (const k in keys) keys[k] = false; // nothing stays held across a rebind
  saveBinds();
  return true;
}
export function resetBinds(): void { defaultBinds(); saveBinds(); }

/** The action id a physical key drives: its bound action, nothing if it's an
 *  action's default key that was moved away, else the key itself. */
export function actionFor(phys: string): string {
  for (const a of ACTIONS) if (binds[a.id] === phys) return a.id;
  return ACTION_IDS.has(phys) || DEFAULT_KEYS.has(phys) ? '' : phys;
}

/** Waiting for a key to bind (the keys window): the next key goes here instead of the game. */
export const capture = { fn: null as null | ((phys: string) => void) };

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    const phys = normalize(e as KeyEv);
    // binding a key: the next fresh press (not the held key's auto-repeat) is the new key
    if (capture.fn && (e as KeyboardEvent).repeat) { e.preventDefault(); return; }
    if (capture.fn) { const f = capture.fn; capture.fn = null; e.preventDefault(); f(phys); return; }
    const id = actionFor(phys);
    if (NAMED_KEYS.has(id) || PREVENT.has(id) || PREVENT.has(phys)) e.preventDefault();
    if (!id) return;
    if (!keys[id]) keys[id + '_p'] = true;
    keys[id] = true;
  });

  window.addEventListener('keyup', (e) => {
    const id = actionFor(normalize(e as KeyEv));
    if (id) keys[id] = false;
  });
}

/* ---------------- key names for this layout ---------------- */
const layout = new Map<string, string>();
/** Learn what this keyboard layout types on each physical key (Chromium only;
 *  elsewhere labels stay the QWERTY letters). */
export async function loadLayout(): Promise<void> {
  try {
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
    const m = await kb?.getLayoutMap();
    m?.forEach((v, k) => layout.set(k, v));
  } catch { /* not allowed here (e.g. in an iframe): keep QWERTY labels */ }
}
/** Teach the layout by hand (tests). */
export const setLayout = (m: Record<string, string>): void => { layout.clear(); for (const k in m) layout.set(k, m[k]); };

/** The label to show for an action's bound key: the letter this layout types
 *  on it (upper-case for plain keys, 'SPC' for space). */
export function keyName(input: string): string {
  const phys = binds[input] ?? input;
  if (phys === ' ') return 'SPC';
  if (NAMED_KEYS.has(phys)) return phys === 'escape' ? 'ESC' : phys.toUpperCase();
  const code = /^[a-z]$/i.test(phys) ? 'Key' + phys.toUpperCase() : /^[0-9]$/.test(phys) ? 'Digit' + phys : '';
  const typed = code ? layout.get(code) : undefined;
  return (typed ?? phys).toUpperCase();
}

/** Drive input programmatically (headless tests, console). An action's default
 *  key is a shorthand for the action itself, so 'x' and 'pick-up' are the same. */
export function setKey(id: string, down: boolean): void {
  const k = actionId(KEY_MAP[id.toLowerCase()] || id.toLowerCase());
  if (down && !keys[k]) keys[k + '_p'] = true;
  keys[k] = down;
}

/** True for exactly one physics step after the key goes down. */
export function pressed(id: string): boolean {
  return !!keys[actionId(id.toLowerCase()) + '_p'];
}

/** The confirm key: Z, with Enter and Space as free aliases. */
export const confirmed = (): boolean => pressed('double-shot') || pressed('enter') || pressed(' ');

export function held(id: string): boolean {
  return !!keys[actionId(id.toLowerCase())];
}

export function clearPressed(): void {
  for (const k in keys) if (k.endsWith('_p')) keys[k] = false;
}

/** Menu key repeat: a held key fires once on press, again after REPEAT_DELAY,
 *  then every REPEAT_RATE seconds. */
export const REPEAT_DELAY = 0.35, REPEAT_RATE = 0.08;
const repT: Record<string, number> = Object.create(null);
/** Like pressed(), but keeps firing while the key is held (call once per step). */
export function repeated(id: string, dt: number): boolean {
  const k = id.toLowerCase();
  if (pressed(k)) { repT[k] = REPEAT_DELAY; return true; }
  if (!held(k)) { repT[k] = 0; return false; }
  repT[k] = (repT[k] ?? REPEAT_DELAY) - dt;
  if (repT[k] > 0) return false;
  repT[k] += REPEAT_RATE;
  return true;
}
