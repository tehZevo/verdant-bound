import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from './helpers';
import { migrateKeys } from '../src/storage';

describe('the storage-key rename (#858)', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', memoryStorage()); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('a value stored under an old archer-game:* key moves to its verdant-bound:* key', () => {
    localStorage.setItem('archer-game:save', '{"v":13}');
    localStorage.setItem('archer-game:look-scarfed', '1');
    migrateKeys();
    expect(localStorage.getItem('verdant-bound:save')).toBe('{"v":13}');
    expect(localStorage.getItem('verdant-bound:look-scarfed')).toBe('1');
    expect(localStorage.getItem('archer-game:save')).toBeNull();
    expect(localStorage.getItem('archer-game:look-scarfed')).toBeNull();
    // a key with no old value stays absent
    expect(localStorage.getItem('verdant-bound:map')).toBeNull();
  });
});