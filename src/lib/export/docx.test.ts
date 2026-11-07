import { describe, expect, it } from 'vitest';
import { HeadingLevel, Paragraph, Table } from 'docx';
import JSZip from 'jszip';
import { buildDocx, markdownToDocxChildren } from './docx';
import { TEMPLATE_IDS } from './templates';

const stylesXml = async (template: (typeof TEMPLATE_IDS)[number]): Promise<string> => {
  const bytes = await buildDocx({ title: 'Doc', markdown: '# Title\n\nText.', template });
  return (await JSZip.loadAsync(bytes)).file('word/styles.xml')!.async('string');
};

const json = (value: unknown): string => JSON.stringify(value);

describe('buildDocx', () => {
  it('returns a zip (PK) byte stream', async () => {
    const bytes = await buildDocx({ title: 'Doc', markdown: '# Hello\n\nWorld', template: 'classic' });
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it('works for every template and for an empty document', async () => {
    for (const template of TEMPLATE_IDS) {
      const bytes = await buildDocx({ title: 'Doc', markdown: '', template });
      expect(bytes[0]).toBe(0x50);
    }
  });
});

describe('Word export follows the template', () => {
  it('Report: Arial text, Georgia headings', async () => {
    const xml = await stylesXml('report');
    expect(xml).toMatch(/<w:docDefaults>[\s\S]*w:ascii="Arial"/);
    expect(xml).toMatch(/w:styleId="Heading1"[\s\S]*?w:ascii="Georgia"/);
  });

  it('Book: justified paragraphs with a first-line indent', async () => {
    const xml = await stylesXml('book');
    expect(xml).toMatch(/<w:docDefaults>[\s\S]*<w:jc w:val="both"\/>/);
    expect(xml).toMatch(/<w:docDefaults>[\s\S]*<w:ind w:firstLine="\d+"\/>/);
    expect(xml).toMatch(/w:styleId="Heading1"[\s\S]*?<w:jc w:val="center"\/>[\s\S]*?<w:ind w:firstLine="0"\/>/);
    expect(await stylesXml('modern')).not.toContain('w:val="both"');
  });
});

describe('markdownToDocxChildren', () => {
  it('maps headings to Word heading levels', () => {
    const [h1, h3, h6] = markdownToDocxChildren('# One\n\n### Three\n\n###### Six', 'modern');
    expect(h1).toBeInstanceOf(Paragraph);
    expect(json(h1)).toContain(HeadingLevel.HEADING_1);
    expect(json(h3)).toContain(HeadingLevel.HEADING_3);
    expect(json(h6)).toContain(HeadingLevel.HEADING_6);
  });

  it('renders inline marks', () => {
    const [p] = markdownToDocxChildren('**bold** *em* ~~gone~~ `code` [site](https://example.com)', 'modern');
    const s = json(p);
    expect(s).toContain('"w:b"');
    expect(s).toContain('"w:i"');
    expect(s).toContain('"w:strike"');
    expect(s).toContain('Courier New');
    expect(s).toContain('https://example.com');
    expect(s).toContain('w:externalHyperlink');
    expect(s).toContain('"w:u"');
    expect(s).toContain('gone');
  });

  it('prefixes task items with glyphs', () => {
    const children = markdownToDocxChildren('- [x] done\n- [ ] todo', 'modern');
    expect(children).toHaveLength(2);
    const [done, todo] = children.map(json);
    expect(done).toContain('☑ ');
    expect(done.indexOf('☑ ')).toBeLessThan(done.indexOf('done'));
    expect(todo).toContain('☐ ');
    expect(todo.indexOf('☐ ')).toBeLessThan(todo.indexOf('todo'));
  });

  it('renders bullet and ordered lists as paragraphs with numbering', () => {
    const children = markdownToDocxChildren('- a\n- b\n\n1. one\n2. two', 'modern');
    expect(children).toHaveLength(4);
    expect(json(children[0])).toContain('"w:numPr"');
    expect(json(children[2])).toContain('"w:numPr"');
    expect(json(children[3])).toContain('two');
  });

  it('turns a table into a Table with a bold first row', () => {
    const [table] = markdownToDocxChildren('| A | B |\n|---|---|\n| 1 | 2 |', 'modern');
    expect(table).toBeInstanceOf(Table);
    const s = json(table);
    expect(s).toContain('"w:b"');
    expect(s).toContain('"A"');
    expect(s).toContain('"2"');
  });

  it('Word gets formula results, not formulas', () => {
    const [table] = markdownToDocxChildren('| Item | Words |\n|---|--:|\n| A | 2,183 |\n| B | 9 |\n| Total | =SUM(above) |', 'modern');
    const s = json(table);
    expect(s).toContain('"2,192"');
    expect(s).not.toContain('SUM');
  });

  it('renders code blocks one paragraph per line in Courier New with shading', () => {
    const children = markdownToDocxChildren('```js\nconst a = 1;\nconst b = 2;\n```', 'classic');
    expect(children).toHaveLength(2);
    const s = json(children[0]);
    expect(s).toContain('Courier New');
    expect(s).toContain('F4F3EF');
    expect(s).toContain('const a = 1;');
  });

  it('renders quotes, rules and images', () => {
    const [quote, hr, img] = markdownToDocxChildren('> wise\n\n---\n\n![alt](pic.png)', 'modern');
    const q = json(quote);
    expect(q).toContain('"w:i"');
    expect(q).toContain('666666');
    expect(q).toContain('567');
    expect(json(hr)).toContain('"w:pBdr"');
    expect(json(img)).toContain('[Image: pic.png]');
  });

  it('ignores raw html nodes', () => {
    const children = markdownToDocxChildren('<div>raw</div>\n\nafter', 'modern');
    expect(children).toHaveLength(1);
    expect(json(children[0])).toContain('after');
  });
});

describe('Book layout stays in body paragraphs', () => {
  it('code, quotes, rules and table cells are left-aligned without a first-line indent', async () => {
    const markdown = 'Body text.\n\n```\ncode\n```\n\n> A quote\n\n---\n\n| A |\n|---|\n| b |\n';
    const bytes = await buildDocx({ title: 'Doc', markdown, template: 'book' });
    const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');
    const paragraphs = xml.match(/<w:p>[\s\S]*?<\/w:p>|<w:p [\s\S]*?<\/w:p>/g) ?? [];
    const plain = paragraphs.filter((p) => /code|A quote|w:pBdr|>A<|>b</.test(p));
    expect(plain.length).toBeGreaterThanOrEqual(5);
    for (const p of plain) {
      expect(p).toContain('w:firstLine="0"');
      expect(p).toMatch(/<w:jc w:val="(left|start)"\/>/);
    }
  });
});

