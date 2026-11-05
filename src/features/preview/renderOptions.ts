// Builds the options the markdown engine needs from library state.

import { getBackend } from '../../lib/backend';
import type { Node } from '../../lib/backend/types';
import type { RemarkMarginOptions } from '../../lib/markdown/remarkMargin';
import { useTextIndex } from '../library/textIndex';

/** Content blocks (`/file.ext`) resolve against the whole library by file name. */
export function buildRenderOptions(nodes: Node[], texts: Record<string, string>): RemarkMarginOptions {
  const backend = getBackend();
  const files = nodes.filter((n) => n.kind === 'file').map((n) => ({ id: n.id, name: n.name }));
  const byName = new Map(files.map((f) => [f.name.toLowerCase(), f]));
  return {
    files,
    imageUrl: (rel) => {
      const hit = byName.get(rel.toLowerCase());
      return backend.assetUrl(hit ? hit.id : rel);
    },
    embed: (name) => {
      const hit = byName.get(name.toLowerCase());
      if (!hit) return null;
      const text = texts[hit.id] ?? useTextIndex.getState().texts[hit.id];
      if (text === undefined) return null;
      return /\.csv$/i.test(hit.name) ? { kind: 'csv', text } : { kind: 'doc', name: hit.name, text };
    },
  };
}
