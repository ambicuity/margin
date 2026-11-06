// Tags each top-level rendered block with the source line it starts on
// (`data-line`), so Split view can keep the preview level with the editor
// (features/preview/scrollSync.ts). Only top-level blocks: enough anchors to
// interpolate between, without bloating the HTML.

import type { Root } from 'hast';

export function rehypeSourceLines() {
  return (tree: Root): void => {
    for (const node of tree.children) {
      const line = node.type === 'element' ? node.position?.start.line : undefined;
      if (node.type === 'element' && line !== undefined) {
        node.properties = { ...node.properties, dataLine: line };
      }
    }
  };
}
