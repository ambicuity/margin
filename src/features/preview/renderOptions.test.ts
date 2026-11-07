import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../../lib/backend';
import type { Node } from '../../lib/backend/types';
import { renderMarkdown } from '../../lib/markdown/render';
import { renderInput } from '../../lib/markdown/renderInput';
import { buildRenderInput, buildRenderOptions } from './renderOptions';

const file = (id: string): Node => ({
  id, name: id.split('/').pop()!, kind: 'file', parent: id.includes('/') ? id.slice(0, id.lastIndexOf('/')) : '',
  createdMs: 0, modifiedMs: 0, size: 0,
});

describe('buildRenderOptions imageUrl', () => {
  beforeEach(() => setBackendForTests(createMockBackend(WELCOME_LIBRARY)));
  afterEach(() => setBackendForTests(null));

  it('resolves an image by name anywhere in the library', () => {
    const opts = buildRenderOptions([file('Research/alice.jpg')], {});
    expect(opts.imageUrl('alice.jpg')).not.toBeNull();
    expect(opts.imageUrl('/Research/alice.jpg')).not.toBeNull();
  });

  it('refuses paths that are not library files', () => {
    const opts = buildRenderOptions([file('Research/alice.jpg')], {});
    expect(opts.imageUrl('../../Pictures/private.png')).toBeNull();
    expect(opts.imageUrl('missing.png')).toBeNull();
  });
});

describe('buildRenderInput (the preview worker) embeds what copy and export embed', () => {
  beforeEach(() => setBackendForTests(createMockBackend(WELCOME_LIBRARY)));
  afterEach(() => setBackendForTests(null));

  it.each([
    ['its own line', '/Notes.md'],
    ['a quote', '> /Notes.md'],
    ['a list item', '- /Notes.md'],
    ['a nested list item', '1. Item\n   - /Notes.md'],
  ])('a content block in %s', (_where, text) => {
    const nodes = [file('Notes.md')];
    const texts = { 'Notes.md': 'Embedded words.' };
    const direct = renderMarkdown(text, buildRenderOptions(nodes, texts));
    expect(direct).toContain('Embedded words.');
    // The preview adds line marks for scroll sync; otherwise the same page.
    const preview = renderInput(buildRenderInput(text, nodes, texts)).replace(/ data-line="\d+"/g, '');
    expect(preview).toBe(direct);
  });
});
