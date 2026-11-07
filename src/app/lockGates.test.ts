import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCommand } from '../features/palette/commands';
import { setupWelcomeLibrary } from '../features/document/testSetup';
import { useLock } from '../stores/lock';
import { useView } from '../stores/view';
import { handleUrls } from './urlLinks';

describe('while Margin is locked', () => {
  beforeEach(async () => {
    await setupWelcomeLibrary();
    useView.setState({ sidebar: true });
    useLock.setState({ locked: true, unlocking: false, error: '' });
  });
  afterEach(() => useLock.setState({ locked: false }));

  it('menu commands and shortcuts do nothing', async () => {
    await runCommand('toggleSidebar');
    expect(useView.getState().sidebar).toBe(true);
    useLock.setState({ locked: false });
    await runCommand('toggleSidebar');
    expect(useView.getState().sidebar).toBe(false);
  });

  it('margin:// links wait until Margin is unlocked', async () => {
    let done = false;
    const pending = handleUrls(['margin://search?q=rabbit']).then(() => { done = true; });
    await new Promise((r) => setTimeout(r, 20));
    expect(done).toBe(false);
    expect(useView.getState().pop).not.toBe('palette');
    useLock.setState({ locked: false });
    await pending;
    expect(useView.getState().pop).toBe('palette');
  });
});
