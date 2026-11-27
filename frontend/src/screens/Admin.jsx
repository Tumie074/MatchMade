import { useState } from 'react';
import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { ErrorBox, fmtDate, Loading, toast, useAsync } from '../components/UI.jsx';
import { LogoMark } from '../components/Geo.jsx';
import * as Ic from '../components/Icons.jsx';

// Screen 8: AI suggests, people decide.
export default function Admin() {
  const { refreshSession } = useApp();
  const q = useAsync(() => api.getReviewQueue(), []);
  const [tab, setTab] = useState('new');
  const [sel, setSel] = useState(null);

  if (q.loading && !q.data) return <div className="page"><Loading /></div>;
  if (q.error) return <div className="page"><ErrorBox error={q.error} /></div>;
  const items = q.data.filter((x) => (tab === 'new' ? x.report_count < 3 : x.report_count >= 3));
  const cur = items.find((x) => x.id === sel) || items[0];

  async function decide(decision) {
    await api.decide(cur.id, decision);
    toast({ approve: 'Approved and published', block: 'Blocked — it will not be shown to anyone', hide: 'Hidden', edit: 'Sent back for editing' }[decision]);
    setSel(null); q.reload();
  }

  return (
    <div className="page no-nav stack-lg">
      <header className="row between">
        <div className="row"><LogoMark /><div><b>Review queue</b><div className="tiny muted">AI extracts rules · a person approves them</div></div></div>
        <button className="btn btn-sm btn-ghost" onClick={async () => { await api.logout(); refreshSession(); }}>Sign out</button>
      </header>
      <div className="tabs" role="tablist" style={{ maxWidth: 420 }}>
        <button role="tab" className="tab" aria-selected={tab === 'new'} onClick={() => { setTab('new'); setSel(null); }}>New listings<span className="count">{q.data.filter((x) => x.report_count < 3).length}</span></button>
        <button role="tab" className="tab" aria-selected={tab === 'reported'} onClick={() => { setTab('reported'); setSel(null); }}>Hidden by reports<span className="count">{q.data.filter((x) => x.report_count >= 3).length}</span></button>
      </div>

      {api.extractAdvert && <PasteAdvert onDone={(id) => { setTab('new'); setSel(id); q.reload(); }} />}

      {!cur && <div className="card empty">All caught up. Nothing waiting for review.</div>}
      {cur && (
        <>
          <div className="chips">
            {items.map((x) => <button key={x.id} className="chip" aria-pressed={x.id === cur.id} onClick={() => setSel(x.id)}>{x.title}</button>)}
          </div>
          <div className="admin-grid">
            <section className="card stack">
              <div className="row between"><h2 className="h3">{cur.title}</h2><span className="tag">{cur.org}</span></div>
              <div className="tiny muted">Source: {cur.source} · received {fmtDate(cur.received)}{cur.report_count ? ` · ${cur.report_count} user reports` : ''}</div>
              <p className="advert" style={{ margin: 0 }}>{cur.advert}</p>
              {cur.scam_flags.length > 0 && (
                <div className="error"><b>Scam shield flags</b><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{cur.scam_flags.map((f) => <li key={f}>{f}</li>)}</ul></div>
              )}
            </section>
            <section className="card stack">
              <h2 className="h3">Extracted by AI</h2>
              <ul className="list-plain">
                {cur.extracted.map((r, i) => (
                  <li key={i} className="rule">
                    <div className="row between"><div><span className="tag">{r.kind}</span> <b className="small">{r.text}</b></div>
                      <span className={`conf small ${r.confidence < 0.7 ? 'low' : ''}`}>{Math.round(r.confidence * 100)}%</span></div>
                    {r.note && <div className="tiny" style={{ color: 'var(--check)', marginTop: 6 }}>⚠ {r.note}</div>}
                    {r.confidence < 0.7 && !r.note && <div className="tiny" style={{ color: 'var(--no)', marginTop: 6 }}>Low confidence: check against the advert</div>}
                  </li>
                ))}
              </ul>
              <div className="row wrap">
                <button className="btn btn-primary btn-sm" onClick={() => decide('approve')} disabled={cur.scam_flags.length > 0}><Ic.Check size={16} />Approve &amp; publish</button>
                <button className="btn btn-ghost btn-sm" onClick={() => decide('edit')}>Edit rules</button>
                <button className="btn btn-danger btn-sm" onClick={() => decide('block')}><Ic.X size={16} />Block</button>
                {tab === 'reported' && <button className="btn btn-ghost btn-sm" onClick={() => decide('hide')}>Keep hidden</button>}
              </div>
              {cur.scam_flags.length > 0 && <div className="tiny muted">Listings with scam flags cannot be approved.</div>}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

// Live mode: paste an advert and the local AI (Ollama) turns it into rules for a person to review.
function PasteAdvert({ onDone }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function read(e) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await api.extractAdvert(text.trim(), url.trim() || null);
      toast(r.asks_for_fee ? 'Blocked: this advert asks applicants for money' : `AI found ${r.rules.length} rules. Check them, then approve.`);
      setText(''); setUrl(''); setOpen(false);
      onDone(r.opportunity.id);
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  }

  if (!open) return <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}><Ic.Doc size={16} />Paste a new advert</button>;
  return (
    <form className="card stack" onSubmit={read}>
      <h2 className="h3">Paste a new advert</h2>
      <p className="small muted" style={{ margin: 0 }}>The AI reads it into rules. Nothing goes live until a person approves it.</p>
      <label className="field"><span>Advert text</span>
        <textarea className="input" rows={7} required minLength={40} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the full advert, including who can apply and the closing date." />
      </label>
      <label className="field"><span>Official link (optional)</span>
        <input className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
      </label>
      {err && <ErrorBox error={err} />}
      <div className="row">
        <button className="btn btn-primary btn-sm" disabled={busy || text.trim().length < 40}>{busy ? 'Reading… (up to a minute)' : 'Read with AI'}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}
