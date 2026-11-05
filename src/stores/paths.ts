// Pure helpers over node ids, which are paths relative to the library root ("" is the root).

export const joinPath = (parent: string, name: string): string => (parent ? `${parent}/${name}` : name);

export const parentOf = (id: string): string => id.slice(0, Math.max(0, id.lastIndexOf('/')));

export const nameOf = (id: string): string => id.slice(id.lastIndexOf('/') + 1);

/** True when `id` is `folder` itself or lives anywhere beneath it. */
export const isWithin = (id: string, folder: string): boolean =>
  id === folder || id.startsWith(`${folder}/`);

/** Rewrites `id` after `oldId` was renamed or moved to `newId`; children follow their folder. */
export function remapPath(id: string, oldId: string, newId: string): string {
  if (id === oldId) return newId;
  if (id.startsWith(`${oldId}/`)) return newId + id.slice(oldId.length);
  return id;
}

export function remapKeys<T>(record: Record<string, T>, oldId: string, newId: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [remapPath(key, oldId, newId), value]));
}

export function omitWithin<T>(record: Record<string, T>, folder: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !isWithin(key, folder)));
}

export const without = (list: readonly string[], id: string): string[] => list.filter((x) => x !== id);

export const union = (list: readonly string[], id: string): string[] =>
  list.includes(id) ? [...list] : [...list, id];
