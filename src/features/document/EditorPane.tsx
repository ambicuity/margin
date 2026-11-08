// The CodeMirror editor wired to the stores, plus the missing-file notice.

import { issueAt } from '../../editor/extensions/textCheck';
import { textChecker } from '../../lib/text/textCheck';
import type { CheckAtPointer } from '../../stores/view';
import { useCallback, useEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent } from 'react';
import { useDocumentLanguage } from './useDocumentLanguage';
import { MarginEditor, type MarginEditorHandle } from '../../editor';
import { resolveWikilink } from '../../lib/text/wikilinks';
import { useEditor } from '../../stores/editor';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { Backlinks } from './Backlinks';
import { getEditorHandle, setEditorHandle } from './editorRef';
import { importDroppedFiles } from './fileDrop';
import { useFileRefs } from './useActiveDoc';
import type { AuthorSpan } from '../../lib/authors/spans';
import { useAuthors } from '../../stores/authors';
import { activeModes } from '../modes/modes';
import { t } from '../../i18n';
import { can } from '../../platform';

function MissingNotice() {
  const missing = useEditor((s) => s.activeId !== null && s.missing.includes(s.activeId));
  if (!missing) return null;
  return <div className="editor-pane__notice" role="status">{can('shortcutHints') ? t('This file was moved or deleted outside Margin. Your text is kept here; press ⌘S to save it again.') : t('This file was moved or deleted outside Margin. Your text is kept here; choose Save in Commands to save it again.')}</div>;
}

function useEditorCallbacks(files: { id: string; name: string }[]) {
  const filesRef = useRef(files);
  filesRef.current = files;
  const onChange = useCallback((text: string) => {
    const id = useEditor.getState().activeId;
    if (id !== null) useEditor.getState().setText(id, text);
  }, []);
  const onCaret = useCallback((head: number, anchor: number) => useEditor.getState().setSelection(anchor, head), []);
  const onOpenWikilink = useCallback((name: string) => {
    const id = resolveWikilink(name, filesRef.current);
    if (id) void useEditor.getState().open(id);
    else useView.getState().flash(t('No document named “{name}”', { name }));
  }, []);
  const onDropFiles = useCallback((list: FileList, at?: number) => void importDroppedFiles(list, at), []);
  const onPasteFiles = useCallback((list: FileList) => void importDroppedFiles(list), []);
  const onContextMenu = useCallback((e: MouseEvent) => {
    e.preventDefault();
    const { clientX: x, clientY: y } = e;
    void checkAtPointer(x, y).then((check) => useView.getState().openCtx({ kind: 'editor', id: null, x, y, check }));
  }, []);
  return { onChange, onCaret, onOpenWikilink, onDropFiles, onPasteFiles, onContextMenu };
}

/** The misspelling or grammar issue under the pointer, with macOS's suggestions. */
async function checkAtPointer(x: number, y: number): Promise<CheckAtPointer | undefined> {
  const view = getEditorHandle()?.view;
  const pos = view?.posAtCoords({ x, y });
  const issue = view && pos != null ? issueAt(view, pos) : null;
  if (!issue) return undefined;
  const base = { kind: issue.kind, from: issue.from, to: issue.to, word: issue.word, language: issue.language };
  if (issue.kind === 'grammar') return { ...base, suggestions: issue.corrections, message: issue.message };
  try {
    return { ...base, suggestions: (await textChecker()?.guesses(issue.word, issue.language)) ?? [] };
  } catch (error) {
    console.warn('Could not get spelling suggestions', error);
    return { ...base, suggestions: [] };
  }
}

/** A click in the blank space below the editor puts the caret at the end of the text. */
function focusFromBlankArea(e: ReactMouseEvent<HTMLDivElement>): void {
  if (e.target !== e.currentTarget || e.button !== 0) return;
  e.preventDefault();
  const v = getEditorHandle()?.view;
  if (!v) return;
  v.dispatch({ selection: { anchor: v.state.doc.length } });
  v.focus();
}

const onAuthorsChange = (docId: string, spans: AuthorSpan[]): void => useAuthors.getState().changed(docId, spans);

export function EditorPane() {
  const language = useDocumentLanguage();
  const activeId = useEditor((s) => s.activeId);
  const value = useEditor((s) => (s.activeId === null ? '' : s.texts[s.activeId] ?? ''));
  const settings = useSettings();
  const modes = useMemo(() => activeModes(settings), [settings]);
  const style = useMemo(() => ({ kinds: modes.style, custom: settings.styleCustom }), [modes.style, settings.styleCustom]);
  const authors = useAuthors((s) => (activeId === null ? null : s.loaded[activeId] ?? null));
  useEffect(() => {
    if (activeId !== null) void useAuthors.getState().load(activeId);
  }, [activeId]);
  const files = useFileRefs();
  const callbacks = useEditorCallbacks(files);
  const ref = useRef<MarginEditorHandle | null>(null);

  useEffect(() => {
    setEditorHandle(ref.current);
    return () => setEditorHandle(null);
  }, [activeId === null]);

  if (activeId === null) {
    return <div className="editor-pane editor-pane--empty">{t('Create a document to start writing')}</div>;
  }
  return (
    <div className="editor-pane">
      <MissingNotice />
      <div className="editor-pane__scroll" onMouseDown={focusFromBlankArea}>
        <MarginEditor
          ref={ref}
          docId={activeId}
          value={value}
          focus={modes.focus}
          syntax={modes.syntax}
          style={style}
          hiddenAuthors={modes.hiddenAuthors}
          authors={authors}
          onAuthorsChange={onAuthorsChange}
          typewriter={settings.typewriter}
          snippets={settings.snippets}
          smartQuotes={settings.smartQuotes}
          spell={settings.spell}
          grammar={settings.grammar && can('grammar')}
          languageAuto={settings.language === 'auto'}
          language={language}
          font={settings.editorFont}
          fontSize={settings.fontSize}
          lineChars={settings.lineChars}
          files={files}
          {...callbacks}
        />
        <Backlinks />
      </div>
    </div>
  );
}
