import { describe, expect, it } from 'vitest';
import { TEMPLATES, TEMPLATE_IDS, templateRules, type TemplateId } from './templates';

describe('TEMPLATES', () => {
  it('has six templates: the three originals, then Book, Report and Docs', () => {
    expect(TEMPLATE_IDS).toEqual(['modern', 'classic', 'manuscript', 'book', 'report', 'docs']);
    expect(TEMPLATES.modern.label).toBe('Modern (Sans)');
    expect(TEMPLATES.classic.label).toBe('Classic (Serif)');
    expect(TEMPLATES.manuscript.label).toBe('Manuscript (Mono)');
    expect(TEMPLATES.book.label).toBe('Book (Serif)');
    expect(TEMPLATES.report.label).toBe('Report (Sans)');
    expect(TEMPLATES.docs.label).toBe('Docs (Plain)');
  });

  it('keeps the original fonts and sizes', () => {
    expect(TEMPLATES.modern.font).toContain('Helvetica Neue');
    expect(TEMPLATES.modern.size).toBe('17px');
    expect(TEMPLATES.classic.font).toContain('Source Serif 4');
    expect(TEMPLATES.classic.size).toBe('19px');
    expect(TEMPLATES.manuscript.font).toContain('IBM Plex Mono');
    expect(TEMPLATES.manuscript.size).toBe('15.5px');
    expect(TEMPLATES.book.font).toMatch(/^'IBM Plex Serif'/);
    expect(TEMPLATES.report.font).toMatch(/^'IBM Plex Sans'/);
  });

  it('maps each template to Word fonts for text and headings', () => {
    const fonts: Record<TemplateId, [string, string]> = {
      modern: ['Helvetica Neue', 'Helvetica Neue'],
      classic: ['Georgia', 'Georgia'],
      manuscript: ['Courier New', 'Courier New'],
      book: ['Georgia', 'Georgia'],
      report: ['Arial', 'Georgia'],
      docs: ['Arial', 'Arial'],
    };
    for (const id of TEMPLATE_IDS) expect([TEMPLATES[id].docxFont, TEMPLATES[id].docxHeadingFont], id).toEqual(fonts[id]);
  });
});

describe('templateRules', () => {
  it('the originals add nothing; the new ones style within the given scope only', () => {
    expect(templateRules('modern', '.x')).toBe('');
    for (const id of ['book', 'report', 'docs'] as const) {
      const css = templateRules(id, '.pv-article[data-template="book"]');
      expect(css.length, id).toBeGreaterThan(0);
      for (const rule of css.split('}').map((r) => r.trim()).filter(Boolean)) {
        for (const selector of rule.slice(0, rule.indexOf('{')).split(',')) {
          expect(selector.trim().startsWith('.pv-article[data-template="book"]'), `${id}: ${selector}`).toBe(true);
        }
      }
    }
  });

  it('Book justifies and indents paragraphs like a printed book', () => {
    const css = templateRules('book', 'body');
    expect(css).toContain('text-align:justify');
    expect(css).toContain('text-indent:1.5em');
  });
});
