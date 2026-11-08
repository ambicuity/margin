import { t } from './i18n';
import { useEffect } from 'react';
import { LockScreen } from './features/lock/LockScreen';
import { useAutoLock } from './features/lock/useAutoLock';
import { useLock } from './stores/lock';
import { AppShell } from './features/shell/AppShell';
import { bindStackNavigation, useLayoutMode, useStack } from './features/shell/stack';
import { bindKeyboard } from './features/shell/keyboard';
import { bindLongPress } from './app/longPress';
import { bindPressState } from './app/pressState';
import { Sidebar } from './features/sidebar/Sidebar';
import { LibraryList } from './features/library/LibraryList';
import { DocumentPane } from './features/document/DocumentPane';
import { CommandPalette } from './features/palette/CommandPalette';
import { AssistantPanel } from './features/assistant/AssistantPanel';
import { useAppCommands } from './features/palette/useAppCommands';
import { SettingsPanel } from './features/settings/SettingsPanel';
import { HistoryPanel } from './features/history/HistoryPanel';
import { ContextMenu } from './features/menus/ContextMenu';
import { Toast } from './features/toast/Toast';
import { useView } from './stores/view';
import { useBoot } from './app/useBoot';
import { alignmentHaptic } from './app/haptics';
import { useDisplayOptions } from './app/useDisplayOptions';
import { useLibraryWatch } from './app/useLibraryWatch';
import { useUrlScheme } from './app/urlLinks';
import { useScripting } from './app/scripting';
import { useCustomTemplatesSync } from './features/preview/customTemplates';
import { useTypingQuiet } from './app/useTypingQuiet';
import { useLibraryRequests, useSettingsSync } from './features/settings/windowBridge';
import { useTheme } from './app/useTheme';
import { usePanelWidths } from './app/usePanelWidths';
import { useQuitGuard } from './app/quitGuard';
import { useRevalidateOnFocus } from './app/useRevalidateOnFocus';
import { useWindowTitle } from './app/useWindowTitle';
import { useZenFullscreenSync } from './app/useZenFullscreenSync';
import { useWindowFileDrop } from './app/useWindowFileDrop';
import './app/app.css';

export function App() {
  useTheme();
  useDisplayOptions();
  useSettingsSync();
  useTypingQuiet();
  useLibraryWatch();
  useCustomTemplatesSync();
  useUrlScheme();
  useScripting();
  useLibraryRequests();
  useQuitGuard();
  useWindowFileDrop();
  const boot = useBoot();
  if (boot.status === 'loading') {
    // Locked at opening, the library loads only after unlocking: show the lock screen meanwhile.
    return (
      <>
        <div className="app-status" aria-busy="true" />
        <LockScreen />
      </>
    );
  }
  if (boot.status === 'error') {
    return (
      <div className="app-status" role="alert">
        <p>{t('Margin could not open your library.')}</p>
        <p className="app-status-detail">{boot.message}</p>
      </div>
    );
  }
  return <Workspace />;
}

function Workspace() {
  useAppCommands();
  useRevalidateOnFocus();
  useWindowTitle();
  useZenFullscreenSync();
  const sidebarOpen = useView((s) => s.sidebar);
  const listOpen = useView((s) => s.list);
  const zen = useView((s) => s.zen);
  const widths = usePanelWidths();
  const layout = useLayoutMode();
  const stackScreen = useStack((s) => s.screen);
  useEffect(() => bindStackNavigation(), []);
  // For what lives outside the shell (Settings, sheets): the phone layout styles them too.
  useEffect(() => { document.documentElement.dataset.layout = layout; }, [layout]);
  useEffect(() => bindKeyboard(), []);
  useEffect(() => bindLongPress(), []);
  useEffect(() => bindPressState(), []);
  const locked = useLock((s) => s.locked);
  useAutoLock();
  useEffect(() => {
    document.documentElement.classList.toggle('app-locked', locked);
  }, [locked]);

  return (
    <>
      {/* Locked: hidden (not drawn) and inert (no focus, no typing), under the lock screen. */}
      <div className={locked ? 'workspace workspace--locked' : 'workspace'} {...(locked ? { inert: '', 'aria-hidden': true } : {})}>
      <AppShell
        sidebar={<Sidebar />}
        list={<LibraryList />}
        main={<DocumentPane />}
        sidebarOpen={sidebarOpen}
        listOpen={listOpen}
        zen={zen}
        {...widths}
        onDetent={alignmentHaptic}
        stack={layout === 'stack' ? stackScreen : null}
      />
      <CommandPalette />
      <AssistantPanel />
      <SettingsPanel />
      <HistoryPanel />
      <ContextMenu />
      <Toast />
      </div>
      <LockScreen />
    </>
  );
}
