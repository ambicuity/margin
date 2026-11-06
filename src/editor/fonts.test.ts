import { describe, expect, it } from 'vitest';
import { columnWidth, fontStack } from './theme';
import { useSettings } from '../stores/settings';

describe('editor fonts', () => {
  it('keeps the chosen number of characters per line for proportional fonts too', () => {
    expect(columnWidth(20, 66, 'IBM Plex Mono')).toBe(792);
    // Plex Sans and Serif set narrower letters, so the same 66 characters take less room.
    expect(columnWidth(20, 66, 'IBM Plex Sans')).toBeLessThan(600);
    expect(columnWidth(20, 66, 'IBM Plex Serif')).toBeLessThan(620);
    expect(columnWidth(20, 66, 'IBM Plex Serif')).toBeGreaterThan(columnWidth(20, 66, 'IBM Plex Sans'));
  });

  it('falls back to a font of the same kind, then to the Mac’s CJK fonts', () => {
    expect(fontStack('IBM Plex Mono')).toMatch(/^'IBM Plex Mono', ui-monospace, Menlo/);
    expect(fontStack('IBM Plex Sans')).toMatch(/^'IBM Plex Sans', -apple-system/);
    expect(fontStack('IBM Plex Serif')).toMatch(/^'IBM Plex Serif', 'New York', Georgia/);
    for (const font of ['IBM Plex Mono', 'IBM Plex Sans', 'Courier Prime'] as const) {
      expect(fontStack(font)).toContain("'PingFang SC'");
      expect(fontStack(font)).toContain("'Hiragino Sans'");
      expect(fontStack(font)).toContain("'Apple SD Gothic Neo'");
    }
    expect(fontStack('IBM Plex Serif')).toContain("'Hiragino Mincho ProN'");
  });

  it('the setting accepts the new fonts and rejects unknown ones', () => {
    useSettings.getState().set({ editorFont: 'IBM Plex Serif' });
    expect(useSettings.getState().editorFont).toBe('IBM Plex Serif');
    useSettings.getState().set({ editorFont: 'Comic Sans' as never });
    expect(useSettings.getState().editorFont).toBe('IBM Plex Serif');
  });
});
