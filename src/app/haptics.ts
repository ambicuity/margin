// Trackpad feedback, used only where the HIG allows it: alignment and snapping.

import { invoke } from '@tauri-apps/api/core';

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** One alignment tap on a Force Touch trackpad; nothing elsewhere. */
export function alignmentHaptic(): void {
  if (!isTauri()) return;
  invoke('haptic_align').catch((error: unknown) => console.warn('Could not play the alignment haptic', error));
}
