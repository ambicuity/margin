// Panel widths live in the view store and are saved to .margin/meta.json after a drag settles.

import { useCallback, useEffect, useRef } from 'react';
import { useLibrary } from '../stores/library';
import { useView } from '../stores/view';

const SAVE_DELAY_MS = 400;

export function usePanelWidths() {
  const sideW = useView((s) => s.sideW);
  const listW = useView((s) => s.listW);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const scheduleSave = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void useLibrary.getState().saveMeta(), SAVE_DELAY_MS);
  }, []);

  const onResizeSide = useCallback((w: number) => {
    useView.getState().set({ sideW: w });
    scheduleSave();
  }, [scheduleSave]);

  const onResizeList = useCallback((w: number) => {
    useView.getState().set({ listW: w });
    scheduleSave();
  }, [scheduleSave]);

  return { sideW, listW, onResizeSide, onResizeList };
}
