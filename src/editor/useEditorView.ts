/** Owns one `EditorView` per mount, with per-document state cache and prop-driven reconfiguration. */
import { Annotation, Compartment, EditorSelection, EditorState, type Extension } from '@codemirror/state';
import { EditorView, placeholder } from '@codemirror/view';
import { useEffect, useRef, type RefObject } from 'react';
import { focusMode, type FocusModeSetting } from './extensions/focusMode';
import { markdownHighlight } from './extensions/markdownHighlight';
import { markdownSetup } from './extensions/markdownSetup';
import { posHighlight, type SyntaxSetting } from './extensions/posHighlight';
import { settingsChanged } from './extensions/refresh';
import { styleCheckDeco, type StyleSetting } from './extensions/styleCheckDeco';
import { authorship, authorsChanged, authorSpans, setAuthors } from './extensions/authorship';
import type { AuthorSpan } from '../lib/authors/spans';
import type { Author } from '../stores/settingsSchema';
import { dropTarget } from './extensions/dropTarget';
import { tableEditing } from './extensions/tableEditing';
import { sectionFolding } from './extensions/sectionFolding';
import { snippetKeys } from './extensions/snippets';
import { textCheck } from './extensions/textCheck';
import { textChecker } from '../lib/text/textCheck';
import type { Snippet } from '../lib/text/snippets';
import type { Language } from '../lib/text/language';
import { typewriter } from './extensions/typewriter';
import { wikilinkClick } from './extensions/wikilinkClick';
import { wikilinkComplete } from './extensions/wikilinkComplete';
import { marginTheme } from './theme';
import { locale, t } from '../i18n';

export interface EditorViewProps {
  docId: string;
  value: string;
  onChange(text: string): void;
  /** The selection's head (the caret) and its anchor. */
  onCaret(head: number, anchor: number): void;
  focus: FocusModeSetting;
  syntax: SyntaxSetting;
  style: StyleSetting;
  /** Authors whose text is faded. */
  hiddenAuthors: readonly Author[];
  /** Saved authorship for `docId`, once loaded (null until then). */
  authors: { docId: string; spans: AuthorSpan[] } | null;
  onAuthorsChange?(docId: string, spans: AuthorSpan[]): void;
  typewriter: boolean;
  /** Text snippets: Tab after an abbreviation expands it. */
  snippets?: readonly Snippet[];
  smartQuotes: boolean;
  spell: boolean;
  /** Grammar underlines too (macOS's checker, in the app). */
  grammar?: boolean;
  /** The Language setting is Auto: each paragraph is checked in its own language. */
  languageAuto?: boolean;
  /** The document's language: Style Check lists, Show Syntax tagger, spellchecker. */
  language: Language;
  font: string;
  fontSize: number;
  lineChars: number;
  files: { id: string; name: string }[];
  onOpenWikilink?(name: string): void;
  /** `at`: the document position under the drop point, when there is text there. */
  onDropFiles?(files: FileList, at?: number): void;
  onPasteFiles?(files: FileList): void;
  onContextMenu?(e: MouseEvent): void;
}

export interface MarginEditorHandle {
  readonly view: EditorView | null;
  focus(): void;
  getSelection(): string;
  placeCaret(from: number, to?: number): void;
}

interface CachedDoc {
  state: EditorState;
  scrollTop: number;
}

/** Marks transactions that mirror an external `value` so they are not echoed through `onChange`. */
const externalSync = Annotation.define<boolean>();

/**
 * In the app macOS's checker underlines (textCheck.ts), so WebKit's own stays
 * off: it marked nothing reliably and would mark twice. The browser keeps it.
 */
function spellAttributes(spell: boolean, language: Language): Extension {
  const native = spell && textChecker() === null;
  return EditorView.contentAttributes.of({
    lang: language,
    'aria-label': t('Document text'),
    spellcheck: native ? 'true' : 'false',
    autocorrect: native ? 'on' : 'off',
    autocapitalize: 'off',
  });
}

function fileEvents(props: RefObject<EditorViewProps>): Extension {
  return EditorView.domEventHandlers({
    drop(event, view) {
      const files = event.dataTransfer?.files;
      if (!files?.length || !props.current?.onDropFiles) return false;
      event.preventDefault();
      const at = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? undefined;
      props.current.onDropFiles(files, at);
      return true;
    },
    paste(event) {
      const files = event.clipboardData?.files;
      if (!files?.length || !props.current?.onPasteFiles) return false;
      event.preventDefault();
      props.current.onPasteFiles(files);
      return true;
    },
    contextmenu(event) {
      props.current?.onContextMenu?.(event);
      return false;
    },
  });
}

interface Refs {
  props: RefObject<EditorViewProps>;
  docId: RefObject<string>;
  emitted: { current: string };
  theme: Compartment;
  spell: Compartment;
}

/** Shown only while a document has no text (docs/design/audit.md E-01). */
const EMPTY_DOC_PLACEHOLDER = t('Start writing…');

function buildExtensions(refs: Refs): Extension[] {
  const p = () => refs.props.current as EditorViewProps;
  return [
    refs.theme.of(marginTheme({ font: p().font, fontSize: p().fontSize, lineChars: p().lineChars })),
    refs.spell.of(spellAttributes(p().spell, p().language)),
    // Before markdownSetup's keys: inside a table, Tab and Return edit the table.
    tableEditing(),
    sectionFolding(),
    textCheck(() => ({ spelling: p().spell, grammar: p().grammar ?? false, language: p().language, auto: p().languageAuto ?? true })),
    snippetKeys(() => p().snippets ?? [], locale),
    markdownSetup({ smartQuotes: () => p().smartQuotes }),
    placeholder(EMPTY_DOC_PLACEHOLDER),
    markdownHighlight(),
    focusMode(() => p().focus),
    typewriter(() => p().typewriter),
    posHighlight(() => p().syntax, () => p().language),
    styleCheckDeco(() => p().style, () => p().language),
    authorship(() => p().hiddenAuthors),
    wikilinkComplete(
      () => p().files,
      () => refs.docId.current,
    ),
    wikilinkClick((name) => p().onOpenWikilink?.(name)),
    // Before fileEvents: its drop handler returns true, which stops later handlers.
    dropTarget(),
    fileEvents(refs.props),
    EditorView.updateListener.of((update) => {
      const isExternal = update.transactions.some((tr) => tr.annotation(externalSync));
      if (update.docChanged && !isExternal) {
        const text = update.state.doc.toString();
        refs.emitted.current = text;
        p().onChange(text);
      }
      if (update.selectionSet || update.docChanged) p().onCaret(update.state.selection.main.head, update.state.selection.main.anchor);
      const isLoad = update.transactions.some((tr) => tr.effects.some((e) => e.is(setAuthors)));
      const docId = refs.docId.current;
      if (authorsChanged(update) && !isLoad && docId !== null) p().onAuthorsChange?.(docId, authorSpans(update.state));
    }),
  ];
}

function createDocState(doc: string, refs: Refs): EditorState {
  return EditorState.create({ doc, extensions: buildExtensions(refs) });
}

function reconfigureSettings(view: EditorView, refs: Refs): void {
  const p = refs.props.current as EditorViewProps;
  view.dispatch({
    effects: [
      refs.theme.reconfigure(marginTheme({ font: p.font, fontSize: p.fontSize, lineChars: p.lineChars })),
      refs.spell.reconfigure(spellAttributes(p.spell, p.language)),
      settingsChanged.of(null),
    ],
  });
}

function switchDocument(view: EditorView, cache: Map<string, CachedDoc>, refs: Refs, nextId: string): void {
  const previousId = refs.docId.current;
  if (previousId !== null) cache.set(previousId, { state: view.state, scrollTop: view.scrollDOM.scrollTop });
  const value = (refs.props.current as EditorViewProps).value;
  const cached = cache.get(nextId);
  const canRestore = cached !== undefined && cached.state.doc.toString() === value;
  (refs.docId as { current: string }).current = nextId;
  view.setState(canRestore ? cached.state : createDocState(value, refs));
  refs.emitted.current = value;
  reconfigureSettings(view, refs);
  if (canRestore) view.scrollDOM.scrollTop = cached.scrollTop;
  else applyAuthors(view, refs);
}

/** Puts the saved authorship on the document it belongs to (it loads after the text). */
function applyAuthors(view: EditorView, refs: Refs): void {
  const authors = (refs.props.current as EditorViewProps).authors;
  if (!authors || authors.docId !== refs.docId.current) return;
  view.dispatch({ effects: setAuthors.of(authors.spans) });
}

/**
 * The smallest single change turning `before` into `after`: everything between
 * their common start and common end. Replacing the whole document instead would
 * move the caret to the top and drop every authorship mark.
 */
export function minimalChange(before: string, after: string): { from: number; to: number; insert: string } {
  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before.charCodeAt(start) === after.charCodeAt(start)) start += 1;
  let end = 0;
  while (end < max - start && before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)) end += 1;
  return { from: start, to: before.length - end, insert: after.slice(start, after.length - end) };
}

function syncValue(view: EditorView, refs: Refs, value: string): void {
  if (value === refs.emitted.current) return;
  refs.emitted.current = value;
  const current = view.state.doc.toString();
  if (current === value) return;
  view.dispatch({ changes: minimalChange(current, value), annotations: externalSync.of(true) });
}

function makeHandle(viewRef: RefObject<EditorView | null>): MarginEditorHandle {
  return {
    get view() {
      return viewRef.current;
    },
    focus: () => viewRef.current?.focus(),
    getSelection: () => {
      const view = viewRef.current;
      if (!view) return '';
      const { from, to } = view.state.selection.main;
      return view.state.sliceDoc(from, to);
    },
    placeCaret: (from, to = from) => {
      const view = viewRef.current;
      if (!view) return;
      const max = view.state.doc.length;
      const a = Math.max(0, Math.min(from, max));
      const b = Math.max(a, Math.min(to, max));
      view.dispatch({ selection: EditorSelection.range(a, b), scrollIntoView: true });
      view.focus();
    },
  };
}

/** Mounts a CodeMirror view in `parent` and keeps it in step with `props`. */
export function useEditorView(parent: RefObject<HTMLDivElement | null>, props: EditorViewProps): MarginEditorHandle {
  const viewRef = useRef<EditorView | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const refs = useRef<Refs>({
    props: propsRef,
    docId: { current: props.docId },
    emitted: { current: props.value },
    theme: new Compartment(),
    spell: new Compartment(),
  }).current;
  const cache = useRef(new Map<string, CachedDoc>()).current;
  const handle = useRef(makeHandle(viewRef)).current;

  useEffect(() => {
    if (!parent.current) return undefined;
    const current = propsRef.current;
    (refs.docId as { current: string }).current = current.docId;
    refs.emitted.current = current.value;
    const view = new EditorView({ state: createDocState(current.value, refs), parent: parent.current });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [parent, refs]);

  useEffect(() => {
    const view = viewRef.current;
    if (view && refs.docId.current !== props.docId) switchDocument(view, cache, refs, props.docId);
  }, [props.docId, cache, refs]);

  useEffect(() => {
    if (viewRef.current) syncValue(viewRef.current, refs, props.value);
  }, [props.value, refs]);

  useEffect(() => {
    if (viewRef.current) applyAuthors(viewRef.current, refs);
  }, [props.authors, refs]);

  useEffect(() => {
    if (viewRef.current) reconfigureSettings(viewRef.current, refs);
  }, [props.font, props.fontSize, props.lineChars, props.spell, props.grammar, props.languageAuto, props.language, props.focus, props.syntax, props.style, props.hiddenAuthors,
    props.typewriter, props.smartQuotes, props.files, refs]);

  return handle;
}
