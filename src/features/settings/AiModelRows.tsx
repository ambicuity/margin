// Settings ▸ AI ▸ Model and Thinking. As soon as the service can be reached
// (a key saved, or a model app on this Mac) Margin lists its models, newest
// first, and keeps the writer's choice or picks one. The chosen model's
// thinking levels come from the service (Anthropic, Ollama), preset to the
// model's own default; services that don't report levels let the model decide.

import { useEffect, useState } from 'react';
import { t, tn } from '../../i18n';
import { aiTransport, LOCAL_PROVIDERS, type AiConfig } from '../../lib/ai/client';
import { useSettings } from '../../stores/settings';
import type { AiThinking } from '../../stores/settingsSchema';
import { aiConfigOf, THINKING_LABELS } from '../assistant/assistantConfig';
import { Segmented } from '../shared/Segmented';
import { pickModel, pickThinking, type ThinkingLevels } from './aiModelChoice';

const errorText = (e: unknown): string => (typeof e === 'string' ? e : e instanceof Error ? e.message : t('Something went wrong'));

const LEVEL_LABELS = THINKING_LABELS;

type Catalog =
  | { state: 'idle' | 'loading' | 'needs-key' }
  | { state: 'ready'; models: string[] }
  | { state: 'error'; message: string };

/** The service's models, loaded whenever the service, its address or its key changes. */
function useModelCatalog(config: AiConfig | null, keyVersion: number) {
  const [catalog, setCatalog] = useState<Catalog>({ state: 'idle' });
  const [reload, setReload] = useState(0);
  const provider = config?.provider;
  const baseUrl = config?.baseUrl;
  useEffect(() => {
    if (!config) return undefined;
    let live = true;
    setCatalog({ state: 'loading' });
    void (async () => {
      try {
        const local = LOCAL_PROVIDERS.includes(config.provider) || config.provider === 'custom';
        if (!local && !(await aiTransport().hasKey(config))) {
          if (live) setCatalog({ state: 'needs-key' });
          return;
        }
        const models = await aiTransport().models(config);
        if (!live) return;
        setCatalog({ state: 'ready', models });
        const s = useSettings.getState();
        const chosen = pickModel(s.aiProvider, models, s.aiModel);
        if (chosen !== s.aiModel) s.set({ aiModel: chosen });
      } catch (e) {
        if (live) setCatalog({ state: 'error', message: errorText(e) });
      }
    })();
    return () => { live = false; };
    // Reload on the service, its address, a saved key, or Refresh; not on model changes.
  }, [provider, baseUrl, keyVersion, reload]);
  return { catalog, refresh: () => setReload((n) => n + 1) };
}

/** The chosen model's thinking levels; keeps the setting within them. */
function useThinkingLevels(config: AiConfig | null) {
  const [levels, setLevels] = useState<ThinkingLevels | null>(null);
  const model = config?.model;
  useEffect(() => {
    setLevels(null);
    if (!config || !model) return undefined;
    let live = true;
    aiTransport().thinking(config)
      .then((found) => {
        if (!live) return;
        setLevels(found);
        const s = useSettings.getState();
        // The writer's own choice, not the level the previous model ended up with.
        const level = pickThinking(found, s.aiThinkingChoice || s.aiThinking) as AiThinking;
        if (level !== s.aiThinking) s.set({ aiThinking: level });
      })
      .catch(() => { if (live) setLevels(null); });
    return () => { live = false; };
    // The config object is new each render; only the service, address and model matter.
  }, [config?.provider, config?.baseUrl, model]);
  return levels;
}

function catalogStatus(catalog: Catalog): string {
  if (catalog.state === 'loading') return t('Loading models…');
  if (catalog.state === 'needs-key') return t('Add your API key to see this service’s models.');
  if (catalog.state === 'ready') return tn('{n} model', '{n} models', catalog.models.length);
  return '';
}

function ModelPicker({ models, value }: { models: string[]; value: string }) {
  const set = (aiModel: string): void => useSettings.getState().set({ aiModel });
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  if (models.length === 0) {
    return (
      <input id="prefs-ai-model" aria-label={t('Model')} aria-describedby="prefs-ai-model-sub" className="title-pop__field"
        value={draft} spellCheck={false} placeholder={t('Model name')} onChange={(e) => setDraft(e.target.value)} onBlur={() => set(draft.trim())} />
    );
  }
  const options = models.includes(value) || !value ? models : [value, ...models];
  return (
    <select id="prefs-ai-model" aria-label={t('Model')} aria-describedby="prefs-ai-model-sub" className="prefs__pill prefs__select-wide"
      value={value} onChange={(e) => set(e.target.value)}>
      {options.map((m) => <option key={m} value={m}>{m}</option>)}
    </select>
  );
}

function ThinkingRow({ levels }: { levels: ThinkingLevels }) {
  const value = useSettings((s) => s.aiThinking) || levels.default;
  return (
    <div className="prefs__row">
      <div className="prefs__text">
        <span>{t('Thinking')}</span>
        <span className="prefs__sub">{t('How long the model thinks before it writes. This model’s default: {level}.', { level: LEVEL_LABELS[levels.default] ?? levels.default })}</span>
      </div>
      <Segmented label={t('Thinking')} value={value}
        options={levels.values.map((v) => ({ value: v, label: LEVEL_LABELS[v] ?? v }))}
        onChange={(level) => useSettings.getState().set({ aiThinking: level as AiThinking, aiThinkingChoice: level as AiThinking })} />
    </div>
  );
}

export function AiModelRows({ keyVersion }: { keyVersion: number }) {
  const s = useSettings();
  const config = aiConfigOf(s);
  const { catalog, refresh } = useModelCatalog(config, keyVersion);
  const levels = useThinkingLevels(catalog.state === 'ready' || catalog.state === 'error' ? config : null);
  if (!config) return null;
  return (
    <>
      <div className="prefs__row prefs__row--stack">
        <label className="prefs__text" htmlFor="prefs-ai-model">
          <span>{t('Model')}</span>
          <span id="prefs-ai-model-sub" className="prefs__sub">{t('The newest model is chosen for you; pick another any time.')}</span>
        </label>
        <ModelPicker models={catalog.state === 'ready' ? catalog.models : []} value={s.aiModel} />
        <div className="prefs__actions">
          <button type="button" className="prefs__pill" onClick={refresh}>{t('Refresh')}</button>
          <span className="prefs__sub" role="status">{catalogStatus(catalog)}</span>
        </div>
        {catalog.state === 'error' && <p role="alert" className="prefs__sub prefs__warning">{catalog.message}</p>}
      </div>
      {levels && levels.values.length > 1 && <ThinkingRow levels={levels} />}
    </>
  );
}
