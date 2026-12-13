import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/foundry.css';
import { App } from './App.tsx';

// Register the PWA Service Worker only on HTTP(S) web hosting (never inside the local desktop Python EXE)
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol.startsWith('http') &&
  !document.querySelector('meta[name="foundry-session-token"]')
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore SW registration failure (e.g., private browsing restrictions)
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
