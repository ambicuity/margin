// The app lock as the page sees it. The real lock lives in Rust
// (src-tauri/src/lock.rs): only a successful macOS authentication there clears
// it. While locked, the workspace is hidden and inert (App.tsx), commands do
// nothing (palette/commands.ts), links wait (app/urlLinks.ts) and the window
// title drops the document name.

import { create } from 'zustand';
import { t } from '../i18n';
import { stopListening } from '../features/speech/listen';
import type { AppLock } from './settingsSchema';
import { useView } from './view';

export interface LockInfo {
  locked: boolean;
  /** The system can check the owner here: Touch ID or Face ID, the Mac's password or the passcode. */
  available: boolean;
  touchId: boolean;
  /** iPhone and iPad with Face ID (absent from older app builds). */
  faceId?: boolean;
}

export interface LockTransport {
  info(): Promise<LockInfo>;
  lock(): Promise<void>;
  /** True when macOS confirmed the owner; false when they cancelled. Throws on failure. */
  unlock(reason: string): Promise<boolean>;
}

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

function tauriTransport(): LockTransport {
  const call = async <T>(cmd: string, args?: Record<string, unknown>): Promise<T> => {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<T>(cmd, args);
  };
  return {
    info: () => call<LockInfo>('app_lock_info'),
    lock: () => call<void>('app_lock'),
    unlock: (reason) => call<boolean>('app_unlock', { reason }),
  };
}

/** Outside the app there is nobody to ask: locking isn't offered. */
const browserTransport: LockTransport = {
  info: async () => ({ locked: false, available: false, touchId: false, faceId: false }),
  lock: async () => undefined,
  unlock: async () => true,
};

let override: LockTransport | null = null;
export const setLockTransportForTests = (transport: LockTransport | null): void => { override = transport; };
export const lockTransport = (): LockTransport => override ?? (isTauri() ? tauriTransport() : browserTransport);

const errorText = (e: unknown): string => (typeof e === 'string' ? e : e instanceof Error ? e.message : t('Something went wrong'));

interface LockState {
  /** This device can check the owner (in the app; never in a plain browser). */
  available: boolean;
  touchId: boolean;
  faceId: boolean;
  locked: boolean;
  unlocking: boolean;
  /** Why the last unlock failed (not shown for a cancel). */
  error: string;
  lockNow(): Promise<void>;
  unlock(): Promise<void>;
  /** Learns whether locking is possible here, and locks at opening when Settings ask for it. */
  start(setting: AppLock): Promise<void>;
}

export const useLock = create<LockState>()((set, get) => ({
  available: false,
  touchId: false,
  faceId: false,
  locked: false,
  unlocking: false,
  error: '',
  start: async (setting) => {
    try {
      const info = await lockTransport().info();
      set({ available: info.available, touchId: info.touchId, faceId: info.faceId ?? false });
      if (info.locked || (setting !== 'off' && info.available)) await get().lockNow();
    } catch (e) {
      console.error('Could not check the app lock', e);
    }
  },
  lockNow: async () => {
    if (!get().available) return;
    await lockSteps();
  },
  unlock: async () => {
    if (!get().locked || get().unlocking) return;
    set({ unlocking: true, error: '' });
    try {
      const ok = await lockTransport().unlock(t('unlock Margin'));
      set({ locked: !ok, unlocking: false });
      if (ok) await catchUpAfterUnlock();
    } catch (e) {
      set({ unlocking: false, error: errorText(e) });
    }
  },
}));

/** Resolves once Margin is unlocked (at once when it isn't locked). */
export function whenUnlocked(): Promise<void> {
  if (!useLock.getState().locked) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useLock.subscribe((s) => {
      if (!s.locked) {
        stop();
        resolve();
      }
    });
  });
}

/**
 * Hide first (nothing stays on screen), save what's pending (the app refuses
 * file access while locked), then lock the app. A save that fails stays pending
 * and is written after unlocking.
 */
async function lockSteps(): Promise<void> {
  useLock.setState({ locked: true, error: '' });
  useView.getState().set({ pop: null, ctx: null });
  stopListening();
  await saveBeforeLocking();
  await lockTransport().lock();
}

async function saveBeforeLocking(): Promise<void> {
  try {
    const { useEditor } = await import('./editor');
    const { useAuthors } = await import('./authors');
    await useEditor.getState().flushAll();
    await useAuthors.getState().flush();
  } catch (error) {
    console.error('Could not save before locking', error);
  }
}

/** Back from the lock: write anything that waited, and reread the library (outside changes were refused meanwhile). */
async function catchUpAfterUnlock(): Promise<void> {
  try {
    const { useEditor } = await import('./editor');
    const { revalidateLibrary } = await import('../app/useRevalidateOnFocus');
    await useEditor.getState().flushAll();
    await revalidateLibrary();
  } catch (error) {
    console.error('Could not catch up after unlocking', error);
  }
}

const MINUTE = 60_000;

/** Whether coming back after `awayMs` away (or leaving, for 'away') should lock. */
export function lockAfterAway(setting: AppLock, awayMs: number): boolean {
  if (setting === 'off' || setting === 'launch') return false;
  if (setting === 'away') return true;
  return awayMs >= Number(setting) * MINUTE;
}
