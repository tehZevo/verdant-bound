/* ============================================================
   STORAGE
   The saved-state keys were named for the repo's old title,
   archer-game:*. They are renamed to verdant-bound:* (#858): any
   value stored under an old key moves to its new one the first the
   game runs after the rename. Both entries (boot.ts and main.ts)
   import this before reading stored state, so the move happens
   before anything reads a key.
   ============================================================ */

/** Each old key, and the new key its value moves to. */
const RENAMED: [string, string][] = [
  ['archer-game:save', 'verdant-bound:save'],
  ['archer-game:settings', 'verdant-bound:settings'],
  ['archer-game:keys', 'verdant-bound:keys'],
  ['archer-game:look', 'verdant-bound:look'],
  ['archer-game:look-scarfed', 'verdant-bound:look-scarfed'],
  ['archer-game:name', 'verdant-bound:name'],
  ['archer-game:achievements', 'verdant-bound:achievements'],
  ['archer-game:looks-unlocked', 'verdant-bound:looks-unlocked'],
  ['archer-game:map', 'verdant-bound:map'],
  ['archer-game:pets-owned', 'verdant-bound:pets-owned'],
];

/** localStorage when available (absent in headless tests unless stubbed). */
const store = (): Storage | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};

/** Move every value stored under an old key to its new one. */
export function migrateKeys(): void {
  const s = store();
  if (!s) return;
  for (const [oldKey, newKey] of RENAMED) {
    try {
      const v = s.getItem(oldKey);
      if (v !== null) { s.setItem(newKey, v); s.removeItem(oldKey); }
    } catch { /* storage full or blocked */ }
  }
}

migrateKeys(); // the move runs as soon as this module loads