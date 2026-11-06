/** Context menu for the editor text (prototype `ctxItems` editor branch). */
import { insertLink, setHeading, toggleLines, wrapSelection } from '../../editor/commands';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { getEditorHandle } from '../document/editorRef';
import { copyText, withEditor } from '../palette/commandContext';
import { setSearchIntent } from '../palette/intents';
import { SEP, type CtxEntry } from './menuTypes';

const FIND_LABEL_MAX = 18;

async function cut(): Promise<void> {
  const v = getEditorHandle()?.view;
  if (!v) return;
  const { from, to } = v.state.selection.main;
  await copyText(v.state.sliceDoc(from, to));
  v.dispatch({ changes: { from, to, insert: '' }, userEvent: 'delete.cut' });
}

async function copy(): Promise<void> {
  const v = getEditorHandle()?.view;
  if (!v) return;
  const { from, to } = v.state.selection.main;
  await copyText(v.state.sliceDoc(from, to));
}

async function paste(): Promise<void> {
  const v = getEditorHandle()?.view;
  if (!v) return;
  try {
    const text = await navigator.clipboard.readText();
    v.dispatch(v.state.replaceSelection(text), { userEvent: 'input.paste' });
  } catch {
    document.execCommand('paste');
  }
  v.focus();
}

function findLabel(sel: string): string {
  if (!sel) return 'Find…';
  const shown = sel.length > FIND_LABEL_MAX ? `${sel.slice(0, FIND_LABEL_MAX)}…` : sel.split('\n')[0];
  return `Find “${shown}”`;
}

export function editorItems(): CtxEntry[] {
  const sel = getEditorHandle()?.getSelection() ?? '';
  const spell = useSettings.getState().spell;
  return [
    { label: 'Cut', kbd: '⌘X', disabled: !sel, run: cut },
    { label: 'Copy', kbd: '⌘C', disabled: !sel, run: copy },
    { label: 'Paste', kbd: '⌘V', run: paste }, SEP,
    { label: 'Bold', kbd: '⌘B', run: withEditor((v) => wrapSelection(v, '**', '**')) },
    { label: 'Italic', kbd: '⌘I', run: withEditor((v) => wrapSelection(v, '*', '*')) },
    { label: 'Link', run: withEditor(insertLink) }, SEP,
    { label: 'Heading 1', kbd: '⌥⌘1', run: withEditor((v) => setHeading(v, 1)) },
    { label: 'Heading 2', kbd: '⌥⌘2', run: withEditor((v) => setHeading(v, 2)) },
    { label: 'Bulleted List', run: withEditor((v) => toggleLines(v, 'ul')) },
    { label: 'Task List', run: withEditor((v) => toggleLines(v, 'task')) },
    { label: 'Quote', run: withEditor((v) => toggleLines(v, 'quote')) }, SEP,
    { label: findLabel(sel), kbd: '⌘F', run: () => {
      setSearchIntent(sel ? { query: sel.split('\n')[0] ?? '' } : {});
      useView.getState().openPop('search');
    } },
    { label: 'Spelling', checked: spell, run: () => useSettings.getState().set({ spell: !spell }) },
  ];
}
