// The model and thinking level Margin picks for the writer: their own choice
// while the service still offers it, otherwise the service's recommended
// model or the newest one, and the model's own default thinking level.

import type { AiProvider } from '../../stores/settingsSchema';
import { DEFAULT_MODELS } from '../assistant/assistantConfig';

export interface ThinkingLevels {
  values: string[];
  default: string;
}

/** `list` comes newest first from the service. */
export function pickModel(provider: AiProvider, list: readonly string[], current: string): string {
  if (list.length === 0) return current;
  if (list.includes(current)) return current;
  const recommended = DEFAULT_MODELS[provider];
  return recommended && list.includes(recommended) ? recommended : list[0]!;
}

/** '' means the model decides (its service doesn't report levels). */
export function pickThinking(levels: ThinkingLevels | null, current: string): string {
  if (!levels) return '';
  return levels.values.includes(current) ? current : levels.default;
}
