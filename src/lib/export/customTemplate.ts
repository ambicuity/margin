// Custom templates (src-tauri/src/commands/templates.rs stores them): a
// template's CSS restyles the preview and exported documents. In the app its
// rules are scoped to the preview article, so a template can never restyle
// Margin itself; @import and remote url()s are removed to keep the app offline.

import { escapeHtml } from './html';
import type { TemplateId } from './templates';

const PREFIX = 'custom:';
/** Selectors that mean "the document" in a template, mapped onto the preview article. */
const DOCUMENT_RE = /^(html|body|:root)(?=$|[\s>+~.:#[])/i;

export type TemplateValue = TemplateId | `custom:${string}`;

export const templateValue = (name: string): TemplateValue => `${PREFIX}${name}`;
export const customName = (value: string): string | null => (value.startsWith(PREFIX) ? value.slice(PREFIX.length) : null);
/** The built-in a template falls back to for fonts (Word export, missing templates). */
export const builtinFor = (value: string): TemplateId =>
  (customName(value) === null ? (value as TemplateId) : 'modern');

/** Splits a selector list on top-level commas (not inside (), [] or quotes). */
function splitSelectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < list.length; i += 1) {
    const ch = list[i]!;
    if (quote) { if (ch === quote && list[i - 1] !== '\\') quote = ''; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) { out.push(list.slice(start, i)); start = i + 1; }
  }
  out.push(list.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

const scopeSelector = (selector: string, scope: string): string =>
  (DOCUMENT_RE.test(selector) ? selector.replace(DOCUMENT_RE, scope) : `${scope} ${selector}`);

/** Remote url()s become `none`; data: URLs stay (they need no network). */
const offlineOnly = (declarations: string): string =>
  declarations.replace(/url\(\s*(?!['"]?\s*data:)[^)]*\)/gi, 'none');

// CSSRule.type codes: standard, and the same in every engine and in jsdom.
const STYLE = 1;
const MEDIA = 4;
const SUPPORTS = 12;
const KEPT_AS_IS = new Set([5, 6, 7]); // @font-face, @page (print layout), @keyframes

type AnyRule = CSSRule & { selectorText?: string; style?: CSSStyleDeclaration; cssRules?: CSSRuleList; media?: MediaList; conditionText?: string };

function scopeRules(rules: CSSRuleList, scope: string): string[] {
  return Array.from(rules as ArrayLike<AnyRule>).flatMap((rule): string[] => {
    if (rule.type === STYLE && rule.selectorText !== undefined && rule.style) {
      const selectors = splitSelectors(rule.selectorText).map((s) => scopeSelector(s, scope)).join(', ');
      return [`${selectors} { ${offlineOnly(rule.style.cssText)} }`];
    }
    if (rule.type === MEDIA && rule.cssRules) return [`@media ${rule.media?.mediaText ?? 'all'} { ${scopeRules(rule.cssRules, scope).join(' ')} }`];
    if (rule.type === SUPPORTS && rule.cssRules) return [`@supports ${rule.conditionText ?? ''} { ${scopeRules(rule.cssRules, scope).join(' ')} }`];
    // @import (network) and unknown rules are dropped; a @font-face with a remote source too.
    if (KEPT_AS_IS.has(rule.type)) return /url\(\s*['"]?(?!data:)/i.test(rule.cssText) ? [] : [rule.cssText];
    return [];
  });
}

/**
 * The template's CSS with every rule confined to `scope`. Parsed by the
 * browser's own CSS parser through a <style media="not all">, which is parsed
 * but never applied, and removed at once.
 */
export function scopeCss(css: string, scope: string): string {
  const style = document.createElement('style');
  style.media = 'not all';
  style.textContent = css;
  document.head.append(style);
  try {
    return style.sheet ? scopeRules(style.sheet.cssRules, scope).join('\n') : '';
  } finally {
    style.remove();
  }
}

/** Fills a template's document.html: {{title}} (escaped), {{body}}, and extra <head> content. */
export function applyShell(shell: string, title: string, body: string, head: string): string {
  const filled = shell.replace(/\{\{\s*title\s*\}\}/g, escapeHtml(title)).replace(/\{\{\s*body\s*\}\}/g, () => body);
  return filled.includes('</head>') ? filled.replace('</head>', `${head}</head>`) : head + filled;
}
