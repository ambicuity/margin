import { setLocaleForTests } from '../../i18n';
import { describe, expect, test } from 'vitest';
import { renderMarkdown } from './render';
import type { RemarkMarginOptions } from './remarkMargin';

const files = [
  { id: 'f1', name: 'Earth.md' },
  { id: 'f2', name: 'Elements.csv' },
  { id: 'f3', name: 'Notes.md' },
];

const opts: RemarkMarginOptions = {
  files,
  imageUrl: (rel) => `asset://localhost/${rel}`,
  embed: (name) => {
    if (name === 'Elements.csv') return { kind: 'csv', text: 'Element,Symbol\nHydrogen,H\n' };
    if (name === 'Notes.md') return { kind: 'doc', name: 'Notes.md', text: '## Inner\n\n/Elements.csv\n\n- [ ] inner task' };
    return null;
  },
};

const render = (text: string) => renderMarkdown(text, opts);

describe('renderMarkdown: prototype bug fixes', () => {
  test('strikethrough renders as del', () => {
    expect(render('~~x~~')).toContain('<del>x</del>');
  });

  test('inline code renders as code', () => {
    expect(render('`c`')).toContain('<code>c</code>');
  });

  test('headings H3 to H6 render', () => {
    expect(render('### T')).toContain('<h3>T</h3>');
    expect(render('#### T')).toContain('<h4>T</h4>');
    expect(render('##### T')).toContain('<h5>T</h5>');
    expect(render('###### T')).toContain('<h6>T</h6>');
  });

  test('nested blockquotes render', () => {
    expect(render('> > nested')).toMatch(/<blockquote>\s*<blockquote>\s*<p>nested<\/p>/);
  });

  test('table alignment is emitted as align attributes', () => {
    const html = render('| a | b |\n|:--|--:|\n| 1 | 2 |');
    expect(html).toContain('<th align="left">a</th>');
    expect(html).toContain('<th align="right">b</th>');
    expect(html).toContain('<td align="right">2</td>');
  });
});

describe('renderMarkdown: math, frontmatter, code', () => {
  test('inline math gets the katex class', () => {
    expect(render('$E=mc^2$')).toContain('class="katex"');
  });

  test('display math keeps mathml markup', () => {
    const html = render('$$\n\\sqrt{x}\n$$');
    expect(html).toContain('<msqrt>');
    expect(html).toContain('display="block"');
  });

  test('frontmatter is not rendered as text', () => {
    const html = render('---\ntitle: x\n---\n\nbody');
    expect(html).not.toContain('title');
    expect(html).toContain('<p>body</p>');
  });

  test('fenced code with a language gets hljs classes', () => {
    const html = render('```js\nconst a = 1;\n```');
    expect(html).toContain('class="hljs language-js"');
    expect(html).toContain('hljs-keyword');
  });

  test('fenced code without a language is left plain', () => {
    expect(render('```\nplain\n```')).toContain('<pre><code>plain\n</code></pre>');
  });
});

describe('renderMarkdown: wikilinks and hashtags', () => {
  test('[[Earth]] becomes a wikilink anchor', () => {
    expect(render('see [[Earth]]')).toContain('<a class="wikilink" data-name="Earth" data-id="f1">Earth</a>');
  });

  test('unresolved wikilink still renders with its name', () => {
    expect(render('[[Mars]]')).toContain('<a class="wikilink" data-name="Mars">Mars</a>');
  });

  test('#draft becomes a hashtag anchor', () => {
    expect(render('a #draft note')).toContain('a <a class="hashtag" data-tag="draft">#draft</a> note');
  });

  test('hashtag at start of line and after a paren', () => {
    expect(render('#draft')).toContain('<a class="hashtag" data-tag="draft">#draft</a>');
    expect(render('(#x-1)')).toContain('(<a class="hashtag" data-tag="x-1">#x-1</a>)');
  });

  test('hashtags inside code, links and urls are not tags', () => {
    expect(render('`#x`')).not.toContain('hashtag');
    expect(render('[t](http://a.com/#frag)')).not.toContain('hashtag');
    expect(render('http://a.com/#frag')).not.toContain('hashtag');
    expect(render('x#1 and #1')).not.toContain('hashtag');
  });
});

describe('renderMarkdown: content blocks', () => {
  test('/Elements.csv embeds a table with a header row', () => {
    const html = render('/Elements.csv');
    expect(html).toContain('<table');
    expect(html).toContain('<th>Element</th>');
    expect(html).toContain('<td>Hydrogen</td>');
  });

  test('/alice.jpg becomes a figure with an image and caption', () => {
    const html = render('/alice.jpg');
    expect(html).toContain('<figure>');
    expect(html).toContain('<img src="asset://localhost/alice.jpg" alt="">');
    expect(html).toContain('<figcaption>alice.jpg</figcaption>');
  });

  test('/Missing.md renders a missing paragraph', () => {
    expect(render('/Missing.md')).toContain('<p class="missing">/Missing.md not found in library</p>');
  });

  test('/Notes.md embeds the document body one level deep', () => {
    const html = render('/Notes.md');
    expect(html).toContain('<section class="embed" data-src="Notes.md">');
    expect(html).toContain('<h2>Inner</h2>');
    expect(html).toContain('<p class="missing">/Elements.csv not found in library</p>');
    expect(html).toContain('<input type="checkbox" aria-label="inner task" disabled>');
    expect(html).not.toContain('data-pos');
  });

  test('paragraph with other content is not an embed', () => {
    expect(render('/Notes.md and more')).toContain('<p>/Notes.md and more</p>');
  });
});

describe('renderMarkdown: tasks and safety', () => {
  test('task checkbox carries data-pos and is not disabled', () => {
    const html = render('- [ ] task\n- [x] done');
    expect(html).toContain('<input type="checkbox" aria-label="task" data-pos="3"> task');
    expect(html).toContain('<input type="checkbox" checked aria-label="done" data-pos="14"> done');
    expect(html).not.toContain('disabled');
  });

  test('data-pos refers to the normalised text', () => {
    const html = render('﻿# T\r\n\r\n- [ ] task');
    expect(html).toContain('data-pos="8"');
  });

  test('script tags are stripped', () => {
    const html = render('<script>alert(1)</script>\n\ntext');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('alert(1)');
  });

  test('inline html is escaped, not executed', () => {
    expect(render('a <img src=x onerror=alert(1)> b')).not.toContain('onerror');
  });

  test('CRLF input renders like LF input', () => {
    expect(render('# A\r\n\r\ntext')).toBe(render('# A\n\ntext'));
  });
});

describe('renderMarkdown: accessibility', () => {
  test('task checkboxes are labelled with the task text for screen readers', () => {
    const html = render('- [x] Try a *task* list\n- [ ] Tick it');
    expect(html).toContain('aria-label="Try a task list"');
    expect(html).toContain('aria-label="Tick it"');
  });
});

describe('renderMarkdown: source lines', () => {
  test('tags each top-level block with its source line, for split-view scroll sync', () => {
    const html = renderMarkdown('# Title\n\nFirst paragraph.\n\n- one\n- two\n\n> quoted\n', opts, { sourceLines: true });
    expect(html).toMatch(/<h1 data-line="1"/);
    expect(html).toMatch(/<p data-line="3"/);
    expect(html).toMatch(/<ul data-line="5"/);
    expect(html).toMatch(/<blockquote data-line="8"/);
    // Only top-level blocks: nested list items carry no line.
    expect(html).not.toMatch(/<li data-line/);
  });

  test('exports and plain renders carry no source lines', () => {
    expect(render('# Title\n\nText')).not.toContain('data-line');
  });
});

describe('a missing content block in the interface language', () => {
  afterEach(() => setLocaleForTests('en'));

  it('says so in German when Margin speaks German, as text the export keeps', () => {
    setLocaleForTests('de', { '{file} not found in library': '{file} nicht in der Bibliothek gefunden' });
    expect(render('/Missing.md')).toContain('<p class="missing">/Missing.md nicht in der Bibliothek gefunden</p>');
  });
});

describe('HTML written in a document', () => {
  const opts = { files: [], imageUrl: () => null, embed: () => null };

  it('a block of HTML keeps its words; safe tags stay, scripts and handlers go', () => {
    const html = renderMarkdown('<div>block html</div>\n\nText with <u>underline</u>, H<sub>2</sub>O and <kbd>⌘</kbd>.\n\n<script>alert(1)</script><b onclick="x()">bold words</b>', opts);
    expect(html).toContain('block html');
    expect(html).toContain('<sub>2</sub>');
    expect(html).toContain('<kbd>⌘</kbd>');
    expect(html).toContain('<u>underline</u>');
    expect(html).toContain('bold words');
    expect(html).not.toMatch(/<script|onclick|alert\(1\)/);
  });
});

describe('tables get a wrapper', () => {
  it('each table sits in a .table-wrap, so a wide one scrolls inside the text column', () => {
    const html = renderMarkdown('| a | b |\n|---|---|\n| 1 | 2 |', { files: [], imageUrl: () => null, embed: () => null });
    expect(html).toMatch(/<div class="table-wrap">\s*<table>/);
  });
});

