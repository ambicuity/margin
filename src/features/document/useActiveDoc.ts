// Selectors for the document that is open: its node, text and word count.

import { useMemo } from 'react';
import type { Node } from '../../lib/backend';
import { stripExt } from '../../lib/text/names';
import { wordCount } from '../../lib/text/words';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { nameOf } from '../../stores/paths';

export interface ActiveDoc {
  id: string | null;
  node: Node | null;
  /** File name without the `.md`/`.txt` extension; '' when nothing is open. */
  title: string;
  text: string;
  words: number;
  dirty: boolean;
}

export function useActiveDoc(): ActiveDoc {
  const id = useEditor((s) => s.activeId);
  const text = useEditor((s) => (s.activeId === null ? '' : s.texts[s.activeId] ?? ''));
  const dirty = useEditor((s) => s.activeId !== null && s.dirty.includes(s.activeId));
  const node = useLibrary((s) => (id === null ? null : s.nodes.find((n) => n.id === id) ?? null));
  const words = useMemo(() => wordCount(text), [text]);
  return { id, node, title: id === null ? '' : stripExt(nameOf(id)), text, words, dirty };
}

/** `{ id, name }` of every library file, stable while `nodes` is. */
export function useFileRefs(): { id: string; name: string }[] {
  const nodes = useLibrary((s) => s.nodes);
  return useMemo(() => nodes.filter((n) => n.kind === 'file').map((n) => ({ id: n.id, name: n.name })), [nodes]);
}
