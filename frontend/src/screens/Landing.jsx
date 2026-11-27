import { useState } from 'react';
import { api, DEMO } from '../api/index.js';
import { useApp } from '../App.jsx';
import { Link } from '../router.jsx';
import { HeroDoors, LogoMark } from '../components/Geo.jsx';
import { ErrorBox } from '../components/UI.jsx';

export default function Landing() {
  const { refreshSession } = useApp();
  const [err, setErr] = useState(null);
  const demo = async (fn) => {
    try { await fn(); await refreshSession(); } catch (e) { setErr(e); }
  };
  return (
    <div className="page no-nav stack-lg">
      <div className="row"><LogoMark /><b style={{ fontSize: 18 }}>Match Made</b></div>
      <h1 className="display">Stop knocking on <em>closed doors.</em></h1>
      <HeroDoors />
      <p className="muted" style={{ fontSize: 17, lineHeight: 1.5, margin: 0 }}>
        Enter your details once. See every opportunity you qualify for, and why. Never miss a deadline. Never pay a scammer.
      </p>
      <div className="stack">
        <Link to="/signup" className="btn btn-primary btn-block">Sign up — it takes 3 minutes</Link>
        <p className="center small muted" style={{ margin: 0 }}>Already have an account? <Link to="/login">Log in</Link></p>
      </div>
      {DEMO && (
        <div className="card-soft stack">
          <b className="small">Hackathon demo</b>
          <button className="btn btn-dark btn-block" onClick={() => demo(api.loginAsThandi)}>Continue as Thandi</button>
          <button className="btn btn-ghost btn-block" onClick={() => demo(api.loginAsRecruiter)}>Open recruiter portal</button>
          <button className="btn btn-ghost btn-block" onClick={() => demo(api.loginAsAdmin)}>Open admin review queue</button>
          <button className="btn btn-sm" style={{ background: 'none', color: 'var(--muted)', textDecoration: 'underline' }} onClick={async () => { await api.resetDemo(); location.reload(); }}>Reset demo data</button>
        </div>
      )}
      {!DEMO && (
        <div className="card-soft stack">
          <b className="small">Hackathon demo · live</b>
          <button className="btn btn-dark btn-block" onClick={() => demo(api.loginAsThandi)}>Continue as Thandi</button>
          <p className="tiny muted" style={{ margin: 0 }}>Connected to the Match Made API: real matching, real database. Admins log in with their own account.</p>
        </div>
      )}
      {err && <ErrorBox error={err} />}
      <p className="tiny muted center" style={{ margin: 0 }}>We never store South African ID numbers. Match Made never applies on your behalf.</p>
    </div>
  );
}
