/** Export orchestration: build the bytes, ask where to save, write, report. */
import { A4_PAPER } from '../../lib/backend/types';
import { fitTablesForPrint, layoutPages, wantsPagedLayout, type PrintDecor } from './pagedPrint';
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
import { activeCustomTemplate, scopedTemplateCss } from '../preview/customTemplates';
import { builtinFor } from '../../lib/export/customTemplate';
import { preparePrintRoot, printRoot } from './printRoot';
import { t } from '../../i18n';
import { can } from '../../platform';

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

/** The document as sanitised HTML, with embeds resolved against the library. */
function renderBody(doc: Doc): string {
  const texts = { ...useTextIndex.getState().texts, ...useEditor.getState().texts };
  return renderMarkdown(doc.text, buildRenderOptions(useLibrary.getState().nodes, texts));
}

async function htmlPayload(doc: Doc): Promise<Payload> {
  const bodyHtml = renderBody(doc);
  const html = exportHtml({
    title: stripExt(doc.name),
    bodyHtml,
    template: builtinFor(useSettings.getState().template),
    custom: await activeCustomTemplate(),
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
  // Word has no CSS: a custom template's document uses the Modern fonts.
  const bytes = await buildDocx({ title: stripExt(doc.name), markdown: doc.text, template: builtinFor(useSettings.getState().template) });
  return { fileName: exportFileName(doc.name, 'docx'), bytes };
}

const nextFrame = () =>
  new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 16);
  });

/** PDF: render into the print container, then open the system print panel (Save as PDF lives there). */
async function printPdf(doc: Doc): Promise<void> {
  const settings = useSettings.getState();
  const article = preparePrintRoot(renderBody(doc), builtinFor(settings.template), scopedTemplateCss(await activeCustomTemplate()));
  const decor: PrintDecor = {
    title: stripExt(doc.name),
    date: new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }),
    titlePage: settings.pdfTitlePage,
    header: settings.pdfHeader,
    pageNumbers: settings.pdfPageNumbers,
  };
  const paper = await getBackend().printPaper().catch((error: unknown) => {
    console.warn('Could not read the paper size; using A4', error);
    return A4_PAPER;
  });
  // Wide tables are scaled to the paper: in the page layout's own measuring, or here.
  if (wantsPagedLayout(decor)) await layoutPages(printRoot(), article, decor, paper);
  else await fitTablesForPrint(printRoot(), article, paper);
  await nextFrame();
  try {
    // The document name becomes the print job's name: Save as PDF suggests "<name>.pdf".
    await getBackend().print(stripExt(doc.name));
  } catch (error) {
    console.error('Could not open the print panel', error);
    flash(t('Couldn’t open the print panel'));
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
    flash(t('Open a document to export it'));
    return;
  }
  if (kind === 'pdf') {
    // PDF goes through the system print panel (on the Mac Save as PDF, on iOS the print preview's Share).
    if (!can('print')) {
      flash(t('PDF export isn’t available on this device yet. Export as HTML or Word instead.'));
      return;
    }
    return printPdf(doc);
  }
  // The name it would be saved under, for a message if anything fails on the way.
  let name = kind === 'md' ? doc.name : exportFileName(doc.name, kind);
  try {
    const payload = await payloadFor(kind, doc);
    name = payload.fileName;
    const backend = getBackend();
    // iPhone and iPad have no save dialog: the share sheet saves to Files, AirDrops, mails…
    if (can('shareSheet')) {
      await backend.shareFile(payload.fileName, payload.bytes);
      return;
    }
    const path = await backend.pickSavePath(payload.fileName);
    if (!path) return;
    name = basename(path);
    await backend.saveBytes(path, payload.bytes);
    flash(t('Exported {name}', { name }));
  } catch (error) {
    console.error(`Could not export ${name}`, error);
    flash(t('Couldn’t export {name}: {reason}', { name, reason: error instanceof Error ? error.message : String(error) }));
  }
}
