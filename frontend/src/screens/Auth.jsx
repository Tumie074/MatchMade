import { useState } from 'react';
import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { Link } from '../router.jsx';
import { ErrorBox, TopBack } from '../components/UI.jsx';
import { GeoCorner } from '../components/Geo.jsx';
import GoogleButton from '../components/GoogleButton.jsx';

export default function Auth({ mode }) {
  const signup = mode === 'signup';
  const { refreshSession } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await (signup ? api.register : api.login)({ email: email.trim(), password });
      await refreshSession(); // the router then sends the user to consent -> profile -> home
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  }

  return (
    <div className="page no-nav">
      <TopBack title="" />
      <div style={{ position: 'relative' }}>
        <GeoCorner size={56} style={{ position: 'absolute', right: 0, top: -2 }} />
        <h1 className="display" style={{ fontSize: 30, maxWidth: '75%' }}>{signup ? <>Create your <em>account</em></> : <>Welcome <em>back</em></>}</h1>
      </div>
      <p className="muted">{signup ? 'Step 1 of 3 · then privacy consent and your profile.' : 'Log in to see your matches.'}</p>
      <GoogleButton signup={signup} onSignedIn={refreshSession} />
      <form className="stack" onSubmit={submit} noValidate>
        <label className="field"><span>Email</span>
          <input className="input" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field"><span>Password</span>
          <input className="input" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          {signup && <small>At least 8 characters.</small>}
        </label>
        {err && <ErrorBox error={err} />}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</button>
      </form>
      <p className="center small muted">{signup ? <>Already have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/signup">Sign up</Link></>}</p>
    </div>
  );
}
