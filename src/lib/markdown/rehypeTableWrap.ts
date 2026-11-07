// Every table goes in a <div class="table-wrap">: on screen a table wider than
// the text column scrolls sideways inside it instead of sticking out, and on
// paper it is scaled to fit (features/preview/fitTables.ts).

import type { Element, Root } from 'hast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';

export const rehypeTableWrap: Plugin<[], Root> = () => (tree) => {
  visit(tree, 'element', (node: Element, index, parent) => {
    if (node.tagName !== 'table' || !parent || index === undefined) return;
    const wrapped = parent.type === 'element' && parent.tagName === 'div'
      && ([] as unknown[]).concat(parent.properties?.className ?? []).includes('table-wrap');
    if (wrapped) return;
    parent.children[index] = { type: 'element', tagName: 'div', properties: { className: ['table-wrap'] }, children: [node] };
  });
};
