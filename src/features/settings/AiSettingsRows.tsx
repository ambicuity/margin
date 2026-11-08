// Settings ▸ AI: the writer's own AI service for the assistant (⌘J). Keys go
// straight to the macOS Keychain through the Rust side; settings keep only
// the service, its address (for a custom one), the model and its thinking level
// (AiModelRows.tsx).

import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { can, platform } from '../../platform';
import { aiTransport, LOCAL_PROVIDERS } from '../../lib/ai/client';
import { useSettings } from '../../stores/settings';
import { AI_PROVIDERS, type AiProvider } from '../../stores/settingsSchema';
import { aiConfigOf, DEFAULT_MODELS, PROVIDER_NAMES } from '../assistant/assistantConfig';
import { AiModelRows } from './AiModelRows';

/** Models on this machine (localhost) can't run on a phone: those services aren't offered there. */
const isOffered = (p: AiProvider): boolean => can('localModels') || !(LOCAL_PROVIDERS as readonly string[]).includes(p);

const urlHint = (): string => (can('localModels') ? t('Use an https:// address (plain http only for a model on this Mac)') : t('Use an https:// address.'));
const errorText = (e: unknown): string => (typeof e === 'string' ? e : e instanceof Error ? e.message : t('Something went wrong'));

function useKeyStatus(provider: AiProvider, baseUrl: string) {
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const asked = useRef(0);
  const refresh = (): void => {
    const id = ++asked.current;
    const config = aiConfigOf({ aiProvider: provider, aiBaseUrl: baseUrl, aiModel: '' });
    if (!config) return setHasKey(null);
    // Only the latest answer counts: a slow reply for the previous service is dropped.
    aiTransport().hasKey(config)
      .then((has) => { if (asked.current === id) setHasKey(has); })
      .catch(() => { if (asked.current === id) setHasKey(false); });
  };
  useEffect(refresh, [provider, baseUrl]);
  return { hasKey, refresh };
}

function KeyRow({ onSaved }: { onSaved(): void }) {
  const s = useSettings();
  const config = aiConfigOf(s);
  const { hasKey, refresh } = useKeyStatus(s.aiProvider, s.aiBaseUrl);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(false);
  if (!config) return null;
  if (LOCAL_PROVIDERS.includes(config.provider)) {
    return <p className="prefs__sub prefs__row">{t('No key needed: the model runs on this Mac.')}</p>;
  }
  const save = async (key: string): Promise<void> => {
    setError('');
    setAccepted(false);
    try {
      await aiTransport().setKey(config, key);
      setDraft('');
      refresh();
      onSaved();
    } catch (e) {
      setError(errorText(e));
      return;
    }
    if (!key) return;
    // Saved either way (it may be offline now); say whether the service took it.
    try {
      setAccepted(await aiTransport().checkKey(config));
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <div className="prefs__row prefs__row--stack">
      <label className="prefs__text" htmlFor="prefs-ai-key">
        <span>{t('API key')}</span>
        <span id="prefs-ai-key-sub" className="prefs__sub">{accepted
          ? t('Saved in your Keychain · {service} accepted it', { service: PROVIDER_NAMES[config.provider] })
          : hasKey ? t('Saved in your Keychain') : t('Paste the key from your account with the service')}</span>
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

function AddressRow() {
  const baseUrl = useSettings((s) => s.aiBaseUrl);
  const [draft, setDraft] = useState(baseUrl);
  const [error, setError] = useState('');
  useEffect(() => setDraft(baseUrl), [baseUrl]);
  const commit = (): void => {
    const value = draft.trim().replace(/\/+$/, '');
    useSettings.getState().set({ aiBaseUrl: value });
    setError(value && useSettings.getState().aiBaseUrl !== value ? urlHint() : '');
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
  const baseUrl = useSettings((s) => s.aiBaseUrl);
  const [keyVersion, setKeyVersion] = useState(0);
  const choose = (next: AiProvider): void => {
    useSettings.getState().set({ aiProvider: next, aiModel: DEFAULT_MODELS[next] ?? '', aiThinking: '' });
  };
  return (
    <>
      <div className="prefs__row">
        <label className="prefs__text" htmlFor="prefs-ai-provider">
          <span>{t('AI service')}</span>
          <span className="prefs__sub">
            {provider === 'none'
              ? (platform() === 'ios'
                ? t('Off. Nothing leaves this device; Listen still works on-device.')
                : t('Off. Nothing leaves this Mac; Writing Tools and Listen still work on-device.'))
              : can('shortcutHints')
                ? t('The assistant (⌘J) sends the text you ask about to {service}, only when you use it.', { service: PROVIDER_NAMES[provider] })
                : t('The assistant sends the text you ask about to {service}, only when you use it.', { service: PROVIDER_NAMES[provider] })}
          </span>
        </label>
        <select id="prefs-ai-provider" aria-label={t('AI service')} className="prefs__pill" value={provider}
          onChange={(e) => choose(e.target.value as AiProvider)}>
          {AI_PROVIDERS.filter(isOffered).map((p) => <option key={p} value={p}>{PROVIDER_NAMES[p]}</option>)}
        </select>
      </div>
      {provider === 'custom' && <AddressRow />}
      {provider !== 'none' && <KeyRow key={`${provider} ${baseUrl}`} onSaved={() => setKeyVersion((n) => n + 1)} />}
      {provider !== 'none' && <AiModelRows keyVersion={keyVersion} />}
    </>
  );
}
