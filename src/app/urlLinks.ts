// What a margin:// link does (src/lib/urlScheme.ts parses and validates it).
// Links arrive through tauri-plugin-deep-link, also at a cold launch, and wait
// until the library has loaded.

import { useEffect } from 'react';
import { t } from '../i18n';
import { getBackend } from '../lib/backend';
import { parseMarginUrl, type MarginLink } from '../lib/urlScheme';
import { uniqueName } from '../lib/text/names';
import { useEditor } from '../stores/editor';
import { useLibrary } from '../stores/library';
import { whenUnlocked } from '../stores/lock';
import { useView } from '../stores/view';
import { goToWhenReady } from '../features/palette/goToWhenReady';
import { writeLink } from './writeLink';
import { can } from '../platform';

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
const flash = (msg: string): void => useView.getState().flash(msg);

async function bringForward(): Promise<void> {
  // iOS brings the app forward itself when it opens a link.
  if (!isTauri() || !can('windowChrome')) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().setFocus();
}

async function openDocument(id: string): Promise<void> {
  useView.getState().set({ preview: false, pop: null });
  await useEditor.getState().open(id);
  goToWhenReady(id, 0, 0);
}

export async function handleMarginLink(link: MarginLink): Promise<void> {
  if (link.action === 'search') {
    useView.getState().set({ paletteSeed: link.query });
    useView.getState().openPop('palette');
  } else if (link.action === 'write') {
    const id = await writeLink(link);
    if (!id || !link.open) return;
    await openDocument(id);
  } else if (link.action === 'open') {
    // Like margin://write, a path without an extension means the .md document.
    const wanted = [link.path, `${link.path}.md`].map((p) => p.toLowerCase());
    const files = useLibrary.getState().nodes.filter((n) => n.kind === 'file');
    const node = wanted.map((w) => files.find((n) => n.id.toLowerCase() === w)).find(Boolean);
    if (!node) {
      flash(t('“{path}” isn’t in your library', { path: link.path }));
      return;
    }
    await openDocument(node.id);
  } else {
    const names = useLibrary.getState().nodes.filter((n) => n.parent === '').map((n) => n.name);
    const backend = getBackend();
    const node = await backend.createFile('', uniqueName(names, link.title ?? 'Untitled', '.md'));
    await backend.writeFile(node.id, link.text);
    await useLibrary.getState().refresh();
    await openDocument(node.id);
  }
  await bringForward().catch((error: unknown) => console.warn('Could not bring Margin forward', error));
}

async function whenLibraryLoaded(): Promise<void> {
  if (useLibrary.getState().loaded) return;
  await new Promise<void>((resolve) => {
    const stop = useLibrary.subscribe((s) => {
      if (s.loaded) {
        stop();
        resolve();
      }
    });
  });
}

/** Links run one after another, so two never pick the same new name or race on a document. */
let queue: Promise<void> = Promise.resolve();

export function handleUrls(urls: readonly string[]): Promise<void> {
  const run = async (): Promise<void> => {
    await whenLibraryLoaded();
    // A link may open or write a document: not while Margin is locked.
    await whenUnlocked();
    for (const url of urls) {
      const link = parseMarginUrl(url);
      if (!link) {
        flash(t('Margin can’t open that link'));
        continue;
      }
      try {
        await handleMarginLink(link);
      } catch (error) {
        console.error('Could not follow a margin:// link', error);
        flash(t('Margin couldn’t follow that link'));
      }
    }
  };
  queue = queue.then(run);
  return queue;
}

/**
 * Starts handling margin:// links (the one that launched Margin, then each new
 * one); returns the function that stops. Listening starts asynchronously, so
 * stopping before it has started must still remove the listener — otherwise a
 * second listener survives (React runs effects twice in development) and one
 * Shortcut makes two documents.
 */
/** The parts of the deep-link plugin Margin uses (a stand-in for tests). */
export interface LinkSource {
  getCurrent(): Promise<string[] | null>;
  onOpenUrl(handler: (urls: string[]) => void): Promise<() => void>;
}

const deepLinkPlugin = (): Promise<LinkSource> => import('@tauri-apps/plugin-deep-link');

const HANDLED_KEY = 'margin.launchLinksHandled';

/**
 * The launch links not yet handled in this session. The plugin keeps
 * reporting the link that launched Margin for as long as it runs, so every
 * page reload (switching libraries reloads it) would follow it again — one
 * Shortcut, a new document each time. sessionStorage survives reloads and
 * ends with the app, exactly that scope.
 */
export function unhandledLaunchLinks(urls: readonly string[], storage: Pick<Storage, 'getItem' | 'setItem'> | null = sessionStorageOrNull()): string[] {
  if (!storage) return [...urls];
  let handled: string[] = [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(HANDLED_KEY) ?? '[]');
    if (Array.isArray(parsed)) handled = parsed.filter((u): u is string => typeof u === 'string');
  } catch {
    handled = [];
  }
  const fresh = urls.filter((u) => !handled.includes(u));
  try {
    storage.setItem(HANDLED_KEY, JSON.stringify([...handled, ...fresh].slice(-20)));
  } catch (error) {
    console.warn('Could not remember the launch link', error);
  }
  return fresh;
}

function sessionStorageOrNull(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function listenForLinks(source: () => Promise<LinkSource> = deepLinkPlugin): () => void {
  let stopped = false;
  let unlisten: (() => void) | undefined;
  void (async () => {
    const { getCurrent, onOpenUrl } = await source();
    const atLaunch = unhandledLaunchLinks((await getCurrent()) ?? []);
    if (stopped) return;
    if (atLaunch.length) await handleUrls(atLaunch);
    const stop = await onOpenUrl((urls) => void handleUrls(urls));
    if (stopped) stop();
    else unlisten = stop;
  })().catch((error: unknown) => console.error('Could not listen for margin:// links', error));
  return () => {
    stopped = true;
    unlisten?.();
  };
}

/** Handles margin:// links for as long as the app runs (call once, in App). */
export function useUrlScheme(): void {
  useEffect(() => (isTauri() ? listenForLinks() : undefined), []);
}
