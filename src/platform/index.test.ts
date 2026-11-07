import { afterEach, describe, expect, it } from 'vitest';
import { applyPlatformClass, can, capabilitiesOf, platform, platformFromEnv, setPlatformForTests } from './index';

describe('platform', () => {
  afterEach(() => setPlatformForTests(null));

  it('comes from the build: ios, the Mac (darwin), or a plain browser', () => {
    expect(platformFromEnv('ios')).toBe('ios');
    expect(platformFromEnv('darwin')).toBe('macos');
    expect(platformFromEnv(undefined)).toBe('web');
    expect(platformFromEnv('android')).toBe('web');
  });

  it('the tests run as the browser build unless they ask otherwise', () => {
    expect(platform()).toBe('web');
    setPlatformForTests('ios');
    expect(platform()).toBe('ios');
  });

  it('iPhone and iPad: no menu bar, Settings window, printing, window chrome, quitting or hover', () => {
    setPlatformForTests('ios');
    for (const cap of ['nativeMenu', 'settingsWindow', 'print', 'windowChrome', 'quit', 'hover', 'officeImport', 'grammar', 'shortcutHints'] as const) {
      expect(can(cap), cap).toBe(false);
    }
  });

  it('the Mac can do everything; the browser build like the Mac but without native windows and menus', () => {
    expect(Object.values(capabilitiesOf('macos')).every(Boolean)).toBe(true);
    const web = capabilitiesOf('web');
    expect(web.nativeMenu).toBe(false);
    expect(web.settingsWindow).toBe(false);
    expect(web.print).toBe(true);
  });

  it('marks <html> with the platform for the styles that differ', () => {
    const root = document.createElement('html');
    setPlatformForTests('ios');
    applyPlatformClass(root);
    expect(root.classList.contains('platform-ios')).toBe(true);
    setPlatformForTests('macos');
    applyPlatformClass(root);
    expect([...root.classList]).toEqual(['platform-macos']);
  });
});
