/**
 * The phone layout: one panel at a time, like Notes — Places (the sidebar),
 * Documents (the library list), then the document. The same panels as the
 * Mac's columns, arranged differently; nothing here knows the platform, only
 * the width, so a narrow iPad (Slide Over) and an iPhone behave alike.
 */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';

export type StackScreen = 'places' | 'list' | 'document';
export type LayoutMode = 'columns' | 'stack';

/** Narrower than this, panels stack: an iPhone in any orientation, iPad Slide Over. */
export const STACK_BREAKPOINT = 700;
const STACK_QUERY = `(max-width: ${STACK_BREAKPOINT - 1}px)`;

interface StackState {
  screen: StackScreen;
  show(screen: StackScreen): void;
}

export const useStack = create<StackState>()((set) => ({
  screen: 'list',
  show: (screen) => set({ screen }),
}));

export const layoutModeFor = (width: number): LayoutMode => (width < STACK_BREAKPOINT ? 'stack' : 'columns');

/** 'stack' while the window is narrower than STACK_BREAKPOINT. */
export function useLayoutMode(): LayoutMode {
  const query = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(STACK_QUERY) : null;
  const [mode, setMode] = useState<LayoutMode>(query?.matches ? 'stack' : 'columns');
  useEffect(() => {
    if (!query) return undefined;
    const onChange = (): void => setMode(query.matches ? 'stack' : 'columns');
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [query?.media]); // eslint-disable-line react-hooks/exhaustive-deps
  return mode;
}

/**
 * Moves through the stack as the writer does: opening a document shows it,
 * closing the last one goes back to its list, and choosing a place shows that
 * place's documents. Returns a function that stops it.
 */
export function bindStackNavigation(): () => void {
  const stopEditor = useEditor.subscribe((next, prev) => {
    if (next.activeId === prev.activeId) return;
    useStack.getState().show(next.activeId === null ? 'list' : 'document');
  });
  const stopLibrary = useLibrary.subscribe((next, prev) => {
    if (next.cwd !== prev.cwd && useStack.getState().screen === 'places') useStack.getState().show('list');
  });
  return () => {
    stopEditor();
    stopLibrary();
  };
}
