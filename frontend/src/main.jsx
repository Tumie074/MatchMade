import '@fontsource-variable/inter-tight';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<App />);

// PWA: register the service worker (NFR-04 offline). Skipped inside iframes and on insecure origins.
if ('serviceWorker' in navigator && window.isSecureContext && window.top === window.self) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is optional */ });
  });
}
