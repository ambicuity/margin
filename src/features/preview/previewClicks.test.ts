import { afterEach, describe, expect, it, vi } from 'vitest';
import { setBackendForTests } from '../../lib/backend';
import { handlePreviewClick, headingSlug } from './previewClicks';

function article(html: string): HTMLElement {
  const desk = document.createElement('div');
  desk.className = 'preview__desk';
  desk.innerHTML = `<article data-pv-article="1">${html}</article>`;
  document.body.append(desk);
  return desk;
}

describe('links inside the preview', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    setBackendForTests(null);
  });

  it('a link to a heading scrolls to that heading', () => {
    const desk = article('<p><a href="#tables--totals">jump</a></p><h2>Tables &amp; totals!</h2>');
    const heading = desk.querySelector('h2')!;
    heading.scrollIntoView = vi.fn();
    const prevent = vi.fn();
    expect(handlePreviewClick(desk.querySelector('a')!, prevent)).toBe(true);
    expect(prevent).toHaveBeenCalled();
    expect(heading.scrollIntoView).toHaveBeenCalled();
  });

  it('a footnote reference scrolls to the footnote, and back', () => {
    const desk = article('<p>x<sup><a href="#user-content-fn-1" id="user-content-fnref-1">1</a></sup></p><section><ol><li id="user-content-fn-1">Note <a href="#user-content-fnref-1">↩</a></li></ol></section>');
    const note = desk.querySelector('li')!;
    const ref = desk.querySelector('sup a') as HTMLElement;
    note.scrollIntoView = vi.fn();
    ref.scrollIntoView = vi.fn();
    handlePreviewClick(ref, () => undefined);
    expect(note.scrollIntoView).toHaveBeenCalled();
    handlePreviewClick(note.querySelector('a')!, () => undefined);
    expect(ref.scrollIntoView).toHaveBeenCalled();
  });

  it('mailto: and tel: links open in the Mac’s apps', () => {
    const opened: string[] = [];
    setBackendForTests({ openExternal: async (url: string) => { opened.push(url); } } as never);
    const desk = article('<a href="mailto:hi@example.com">mail</a> <a href="tel:+15550100">call</a>');
    desk.querySelectorAll('a').forEach((a) => handlePreviewClick(a, () => undefined));
    expect(opened).toEqual(['mailto:hi@example.com', 'tel:+15550100']);
  });

  it('heading slugs follow GitHub: lower case, punctuation gone, spaces to dashes', () => {
    expect(headingSlug('Tables & totals!')).toBe('tables--totals');
    expect(headingSlug('  Über Straße 2  ')).toBe('über-straße-2');
  });
});
