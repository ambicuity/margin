export interface MarkdownExport {
  name: string;
  text: string;
}

const TEXT_EXTENSION = /\.(md|txt|csv)$/i;

/** Markdown export is the raw text; only the file name may need an extension. */
export function exportMarkdown(doc: MarkdownExport): MarkdownExport {
  const name = TEXT_EXTENSION.test(doc.name) ? doc.name : `${doc.name}.md`;
  return { name, text: doc.text };
}
