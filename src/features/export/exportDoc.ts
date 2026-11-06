/** Export orchestration: build the bytes, ask where to save, write, report. */
import { getBackend } from '../../lib/backend';
import { buildDocx } from '../../lib/export/docx';
import { exportFileName } from '../../lib/export/filename';
import { exportHtml } from '../../lib/export/html';
import { exportMarkdown } from '../../lib/export/markdown';
import { renderMarkdown } from '../../lib/markdown/render';
import { stripExt } from '../../lib/text/names';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { nameOf } from '../../stores/paths';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { useTextIndex } from '../library/textIndex';
import { buildRenderOptions } from '../preview/renderOptions';

export type ExportKind = 'html' | 'md' | 'docx' | 'pdf';

interface Payload {
  fileName: string;
  bytes: Uint8Array;
}

interface Doc {
  name: string;
  text: string;
}

const MATH_RE = /\$[^$]+\$/;
const flash = (msg: string) => useView.getState().flash(msg);
const encode = (text: string) => new TextEncoder().encode(text);
const basename = (path: string) => path.split(/[\\/]/).pop() ?? path;

function htmlPayload(doc: Doc): Payload {
  const texts = { ...useTextIndex.getState().texts, ...useEditor.getState().texts };
  const bodyHtml = renderMarkdown(doc.text, buildRenderOptions(useLibrary.getState().nodes, texts));
  const html = exportHtml({
    title: stripExt(doc.name),
    bodyHtml,
    template: useSettings.getState().template,
    includeKatexCss: MATH_RE.test(doc.text),
  });
  return { fileName: exportFileName(doc.name, 'html'), bytes: encode(html) };
}

async function payloadFor(kind: Exclude<ExportKind, 'pdf'>, doc: Doc): Promise<Payload> {
  if (kind === 'html') return htmlPayload(doc);
  if (kind === 'md') {
    const md = exportMarkdown(doc);
    return { fileName: md.name, bytes: encode(md.text) };
  }
  const bytes = await buildDocx({ title: stripExt(doc.name), markdown: doc.text, template: useSettings.getState().template });
  return { fileName: exportFileName(doc.name, 'docx'), bytes };
}

const nextFrame = () =>
  new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 16);
  });

export const PREVIEW_WAIT_MS = 10_000;

/** Resolves once the preview shows rendered content (it renders in a worker), or after `timeoutMs`. */
async function previewReady(timeoutMs = PREVIEW_WAIT_MS): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (document.querySelector('[data-pv-article]')) return true;
    await nextFrame();
  }
  return false;
}

/** PDF: show the web preview, wait for it to render, then open the system print panel. */
async function printPdf(): Promise<void> {
  useView.getState().set({ preview: true, pkind: 'web' });
  if (!(await previewReady())) {
    useView.getState().flash('The preview isn’t ready yet. Try Export PDF again in a moment.');
    return;
  }
  await nextFrame();
  try {
    await getBackend().print();
  } catch (error) {
    console.error('Could not open the print panel', error);
    useView.getState().flash('Couldn’t open the print panel');
  }
}

function activeDoc(): Doc | null {
  const { activeId, texts } = useEditor.getState();
  if (activeId === null) return null;
  return { name: nameOf(activeId), text: texts[activeId] ?? '' };
}

/** Exports the active document. A cancelled save dialog does nothing. */
export async function exportDoc(kind: ExportKind): Promise<void> {
  const doc = activeDoc();
  if (!doc) {
    flash('Open a document to export it');
    return;
  }
  if (kind === 'pdf') return printPdf();
  const payload = await payloadFor(kind, doc);
  const backend = getBackend();
  const path = await backend.pickSavePath(payload.fileName);
  if (!path) return;
  await backend.saveBytes(path, payload.bytes);
  flash(`Exported ${basename(path)}`);
}
