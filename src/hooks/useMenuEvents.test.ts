import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import registry from '../features/palette/commandIds.json';
import { MENU_COMMAND_IDS, syncMenuChecked, syncMenuLabel, useMenuEvents } from './useMenuEvents';

type Handler = (event: { payload: string }) => void;

const handlers = new Map<string, Handler>();
const unlisten = vi.fn();
const listen = vi.fn(async (event: string, handler: Handler) => {
  handlers.set(event, handler);
  return unlisten;
});
const invoke = vi.fn(async () => undefined);

vi.mock('@tauri-apps/api/event', () => ({ listen: (...args: unknown[]) => listen(...(args as [string, Handler])) }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...(args as [])) }));

const tauriWindow = window as unknown as Record<string, unknown>;
const allIds = registry.commands.map((c) => c.id);

describe('useMenuEvents', () => {
  beforeEach(() => {
    tauriWindow.__TAURI_INTERNALS__ = {};
  });

  afterEach(() => {
    delete tauriWindow.__TAURI_INTERNALS__;
    handlers.clear();
    vi.clearAllMocks();
  });

  it('exports every command id from the registry', () => {
    expect(MENU_COMMAND_IDS).toEqual(allIds);
  });

  it('registers a listener for every command id', async () => {
    renderHook(() => useMenuEvents(vi.fn()));

    await waitFor(() => expect(listen).toHaveBeenCalledTimes(allIds.length));
    for (const id of allIds) {
      expect(listen).toHaveBeenCalledWith(`menu:${id}`, expect.any(Function));
    }
  });

  it('runs the handler with the command id when a menu event arrives', async () => {
    const run = vi.fn();
    renderHook(() => useMenuEvents(run));
    await waitFor(() => expect(handlers.has('menu:save')).toBe(true));

    handlers.get('menu:save')?.({ payload: 'save' });
    handlers.get('menu:welcomeGuide')?.({ payload: 'welcomeGuide' });

    expect(run).toHaveBeenCalledWith('save');
    expect(run).toHaveBeenCalledWith('welcomeGuide');
  });

  it('uses the latest handler without re-subscribing', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ run }) => useMenuEvents(run), { initialProps: { run: first } });
    await waitFor(() => expect(handlers.has('menu:newDoc')).toBe(true));

    rerender({ run: second });
    handlers.get('menu:newDoc')?.({ payload: 'newDoc' });

    expect(listen).toHaveBeenCalledTimes(allIds.length);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('newDoc');
  });

  it('unlistens every event on unmount', async () => {
    const { unmount } = renderHook(() => useMenuEvents(vi.fn()));
    await waitFor(() => expect(listen).toHaveBeenCalledTimes(allIds.length));

    unmount();

    await waitFor(() => expect(unlisten).toHaveBeenCalledTimes(allIds.length));
  });

  it('does nothing outside Tauri', () => {
    delete tauriWindow.__TAURI_INTERNALS__;

    renderHook(() => useMenuEvents(vi.fn()));

    expect(listen).not.toHaveBeenCalled();
  });
});

describe('syncMenuChecked / syncMenuLabel', () => {
  afterEach(() => {
    delete tauriWindow.__TAURI_INTERNALS__;
    vi.clearAllMocks();
  });

  it('invokes set_menu_checked inside Tauri', async () => {
    tauriWindow.__TAURI_INTERNALS__ = {};

    await syncMenuChecked('toggleDark', true);

    expect(invoke).toHaveBeenCalledWith('set_menu_checked', { id: 'toggleDark', checked: true });
  });

  it('invokes set_menu_label inside Tauri', async () => {
    tauriWindow.__TAURI_INTERNALS__ = {};

    await syncMenuLabel('toggleFavorite', 'Remove from Favorites');

    expect(invoke).toHaveBeenCalledWith('set_menu_label', {
      id: 'toggleFavorite',
      label: 'Remove from Favorites',
    });
  });

  it('is a no-op outside Tauri', async () => {
    await syncMenuChecked('toggleDark', false);
    await syncMenuLabel('toggleFavorite', 'Add to Favorites');

    expect(invoke).not.toHaveBeenCalled();
  });
});
