/** The inspector's Statistics: the document's figures and, while text is
 *  selected, the selection's. Recounted a moment after typing pauses, so
 *  a 100,000-word document stays fast (counting it takes ~30 ms). */
import { useEffect, useMemo, useState } from 'react';
import { textStats, type TextStats } from '../../lib/text/stats';
import { useEditor } from '../../stores/editor';
import { getEditorHandle } from '../document/editorRef';
import { t } from '../../i18n';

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
  [t('Words'), (s) => s.words.toLocaleString()],
  [t('Characters'), (s) => s.characters.toLocaleString()],
  [t('Without spaces'), (s) => s.charactersNoSpaces.toLocaleString()],
  [t('Sentences'), (s) => s.sentences.toLocaleString()],
  [t('Paragraphs'), (s) => s.paragraphs.toLocaleString()],
  [t('Reading time'), (s) => t('{minutes} min', { minutes: s.readingMinutes })],
];

function StatsGroup({ kind, title, stats }: { kind: 'selection' | 'document'; title: string; stats: TextStats }) {
  const id = `stats-${kind}`;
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
      {selection && <StatsGroup kind="selection" title={t('Selection')} stats={selection} />}
      <StatsGroup kind="document" title={t('Document')} stats={doc} />
    </div>
  );
}
