import { defaultKeymap, historyKeymap } from '@codemirror/commands';
import { closeBracketsKeymap } from '@codemirror/autocomplete';
import { markdownKeymap } from '@codemirror/lang-markdown';
import { APP_CHORDS, chordKey, withoutAppShortcuts } from './reservedKeys';

describe('reserved keys', () => {
  test('reads CodeMirror and Tauri notation alike', () => {
    expect(chordKey('Shift-Mod-k', '-')).toBe(chordKey('CmdOrCtrl+Shift+K', '+'));
    expect(chordKey('Mod-[', '-')).toBe('meta+[');
  });

  test('the editor keeps no binding that would swallow an app shortcut', () => {
    const editor = withoutAppShortcuts([...defaultKeymap, ...historyKeymap, ...closeBracketsKeymap, ...markdownKeymap]);
    const clashes = editor.flatMap((b) => [b.key, b.mac]).filter((k): k is string => !!k).map((k) => chordKey(k, '-'))
      .filter((c) => APP_CHORDS.has(c));
    expect(clashes).toEqual([]);
  });

  test('⌘I, ⌘[ and ⌘] belong to Italic and Back/Forward, not the editor', () => {
    const kept = withoutAppShortcuts(defaultKeymap).map((b) => b.key);
    expect(kept).not.toContain('Mod-i');
    expect(kept).not.toContain('Mod-[');
    expect(kept).not.toContain('Mod-]');
    expect(kept).toContain('Mod-a');
  });
});

describe('arrow keys in chords', () => {
  it('"Left" in an accelerator and "ArrowLeft" in a CodeMirror binding are the same key', () => {
    expect(chordKey('CmdOrCtrl+Alt+Left', '+')).toBe(chordKey('Mod-Alt-ArrowLeft', '-'));
  });
});
