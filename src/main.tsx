import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
// Carbon と Material 3 の書体。Fluent 2 の Segoe UI は再配布できないので同梱しない（OS にあれば使う）。
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/600.css';
import '@fontsource/roboto/700.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { useAppStore } from './stores/appStore';
import { isDocsMode } from './api/docs';

document.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

async function bootstrap() {
  // The saved settings must be in the store before the first render: startup code (plugin loading,
  // the welcome modal) reads them, and writing before they are loaded would replace them with defaults.
  try {
    await useAppStore.persist.rehydrate();
  } catch (err) {
    console.error('Failed to load saved settings; starting with defaults:', err);
  }

  if (isDocsMode()) {
    const { installDocsBridge } = await import('./services/docsCapture');
    installDocsBridge();
  }

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void bootstrap();
