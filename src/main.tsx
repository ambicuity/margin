import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { SettingsWindow } from './features/settings/SettingsWindow';
import { applyInitialTheme } from './app/useTheme';
import { applyPlatformClass } from './platform';
import './styles/global.css';

applyPlatformClass();
applyInitialTheme();

const container = document.getElementById('root');
if (!container) {
  throw new Error('Margin: #root element not found in index.html');
}

// The Settings window loads this page with ?window=settings (src-tauri/src/settings_window.rs).
const isSettingsWindow = new URLSearchParams(window.location.search).get('window') === 'settings';

createRoot(container).render(
  <StrictMode>
    {isSettingsWindow ? <SettingsWindow /> : <App />}
  </StrictMode>,
);
