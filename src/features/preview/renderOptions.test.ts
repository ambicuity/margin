import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../../lib/backend';
import type { Node } from '../../lib/backend/types';
import { buildRenderOptions } from './renderOptions';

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
