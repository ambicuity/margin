// Settings ▸ Automation: the secret that margin://write links must carry, so
// Shortcuts can add to documents but a web page can't (src/app/writeLink.ts).

import { useState } from 'react';
import { t } from '../../i18n';
import { useSettings } from '../../stores/settings';
import { copyText } from '../palette/commandContext';

const TOKEN_BYTES = 16;

/** 128 random bits as lower-case hex. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A write link for a diary shortcut: the shortcut appends its URL-encoded text. */
export const diaryLink = (token: string): string => `margin://write?path=Diary.md&token=${token}&text=`;

export function AutomationRow() {
  const token = useSettings((s) => s.automationToken);
  const set = useSettings((s) => s.set);
  const [copied, setCopied] = useState(false);
  const replace = (next: string): void => {
    setCopied(false);
    set({ automationToken: next });
  };
  const copy = async (text: string): Promise<void> => {
    await copyText(text);
    setCopied(true);
  };
  return (
    <div className="prefs__row prefs__row--stack">
      <div className="prefs__text">
        <span>{t('Links that change documents')}</span>
        <span className="prefs__sub">
          {token
            ? t('margin://write links (for Shortcuts) must include this token. Reset it if it was shared by mistake.')
            : t('Off: links can’t change documents. Create a token to let Shortcuts add to a diary or log.')}
        </span>
      </div>
      {token && <code className="prefs__token">{token}</code>}
      <div className="prefs__actions">
        {token ? (
          <>
            <button type="button" className="prefs__pill" onClick={() => void copy(token)}>{t('Copy Token')}</button>
            <button type="button" className="prefs__pill" onClick={() => void copy(diaryLink(token))}>{t('Copy Diary Link')}</button>
            <button type="button" className="prefs__pill" onClick={() => replace(newToken())}>{t('Reset Token')}</button>
            <button type="button" className="prefs__pill" onClick={() => replace('')}>{t('Turn Off')}</button>
          </>
        ) : (
          <button type="button" className="prefs__pill" onClick={() => replace(newToken())}>{t('Create Token')}</button>
        )}
        <span role="status" className="prefs__sub">{copied ? t('Copied') : ''}</span>
      </div>
    </div>
  );
}
