// The page's side of the assistant. Requests go through the Rust side
// (src-tauri/src/ai), which holds the API key; the page sees only the answer.
// Tests swap in their own transport.

import { t } from '../../i18n';
import type { AiProvider } from '../../stores/settingsSchema';

export interface AiConfig {
  provider: Exclude<AiProvider, 'none'>;
  baseUrl: string;
  model: string;
  /** A level the model reported, or '' for its own default. */
  thinking?: string;
}

/** A model's thinking levels and default, as its service reports them. */
export interface ThinkingLevels {
  values: string[];
  default: string;
}

export type AiEvent =
  | { kind: 'text'; text: string }
  | { kind: 'thinking' }
  | { kind: 'done'; refused: boolean; truncated: boolean }
  | { kind: 'error'; message: string }
  | { kind: 'cancelled' };

export interface AiRun {
  /** Settles when the answer has ended (a final event has been delivered). */
  done: Promise<void>;
  cancel(): void;
}

export interface AiTransport {
  run(config: AiConfig, system: string, prompt: string, onEvent: (e: AiEvent) => void): AiRun;
  models(config: AiConfig): Promise<string[]>;
  setKey(config: AiConfig, key: string): Promise<void>;
  hasKey(config: AiConfig): Promise<boolean>;
  /** Asks the service whether it accepts the saved key; true when it did, false when no check applies. */
  checkKey(config: AiConfig): Promise<boolean>;
  /** The model's thinking levels where its service reports them; null otherwise. */
  thinking(config: AiConfig): Promise<ThinkingLevels | null>;
  /** Apple's Writing Tools for the selection; false where unavailable. */
  writingTools(): Promise<boolean>;
}

/** Services that need no key (they run on this Mac). */
export const LOCAL_PROVIDERS: readonly AiConfig['provider'][] = ['ollama', 'lmstudio'];

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
const message = (error: unknown): string => (typeof error === 'string' ? error : error instanceof Error ? error.message : t('The assistant failed'));
const toRust = (c: AiConfig) => ({ provider: c.provider, baseUrl: c.baseUrl || null, model: c.model });

/** A random id per run, so cancels from two windows can never meet the wrong run. */
const newRequestId = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;

function tauriTransport(): AiTransport {
  const core = () => import('@tauri-apps/api/core');
  return {
    run(config, system, prompt, onEvent) {
      const request = newRequestId();
      let finished = false;
      const deliver = (e: AiEvent): void => {
        if (finished) return;
        if (e.kind !== 'text' && e.kind !== 'thinking') finished = true;
        onEvent(e);
      };
      const done = core().then(async ({ Channel, invoke }) => {
        const channel = new Channel<AiEvent>();
        channel.onmessage = deliver;
        await invoke('ai_run', { config: toRust(config), system, prompt, thinking: config.thinking || null, request, onEvent: channel });
      }).catch((error: unknown) => deliver({ kind: 'error', message: message(error) }));
      return {
        done,
        cancel: () => void core().then(({ invoke }) => invoke('ai_cancel', { request })).catch(() => undefined),
      };
    },
    models: async (config) => (await core()).invoke<string[]>('ai_models', { config: toRust(config) }),
    setKey: async (config, key) => (await core()).invoke<void>('ai_set_key', { config: toRust(config), key }),
    hasKey: async (config) => (await core()).invoke<boolean>('ai_has_key', { config: toRust(config) }),
    thinking: async (config) => (await core()).invoke<ThinkingLevels | null>('ai_thinking', { config: toRust(config) }),
    checkKey: async (config) => (await core()).invoke<boolean>('ai_check_key', { config: toRust(config) }),
    writingTools: async () => (await core()).invoke<boolean>('show_writing_tools'),
  };
}

const DESKTOP_ONLY = t('The assistant works in the Margin app');

function browserTransport(): AiTransport {
  return {
    run: (_c, _s, _p, onEvent) => {
      onEvent({ kind: 'error', message: DESKTOP_ONLY });
      return { done: Promise.resolve(), cancel: () => undefined };
    },
    models: () => Promise.reject(new Error(DESKTOP_ONLY)),
    setKey: () => Promise.reject(new Error(DESKTOP_ONLY)),
    hasKey: () => Promise.resolve(false),
    thinking: () => Promise.resolve(null),
    checkKey: () => Promise.resolve(false),
    writingTools: () => Promise.resolve(false),
  };
}

let transport: AiTransport | null = null;

export function aiTransport(): AiTransport {
  transport ??= isTauri() ? tauriTransport() : browserTransport();
  return transport;
}

export function setAiTransportForTests(next: AiTransport | null): void {
  transport = next;
}
