// Settings row for the style check's Custom category: the writer's own words to flag.

import { useEffect, useState } from 'react';
import { cleanWords } from '../../stores/settingsSchema';
import { useSettings } from '../../stores/settings';

/** "synergy, deep dive\nleverage" → ["synergy", "deep dive", "leverage"]. */
export function parseWords(text: string): string[] {
  return cleanWords(text.split(/[,\n]/));
}

export function StyleWordsRow() {
  const words = useSettings((s) => s.styleCustom);
  const set = useSettings((s) => s.set);
  const [draft, setDraft] = useState(words.join(', '));
  useEffect(() => setDraft(words.join(', ')), [words]);
  return (
    <div className="prefs__row prefs__row--stack">
      <label className="prefs__text" htmlFor="prefs-style-words">
        <span>Style check words</span>
        <span className="prefs__sub">Your own words and phrases to flag, separated by commas (Focus ▸ Custom)</span>
      </label>
      <textarea id="prefs-style-words" className="prefs__words" rows={2} value={draft} spellCheck={false}
        placeholder="synergy, leverage, deep dive"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => set({ styleCustom: parseWords(draft) })} />
    </div>
  );
}
