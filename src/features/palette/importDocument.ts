/** Word, RTF and OpenDocument import (File ▸ Import… and drag-and-drop): the
 *  file becomes a Markdown document in `parent`; images inside a .docx are
 *  saved beside it as `<Name>-1.png`… and referenced as content blocks. */
import { invoke } from '@tauri-apps/api/core';
import { t } from '../../i18n';
import { can } from '../../platform';
import { getBackend } from '../../lib/backend';
import { docxToMarkdown, type SavedImage } from '../../lib/import/docxToMarkdown';
import { htmlToMarkdown } from '../../lib/import/htmlToMarkdown';
import { splitExt, uniqueName } from '../../lib/text/names';
import { useLibrary } from '../../stores/library';
import { joinPath } from '../../stores/paths';

export const OFFICE_RE = /\.(docx|doc|rtf|odt)$/i;

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
};

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** Saves images under unique names, counting the ones this import already saved. */
function imageSaver(base: string, parent: string) {
  const taken = new Set(useLibrary.getState().nodes.map((n) => n.name));
  return async (image: SavedImage): Promise<string> => {
    const ext = IMAGE_EXTENSIONS[image.contentType] ?? 'png';
    let n = 1;
    while (taken.has(`${base}-${n}.${ext}`)) n += 1;
    const name = `${base}-${n}.${ext}`;
    taken.add(name);
    await getBackend().saveBytes(`${useLibrary.getState().root}/${joinPath(parent, name)}`, image.bytes);
    // Content blocks refer to a file by name; names here are unique library-wide.
    return name;
  };
}

async function toMarkdown(fileName: string, bytes: Uint8Array, parent: string): Promise<string> {
  const ext = splitExt(fileName)[1].replace('.', '').toLowerCase();
  if (ext === 'docx') {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return docxToMarkdown(buffer, { saveImage: imageSaver(splitExt(fileName)[0], parent) });
  }
  // .doc, .rtf and .odt go through macOS `textutil`; .docx (above) is read here on every device.
  if (!isTauri() || !can('officeImport')) throw new Error(t('Importing .{ext} files needs the desktop app', { ext }));
  const html = await invoke<string>('office_to_html', { bytes: Array.from(bytes), extension: ext });
  return htmlToMarkdown(html);
}

/** Converts and adds the document; returns its id. Never overwrites a file. */
export async function importOfficeDocument(fileName: string, bytes: Uint8Array, parent: string): Promise<string> {
  const markdown = await toMarkdown(fileName, bytes, parent);
  const names = useLibrary.getState().nodes.map((n) => n.name);
  const backend = getBackend();
  const node = await backend.createFile(parent, uniqueName(names, splitExt(fileName)[0], '.md'));
  await backend.writeFile(node.id, markdown);
  await useLibrary.getState().refresh();
  return node.id;
}
