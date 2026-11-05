/** Syntax-tree helpers shared by the markdown extensions. */
import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';

const CODE_NODES = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText']);

/** True when `pos` sits inside fenced, indented, or inline code. */
export function isInCode(state: EditorState, pos: number): boolean {
  let node = syntaxTree(state).resolveInner(pos, -1);
  while (node.parent) {
    if (CODE_NODES.has(node.name)) return true;
    node = node.parent;
  }
  return CODE_NODES.has(node.name);
}
