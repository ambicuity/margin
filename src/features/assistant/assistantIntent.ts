// An action to start as soon as the assistant opens: the editor's right-click
// AI menu opens the assistant on the selection with the action already chosen,
// so the answer is still previewed before it changes anything.

import type { AssistantAction } from '../../lib/ai/prompts';
import { useView } from '../../stores/view';

let pending: AssistantAction | null = null;

/** Opens the assistant and runs `action` on the current selection. */
export function openAssistantWith(action: AssistantAction): void {
  pending = action;
  useView.getState().openPop('assistant');
}

/** The action waiting for the assistant to open, once. */
export function takeAssistantIntent(): AssistantAction | null {
  const action = pending;
  pending = null;
  return action;
}
