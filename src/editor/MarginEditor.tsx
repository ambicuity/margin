/** The CodeMirror-backed Markdown editor component. */
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { useEditorView, type EditorViewProps, type MarginEditorHandle } from './useEditorView';

export type MarginEditorProps = EditorViewProps;
export type { MarginEditorHandle };

export const MarginEditor = forwardRef<MarginEditorHandle, MarginEditorProps>(function MarginEditor(props, ref) {
  const parent = useRef<HTMLDivElement | null>(null);
  const handle = useEditorView(parent, props);

  useImperativeHandle(ref, () => handle, [handle]);

  const className = [
    'margin-editor',
    props.typewriter ? 'margin-editor--typewriter' : '',
    ...props.hiddenAuthors.map((a) => `margin-editor--hide-${a}`),
  ].filter(Boolean).join(' ');
  return <div ref={parent} className={className} data-testid="margin-editor" />;
});
