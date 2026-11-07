import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IParagraphOptions,
} from 'docx';
import type { Blockquote, List, ListItem, Root, RootContent, Table as MdTable } from 'mdast';
import { evaluateTableFormulas } from '../markdown/tableFormulas';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { CODE_FONT, inlineRuns, type InlineChild, type RunMarks } from './docxInline';
import { TEMPLATES, type Template, type TemplateId } from './templates';

export interface DocxExportOptions {
  title: string;
  markdown: string;
  template: TemplateId;
}

export type DocxChild = Paragraph | Table;

const BULLETS = 'margin-bullets';
const NUMBERS = 'margin-numbers';
const LIST_LEVELS = 4;
const INDENT_STEP = 360;
const QUOTE_INDENT = 567;
const QUOTE_COLOR = '666666';
const CODE_FILL = 'F4F3EF';
const CODE_SIZE = 19;
const BORDER_COLOR = 'D0CEC8';
const RULE_COLOR = 'C8C6C0';
const BODY_SIZE = 22;
const HEADING_SIZES = [40, 28, 24, 22, 22, 22];
const A4 = { width: 11906, height: 16838 };
const MARGIN = { top: 1440, right: 1440, bottom: 1440, left: 1440, header: 708, footer: 708, gutter: 0 };

const HEADINGS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
] as const;

/** Per-conversion state: ordered lists need a fresh numbering instance each. */
interface Ctx {
  nextInstance(): number;
}

function parse(markdown: string): Root {
  const tree = unified().use(remarkParse).use(remarkGfm).use(remarkFrontmatter).use(remarkMath).parse(markdown);
  // Word gets the same formula results as the preview.
  evaluateTableFormulas(tree);
  return tree;
}

function paragraph(children: InlineChild[], extra: Omit<IParagraphOptions, 'children'> = {}): Paragraph {
  return new Paragraph({ ...extra, children });
}

/** For blocks that aren't body text: never a book's justified, indented paragraph style. */
const NOT_BODY = { alignment: AlignmentType.LEFT, indent: { firstLine: 0 } } as const;

function codeLines(value: string): Paragraph[] {
  return value.split('\n').map((line) =>
    paragraph([new TextRun({ text: line, font: CODE_FONT, size: CODE_SIZE })], {
      ...NOT_BODY,
      shading: { type: ShadingType.CLEAR, fill: CODE_FILL, color: 'auto' },
      spacing: { after: 0, line: 260 },
    }),
  );
}

function rule(): Paragraph {
  return paragraph([], {
    ...NOT_BODY,
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: RULE_COLOR } },
  });
}

function quote(node: Blockquote, ctx: Ctx): DocxChild[] {
  const marks: RunMarks = { italics: true, color: QUOTE_COLOR };
  return node.children.flatMap((child) => {
    if (child.type !== 'paragraph') return block(child, ctx, marks);
    return [paragraph(inlineRuns(child.children, marks), { alignment: AlignmentType.LEFT, indent: { left: QUOTE_INDENT, firstLine: 0 } })];
  });
}

function taskPrefix(item: ListItem): TextRun[] {
  if (item.checked === null || item.checked === undefined) return [];
  return [new TextRun({ text: item.checked ? '☑ ' : '☐ ' })];
}

function listItem(item: ListItem, list: List, level: number, instance: number, ctx: Ctx): DocxChild[] {
  const prefix = taskPrefix(item);
  const isTask = prefix.length > 0;
  const reference = list.ordered ? NUMBERS : BULLETS;
  const indent = { left: INDENT_STEP * (level + 2), hanging: INDENT_STEP };
  return item.children.flatMap((child) => {
    if (child.type === 'list') return listBlock(child, ctx, level + 1);
    if (child.type !== 'paragraph') return block(child, ctx);
    const runs = [...prefix, ...inlineRuns(child.children)];
    if (isTask) return [paragraph(runs, { indent })];
    return [paragraph(runs, { numbering: { reference, level, instance } })];
  });
}

function listBlock(node: List, ctx: Ctx, level = 0): DocxChild[] {
  const depth = Math.min(level, LIST_LEVELS - 1);
  const instance = node.ordered ? ctx.nextInstance() : 0;
  return node.children.flatMap((item) => listItem(item, node, depth, instance, ctx));
}

function table(node: MdTable): Table {
  const side = { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR };
  const rows = node.children.map(
    (row, rowIndex) =>
      new TableRow({
        tableHeader: rowIndex === 0,
        children: row.children.map(
          (cell) =>
            new TableCell({
              children: [paragraph(inlineRuns(cell.children, { bold: rowIndex === 0 }), NOT_BODY)],
            }),
        ),
      }),
  );
  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: side, bottom: side, left: side, right: side, insideHorizontal: side, insideVertical: side },
  });
}

function block(node: RootContent, ctx: Ctx, marks: RunMarks = {}): DocxChild[] {
  switch (node.type) {
    case 'heading':
      return [paragraph(inlineRuns(node.children, marks), { heading: HEADINGS[node.depth - 1] })];
    case 'paragraph':
      return [paragraph(inlineRuns(node.children, marks))];
    case 'list':
      return listBlock(node, ctx);
    case 'blockquote':
      return quote(node, ctx);
    case 'code':
    case 'math':
      return codeLines(node.value);
    case 'thematicBreak':
      return [rule()];
    case 'table':
      return [table(node)];
    case 'html':
    case 'yaml':
    case 'definition':
    case 'footnoteDefinition':
      return [];
    default:
      return [];
  }
}

/** Parses Markdown and maps every top-level block to docx paragraphs/tables. */
export function markdownToDocxChildren(markdown: string, _template: TemplateId): DocxChild[] {
  let counter = 0;
  const ctx: Ctx = { nextInstance: () => counter++ };
  return parse(markdown).children.flatMap((node) => block(node, ctx));
}

function numberingLevels(format: (typeof LevelFormat)[keyof typeof LevelFormat], text: (n: number) => string) {
  return Array.from({ length: LIST_LEVELS }, (_, level) => ({
    level,
    format,
    text: text(level + 1),
    alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: INDENT_STEP * (level + 2), hanging: INDENT_STEP } } },
  }));
}

function headingStyles(font: string, centered = false) {
  return HEADINGS.map((id, index) => ({
    id,
    name: `heading ${index + 1}`,
    basedOn: 'Normal',
    next: 'Normal',
    quickFormat: true,
    run: { bold: true, size: HEADING_SIZES[index], font, color: '000000' },
    paragraph: {
      keepNext: true, spacing: { before: 320, after: 120 }, outlineLevel: index, indent: { firstLine: 0 },
      ...(centered ? { alignment: AlignmentType.CENTER } : {}),
    },
  }));
}

/** Twips: a book's first-line indent (about 1.5 em at 12 pt). */
const BOOK_INDENT = 360;

/** Default paragraph: spaced blocks, or a book's justified, indented, unspaced ones. */
function bodyParagraph(template: Template) {
  if (!template.docxBookParagraphs) return { spacing: { after: 160, line: 300 } };
  return { spacing: { after: 0, line: 300 }, alignment: AlignmentType.JUSTIFIED, indent: { firstLine: BOOK_INDENT } };
}

/** Builds a Word document for the given Markdown and returns the .docx bytes. */
export async function buildDocx(opts: DocxExportOptions): Promise<Uint8Array> {
  const template = TEMPLATES[opts.template];
  const doc = new Document({
    title: opts.title,
    creator: 'Margin',
    styles: {
      default: {
        document: { run: { font: template.docxFont, size: BODY_SIZE }, paragraph: bodyParagraph(template) },
      },
      paragraphStyles: headingStyles(template.docxHeadingFont, template.docxBookParagraphs),
    },
    numbering: {
      config: [
        { reference: BULLETS, levels: numberingLevels(LevelFormat.BULLET, () => '•') },
        { reference: NUMBERS, levels: numberingLevels(LevelFormat.DECIMAL, (n) => `%${n}.`) },
      ],
    },
    sections: [
      {
        properties: { page: { size: A4, margin: MARGIN } },
        children: markdownToDocxChildren(opts.markdown, opts.template),
      },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
