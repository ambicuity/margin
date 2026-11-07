// AppleScript in the page (src-tauri/src/scripting.rs): script commands arrive
// as margin:// links and take the same checked path as links from Shortcuts;
// the open document is reported back so `front document path/text` can answer.

import { useEffect } from 'react';
import { useEditor } from '../stores/editor';
import { handleUrls } from './urlLinks';

const SCRIPT_LINK_EVENT = 'margin:script-link';
const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export function followScriptLink(url: string): Promise<void> {
  return handleUrls([url]);
}

/** Calls `report` with the open document's id now and whenever it changes; returns stop. */
export function frontDocumentReporter(report: (id: string | null) => void): () => void {
  let last: string | null | undefined;
  const send = (id: string | null): void => {
    if (id === last) return;
    last = id;
    report(id);
  };
  send(useEditor.getState().activeId);
  return useEditor.subscribe((s) => send(s.activeId));
}

/** Main window: answers AppleScript for as long as the app runs (call once, in App). */
export function useScripting(): void {
  useEffect(() => {
    if (!isTauri()) return undefined;
    let stopLinks: (() => void) | undefined;
    const stopFront = frontDocumentReporter((id) => {
      void import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('set_front_document', { id }))
        .catch((error: unknown) => console.warn('Could not report the open document', error));
    });
    void import('@tauri-apps/api/event')
      .then(({ listen }) => listen<string>(SCRIPT_LINK_EVENT, (event) => {
        if (typeof event.payload === 'string') void followScriptLink(event.payload);
      }))
      .then((unlisten) => { stopLinks = unlisten; })
      .catch((error: unknown) => console.error('Could not listen for AppleScript', error));
    return () => {
      stopFront();
      stopLinks?.();
    };
  }, []);
}
