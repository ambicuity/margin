// A yes/no question before an action: a native macOS alert in the app (bold
// question, a plain line of detail, the action named on its button), the
// browser's confirm() outside it.

import { t } from '../i18n';

export interface ConfirmQuestion {
  /** The question, e.g. 'Move “Notes.md” to the Trash?'. */
  message: string;
  /** What happens, e.g. "You can put it back from the Trash." */
  detail: string;
  /** The button that does it, e.g. "Move to Trash". */
  okLabel: string;
}

type Ask = (question: ConfirmQuestion) => Promise<boolean>;

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const nativeAsk: Ask = async ({ message, detail, okLabel }) => {
  const { confirm } = await import('@tauri-apps/plugin-dialog');
  return confirm(detail, { title: message, kind: 'warning', okLabel, cancelLabel: t('Cancel') });
};

const browserAsk: Ask = async ({ message, detail }) => window.confirm(`${message}\n\n${detail}`);

let override: Ask | null = null;
/** Tests: answer the questions instead of a dialog. */
export const setConfirmForTests = (ask: Ask | null): void => { override = ask; };

/** True when the writer chose the action; false for Cancel, or when no dialog could be shown. */
export async function confirmAction(question: ConfirmQuestion): Promise<boolean> {
  const ask = override ?? (isTauri() ? nativeAsk : browserAsk);
  try {
    return await ask(question);
  } catch (error) {
    console.error('Could not ask for confirmation', error);
    return false;
  }
}
