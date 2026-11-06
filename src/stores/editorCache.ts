// Module-level caches behind the editor store. They are not rendered, so they
// live outside state: pending autosave timers, the pre-edit text of each
// document (snapshotted once), and the on-disk stamp each document was last
// read or written at (for conflict-checked saves).

import { remapPath, isWithin } from './paths';

export const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();
export const baselines = new Map<string, string>();
export const stamps = new Map<string, number>();

export function cancelPending(id: string): void {
  const timer = pendingSaves.get(id);
  if (timer) clearTimeout(timer);
  pendingSaves.delete(id);
}

/** Re-keys every cache entry inside `oldId` to `newId`; returns the ids whose save was pending. */
export function remapCaches(oldId: string, newId: string): string[] {
  const map = (id: string): string => remapPath(id, oldId, newId);
  const rescheduled: string[] = [];
  for (const [id, timer] of [...pendingSaves]) {
    if (map(id) === id) continue;
    clearTimeout(timer);
    pendingSaves.delete(id);
    rescheduled.push(map(id));
  }
  for (const cache of [baselines, stamps] as Map<string, unknown>[]) {
    for (const [id, value] of [...cache]) {
      if (map(id) === id) continue;
      cache.delete(id);
      cache.set(map(id), value);
    }
  }
  return rescheduled;
}

/** Drops every cache entry inside any of `folders`. */
export function forgetCaches(folders: string[]): void {
  const gone = (id: string): boolean => folders.some((folder) => isWithin(id, folder));
  for (const id of [...pendingSaves.keys()]) if (gone(id)) cancelPending(id);
  for (const id of [...baselines.keys()]) if (gone(id)) baselines.delete(id);
  for (const id of [...stamps.keys()]) if (gone(id)) stamps.delete(id);
}

/** Test helper: clears every cache so tests don't leak timers or stamps. */
export function resetEditorCaches(): void {
  for (const id of [...pendingSaves.keys()]) cancelPending(id);
  baselines.clear();
  stamps.clear();
}
