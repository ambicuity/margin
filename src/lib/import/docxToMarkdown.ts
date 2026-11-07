// Word (.docx) → Markdown, offline: mammoth turns the document into semantic
// HTML (headings from Word's heading styles, lists, tables, emphasis, images),
// then htmlToMarkdown writes Margin's Markdown. Images are handed to the caller
// to save in the library; the returned name becomes a /name content block.
// mammoth is loaded only when a Word file is imported.

import { htmlToMarkdown } from './htmlToMarkdown';
import { t } from '../../i18n';

export interface SavedImage {
  bytes: Uint8Array;
  contentType: string;
}

export interface DocxImportOptions {
  /** Saves an embedded image; returns the library-relative name to reference. */
  saveImage(image: SavedImage): Promise<string>;
}

const fromBase64 = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export async function docxToMarkdown(buffer: ArrayBuffer, options: DocxImportOptions): Promise<string> {
  const mammoth = (await import('mammoth')).default;
  // mammoth reads { arrayBuffer } in a web view and { buffer } under Node (tests).
  const input = typeof Buffer === 'undefined' ? { arrayBuffer: buffer } : { buffer: Buffer.from(buffer) };
  let html: string;
  try {
    const result = await mammoth.convertToHtml(input as { arrayBuffer: ArrayBuffer }, {
      convertImage: mammoth.images.imgElement(async (image) => {
        const name = await options.saveImage({ bytes: fromBase64(await image.read('base64')), contentType: image.contentType });
        return { src: name };
      }),
    });
    html = result.value;
  } catch (error) {
    throw new Error(t('This file is not a Word document (.docx), or it is damaged: {reason}', { reason: error instanceof Error ? error.message : String(error) }));
  }
  return htmlToMarkdown(html);
}
