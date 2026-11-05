import { describe, expect, it, vi } from 'vitest';

vi.mock('katex/dist/katex.min.css?raw', () => ({ default: '.katex{KATEX_CSS_MARKER}' }));

import { exportHtml } from './html';

describe('exportHtml', () => {
  const body = '<h1>Hello</h1><p>Some <del>old</del> text and <code>c</code></p><h3>Third</h3>';

  it('produces a standalone document with an escaped title', () => {
    const html = exportHtml({ title: 'Tom & <Jerry>', bodyHtml: body, template: 'modern' });
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<title>Tom &amp; &lt;Jerry&gt;</title>');
    expect(html).not.toContain('<title>Tom & <Jerry></title>');
    expect(html).toContain('<meta charset="utf-8">');
  });

  it('embeds the body unchanged, including del, code and h3', () => {
    const html = exportHtml({ title: 'Doc', bodyHtml: body, template: 'classic' });
    expect(html).toContain('<del>old</del>');
    expect(html).toContain('<code>c</code>');
    expect(html).toContain('<h3>Third</h3>');
  });

  it('applies the template font and size', () => {
    const classic = exportHtml({ title: 'Doc', bodyHtml: body, template: 'classic' });
    expect(classic).toContain("'Source Serif 4', Georgia, serif");
    expect(classic).toContain('font-size:19px');
    const mono = exportHtml({ title: 'Doc', bodyHtml: body, template: 'manuscript' });
    expect(mono).toContain("'IBM Plex Mono'");
    expect(mono).toContain('font-size:15.5px');
  });

  it('includes the prototype print rules', () => {
    const html = exportHtml({ title: 'Doc', bodyHtml: body, template: 'modern' });
    expect(html).toContain('@page{size:A4;margin:22mm 20mm}');
    expect(html).toContain('@media print{body{margin:0 auto;max-width:none}}');
    expect(html).toContain('h1,h2,h3{break-after:avoid}');
    expect(html).toContain('table,figure,pre,blockquote{break-inside:avoid}');
  });

  it('replaces task checkboxes with glyphs', () => {
    const tasks =
      '<ul class="contains-task-list"><li class="task-list-item"><input type="checkbox" checked disabled> Done</li>' +
      '<li class="task-list-item"><input type="checkbox" disabled> Todo</li>' +
      '<li><input type="checkbox" data-pos="12" /> Self-closing</li></ul>';
    const html = exportHtml({ title: 'Doc', bodyHtml: tasks, template: 'modern' });
    expect(html).not.toContain('<input');
    expect(html).toContain('☑ Done');
    expect(html).toContain('☐ Todo');
    expect(html).toContain('☐ Self-closing');
  });

  it('inlines KaTeX CSS only when asked', () => {
    const without = exportHtml({ title: 'Doc', bodyHtml: body, template: 'modern' });
    expect(without).not.toContain('KATEX_CSS_MARKER');
    const withCss = exportHtml({ title: 'Doc', bodyHtml: body, template: 'modern', includeKatexCss: true });
    expect(withCss).toContain('KATEX_CSS_MARKER');
  });
});
