// Haptic feedback, only where Apple's HIG uses it (src-tauri/src/haptics.rs):
// the Mac's trackpad taps on alignment; iPhone also answers long-press menus,
// a swipe arming the Trash, and success or warning. Silent in a browser.

import { invoke } from '@tauri-apps/api/core';

export type HapticKind = 'alignment' | 'selection' | 'impact' | 'success' | 'warning';

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export function haptic(kind: HapticKind): void {
  if (!isTauri()) return;
  invoke('haptic', { kind }).catch((error: unknown) => console.warn(`Could not play the ${kind} haptic`, error));
}

/** Something snapped into place (a divider at its default width). */
export const alignmentHaptic = (): void => haptic('alignment');
/** A menu opened, a choice changed. */
export const selectionHaptic = (): void => haptic('selection');
/** A threshold crossed: a swipe arming the Trash. */
export const impactHaptic = (): void => haptic('impact');
