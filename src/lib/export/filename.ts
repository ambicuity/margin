export type ExportExtension = 'html' | 'md' | 'docx' | 'pdf';

const DOCUMENT_EXTENSION = /\.(md|markdown|txt|csv)$/i;
const DEFAULT_NAME = 'Untitled';

/** Strips a document extension from the name and appends the export one. */
export function exportFileName(docName: string, ext: ExportExtension): string {
  const base = docName.trim().replace(DOCUMENT_EXTENSION, '').trim();
  return `${base || DEFAULT_NAME}.${ext}`;
}
