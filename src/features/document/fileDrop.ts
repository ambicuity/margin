// Dropped or pasted files: images are saved next to the active document and
// referenced as `/name.ext`; .md/.txt/.csv become new library files.

import { getBackend } from '../../lib/backend';
import { splitExt, uniqueName } from '../../lib/text/names';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { joinPath, parentOf } from '../../stores/paths';
import { useView } from '../../stores/view';

const IMAGE_RE = /\.(jpe?g|png|gif|webp)$/i;
const TEXT_RE = /\.(md|txt|csv)$/i;

function takenNames(): string[] {
  return useLibrary.getState().nodes.map((n) => n.name);
}

async function saveImage(file: File, parent: string): Promise<string> {
  const { root } = useLibrary.getState();
  const [base, ext] = splitExt(file.name);
  const name = uniqueName(takenNames(), base || 'image', ext.toLowerCase());
  const bytes = new Uint8Array(await file.arrayBuffer());
  await getBackend().saveBytes(`${root}/${joinPath(parent, name)}`, bytes);
  return name;
}

async function importText(file: File, parent: string): Promise<string> {
  const backend = getBackend();
  const node = await backend.createFile(parent, file.name);
  await backend.writeFile(node.id, await file.text());
  return node.id;
}

/** Inserts each `/name` on its own line at the caret of the active document. */
function insertEmbeds(id: string, names: string[]): void {
  const editor = useEditor.getState();
  const text = editor.texts[id] ?? '';
  const at = Math.min(editor.caret, text.length);
  const before = text.slice(0, at);
  const lead = before === '' || before.endsWith('\n') ? '' : '\n';
  const block = `${lead}${names.map((n) => `/${n}`).join('\n')}\n`;
  editor.setText(id, before + block + text.slice(at));
  editor.setCaret(at + block.length);
}

async function handleOne(file: File, parent: string, images: string[], opened: string[]): Promise<void> {
  if (IMAGE_RE.test(file.name)) images.push(await saveImage(file, parent));
  else if (TEXT_RE.test(file.name)) opened.push(await importText(file, parent));
  else useView.getState().flash(`Margin can’t open “${file.name}”`);
}

export async function importDroppedFiles(files: FileList): Promise<void> {
  const id = useEditor.getState().activeId;
  if (id === null) return;
  const parent = parentOf(id);
  const images: string[] = [];
  const opened: string[] = [];
  try {
    for (const file of Array.from(files)) await handleOne(file, parent, images, opened);
  } catch (error) {
    console.error('Could not import dropped files', error);
    useView.getState().flash('Couldn’t import the dropped file');
  }
  if (images.length || opened.length) await useLibrary.getState().refresh();
  if (images.length) insertEmbeds(id, images);
  const last = opened[opened.length - 1];
  if (last) await useEditor.getState().open(last);
}
