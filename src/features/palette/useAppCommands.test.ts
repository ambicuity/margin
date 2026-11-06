import { describe, expect, it, vi } from 'vitest';
import { createDeduper, DUPLICATE_WINDOW_MS } from './useAppCommands';

describe('createDeduper', () => {
  it('runs a command once when the menu and the shortcut both deliver it', () => {
    const run = vi.fn();
    let t = 1000;
    const from = createDeduper(run, () => t);
    from('key')('commandPalette');
    t += 10;
    from('menu')('commandPalette');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('still runs repeated presses from the same source', () => {
    const run = vi.fn();
    let t = 1000;
    const from = createDeduper(run, () => t);
    from('key')('nextTab');
    t += 10;
    from('key')('nextTab');
    t += DUPLICATE_WINDOW_MS;
    from('menu')('nextTab');
    expect(run).toHaveBeenCalledTimes(3);
  });
});
