// Row clicks with the prototype's `rowClick` rules: ⌘-click toggles a row in
// the selection, ⇧-click selects the range from the anchor, a plain click opens.

import { useState, type MouseEvent } from 'react';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useStack } from '../shell/stack';

export function useRowSelection(fileOrder: string[], setCursor: (id: string | null) => void) {
  const [anchor, setAnchor] = useState<string | null>(null);

  const toggle = (id: string): void => {
    const { selection, setSelection } = useLibrary.getState();
    const start = anchor ?? useEditor.getState().activeId;
    const current = selection.length ? selection : start ? [start] : [];
    setSelection(current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
    setAnchor(id);
  };

  const range = (id: string): boolean => {
    const a = fileOrder.indexOf(anchor ?? useEditor.getState().activeId ?? '');
    const b = fileOrder.indexOf(id);
    if (a < 0 || b < 0) return false;
    useLibrary.getState().setSelection(fileOrder.slice(Math.min(a, b), Math.max(a, b) + 1));
    return true;
  };

  return (e: MouseEvent<HTMLElement>, id: string): void => {
    if (e.metaKey || e.ctrlKey) return toggle(id);
    if (e.shiftKey && range(id)) return;
    useLibrary.getState().setSelection([]);
    setAnchor(id);
    setCursor(id);
    // The phone layout: tapping a document shows it, even the one already open.
    useStack.getState().show('document');
    void useEditor.getState().open(id);
  };
}
