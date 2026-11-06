// A plain-data description of everything a render needs, so rendering can run
// in a Web Worker: the library's files, the image URLs it may show, and the
// documents this text embeds. `optionsFromInput` turns it back into options.

import { renderMarkdown } from './render';
import type { EmbedResult, RemarkMarginOptions } from './remarkMargin';

export interface RenderInput {
  text: string;
  files: { id: string; name: string }[];
  /** Lower-cased file name or id → URL, for images inside the library only. */
  images: Record<string, string>;
  /** Lower-cased file name → what `/name` on its own line expands to. */
  embeds: Record<string, NonNullable<EmbedResult>>;
}

export function optionsFromInput(input: RenderInput): RemarkMarginOptions {
  return {
    files: input.files,
    imageUrl: (rel) => input.images[rel.replace(/^\/+/, '').toLowerCase()] ?? null,
    embed: (name) => input.embeds[name.toLowerCase()] ?? null,
  };
}

export function renderInput(input: RenderInput): string {
  // The live preview: tagged with source lines for Split view scroll sync.
  return renderMarkdown(input.text, optionsFromInput(input), { sourceLines: true });
}
