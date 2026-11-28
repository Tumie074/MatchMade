// "Sign in with Google" (Google Identity Services). Shown only when the server has a GOOGLE_CLIENT_ID.
// Google gives the app a signed ID token; the server checks the signature, audience and expiry
// (backend app/security.py) and never sees the Google password.
import { useEffect, useRef, useState } from 'react';
import { api, DEMO } from '../api/index.js';
import { ErrorBox } from './UI.jsx';

let script;
function loadGsi() {
  script = script || new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error("Couldn't load Google sign-in. Check your connection."));
    document.head.appendChild(s);
  });
  return script;
}

export default function GoogleButton({ signup, onSignedIn }) {
  const box = useRef(null);
  const [clientId, setClientId] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => { if (!DEMO) api.getProviders().then((p) => setClientId(p?.google_client_id || null)); }, []);
  useEffect(() => {
    if (!clientId) return;
    loadGsi().then(() => {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          setErr(null);
          try { await api.googleSignIn(credential); await onSignedIn(); } catch (e) { setErr(e); }
        },
      });
      window.google.accounts.id.renderButton(box.current, {
        theme: 'outline', size: 'large', shape: 'pill', text: signup ? 'signup_with' : 'signin_with',
        width: Math.min(360, box.current?.offsetWidth || 320),
      });
    }).catch(setErr);
  }, [clientId, signup]);

  if (!clientId) return null;
  return (
    <div className="stack">
      <div ref={box} className="google-btn" />
      {err && <ErrorBox error={err} />}
      <div className="or-line"><span>or with email</span></div>
    </div>
  );
}
