// The assistant's service from Settings ▸ AI, and how it is named in the panel.

import type { AiConfig } from '../../lib/ai/client';
import type { AiProvider, Settings } from '../../stores/settingsSchema';

export const PROVIDER_NAMES: Record<AiProvider, string> = {
  none: 'None',
  anthropic: 'Anthropic (Claude)',
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  openrouter: 'OpenRouter',
  ollama: 'Ollama (on this Mac)',
  lmstudio: 'LM Studio (on this Mac)',
  custom: 'Other (OpenAI-compatible)',
};

/** A sensible first model where the service has one; others are chosen from their list. */
export const DEFAULT_MODELS: Partial<Record<AiProvider, string>> = { anthropic: 'claude-opus-5-5' };

/** The configured service, or null when the writer hasn't set one up. */
export function aiConfigOf(s: Pick<Settings, 'aiProvider' | 'aiBaseUrl' | 'aiModel'>): AiConfig | null {
  if (s.aiProvider === 'none') return null;
  if (s.aiProvider === 'custom' && !s.aiBaseUrl) return null;
  return { provider: s.aiProvider, baseUrl: s.aiBaseUrl, model: s.aiModel || DEFAULT_MODELS[s.aiProvider] || '' };
}
