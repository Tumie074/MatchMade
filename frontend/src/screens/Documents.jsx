import { useState } from 'react';
import { api } from '../api/index.js';
import { DOC_TYPES, docName } from '../api/reference.js';
import { documentStatus } from '../api/engine.js';
import { ErrorBox, fmtDate, Loading, Sheet, toast, useAsync } from '../components/UI.jsx';
import * as Ic from '../components/Icons.jsx';

// Default validity for certified copies when an advert states none (BR-05/06).
const DEFAULT_REQ = { max_age_days: 90 };

export default function Documents() {
  const q = useAsync(() => api.getDocuments(), []);
  const [upload, setUpload] = useState(null); // doc type being uploaded
  if (q.loading && !q.data) return <div className="page"><Loading /></div>;
  if (q.error) return <div className="page"><ErrorBox error={q.error} /></div>;
  const docs = q.data;

  return (
    <div className="page stack-lg">
      <div>
        <h1 className="display" style={{ fontSize: 30 }}>Your <em>documents</em></h1>
        <p className="muted small">Upload once. We check every advert's age limit for certified copies and warn you before they expire.</p>
      </div>
      <ul className="list-plain card">
        {DOC_TYPES.map((t) => {
          const d = docs.find((x) => x.type === t.code);
          const st = d ? documentStatus(d, t.certified ? DEFAULT_REQ : {}) : { status: 'missing' };
          const label = { valid: ['tag-yes', 'Valid'], expiring: ['tag-check', `Expires in ${st.days_left} days`], expired: ['tag-no', 'Expired'], missing: ['', 'Not uploaded'], missing_date: ['tag-check', 'Add certification date'] }[st.status];
          return (
            <li key={t.code} className="doc-row">
              <span className="doc-ico"><Ic.Doc /></span>
              <div className="grow">
                <b className="small">{t.name}</b>
                <div className="tiny muted">{d ? `${d.file_name}${d.certified_on ? ` · certified ${fmtDate(d.certified_on)}` : ''}` : t.certified ? 'Certified copy, max 3 months old for most adverts' : 'Upload a PDF or photo'}</div>
                <span className={`tag ${label[0]}`} style={{ marginTop: 6 }}>{label[1]}</span>
                {st.status === 'expired' && <div className="tiny" style={{ color: 'var(--no)', marginTop: 6 }}>Get it re-certified at your nearest police station (usually free), then upload the new copy.</div>}
              </div>
              <div className="stack" style={{ display: 'grid', gap: 6 }}>
                <button className="btn btn-sm btn-primary" onClick={() => setUpload(t)} aria-label={`${d ? 'Replace' : 'Upload'} ${t.name}`}><Ic.Up size={16} /></button>
                {d && <button className="btn btn-sm btn-danger" onClick={async () => { await api.deleteDocument(d.id); toast('Document deleted'); q.reload(); }} aria-label={`Delete ${t.name}`}><Ic.Trash size={16} /></button>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="tiny muted center">Files go straight to encrypted storage through a single-use link. Delete any document at any time.</p>
      <UploadSheet type={upload} onClose={() => setUpload(null)} onDone={() => { setUpload(null); q.reload(); toast('Uploaded — readiness updated'); }} />
    </div>
  );
}

function UploadSheet({ type, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  if (!type) return null;
  async function go() {
    setBusy(true); setErr(null);
    try {
      await api.addDocument({ type: type.code, file, file_name: file?.name || `${type.code}.pdf`, certified_on: type.certified ? date : null });
      setFile(null); onDone();
    } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  return (
    <Sheet open onClose={onClose} label={`Upload ${docName(type.code)}`}>
      <div className="stack">
        <h2 className="h3">Upload {type.name}</h2>
        <label className="field"><span>File (PDF or photo, max 5 MB)</span>
          <input className="input" type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        {type.certified && (
          <label className="field"><span>Date it was certified</span>
            <input className="input" type="date" max={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} />
            <small>Look for the date on the stamp. Most adverts want copies certified in the last 3 months.</small>
          </label>
        )}
        {err && <ErrorBox error={err} />}
        <button className="btn btn-primary btn-block" disabled={busy} onClick={go}>{busy ? 'Uploading…' : 'Upload'}</button>
      </div>
    </Sheet>
  );
}
