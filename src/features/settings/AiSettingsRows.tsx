// Settings ▸ AI: the writer's own AI service for the assistant (⌘J). Keys go
// straight to the macOS Keychain through the Rust side; settings keep only
// the service, its address (for a custom one) and the model.

import { useEffect, useState } from 'react';
import { t, tn } from '../../i18n';
import { aiTransport, LOCAL_PROVIDERS } from '../../lib/ai/client';
import { useSettings } from '../../stores/settings';
import { AI_PROVIDERS, type AiProvider } from '../../stores/settingsSchema';
import { aiConfigOf, DEFAULT_MODELS, PROVIDER_NAMES } from '../assistant/assistantConfig';

const URL_HINT = t('Use an https:// address (plain http only for a model on this Mac)');
const errorText = (e: unknown): string => (typeof e === 'string' ? e : e instanceof Error ? e.message : t('Something went wrong'));

function useKeyStatus(provider: AiProvider, baseUrl: string) {
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const refresh = (): void => {
    const config = aiConfigOf({ aiProvider: provider, aiBaseUrl: baseUrl, aiModel: '' });
    if (!config) return setHasKey(null);
    aiTransport().hasKey(config).then(setHasKey).catch(() => setHasKey(false));
  };
  useEffect(refresh, [provider, baseUrl]);
  return { hasKey, refresh };
}

function KeyRow() {
  const s = useSettings();
  const config = aiConfigOf(s);
  const { hasKey, refresh } = useKeyStatus(s.aiProvider, s.aiBaseUrl);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  if (!config) return null;
  if (LOCAL_PROVIDERS.includes(config.provider)) {
    return <p className="prefs__sub prefs__row">{t('No key needed: the model runs on this Mac.')}</p>;
  }
  const save = async (key: string): Promise<void> => {
    setError('');
    try {
      await aiTransport().setKey(config, key);
      setDraft('');
      refresh();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <div className="prefs__row prefs__row--stack">
      <label className="prefs__text" htmlFor="prefs-ai-key">
        <span>{t('API key')}</span>
        <span id="prefs-ai-key-sub" className="prefs__sub">{hasKey ? t('Saved in your Keychain') : t('Paste the key from your account with the service')}</span>
      </label>
      <input id="prefs-ai-key" aria-label={t('API key')} aria-describedby="prefs-ai-key-sub" type="password" className="title-pop__field" value={draft} autoComplete="off" spellCheck={false}
        placeholder={hasKey ? '••••••••' : 'sk-…'} onChange={(e) => setDraft(e.target.value)} />
      <div className="prefs__actions">
        <button type="button" className="prefs__pill" disabled={!draft.trim()} onClick={() => void save(draft)}>{t('Save Key')}</button>
        {hasKey && <button type="button" className="prefs__pill" onClick={() => void save('')}>{t('Remove Key')}</button>}
      </div>
      {error && <p role="alert" className="prefs__sub prefs__warning">{error}</p>}
    </div>
  );
}

function ModelRow() {
  const s = useSettings();
  const config = aiConfigOf(s);
  const [draft, setDraft] = useState(s.aiModel);
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  useEffect(() => setDraft(s.aiModel), [s.aiModel]);
  if (!config) return null;
  const load = async (): Promise<void> => {
    setError('');
    setStatus(t('Loading…'));
    try {
      const list = await aiTransport().models(config);
      setModels(list);
      setStatus(tn('{n} model', '{n} models', list.length));
    } catch (e) {
      setStatus('');
      setError(errorText(e));
    }
  };
  return (
    <div className="prefs__row prefs__row--stack">
      <label className="prefs__text" htmlFor="prefs-ai-model">
        <span>{t('Model')}</span>
        <span id="prefs-ai-model-sub" className="prefs__sub">{t('Type a model name, or load the service’s list to choose one')}</span>
      </label>
      <input id="prefs-ai-model" aria-label={t('Model')} aria-describedby="prefs-ai-model-sub" role="combobox" aria-expanded={false} className="title-pop__field" list="prefs-ai-models"
        value={draft} spellCheck={false} onChange={(e) => setDraft(e.target.value)}
        onBlur={() => useSettings.getState().set({ aiModel: draft.trim() })} />
      <datalist id="prefs-ai-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
      <div className="prefs__actions">
        <button type="button" className="prefs__pill" onClick={() => void load()}>{t('Load Models')}</button>
        <span className="prefs__sub" role="status">{status}</span>
      </div>
      {error && <p role="alert" className="prefs__sub prefs__warning">{error}</p>}
    </div>
  );
}

function AddressRow() {
  const baseUrl = useSettings((s) => s.aiBaseUrl);
  const [draft, setDraft] = useState(baseUrl);
  const [error, setError] = useState('');
  useEffect(() => setDraft(baseUrl), [baseUrl]);
  const commit = (): void => {
    const value = draft.trim().replace(/\/+$/, '');
    useSettings.getState().set({ aiBaseUrl: value });
    setError(value && useSettings.getState().aiBaseUrl !== value ? URL_HINT : '');
  };
  return (
    <div className="prefs__row prefs__row--stack">
      <label className="prefs__text" htmlFor="prefs-ai-url">
        <span>{t('Service address')}</span>
        <span id="prefs-ai-url-sub" className="prefs__sub">{t('An OpenAI-compatible endpoint, e.g. https://api.example.com/v1')}</span>
      </label>
      <input id="prefs-ai-url" aria-label={t('Service address')} aria-describedby="prefs-ai-url-sub" className="title-pop__field" value={draft} spellCheck={false} placeholder="https://…/v1"
        onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
      {error && <p role="alert" className="prefs__sub prefs__warning">{error}</p>}
    </div>
  );
}

export function AiSettingsRows() {
  const provider = useSettings((s) => s.aiProvider);
  const choose = (next: AiProvider): void => {
    useSettings.getState().set({ aiProvider: next, aiModel: DEFAULT_MODELS[next] ?? '' });
  };
  return (
    <>
      <div className="prefs__row">
        <label className="prefs__text" htmlFor="prefs-ai-provider">
          <span>{t('AI service')}</span>
          <span className="prefs__sub">
            {provider === 'none'
              ? t('Off. Nothing leaves this Mac; Writing Tools and Listen still work on-device.')
              : t('The assistant (⌘J) sends the text you ask about to {service}, only when you use it.', { service: PROVIDER_NAMES[provider] })}
          </span>
        </label>
        <select id="prefs-ai-provider" aria-label={t('AI service')} className="prefs__pill" value={provider}
          onChange={(e) => choose(e.target.value as AiProvider)}>
          {AI_PROVIDERS.map((p) => <option key={p} value={p}>{PROVIDER_NAMES[p]}</option>)}
        </select>
      </div>
      {provider === 'custom' && <AddressRow />}
      {provider !== 'none' && <KeyRow />}
      {provider !== 'none' && <ModelRow />}
    </>
  );
}
