/** Edit ▸ Copy as HTML (⌥⌘C) and Copy as Rich Text (⌥⇧⌘C): the selection, or
 *  the whole document, rendered with Margin's Markdown engine. Copy as HTML
 *  puts the HTML source on the clipboard; Copy as Rich Text puts formatted text
 *  (pastes into Mail, Notes, Docs) with the Markdown as the plain fallback. */
import { replaceCheckboxes } from '../../lib/export/html';
import { renderMarkdown } from '../../lib/markdown/render';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { getEditorHandle } from '../document/editorRef';
import { useTextIndex } from '../library/textIndex';
import { buildRenderOptions } from '../preview/renderOptions';
import { t } from '../../i18n';

export type CopyKind = 'html' | 'rich';

export interface ClipboardWriter {
  text(plain: string): Promise<void>;
  html(html: string, plain: string): Promise<void>;
}

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** The native clipboard in the app (a native menu command is not a page
 *  gesture, so the web clipboard may refuse); the web clipboard elsewhere. */
export const defaultWriter: ClipboardWriter = {
  text: async (plain) => {
    if (isTauri()) return (await import('@tauri-apps/plugin-clipboard-manager')).writeText(plain);
    return navigator.clipboard.writeText(plain);
  },
  html: async (html, plain) => {
    if (isTauri()) return (await import('@tauri-apps/plugin-clipboard-manager')).writeHtml(html, plain);
    const blob = (body: string, type: string) => new Blob([body], { type });
    return navigator.clipboard.write([new ClipboardItem({ 'text/html': blob(html, 'text/html'), 'text/plain': blob(plain, 'text/plain') })]);
  },
};

function activeText(): string {
  const { activeId, texts } = useEditor.getState();
  return activeId === null ? '' : texts[activeId] ?? '';
}

function renderForClipboard(markdown: string): string {
  const texts = { ...useTextIndex.getState().texts, ...useEditor.getState().texts };
  const options = buildRenderOptions(useLibrary.getState().nodes, texts, 'path');
  return replaceCheckboxes(renderMarkdown(markdown, options)).trim();
}

/** The toast after a copy, as whole sentences so each can be translated. */
function copiedMessage(isSelection: boolean, isHtml: boolean): string {
  if (isSelection) return isHtml ? t('Copied the selection as HTML') : t('Copied the selection as rich text');
  return isHtml ? t('Copied the document as HTML') : t('Copied the document as rich text');
}

export async function copyDocument(
  kind: CopyKind,
  writer: ClipboardWriter = defaultWriter,
  selection: string = getEditorHandle()?.getSelection() ?? '',
): Promise<void> {
  const hasSelection = selection.trim() !== '';
  const markdown = hasSelection ? selection : activeText();
  const html = renderForClipboard(markdown);
  const flash = useView.getState().flash;
  try {
    if (kind === 'html') await writer.text(html);
    else await writer.html(html, markdown);
  } catch (error) {
    console.error('Could not copy to the clipboard', error);
    flash(t('Couldn’t copy to the clipboard'));
    return;
  }
  flash(copiedMessage(hasSelection, kind === 'html'));
}
