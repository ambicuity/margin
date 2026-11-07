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

/** Effort levels from lightest to heaviest. */
const EFFORT = ['low', 'medium', 'high', 'xhigh', 'max'];

/**
 * The level to use with a model, from the writer's choice: the choice itself
 * where the model offers it, else the nearest effort it offers (the lighter on
 * a tie), else the model's default. '' means the model decides (its service
 * doesn't report levels).
 */
export function pickThinking(levels: ThinkingLevels | null, choice: string): string {
  if (!levels) return '';
  if (levels.values.includes(choice)) return choice;
  const wanted = EFFORT.indexOf(choice);
  const offered = levels.values.filter((v) => EFFORT.includes(v));
  if (wanted < 0 || offered.length === 0) return levels.default;
  const distance = (v: string): number => Math.abs(EFFORT.indexOf(v) - wanted);
  return offered.reduce((best, v) => (distance(v) < distance(best) ? v : best));
}
