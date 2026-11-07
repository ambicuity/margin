/** Root of the Settings window (⌘, in the app). A real macOS settings window:
 *  non-modal, changes apply at once, closed with ⌘W or its close button. It
 *  shares the sections with the in-window sheet and talks to the main window
 *  through windowBridge.ts. */
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { getBackend } from '../../lib/backend';
import { useSettings } from '../../stores/settings';
import { useDisplayOptions } from '../../app/useDisplayOptions';
import { useTheme } from '../../app/useTheme';
import { SettingsSections } from './SettingsContent';
import { pickLibraryFolder } from './libraryRoot';
import { requestLibraryAction, useSettingsSync } from './windowBridge';
import './settingsWindow.css';

function useLibraryRoot(): [string, (root: string) => void] {
  const [root, setRoot] = useState('');
  useEffect(() => {
    getBackend().getRoot()
      .then(setRoot)
      .catch((error: unknown) => console.warn('Could not read the library folder', error));
  }, []);
  return [root, setRoot];
}

export function SettingsWindow() {
  const [isReady, setReady] = useState(false);
  const [root, setRoot] = useLibraryRoot();
  useTheme();
  useDisplayOptions();
  useSettingsSync();
  useEffect(() => {
    useSettings.getState().hydrate().finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!isReady) return;
    // The window is created hidden; show it once the content is rendered.
    // Not via requestAnimationFrame: WebKit does not run it in a hidden window.
    const win = getCurrentWebviewWindow();
    win.show().then(() => win.setFocus())
      .catch((error: unknown) => console.error('Could not show the Settings window', error));
  }, [isReady]);

  const changeRoot = async (): Promise<void> => {
    const picked = await pickLibraryFolder();
    if (!picked) return;
    requestLibraryAction({ action: 'switch-root', path: picked });
    setRoot(picked);
  };

  return (
    <main className="settings-window prefs" aria-label={t('Settings')}>
      <div className="prefs__body">
        {isReady && (
          <SettingsSections library={{
            root,
            onChangeRoot: () => void changeRoot(),
            onRestore: () => requestLibraryAction({ action: 'restore-samples' }),
          }} />
        )}
      </div>
    </main>
  );
}
