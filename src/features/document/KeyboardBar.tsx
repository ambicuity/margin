// The markup bar above the on-screen keyboard (phone layout): the Markdown a
// phone keyboard makes awkward — headings, emphasis, lists, tasks, links,
// quotes, code — plus undo and putting the keyboard away. Each key runs the
// same command as the Mac's Format menu, and never takes focus from the text,
// so the keyboard stays up.

import { redo, undo } from '@codemirror/commands';
import type { PointerEvent, ReactNode } from 'react';
import { t } from '../../i18n';
import { findCommand, runCommand } from '../palette/commands';
import { getEditorHandle } from './editorRef';
import { can } from '../../platform';
import { useView } from '../../stores/view';

interface Key {
  id: string;
  /** A plain, monochrome symbol (no emoji: they render in colour). */
  glyph: ReactNode;
  /** For the keys that aren't registry commands. */
  label?(): string;
  run?(): void;
  /** Shown only where the device can do it. */
  only?: 'scanText';
}

const editorView = () => getEditorHandle()?.view ?? null;

const KEYS: readonly Key[] = [
  { id: 'heading2', glyph: 'H' },
  { id: 'bold', glyph: 'B' },
  { id: 'italic', glyph: 'I' },
  { id: 'bulletList', glyph: '•' },
  { id: 'taskList', glyph: '☐' },
  { id: 'link', glyph: (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1.2 1.2" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1.2-1.2" />
    </svg>
  ) },
  { id: 'quote', glyph: '❝' },
  { id: 'codeBlock', glyph: '{ }' },
  { id: 'undo', glyph: '↶', label: () => t('Undo'), run: () => { const v = editorView(); if (v) undo(v); } },
  { id: 'redo', glyph: '↷', label: () => t('Redo'), run: () => { const v = editorView(); if (v) redo(v); } },
  { id: 'scanText', glyph: (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16" />
      <path d="M7.5 9h9M7.5 12h9M7.5 15h5" />
    </svg>
  ), label: () => t('Scan Text'), run: () => void scanText(), only: 'scanText' },
];

/** iOS's camera text input at the caret (src-tauri/src/scan_text.rs); says so when there is no camera to use. */
async function scanText(): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  const handled = await invoke<boolean>('scan_text').catch((e: unknown) => {
    console.warn('Scan Text failed', e);
    return false;
  });
  if (!handled) useView.getState().flash(t('Scan Text isn’t available here.'));
}

const labelOf = (key: Key): string => key.label?.() ?? findCommand(key.id)?.label ?? key.id;

/** Keeps the editor focused: a tap on a key must not close the keyboard. */
const keepFocus = (e: PointerEvent<HTMLButtonElement>): void => e.preventDefault();

export function KeyboardBar() {
  return (
    <div className="keyboard-bar" role="toolbar" aria-label={t('Format')}>
      <div className="keyboard-bar__keys">
        {KEYS.filter((key) => !key.only || can(key.only)).map((key) => (
          <button key={key.id} type="button" className={`keyboard-bar__key keyboard-bar__key--${key.id}`} aria-label={labelOf(key)}
            onPointerDown={keepFocus} onMouseDown={(e) => e.preventDefault()}
            onClick={() => (key.run ? key.run() : void runCommand(key.id))}>
            {key.glyph}
          </button>
        ))}
      </div>
      <button type="button" className="keyboard-bar__key keyboard-bar__done" aria-label={t('Hide Keyboard')}
        onPointerDown={keepFocus} onClick={() => editorView()?.contentDOM.blur()}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="4" width="19" height="11" rx="2" />
          <path d="M6 7.5h.01M9 7.5h.01M12 7.5h.01M15 7.5h.01M18 7.5h.01M7 11h10" />
          <path d="m9 18.5 3 2.5 3-2.5" />
        </svg>
      </button>
    </div>
  );
}
