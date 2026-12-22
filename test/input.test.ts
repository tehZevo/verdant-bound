import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arena, dummy, memoryStorage } from './helpers';
import {
  actionFor,
  ACTIONS,
  bindKey,
  binds,
  capture,
  cleanBinds,
  keyName,
  normalize,
  resetBinds,
  setKey,
  setLayout,
} from '../src/input';
import { KEYS_ROW, KEYS_SHOWN, KEYS_TOP, KEY_ROWS, keysBox, keysH, keysScroll, keysTap, keysUi } from '../src/keys';
import { BASE_H } from '../src/viewsize';
import { openSettings, settingsKey, settingsUi, SETTING_ROWS } from '../src/settings';
import { advance, blend, drawDue } from '../src/loop';
import { countFrame, meter } from '../src/fps';
import { drawBlended, noteStep } from '../src/interp';
import { P } from '../src/config';
import { player } from '../src/state';

/** A fake keyboard event: what the key types (key) and where it sits (code). */
const keyEvent = (key: string, code?: string) => ({ key, code }) as unknown as Parameters<typeof normalize>[0];

describe('keyboard layouts (e.g. AZERTY)', () => {
  afterEach(() => setLayout({}));

  it('keys go by where they sit, so the key in the Z spot is Z on any layout', () => {
    expect(normalize(keyEvent('w', 'KeyZ'))).toBe('z');
    expect(normalize(keyEvent('a', 'KeyQ'))).toBe('q');
  });

  it('digits, space, arrows and Enter go by the physical key too', () => {
    expect(normalize(keyEvent('&', 'Digit1'))).toBe('1');
    expect(normalize(keyEvent(' ', 'Space'))).toBe(' ');
    expect(normalize(keyEvent('ArrowUp', 'ArrowUp'))).toBe('up');
    expect(normalize(keyEvent('Enter', 'NumpadEnter'))).toBe('enter');
  });

  it('without a code, the key itself is used', () => {
    expect(normalize(keyEvent('ArrowLeft'))).toBe('left');
    expect(normalize(keyEvent('X'))).toBe('x');
  });


});

describe('rebinding keys', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    resetBinds();
  });
  afterEach(() => {
    resetBinds();
    keysUi.open = false;
    settingsUi.open = false;
    vi.unstubAllGlobals();
  });

  it('by default every action is on its own key', () => {
    for (const a of ACTIONS) {
      expect(binds[a.id]).toBe(a.key);
      expect(actionFor(a.key)).toBe(a.id);
    }
  });

  it('the movement keys and the menu key are actions too', () => {
    for (const [id, key] of [['left', 'left'], ['right', 'right'], ['up', 'up'], ['down', 'down'], ['escape', 'escape']]) {
      const a = ACTIONS.find((a) => a.id === id)!;
      expect(a.key).toBe(key);
      expect(binds[id]).toBe(key);
      expect(actionFor(key)).toBe(id);
    }
  });

  it('a rebound key drives its action, and the old key does nothing', () => {
    bindKey('double-shot', 'j');
    expect(actionFor('j')).toBe('double-shot');
    expect(keyName('double-shot')).toBe('J');
    expect(actionFor('z')).toBe('');
  });

  it('keys that are not actions pass straight through', () => {
    expect(actionFor('left')).toBe('left');
    expect(actionFor('escape')).toBe('escape');
  });

  it('taking a key another action had swaps the two', () => {
    bindKey('double-shot', 'j');
    bindKey('jump', 'j');
    expect(binds['jump']).toBe('j');
    expect(binds['double-shot']).toBe('c');
    expect(actionFor('c')).toBe('double-shot');
    expect(actionFor('j')).toBe('jump');
  });

  it('the arrows, Enter and Esc can be bound', () => {
    bindKey('double-shot', 'left');
    expect(binds['double-shot']).toBe('left');
    expect(actionFor('left')).toBe('double-shot');
    expect(keyName('double-shot')).toBe('LEFT');
    bindKey('double-shot', 'z');
    expect(binds['double-shot']).toBe('z');
  });

  it('the layout is saved', () => {
    bindKey('jump', 'j');
    expect(JSON.parse(localStorage.getItem('verdant-bound:keys')!).jump).toBe('j');
  });

  it('a stored layout with a key used twice, or a bad key, falls back to the defaults', () => {
    expect(cleanBinds({ ...binds, 'rush-toss': 'z' })['double-shot']).toBe('z');
    expect(cleanBinds({ ...binds, 'rush-toss': 'f1' })['rush-toss']).toBe('q');
  });

  it('a layout saved while the actions were named by their key loads unchanged', () => {
    const b = cleanBinds({
      z: 'j', c: 'k', d: 'f', q: 'g', w: 'h', e: 't', r: 'y', x: 'u', a: 'i', s: 'o',
      left: 'p', right: 'l', up: 'm', down: ';', escape: 'n',
    });
    expect(b['double-shot']).toBe('j');
    expect(b['jump']).toBe('k');
    expect(b['bolt-flurry']).toBe('o');
    expect(b['left']).toBe('p');
    expect(b['escape']).toBe('n');
  });


  describe('the keys window (settings, then KEYS)', () => {
    /** The Jump row's index in the keys window. */
    const jumpRow = () => ACTIONS.findIndex((a) => a.id === 'jump');

    /** Open the keys window and pick the Jump row. */
    function pickJump(): void {
      openSettings();
      settingsUi.sel = SETTING_ROWS.indexOf('keys');
      settingsKey('enter');
      keysUi.sel = jumpRow();
      settingsKey('enter');
    }

    it('the KEYS row opens it', () => {
      openSettings();
      settingsUi.sel = SETTING_ROWS.indexOf('keys');
      settingsKey('enter');
      expect(keysUi.open).toBe(true);
    });

    it('Enter on an action waits for a key, and arrows do nothing meanwhile', () => {
      pickJump();
      expect(keysUi.waiting).toBe(true);
      expect(capture.fn).toBeTruthy();
      settingsKey('down');
      expect(keysUi.sel).toBe(jumpRow());
    });

    it('the next key pressed binds the action', () => {
      pickJump();
      capture.fn!('k');
      expect(binds['jump']).toBe('k');
      expect(keysUi.waiting).toBe(false);
      expect(capture.fn).toBeFalsy();
    });

    it('Esc while waiting cancels', () => {
      pickJump();
      capture.fn!('escape');
      expect(binds['jump']).toBe('c');
      expect(keysUi.waiting).toBe(false);
    });

    it('an arrow is a bindable key, and binds the action', () => {
      pickJump();
      capture.fn!('left');
      expect(binds['jump']).toBe('left');
      expect(keysUi.note).toContain('JUMP');
    });

    it('RESET restores the default layout', () => {
      pickJump();
      capture.fn!('k');
      keysUi.sel = KEY_ROWS - 2;
      settingsKey('enter');
      expect(binds['jump']).toBe('c');
    });

    it('Esc closes it, back to the settings', () => {
      pickJump();
      capture.fn!('k');
      settingsKey('escape');
      expect(keysUi.open).toBe(false);
      expect(settingsUi.open).toBe(true);
    });

    it('the list is shorter than the window and scrolls to follow the selection', () => {
      expect(KEYS_SHOWN).toBeLessThan(KEY_ROWS);
      expect(keysH()).toBeLessThan(BASE_H);
      pickJump();
      expect(keysScroll()).toBe(jumpRow() - (KEYS_SHOWN >> 1)); // centred on the row
      keysUi.sel = KEY_ROWS - 1; // DONE, at the bottom of the list
      expect(keysScroll()).toBe(KEY_ROWS - KEYS_SHOWN); // the window shows its tail
      keysUi.sel = 0;
      expect(keysScroll()).toBe(0);
    });

    it('a tap picks the row under the cursor once the list has scrolled', () => {
      openSettings();
      settingsUi.sel = SETTING_ROWS.indexOf('keys');
      settingsKey('enter');
      keysUi.sel = KEY_ROWS - 1;
      const b = keysBox(320, BASE_H);
      keysTap(b.x + 10, b.y + KEYS_TOP + KEYS_ROW, 320, BASE_H); // the second visible row
      expect(keysUi.sel).toBe(KEY_ROWS - KEYS_SHOWN + 1);
    });
  });
});

describe('the game loop', () => {
  it('a frame can run several catch-up steps, but a tap fires once, not on each', () => {
    arena(20);
    dummy(150);
    player.cdMax['double-shot'] = 0;
    setKey('z', true);
    const steps = advance({ acc: 0 }, P.STEP * 3 + 1e-6, false);
    setKey('z', false);
    expect(steps).toBe(3);
    expect(player.casting.queued).toBe(null);
    expect(player.cast).toBe('shoot');
  });

  describe('drawing between steps', () => {
    beforeEach(() => {
      arena(20);
      player.x = 100;
      noteStep();
      player.x = 110; // the step moved her 10px
    });

    it('draws her the blend of the way from the last step', () => {
      let drawnX = 0;
      drawBlended(0.5, () => { drawnX = player.x; });
      expect(drawnX).toBe(105);
    });

    it('puts the real position back once drawn', () => {
      drawBlended(0.5, () => {});
      expect(player.x).toBe(110);
    });

    it('draws a jump (a warp) where it landed, not swept across', () => {
      player.x = 400;
      let drawnX = 0;
      drawBlended(0.5, () => { drawnX = player.x; });
      expect(drawnX).toBe(400);
    });
  });

  describe('the frame rate setting', () => {
    it('a fast display frame runs no step, and carries its time to the next', () => {
      arena(20);
      const clock = { acc: 0 };
      expect(advance(clock, 1 / 144, false)).toBe(0);
      expect(clock.acc).toBe(1 / 144);
    });

    it('at 30, a frame draws only when the world stepped', () => {
      expect(drawDue({ acc: 0 }, 1 / 144, 0, false, '30')).toBe(false);
      expect(drawDue({ acc: 0 }, 1 / 144, 1, false, '30')).toBe(true);
    });

    it('at 30, the world is drawn as it is, not blended', () => {
      expect(blend({ acc: P.STEP / 2 }, false, '30')).toBe(1);
    });

    it('at 60 and unlimited, the world is drawn blended between steps', () => {
      expect(blend({ acc: P.STEP / 2 }, false, '60')).toBe(0.5);
      expect(blend({ acc: P.STEP / 2 }, false, 'unlimited')).toBe(0.5);
    });

    it('at 60, a 144 Hz display draws 60 frames a second', () => {
      const gate = { acc: 0 };
      let draws = 0;
      for (let i = 0; i < 144 * 10; i++) if (drawDue(gate, 1 / 144, 0, false, '60')) draws++;
      expect(Math.round(draws / 10)).toBe(60); // averaged over ten seconds
    });

    it('at 60, a 60 Hz display draws every frame', () => {
      const gate = { acc: 0 };
      let draws = 0;
      for (let i = 0; i < 60; i++) if (drawDue(gate, 1 / 60, 0, false, '60')) draws++;
      expect(draws).toBe(60);
    });

    it('unlimited draws every display frame', () => {
      expect(drawDue({ acc: 0 }, 1 / 240, 0, false, 'unlimited')).toBe(true);
    });
  });

  it('the dev counter reads the frames drawn per second', () => {
    for (let i = 0; i < 40; i++) countFrame(1 / 60); // past the half second it counts over
    expect(meter.fps).toBe(60);
  });

  it('the dev counter leaves out frames that skipped their draw', () => {
    for (let i = 0; i < 80; i++) countFrame(1 / 120, i % 2 === 0); // a 120 Hz display drawing every other frame
    expect(meter.fps).toBe(60);
  });

  it('a frozen world runs no steps, and drops the time', () => {
    const clock = { acc: 0.05 };
    expect(advance(clock, 0.1, true)).toBe(0);
    expect(clock.acc).toBe(0);
  });
});
