import '@fontsource-variable/inter-tight';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { DEMO } from './api/index.js';
import './styles.css';

createRoot(document.getElementById('root')).render(<App />);

// Offline helper (service worker, NFR-04): DEMO mode only. In LIVE mode it would cache signed-in API
// responses (one person's matches could show for the next person on a shared phone) and serve an old app
// build cache-first, so it is switched off there, and any copy installed earlier is removed with its caches.
if ('serviceWorker' in navigator) {
  if (DEMO && window.isSecureContext && window.top === window.self) {
    addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is optional */ });
    });
  } else if (!DEMO) {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .then(() => (window.caches ? caches.keys() : []))
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mm-')).map((k) => caches.delete(k))))
      .catch(() => { /* nothing to clean up */ });
  }
}
