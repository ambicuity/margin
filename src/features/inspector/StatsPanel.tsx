/** The inspector's Statistics: the document's figures and, while text is
 *  selected, the selection's. Recounted a moment after typing pauses, so
 *  a 100,000-word document stays fast (counting it takes ~30 ms). */
import { useEffect, useMemo, useState } from 'react';
import { textStats, type TextStats } from '../../lib/text/stats';
import { useEditor } from '../../stores/editor';
import { getEditorHandle } from '../document/editorRef';

export const STATS_DELAY_MS = 300;

function useSettledText(): string {
  const text = useEditor((s) => (s.activeId === null ? '' : s.texts[s.activeId] ?? ''));
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), STATS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

/** The selected text; re-read when either end of the selection moves. */
function useSelectionText(): string {
  const caret = useEditor((s) => s.caret);
  const anchor = useEditor((s) => s.anchor);
  const [selected, setSelected] = useState('');
  useEffect(() => {
    setSelected(caret === anchor ? '' : getEditorHandle()?.getSelection() ?? '');
  }, [caret, anchor]);
  return selected;
}

const ROWS: [label: string, show: (s: TextStats) => string][] = [
  ['Words', (s) => s.words.toLocaleString()],
  ['Characters', (s) => s.characters.toLocaleString()],
  ['Without spaces', (s) => s.charactersNoSpaces.toLocaleString()],
  ['Sentences', (s) => s.sentences.toLocaleString()],
  ['Paragraphs', (s) => s.paragraphs.toLocaleString()],
  ['Reading time', (s) => `${s.readingMinutes} min`],
];

function StatsGroup({ title, stats }: { title: string; stats: TextStats }) {
  const id = `stats-${title.toLowerCase()}`;
  return (
    <section className="stats__group" role="group" aria-labelledby={id}>
      <h3 id={id} className="stats__title">{title}</h3>
      <dl className="stats__list">
        {ROWS.map(([label, show]) => (
          <div key={label} className="stats__row">
            <dt>{label}</dt>
            <dd>{show(stats)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function StatsPanel() {
  const text = useSettledText();
  const selected = useSelectionText();
  const doc = useMemo(() => textStats(text), [text]);
  const selection = useMemo(() => (selected.trim() ? textStats(selected) : null), [selected]);
  return (
    <div className="stats">
      {selection && <StatsGroup title="Selection" stats={selection} />}
      <StatsGroup title="Document" stats={doc} />
    </div>
  );
}
