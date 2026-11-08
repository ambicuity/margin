// Settings ▸ Appearance ▸ Interface language. Like other Apple apps, Margin
// speaks the language chosen for it by the system — on the Mac in System
// Settings ▸ General ▸ Language & Region, on iPhone and iPad in the Settings
// app's page for Margin; a new choice applies the next time Margin opens.

import { LOCALE_NAMES, locale, t } from '../../i18n';
import { platform } from '../../platform';
import { isTauri } from './windowBridge';

async function openLanguageSettings(): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('open_language_settings');
}

export function InterfaceLanguageRow() {
  return (
    <div className="prefs__row">
      <div className="prefs__text">
        <span>{t('Interface language')}</span>
        <span className="prefs__sub">
          {platform() === 'ios'
            ? t('{language}, as set for Margin in the Settings app. A change applies when Margin opens again.', { language: LOCALE_NAMES[locale()] })
            : t('{language}, as set for Margin on this Mac. A change applies when Margin opens again.', { language: LOCALE_NAMES[locale()] })}
        </span>
      </div>
      {isTauri() && (
        <button type="button" className="prefs__pill"
          onClick={() => void openLanguageSettings().catch((e: unknown) => console.error('Could not open Language & Region', e))}>
          {t('Change…')}
        </button>
      )}
    </div>
  );
}
