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
import { useStack } from '../features/shell/stack';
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
  // The phone layout: show it, even when it is the document already open.
  useStack.getState().show('document');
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

/** Where links come from (a stand-in for tests). */
export interface LinkSource {
  /**
   * The link Margin was launched (or last opened) with, if this run hasn't handed it
   * out yet — so a page reload doesn't follow it again (src-tauri/src/launch_links.rs).
   */
  takeLaunchLinks(): Promise<string[]>;
  onOpenUrl(handler: (urls: string[]) => void): Promise<() => void>;
}

const appLinkSource = async (): Promise<LinkSource> => {
  const [{ invoke }, { onOpenUrl }] = await Promise.all([import('@tauri-apps/api/core'), import('@tauri-apps/plugin-deep-link')]);
  return { takeLaunchLinks: () => invoke<string[]>('take_launch_links'), onOpenUrl };
};

/**
 * Starts handling margin:// links (the one that launched Margin, then each new
 * one); returns the function that stops. Listening starts asynchronously, so
 * stopping before it has started must still remove the listener — otherwise a
 * second listener survives (React runs effects twice in development) and one
 * Shortcut makes two documents.
 */
export function listenForLinks(source: () => Promise<LinkSource> = appLinkSource): () => void {
  let stopped = false;
  let unlisten: (() => void) | undefined;
  void (async () => {
    const { takeLaunchLinks, onOpenUrl } = await source();
    // Stopped already (React's first, discarded run): don't take the launch link —
    // taking hands it out for good, and the run that stays must get it.
    if (stopped) return;
    const atLaunch = await takeLaunchLinks();
    // Taken is taken: follow it even if this listener was stopped meanwhile.
    if (atLaunch.length) await handleUrls(atLaunch);
    if (stopped) return;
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
