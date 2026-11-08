/**
 * What differs between Margin on the Mac and on iPhone/iPad, in one place.
 *
 * Feature code asks what this device can do (`can('print')`), never which OS
 * it is: a new platform then means one new row in CAPABILITIES, not a hunt
 * through the features. The platform comes from the build (Tauri sets
 * TAURI_ENV_PLATFORM for `tauri dev/build` and `tauri ios dev/build`), so the
 * iOS bundle carries no Mac-only paths it can't take. A plain browser (the
 * tests, `npm run dev`) is 'web' and behaves like the Mac where it can.
 */

export type Platform = 'macos' | 'ios' | 'web';

export interface Capabilities {
  /** A menu bar with Margin's commands (the Mac's). */
  nativeMenu: boolean;
  /** Settings in a window of its own; otherwise a sheet in the main window. */
  settingsWindow: boolean;
  /** The system print panel (PDF export prints to PDF). */
  print: boolean;
  /** Window full screen and window titles. */
  windowChrome: boolean;
  /** Apple's Writing Tools as a button (iOS offers them in the text menu itself). */
  writingToolsButton: boolean;
  /** Grammar as well as spelling from the system checker. */
  grammar: boolean;
  /** Word, RTF and OpenDocument import (macOS `textutil`). */
  officeImport: boolean;
  /** A pointer that hovers: hover-only controls need a visible twin when false. */
  hover: boolean;
  /** Margin can quit itself (iOS apps never do). */
  quit: boolean;
  /** Exports leave through the share sheet (Save to Files, AirDrop…) instead of a save dialog. */
  shareSheet: boolean;
  /** Folders outside the app are opened through the document picker and kept with a bookmark (iOS sandbox). */
  folderBookmarks: boolean;
  /** AI models running on this machine (Ollama, LM Studio at localhost): not on a phone. */
  localModels: boolean;
  /** Show a file in the system file manager (Finder). */
  revealFile: boolean;
  /** Keyboard shortcuts shown in hints (⇧⌘P Commands); a phone has no keyboard to press them on. */
  shortcutHints: boolean;
  /** Text from the camera typed at the caret (iOS's Live Text camera input). */
  scanText: boolean;
}

const MAC: Capabilities = {
  nativeMenu: true,
  settingsWindow: true,
  print: true,
  windowChrome: true,
  writingToolsButton: true,
  grammar: true,
  officeImport: true,
  hover: true,
  quit: true,
  shareSheet: false,
  folderBookmarks: false,
  localModels: true,
  revealFile: true,
  shortcutHints: true,
  scanText: false,
};

const CAPABILITIES: Record<Platform, Capabilities> = {
  macos: MAC,
  ios: {
    nativeMenu: false,
    settingsWindow: false,
    // The system print sheet (src-tauri/src/print.rs); its preview also saves a PDF.
    print: true,
    windowChrome: false,
    writingToolsButton: false,
    grammar: false,
    officeImport: false,
    hover: false,
    quit: false,
    shareSheet: true,
    folderBookmarks: true,
    localModels: false,
    revealFile: false,
    shortcutHints: false,
    scanText: true,
  },
  // The browser build stands in for the Mac (tests, development); native-only
  // calls are already skipped there by the mock backend.
  web: { ...MAC, nativeMenu: false, settingsWindow: false },
};

/** The platform for a TAURI_ENV_PLATFORM value ('darwin', 'ios', …; none in a browser). */
export function platformFromEnv(env: string | undefined): Platform {
  if (env === 'ios') return 'ios';
  if (env === 'darwin' || env === 'macos') return 'macos';
  return 'web';
}

const BUILT_FOR = platformFromEnv(import.meta.env.TAURI_ENV_PLATFORM);

/** Development only: `?platform=ios` (or `macos`) makes the browser build behave as that
 *  platform, so browser tests can check the iPhone and iPad paths. Release builds ignore it. */
export function platformFromQuery(search: string, isDev: boolean): Platform | null {
  if (!isDev) return null;
  const asked = new URLSearchParams(search).get('platform');
  return asked === 'ios' || asked === 'macos' ? asked : null;
}

let override: Platform | null =
  typeof location === 'undefined' ? null : platformFromQuery(location.search, import.meta.env.DEV);

export const platform = (): Platform => override ?? BUILT_FOR;

export const capabilitiesOf = (p: Platform): Capabilities => CAPABILITIES[p];

/** Whether this device can do `capability`. */
export const can = (capability: keyof Capabilities): boolean => CAPABILITIES[platform()][capability];

/** Tests run as another platform; null goes back to the build's. */
export function setPlatformForTests(p: Platform | null): void {
  override = p;
  if (typeof document !== 'undefined') applyPlatformClass();
}

/** `platform-ios` / `platform-macos` / `platform-web` on <html>, for the few styles that differ (safe areas, touch sizes). */
export function applyPlatformClass(root: HTMLElement = document.documentElement): void {
  for (const p of Object.keys(CAPABILITIES)) root.classList.remove(`platform-${p}`);
  root.classList.add(`platform-${platform()}`);
}
