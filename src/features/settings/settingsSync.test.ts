import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { startSettingsSync, type SettingsMessage, type SettingsTransport } from './settingsSync';

/** Two windows' worth of transport over one in-memory bus. */
function bus() {
  const listeners: Array<(m: SettingsMessage) => void> = [];
  const sent: SettingsMessage[] = [];
  const transport: SettingsTransport = {
    emit: (m) => {
      sent.push(m);
      listeners.forEach((l) => l(m));
    },
    listen: (l) => {
      listeners.push(l);
      return () => listeners.splice(listeners.indexOf(l), 1);
    },
  };
  return { transport, sent, deliver: (m: SettingsMessage) => listeners.forEach((l) => l(m)) };
}

describe('settings sync between windows', () => {
  let stop: () => void = () => undefined;
  beforeEach(() => useSettings.setState({ ...DEFAULT_SETTINGS }));
  afterEach(() => stop());

  it('broadcasts only the settings that changed, tagged with this window', () => {
    const b = bus();
    stop = startSettingsSync('settings', b.transport);
    useSettings.getState().set({ fontSize: 20 });
    expect(b.sent).toEqual([{ from: 'settings', partial: { fontSize: 20 } }]);
  });

  it('applies changes from another window without echoing them back', () => {
    const b = bus();
    stop = startSettingsSync('main', b.transport);
    b.deliver({ from: 'settings', partial: { appearance: 'dark', fontSize: 21 } });
    expect(useSettings.getState().appearance).toBe('dark');
    expect(useSettings.getState().fontSize).toBe(21);
    expect(b.sent).toEqual([]);
  });

  it('ignores its own messages and rejects invalid values', () => {
    const b = bus();
    stop = startSettingsSync('main', b.transport);
    b.deliver({ from: 'main', partial: { fontSize: 25 } });
    expect(useSettings.getState().fontSize).toBe(DEFAULT_SETTINGS.fontSize);
    b.deliver({ from: 'settings', partial: { appearance: 'purple' as never } });
    expect(useSettings.getState().appearance).toBe(DEFAULT_SETTINGS.appearance);
  });

  it('stops broadcasting once stopped', () => {
    const b = bus();
    startSettingsSync('main', b.transport)();
    useSettings.getState().set({ fontSize: 19 });
    expect(b.sent).toEqual([]);
  });

  it('a token reset or turned off in the Settings window reaches the main window at once', () => {
    const b = bus();
    useSettings.setState({ automationToken: 'a'.repeat(32) });
    stop = startSettingsSync('main', b.transport);
    b.deliver({ from: 'settings', partial: { automationToken: 'b'.repeat(32) } });
    expect(useSettings.getState().automationToken).toBe('b'.repeat(32));
    b.deliver({ from: 'settings', partial: { automationToken: '' } });
    expect(useSettings.getState().automationToken).toBe('');
  });
});

