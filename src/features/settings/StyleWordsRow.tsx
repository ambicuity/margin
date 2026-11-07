// Settings row for the style check's Custom category: the writer's own words,
// /regular expressions/ and -exceptions.

import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n';
import { compileCustom, splitPatternList } from '../../lib/style/customPatterns';
import { cleanWords } from '../../stores/settingsSchema';
import { useSettings } from '../../stores/settings';

const ERRORS_ID = 'prefs-style-words-errors';

/** "synergy, /utili[sz]e/\n-very well" → ["synergy", "/utili[sz]e/", "-very well"]. */
export function parseWords(text: string): string[] {
  return cleanWords(splitPatternList(text));
}

export function StyleWordsRow() {
  const words = useSettings((s) => s.styleCustom);
  const set = useSettings((s) => s.set);
  const [draft, setDraft] = useState(words.join(', '));
  useEffect(() => setDraft(words.join(', ')), [words]);
  const errors = useMemo(() => compileCustom(words).errors, [words]);
  return (
    <div className="prefs__row prefs__row--stack">
      <label className="prefs__text" htmlFor="prefs-style-words">
        <span>{t('Style check words')}</span>
        <span className="prefs__sub">
          {t('Words and phrases to flag, separated by commas (Focus ▸ Custom). Use /pattern/ for a regular expression, and a leading minus (-very well) for text that should never be marked.')}
        </span>
      </label>
      <textarea id="prefs-style-words" className="prefs__words" rows={2} value={draft} spellCheck={false}
        placeholder={t('synergy, /utili[sz]e/, -very well')}
        aria-describedby={ERRORS_ID}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => set({ styleCustom: parseWords(draft) })} />
      <p id={ERRORS_ID} role="status" className="prefs__sub prefs__warning">
        {errors.map((e) => t('{pattern} isn’t a valid pattern: {message}.', { pattern: e.pattern, message: e.message })).join(' ')}
      </p>
    </div>
  );
}
