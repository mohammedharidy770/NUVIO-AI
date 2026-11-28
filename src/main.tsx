import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Recover from stale Vite lazy-loaded chunks after a deployment.
// The browser may still hold an older app bundle whose hashed chunks
// were replaced by a newer GitHub Pages deployment.
const preloadReloadKey = '__nuvio_vite_preload_reload_at__';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();

  const now = Date.now();
  const lastReloadAt = Number(sessionStorage.getItem(preloadReloadKey) || 0);

  // Reload only once per short window to avoid an infinite reload loop.
  if (now - lastReloadAt > 15000) {
    sessionStorage.setItem(preloadReloadKey, String(now));
    const freshUrl = new URL(window.location.href);
    freshUrl.searchParams.set('__nuvio_refresh', String(now));
    window.location.replace(freshUrl.toString());
  } else {
    console.error('Nuvio could not load a page chunk after refreshing.', event.payload);
  }
});

window.addEventListener('load', () => {
  window.setTimeout(() => {
    sessionStorage.removeItem(preloadReloadKey);
  }, 20000);
}, { once: true });

createRoot(document.getElementById('root')!).render(<App />);
