// The open document's language for Style Check, Show Syntax and spelling:
// Settings ▸ Language, or detected from the start of the document when it is
// Automatic. Detection reads at most the first 20,000 characters.

import { useMemo } from 'react';
import { detectLanguage, type Language } from '../../lib/text/language';
import { useEditor } from '../../stores/editor';
import { useSettings } from '../../stores/settings';

const SAMPLE_CHARS = 20_000;

export function useDocumentLanguage(): Language {
  const setting = useSettings((s) => s.language);
  const sample = useEditor((s) => (s.activeId === null ? '' : (s.texts[s.activeId] ?? '').slice(0, SAMPLE_CHARS)));
  return useMemo(() => (setting === 'auto' ? detectLanguage(sample) : setting), [setting, sample]);
}
