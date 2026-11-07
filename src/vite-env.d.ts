/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set by the Tauri CLI for its builds: 'darwin', 'ios', …; absent in a plain browser. */
  readonly TAURI_ENV_PLATFORM?: string;
}
