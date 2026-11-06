// PDF export prints a dedicated container instead of the live window: the
// app's layout (side panels, fixed height, hidden overflow) would otherwise
// squeeze the text into a strip and cut it to one page.

import { TEMPLATES, templateRules, type TemplateId } from '../../lib/export/templates';
import './print.css';

export const PRINT_ROOT_ID = 'print-root';

export function printRoot(): HTMLElement {
  const existing = document.getElementById(PRINT_ROOT_ID);
  if (existing) return existing;
  const root = document.createElement('div');
  root.id = PRINT_ROOT_ID;
  root.setAttribute('aria-hidden', 'true');
  document.body.appendChild(root);
  return root;
}

/** Fills the print container with rendered (already sanitised) HTML in the template's type; returns the article. */
export function preparePrintRoot(bodyHtml: string, template: TemplateId, customCss = ''): HTMLElement {
  const article = document.createElement('article');
  article.className = 'pv-article print-article';
  article.style.fontFamily = TEMPLATES[template].font;
  article.style.fontSize = TEMPLATES[template].size;
  article.innerHTML = bodyHtml;
  const root = printRoot();
  if (!customCss) {
    root.dataset.template = template;
    const style = document.createElement('style');
    style.textContent = templateRules(template, `#${PRINT_ROOT_ID}[data-template="${template}"] .print-article`);
    root.replaceChildren(style, article);
    return article;
  }
  delete root.dataset.template;
  // A custom template's CSS, already scoped to articles marked with this attribute.
  article.dataset.customTemplate = '';
  const style = document.createElement('style');
  style.textContent = customCss;
  root.replaceChildren(style, article);
  return article;
}
