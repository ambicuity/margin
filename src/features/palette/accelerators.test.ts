import { describe, expect, it } from 'vitest';
import { kbdGlyphs, matchesChord, parseAccelerator } from './accelerators';

describe('arrow keys', () => {
  it('show as arrows and match the arrow keys', () => {
    expect(kbdGlyphs('CmdOrCtrl+Alt+Left')).toBe('⌥⌘←');
    expect(kbdGlyphs('CmdOrCtrl+Alt+Shift+Right')).toBe('⌥⇧⌘→');
    const chord = parseAccelerator('CmdOrCtrl+Alt+Left');
    const press = (key: string, code: string) => new KeyboardEvent('keydown', { key, code, metaKey: true, altKey: true });
    expect(matchesChord(press('ArrowLeft', 'ArrowLeft'), chord)).toBe(true);
    expect(matchesChord(press('ArrowRight', 'ArrowRight'), chord)).toBe(false);
  });
});
