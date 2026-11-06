// Backend singleton: the Tauri bridge inside the app, the in-memory mock
// (seeded with the welcome library) in a plain browser or under Vitest.

import { createTauriBackend } from './api';
import { createMockBackend } from './mock';
import { WELCOME_LIBRARY } from './seedLibrary';
import type { Backend } from './types';

export type { Backend, Hit, Meta, Node, NodeKind, PaperSize, SmartFolder, Stamped, TrashEntry, Version } from './types';
export { CHANGED_ON_DISK, MISSING_ON_DISK } from './types';
export { createMockBackend } from './mock';
export { WELCOME_LIBRARY } from './seedLibrary';

let instance: Backend | null = null;

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export function getBackend(): Backend {
  if (!instance) instance = isTauri() ? createTauriBackend() : createMockBackend(WELCOME_LIBRARY);
  return instance;
}

export function setBackendForTests(backend: Backend | null): void {
  instance = backend;
}
