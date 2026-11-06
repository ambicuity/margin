/** Root of the Settings window (⌘, in the app). A real macOS settings window:
 *  non-modal, changes apply at once, closed with ⌘W or its close button. It
 *  shares the sections with the in-window sheet and talks to the main window
 *  through windowBridge.ts. */
import { useEffect, useState } from 'react';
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

  const changeRoot = async (): Promise<void> => {
    const picked = await pickLibraryFolder();
    if (!picked) return;
    requestLibraryAction({ action: 'switch-root', path: picked });
    setRoot(picked);
  };

  return (
    <main className="settings-window prefs" aria-label="Settings">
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
