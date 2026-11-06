// Follows the macOS accent colour the way Apple's own apps do: with Multicolor,
// Margin keeps its amber; with a chosen accent, Margin uses that hue.
//
// Only hue and chroma come from the system. tokens.css sets the lightness of each
// accent role per theme, so contrast holds whatever colour is chosen (a raw
// system yellow as link text on a light page would fail WCAG).

import { invoke } from '@tauri-apps/api/core';
import { srgbToOklch } from '../lib/color/oklch';

/** Above this the accent stops reading as Margin's quiet pencil mark. */
export const MAX_ACCENT_CHROMA = 0.16;

export interface AccentHueChroma {
  h: number;
  c: number;
}

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
const round = (n: number, digits: number): number => Number(n.toFixed(digits));

export function accentFromSrgb([r, g, b]: readonly [number, number, number]): AccentHueChroma {
  const { c, h } = srgbToOklch(r, g, b);
  return { h: round(h, 1), c: round(Math.min(c, MAX_ACCENT_CHROMA), 3) };
}

/** `null` outside the app or when the Mac is set to Multicolor. */
export async function readSystemAccent(): Promise<AccentHueChroma | null> {
  if (!isTauri()) return null;
  const rgb = await invoke<[number, number, number] | null>('system_accent');
  return rgb ? accentFromSrgb(rgb) : null;
}

export function applySystemAccent(accent: AccentHueChroma | null): void {
  const root = document.documentElement;
  if (!accent) {
    delete root.dataset.systemAccent;
    root.style.removeProperty('--sys-accent-h');
    root.style.removeProperty('--sys-accent-c');
    return;
  }
  root.style.setProperty('--sys-accent-h', String(accent.h));
  root.style.setProperty('--sys-accent-c', String(accent.c));
  root.dataset.systemAccent = 'true';
}
