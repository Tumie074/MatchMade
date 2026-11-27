import { useState } from 'react';
import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { ErrorBox } from '../components/UI.jsx';
import * as Ic from '../components/Icons.jsx';

const POINTS = [
  ['We store only what matching needs', 'Your qualification, field, average, area, birth year, status and skills.'],
  ['We never store your ID number', 'We ask for your birth year instead.'],
  ['We never share without asking', 'Partners only see your profile if you say yes for that listing.'],
  ['You stay in control', 'Download or permanently delete your data at any time.'],
];

export default function Consent() {
  const { setConsented, refreshSession } = useApp();
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function agree() {
    setBusy(true); setErr(null);
    try { await api.postConsent({ consent_type: 'popia' }); setConsented(true); }
    catch (e) { setErr(e); } finally { setBusy(false); }
  }

  return (
    <div className="page no-nav stack-lg">
      <div className="row"><span className="doc-ico" style={{ background: 'var(--forest)', color: 'var(--mint)' }}><Ic.Shield /></span><span className="tag">Step 2 of 3</span></div>
      <h1 className="display" style={{ fontSize: 30 }}>Your data, <em>your rules.</em></h1>
      <p className="muted" style={{ margin: 0 }}>Before we save anything about you, the law (POPIA) says we need your clear permission.</p>
      <ul className="list-plain card stack">
        {POINTS.map(([t, d]) => (
          <li key={t} className="row" style={{ alignItems: 'flex-start' }}>
            <span style={{ color: 'var(--yes)', marginTop: 2 }}><Ic.Check /></span>
            <div><b>{t}</b><div className="small muted">{d}</div></div>
          </li>
        ))}
      </ul>
      <label className="check">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <span>I agree that Match Made may store and use my profile to match me with opportunities, as described above. I understand that South African ID numbers are never stored.</span>
      </label>
      {err && <ErrorBox error={err} />}
      <button className="btn btn-primary btn-block" disabled={!ok || busy} onClick={agree}>{busy ? 'Saving…' : 'I agree — continue'}</button>
      <button className="btn btn-ghost btn-block" onClick={async () => { await api.logout(); refreshSession(); }}>No thanks, sign me out</button>
    </div>
  );
}
