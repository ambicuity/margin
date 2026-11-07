// The assistant's service from Settings ▸ AI, and how it is named in the panel.

import { t } from '../../i18n';
import type { AiConfig } from '../../lib/ai/client';
import type { AiProvider, Settings } from '../../stores/settingsSchema';

/** Product names stay as written; the descriptive ones are translated. */
export const PROVIDER_NAMES: Record<AiProvider, string> = {
  none: t('None'),
  anthropic: 'Anthropic (Claude)',
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  openrouter: 'OpenRouter',
  ollama: t('Ollama (on this Mac)'),
  lmstudio: t('LM Studio (on this Mac)'),
  custom: t('Other (OpenAI-compatible)'),
};

/** A sensible first model where the service has one; others are chosen from their list. */
export const DEFAULT_MODELS: Partial<Record<AiProvider, string>> = { anthropic: 'claude-opus-5-5' };

/** The configured service, or null when the writer hasn't set one up. */
export function aiConfigOf(s: Pick<Settings, 'aiProvider' | 'aiBaseUrl' | 'aiModel'>): AiConfig | null {
  if (s.aiProvider === 'none') return null;
  if (s.aiProvider === 'custom' && !s.aiBaseUrl) return null;
  return { provider: s.aiProvider, baseUrl: s.aiBaseUrl, model: s.aiModel || DEFAULT_MODELS[s.aiProvider] || '' };
}
