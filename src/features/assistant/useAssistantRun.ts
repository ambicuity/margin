// One assistant run at a time: sends the request, collects the streamed
// answer, and cancels it when a new run starts or the panel closes.

import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { aiTransport, type AiConfig, type AiRun } from '../../lib/ai/client';
import { buildRequest, type AssistantAction } from '../../lib/ai/prompts';

export type RunStatus = 'idle' | 'running' | 'done' | 'error';

export interface RunState {
  status: RunStatus;
  answer: string;
  /** Shown instead of (or under) the answer. */
  note: string;
  /** The model is thinking and hasn't started the answer yet. */
  thinking: boolean;
  /** The answer was stopped or cut short: it may be inserted or copied, never replace the text. */
  partial: boolean;
}

const IDLE: RunState = { status: 'idle', answer: '', note: '', thinking: false, partial: false };

export function useAssistantRun() {
  const [state, setState] = useState<RunState>(IDLE);
  const current = useRef<AiRun | null>(null);
  /** Bumped by every start and cancel; events from an older run are ignored. */
  const generation = useRef(0);

  /** Cancels the run in flight, if any, without waiting for the service. */
  const cancelRun = useCallback((): boolean => {
    generation.current++;
    const run = current.current;
    if (!run) return false;
    current.current = null;
    run.cancel();
    return true;
  }, []);

  const stop = useCallback(() => {
    if (!cancelRun()) return;
    setState((s) => ({ ...s, status: s.answer ? 'done' : 'idle', note: t('Stopped.'), partial: true, thinking: false }));
  }, [cancelRun]);

  useEffect(() => () => void cancelRun(), [cancelRun]);

  const start = useCallback((config: AiConfig, action: AssistantAction, text: string) => {
    cancelRun();
    const id = ++generation.current;
    let finished = false;
    setState({ ...IDLE, status: 'running' });
    const { system, prompt } = buildRequest(action, text);
    // A transport may report events before run() returns (the browser one does).
    const run = aiTransport().run(config, system, prompt, (event) => {
      if (generation.current !== id) return;
      if (event.kind !== 'text' && event.kind !== 'thinking') finished = true;
      if (event.kind === 'text') {
        setState((s) => ({ ...s, answer: s.answer + event.text, thinking: false }));
      } else if (event.kind === 'thinking') {
        setState((s) => ({ ...s, thinking: true }));
      } else if (event.kind === 'done') {
        current.current = null;
        setState((s) => ({
          thinking: false,
          partial: event.truncated,
          status: s.answer || !event.refused ? 'done' : 'error',
          answer: s.answer,
          note: event.refused ? t('The model declined this request.')
            : event.truncated ? t('The answer was cut short.')
            : s.answer ? '' : t('The model didn’t write anything. Try again, or choose another thinking level in Settings ▸ AI.'),
        }));
      } else if (event.kind === 'cancelled') {
        current.current = null;
        setState((s) => ({ ...s, status: s.answer ? 'done' : 'idle', note: t('Stopped.'), partial: true, thinking: false }));
      } else {
        current.current = null;
        setState((s) => ({ ...s, status: 'error', note: event.message, thinking: false }));
      }
    });
    if (!finished && generation.current === id) current.current = run;
  }, [cancelRun]);

  const reset = useCallback(() => {
    cancelRun();
    setState(IDLE);
  }, [cancelRun]);

  return { state, start, stop, reset };
}
