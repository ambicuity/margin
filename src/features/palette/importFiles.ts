/** File > Import… and Format > Insert Image… flows (desktop only). */
import type { EditorView } from '@codemirror/view';
import { insertBlock } from '../../editor/commands';
import { t, tn } from '../../i18n';
import { getBackend } from '../../lib/backend';
import { isSmartCwd } from '../../stores/librarySelectors';
import { nameOf, parentOf } from '../../stores/paths';
import { activeId, basename, flash, isTauri, lib, refreshLibrary } from './commandContext';
import { importOfficeDocument, OFFICE_RE } from './importDocument';

export const IMAGE_RE = /\.(png|jpe?g|gif|webp)$/i;
const DESKTOP_ONLY = t('Import needs the desktop app');

function importTarget(): string {
  const { cwd, nodes } = lib();
  if (cwd === '' || (!isSmartCwd(cwd) && nodes.some((n) => n.id === cwd && n.kind === 'folder'))) return cwd;
  const id = activeId();
  return id ? parentOf(id) : '';
}

async function importOne(abs: string, parent: string): Promise<void> {
  const backend = getBackend();
  if (IMAGE_RE.test(abs)) {
    await backend.importImage(abs, parent);
    return;
  }
  if (OFFICE_RE.test(abs)) {
    const { readFile } = await import('@tauri-apps/plugin-fs');
    await importOfficeDocument(basename(abs), await readFile(abs), parent);
    return;
  }
  const { readTextFile } = await import('@tauri-apps/plugin-fs');
  const text = await readTextFile(abs);
  const node = await backend.createFile(parent, basename(abs));
  await backend.writeFile(node.id, text);
}

/** Copies picked documents and images into the current folder. */
export async function importFiles(): Promise<void> {
  if (!isTauri()) {
    flash(DESKTOP_ONLY);
    return;
  }
  const paths = await getBackend().pickImport();
  if (!paths.length) return;
  const parent = importTarget();
  let imported = 0;
  for (const abs of paths) {
    try {
      await importOne(abs, parent);
      imported += 1;
    } catch (error) {
      console.error(`Could not import ${abs}`, error);
      flash(t('Couldn’t import “{name}”', { name: basename(abs) }));
    }
  }
  await refreshLibrary();
  if (imported === 1) flash(t('Imported “{name}”', { name: basename(paths[0] ?? '') }));
  else if (imported > 1) flash(tn('Imported {n} file', 'Imported {n} files', imported));
}

/** The picked files that are images, and the name of the first one that isn't. */
export function splitImages(paths: readonly string[]): { images: string[]; notImage: string | null } {
  const images = paths.filter((p) => IMAGE_RE.test(p));
  const other = paths.find((p) => !IMAGE_RE.test(p));
  return { images, notImage: other ? basename(other) : null };
}

/** Picks images, copies them next to the active document and inserts `/name.ext` lines. */
export async function insertImages(v: EditorView): Promise<void> {
  if (!isTauri()) {
    flash(DESKTOP_ONLY);
    return;
  }
  const { images, notImage } = splitImages(await getBackend().pickImport());
  // A picked file that isn't an image is named, not silently left out.
  if (notImage) flash(t('“{name}” isn’t an image Margin can show (JPEG, PNG, GIF or WebP)', { name: notImage }));
  if (!images.length) return;
  const id = activeId();
  const parent = id ? parentOf(id) : '';
  for (const abs of images) {
    try {
      const rel = await getBackend().importImage(abs, parent);
      insertBlock(v, `/${nameOf(rel)}`);
    } catch (error) {
      console.error(`Could not insert ${abs}`, error);
      flash(t('Couldn’t insert “{name}”', { name: basename(abs) }));
    }
  }
  await refreshLibrary();
}
