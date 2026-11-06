import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyInitialTheme } from './app/useTheme';
import './styles/global.css';

applyInitialTheme();

const container = document.getElementById('root');
if (!container) {
  throw new Error('Margin: #root element not found in index.html');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
