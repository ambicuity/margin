import { describe, expect, it } from 'vitest';
import { applyShell, builtinFor, customName, scopeCss, templateValue } from './customTemplate';

const SCOPE = '.pv-article[data-custom-template]';
const squash = (css: string) => css.replace(/\s+/g, ' ').trim();

describe('custom templates', () => {
  it('scopes every rule to the preview, mapping body, html and :root onto it', () => {
    const out = squash(scopeCss('body { color: red } h1, h2 > em { margin: 0 } html, :root { --x: 1 }', SCOPE));
    expect(out).toContain(`${SCOPE} { color: red; }`);
    // Engines serialise 0 as "0" or "0px".
    expect(out).toMatch(new RegExp(`${SCOPE.replace(/[[\]]/g, '\\$&')} h1, .* h2 > em \\{ margin: 0(px)?; \\}`));
    expect(out).toContain(`${SCOPE}, ${SCOPE} { --x: 1; }`);
    expect(out).not.toMatch(/(^|[ }])body \{/);
  });

  it('keeps @media but scopes its rules', () => {
    expect(squash(scopeCss('@media print { p { color: black } }', SCOPE))).toBe(`@media print { ${SCOPE} p { color: black; } }`);
  });

  it('drops @import and remote url()s, keeping the app offline; keeps data: URLs', () => {
    const out = scopeCss('@import url("https://x.test/a.css"); p { background: url(https://x.test/i.png); color: red } q { background: url("data:image/png;base64,AA") } r { background: url("https://x.test/q.png") }', SCOPE);
    expect(out).not.toContain('@import');
    expect(out).not.toContain('x.test');
    expect(out).toContain('color: red');
    expect(out).toContain('data:image/png;base64,AA');
  });

  it('a template that tries to style the app can only reach the document', () => {
    const out = squash(scopeCss('.shell, #root, * { display: none }', SCOPE));
    expect(out).toBe(`${SCOPE} .shell, ${SCOPE} #root, ${SCOPE} * { display: none; }`);
  });

  it('fills an HTML shell, escaping the title', () => {
    expect(applyShell('<html><head><title>{{title}}</title></head><body>{{body}}</body></html>', 'A & B', '<p>x</p>', '<style>k</style>'))
      .toBe('<html><head><title>A &amp; B</title><style>k</style></head><body><p>x</p></body></html>');
  });

  it('names: custom templates are "custom:<name>", built-ins stay as they are', () => {
    expect(templateValue('My Look')).toBe('custom:My Look');
    expect(customName('custom:My Look')).toBe('My Look');
    expect(customName('classic')).toBeNull();
    expect(builtinFor('custom:My Look')).toBe('modern');
    expect(builtinFor('classic')).toBe('classic');
  });
});
