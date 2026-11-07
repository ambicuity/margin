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
  ollamacloud: 'Ollama Cloud',
  ollama: t('Ollama (on this Mac)'),
  lmstudio: t('LM Studio (on this Mac)'),
  custom: t('Other (OpenAI-compatible)'),
};

/** How each thinking level is named (Settings ▸ AI ▸ Thinking, the assistant). */
export const THINKING_LABELS: Record<string, string> = {
  off: t('Off'), on: t('On'), low: t('Low'), medium: t('Medium'), high: t('High'), xhigh: t('Extra High'), max: t('Max'),
};

/** A sensible first model where the service has one; others are chosen from their list. */
export const DEFAULT_MODELS: Partial<Record<AiProvider, string>> = { anthropic: 'claude-opus-5-5' };

/** The configured service, or null when the writer hasn't set one up. */
export function aiConfigOf(s: Pick<Settings, 'aiProvider' | 'aiBaseUrl' | 'aiModel'> & Partial<Pick<Settings, 'aiThinking'>>): AiConfig | null {
  if (s.aiProvider === 'none') return null;
  if (s.aiProvider === 'custom' && !s.aiBaseUrl) return null;
  return { provider: s.aiProvider, baseUrl: s.aiBaseUrl, model: s.aiModel || DEFAULT_MODELS[s.aiProvider] || '', thinking: s.aiThinking };
}
