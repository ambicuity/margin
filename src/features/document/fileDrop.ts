// Dropped or pasted files: images are saved next to the active document and
// referenced as `/name.ext`; .md/.txt/.csv become new library files.

import { getBackend } from '../../lib/backend';
import { splitExt, uniqueName } from '../../lib/text/names';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { joinPath, parentOf } from '../../stores/paths';
import { useView } from '../../stores/view';
import { getEditorHandle } from './editorRef';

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

export interface EmbedInsertion {
  from: number;
  insert: string;
  /** Where the caret goes afterwards: just after the embeds. */
  caret: number;
}

/**
 * Where `/name` lines go for a drop at `at`. A content block must be alone on
 * its line, so a drop inside a line goes after that line instead of splitting it.
 */
export function embedInsertion(text: string, at: number, names: readonly string[]): EmbedInsertion {
  const pos = Math.max(0, Math.min(at, text.length));
  const lineStart = text.lastIndexOf('\n', pos - 1) + 1;
  const nextLine = text.indexOf('\n', pos);
  const from = pos === lineStart ? pos : nextLine === -1 ? text.length : nextLine + 1;
  const lead = from > 0 && text[from - 1] !== '\n' ? '\n' : '';
  const insert = `${lead}${names.map((n) => `/${n}`).join('\n')}\n`;
  return { from, insert, caret: from + insert.length };
}

/**
 * Inserts the embeds at `at` (the drop point) or else at the caret. When the
 * document is on screen this is a real editor edit: the caret lands after the
 * embeds and one Undo removes them.
 */
function insertEmbeds(id: string, names: string[], at?: number): void {
  const editor = useEditor.getState();
  const view = editor.activeId === id ? getEditorHandle()?.view ?? null : null;
  if (view) {
    const e = embedInsertion(view.state.doc.toString(), at ?? view.state.selection.main.head, names);
    view.dispatch({
      changes: { from: e.from, insert: e.insert },
      selection: { anchor: e.caret },
      userEvent: 'input.drop',
      scrollIntoView: true,
    });
    view.focus();
    return;
  }
  const text = editor.texts[id] ?? '';
  const e = embedInsertion(text, at ?? editor.caret, names);
  editor.setText(id, text.slice(0, e.from) + e.insert + text.slice(e.from));
  editor.setCaret(e.caret);
}

async function handleOne(file: File, parent: string, images: string[], opened: string[]): Promise<void> {
  if (IMAGE_RE.test(file.name)) images.push(await saveImage(file, parent));
  else if (TEXT_RE.test(file.name)) opened.push(await importText(file, parent));
  else useView.getState().flash(`Margin can’t open “${file.name}”`);
}

/** `at`: the document position the files were dropped on, if known. */
export async function importDroppedFiles(files: FileList, at?: number): Promise<void> {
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
  if (images.length) insertEmbeds(id, images, at);
  const last = opened[opened.length - 1];
  if (last) await useEditor.getState().open(last);
}
