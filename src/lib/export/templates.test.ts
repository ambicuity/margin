import { describe, expect, it } from 'vitest';
import { TEMPLATES, TEMPLATE_IDS, type TemplateId } from './templates';

describe('TEMPLATES', () => {
  it('exposes the three prototype templates with their labels', () => {
    expect(TEMPLATE_IDS).toEqual(['modern', 'classic', 'manuscript']);
    expect(TEMPLATES.modern.label).toBe('Modern (Sans)');
    expect(TEMPLATES.classic.label).toBe('Classic (Serif)');
    expect(TEMPLATES.manuscript.label).toBe('Manuscript (Mono)');
  });

  it('keeps the prototype fonts and sizes', () => {
    expect(TEMPLATES.modern.font).toContain('Helvetica Neue');
    expect(TEMPLATES.modern.size).toBe('17px');
    expect(TEMPLATES.classic.font).toContain('Source Serif 4');
    expect(TEMPLATES.classic.size).toBe('19px');
    expect(TEMPLATES.manuscript.font).toContain('IBM Plex Mono');
    expect(TEMPLATES.manuscript.size).toBe('15.5px');
  });

  it('maps each template to a Word font', () => {
    const fonts: Record<TemplateId, string> = {
      modern: 'Helvetica Neue',
      classic: 'Georgia',
      manuscript: 'Courier New',
    };
    for (const id of TEMPLATE_IDS) expect(TEMPLATES[id].docxFont).toBe(fonts[id]);
  });
});
