// Builds the options the markdown engine needs from library state.

import { getBackend } from '../../lib/backend';
import type { Node } from '../../lib/backend/types';
import type { RemarkMarginOptions } from '../../lib/markdown/remarkMargin';
import type { RenderInput } from '../../lib/markdown/renderInput';
import { useTextIndex } from '../library/textIndex';

/** Content blocks (`/file.ext`) resolve against the whole library by file name. */
/**
 * `images`: 'asset' for showing in the app; 'path' for HTML that leaves it
 * (copy), where the app's internal asset URLs would not load.
 */
export function buildRenderOptions(nodes: Node[], texts: Record<string, string>, images: 'asset' | 'path' = 'asset'): RemarkMarginOptions {
  const backend = getBackend();
  const files = nodes.filter((n) => n.kind === 'file').map((n) => ({ id: n.id, name: n.name }));
  const byName = new Map(files.map((f) => [f.name.toLowerCase(), f]));
  const byId = new Map(files.map((f) => [f.id.toLowerCase(), f]));
  return {
    files,
    // Only files inside the library: a shared document can't pull in images from elsewhere on disk.
    imageUrl: (rel) => {
      const hit = byName.get(rel.toLowerCase()) ?? byId.get(rel.replace(/^\/+/, '').toLowerCase());
      if (!hit) return null;
      return images === 'path' ? hit.id : backend.assetUrl(hit.id);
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

const IMAGE_FILE_RE = /\.(jpe?g|png|gif|webp)$/i;
/**
 * Every `/name.ext` that could be a content block, wherever its paragraph sits
 * (a quote, a list item): the engine decides which ones are. Looking up a few
 * extra names costs nothing; missing one left the preview without the block
 * that copy and export showed.
 */
const EMBED_CANDIDATE_RE = /(?:^|\s)\/(\S+\.\w+)(?=\s|$)/g;

/** The serialisable form of buildRenderOptions for `text`, for the render worker. */
export function buildRenderInput(text: string, nodes: Node[], texts: Record<string, string>): RenderInput {
  const opts = buildRenderOptions(nodes, texts);
  const images: Record<string, string> = {};
  for (const file of opts.files) {
    if (!IMAGE_FILE_RE.test(file.name)) continue;
    const url = opts.imageUrl(file.id);
    if (url === null) continue;
    images[file.name.toLowerCase()] = url;
    images[file.id.toLowerCase()] = url;
  }
  const embeds: RenderInput['embeds'] = {};
  for (const [, name = ''] of text.matchAll(EMBED_CANDIDATE_RE)) {
    if (IMAGE_FILE_RE.test(name)) continue;
    const result = opts.embed(name);
    if (result) embeds[name.toLowerCase()] = result;
  }
  return { text, files: opts.files, images, embeds };
}
