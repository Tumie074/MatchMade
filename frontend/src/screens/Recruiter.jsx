import { useState } from 'react';
import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { ruleLabel } from '../api/engine.js';
import { areaName, typeName } from '../api/reference.js';
import { ErrorBox, fmtDate, Loading, Sheet, toast, useAsync } from '../components/UI.jsx';
import { LogoMark } from '../components/Geo.jsx';
import * as Ic from '../components/Icons.jsx';

// Recruiter (partner) portal. Feedback is a requirement, not a courtesy:
// - an application can only be closed (unsuccessful / successful) with written feedback;
// - every applicant must get feedback within N days of the closing date;
// - while any feedback is overdue, the recruiter cannot post new listings.

const REASONS = ["Didn't meet a requirement", 'Missing or expired documents', 'Position filled', 'Other candidates were a closer fit', 'Did not attend interview'];
const STATUS = { submitted: ['', 'New'], shortlisted: ['', 'Shortlisted'], interview: ['tag-dark', 'Interview'], unsuccessful: ['tag-no', 'Unsuccessful'], successful: ['tag-yes', 'Successful'] };
const MIN = 40;

export default function Recruiter() {
  const { refreshSession } = useApp();
  const q = useAsync(() => api.getRecruiterOverview(), []);
  const [sel, setSel] = useState(null);
  const [sheet, setSheet] = useState(null); // { mode, app }

  if (q.loading && !q.data) return <div className="page"><Loading /></div>;
  if (q.error) return <div className="page"><ErrorBox error={q.error} /></div>;
  const d = q.data;
  const listing = d.listings.find((l) => l.id === sel) || d.listings[0];

  async function post() {
    try { await api.postListing(); toast('New listing form opened (demo)'); }
    catch (e) { toast(e.message); }
  }
  async function shortlist(a) { await api.setApplicationStatus(a.id, { status: 'shortlisted' }); toast(`${a.applicant.name} shortlisted`); q.reload(); }

  return (
    <div className="page no-nav stack-lg">
      <header className="row between wrap">
        <div className="row"><LogoMark /><div><b>Recruiter portal</b><div className="tiny muted">{d.org}</div></div></div>
        <div className="row">
          <button className="btn btn-sm btn-primary" onClick={post} disabled={!d.can_post} title={d.can_post ? '' : 'Give overdue feedback first'}>+ Post new listing</button>
          <button className="btn btn-sm btn-ghost" onClick={async () => { await api.logout(); refreshSession(); }}>Sign out</button>
        </div>
      </header>

      <div className="kv">
        <div><span className="tiny muted">Applicants</span><b>{d.stats.applicants}</b></div>
        <div><span className="tiny muted">Feedback given</span><b>{d.stats.feedback_given} / {d.stats.applicants}</b></div>
        <div style={d.stats.overdue ? { background: 'var(--no-bg)', boxShadow: 'none' } : {}}><span className="tiny muted">Overdue</span><b style={{ color: d.stats.overdue ? 'var(--no)' : 'var(--yes)' }}>{d.stats.overdue}</b></div>
      </div>

      {d.stats.overdue > 0 ? (
        <div className="error" role="alert"><b>{d.stats.overdue} applicant{d.stats.overdue === 1 ? ' is' : 's are'} waiting for overdue feedback.</b> On Match Made every applicant gets feedback within {d.stats.due_days} days of closing. Posting new listings is locked until you reply.</div>
      ) : (
        <div className="card-soft small"><Ic.Check size={16} style={{ verticalAlign: -3, color: 'var(--yes)' }} /> All feedback is up to date. Applicants see that you reply on time.</div>
      )}

      <div className="chips" role="tablist">
        {d.listings.map((l) => {
          const od = l.applicants.filter((a) => a.overdue).length;
          return <button key={l.id} role="tab" className="chip" aria-pressed={l.id === listing.id} onClick={() => setSel(l.id)}>{l.title}{od ? ` · ${od} overdue` : ''}</button>;
        })}
      </div>

      <section className="card stack">
        <div className="row between wrap">
          <div><h2 className="h3">{listing.title}</h2><div className="small muted">{typeName(listing.type)} · {listing.closed ? `closed ${fmtDate(listing.closes_on)}` : `closes ${fmtDate(listing.closes_on)}`} · feedback due by <b>{fmtDate(listing.feedback_due_on)}</b></div></div>
          <span className={`tag ${listing.closed ? 'tag-dark' : 'tag-yes'}`}>{listing.closed ? 'Closed' : 'Open'}</span>
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>You only see applicants who chose to share their profile with you for this listing.</p>
        <div className="admin-grid">
          {listing.applicants.length === 0 && <div className="empty">No applicants yet.</div>}
          {listing.applicants.map((a) => (
            <article key={a.id} className="card" style={{ boxShadow: 'inset 0 0 0 1.5px var(--line)' }}>
              <div className="row">
                <span className="avatar" style={{ width: 40, height: 40, fontSize: 14 }}>{a.applicant.name[0]}</span>
                <div className="grow"><b>{a.applicant.name}</b><div className="tiny muted">{areaName(a.applicant.area)} · applied {fmtDate(a.applied_on)}</div></div>
                <span className={`tag ${STATUS[a.status][0]}`}>{STATUS[a.status][1]}</span>
              </div>
              <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
                <span className="tag tag-yes"><Ic.Check size={13} />{a.match.met}/{a.match.total} rules met</span>
                <span className="tag">{a.match.readiness}% documents ready</span>
                {a.overdue && <span className="tag tag-no">Feedback overdue</span>}
              </div>
              {a.interview && <div className="small" style={{ marginTop: 8 }}>Interview {fmtDate(a.interview.date)} {a.interview.time} · {a.interview.place}</div>}
              {a.feedback ? (
                <div className="feedback" style={{ marginTop: 10 }}><div className="tiny muted">Feedback sent {fmtDate(a.feedback.given_on)}</div><p className="small" style={{ margin: '4px 0 0' }}>{a.feedback.message}</p></div>
              ) : (
                <div className="row wrap" style={{ gap: 6, marginTop: 12 }}>
                  {a.status === 'submitted' && <button className="btn btn-sm btn-ghost" onClick={() => shortlist(a)}>Shortlist</button>}
                  {a.status !== 'interview' && <button className="btn btn-sm btn-ghost" onClick={() => setSheet({ mode: 'interview', app: a })}><Ic.Cal size={16} />Invite to interview</button>}
                  <button className="btn btn-sm btn-primary" onClick={() => setSheet({ mode: 'successful', app: a })}>Offer</button>
                  <button className="btn btn-sm btn-danger" onClick={() => setSheet({ mode: 'unsuccessful', app: a })}>Not successful</button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {sheet?.mode === 'interview' && <InterviewSheet a={sheet.app} onClose={() => setSheet(null)} onDone={() => { setSheet(null); q.reload(); }} />}
      {(sheet?.mode === 'unsuccessful' || sheet?.mode === 'successful') && (
        <FeedbackSheet mode={sheet.mode} a={sheet.app} listing={listing} courses={d.courses} onClose={() => setSheet(null)} onDone={() => { setSheet(null); q.reload(); }} />
      )}
    </div>
  );
}

function InterviewSheet({ a, onClose, onDone }) {
  const [f, setF] = useState({ date: '', time: '10:00', place: 'Khanyisa Skills Institute, Braamfontein' });
  const [err, setErr] = useState(null);
  async function go() {
    try { await api.setApplicationStatus(a.id, { status: 'interview', interview: f }); toast(`Invite sent. It's in ${a.applicant.name}'s calendar.`); onDone(); }
    catch (e) { setErr(e); }
  }
  return (
    <Sheet open onClose={onClose} label="Invite to interview">
      <div className="stack">
        <h2 className="h3">Invite {a.applicant.name} to an interview</h2>
        <div className="row" style={{ gap: 10 }}>
          <label className="field grow"><span>Date</span><input className="input" type="date" min={new Date().toISOString().slice(0, 10)} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="field" style={{ width: 120 }}><span>Time</span><input className="input" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
        </div>
        <label className="field"><span>Where (or online link)</span><input className="input" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></label>
        <p className="tiny muted" style={{ margin: 0 }}>The interview is added to the applicant's Match Made calendar with a reminder.</p>
        {err && <ErrorBox error={err} />}
        <button className="btn btn-primary btn-block" disabled={!f.date} onClick={go}>Send invite</button>
      </div>
    </Sheet>
  );
}

function FeedbackSheet({ mode, a, listing, courses, onClose, onDone }) {
  const offer = mode === 'successful';
  const [reasons, setReasons] = useState(offer ? ['Offer made'] : []);
  const [rules, setRules] = useState([]);
  const [message, setMessage] = useState('');
  const [next, setNext] = useState('');
  const [err, setErr] = useState(null);
  const unmet = reasons.includes(REASONS[0]);
  const ok = message.trim().length >= MIN && reasons.length > 0 && (!unmet || rules.length > 0);
  const tog = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function go() {
    setErr(null);
    const r = unmet ? [...reasons.filter((x) => x !== REASONS[0]), ...rules.map((x) => `Didn't meet: ${x}`)] : reasons;
    const course = courses.find((c) => c.id === next);
    try {
      await api.setApplicationStatus(a.id, { status: mode, feedback: { reasons: r, message: message.trim(), next_step: course ? { id: course.id, name: course.name, provider: course.provider } : null } });
      toast(`Feedback sent to ${a.applicant.name}`);
      onDone();
    } catch (e) { setErr(e); }
  }

  return (
    <Sheet open onClose={onClose} label="Give feedback">
      <div className="stack" style={{ maxHeight: '78vh', overflowY: 'auto' }}>
        <h2 className="h3">{offer ? `Make an offer to ${a.applicant.name}` : `Feedback for ${a.applicant.name}`}</h2>
        <p className="small muted" style={{ margin: 0 }}>Feedback is required on Match Made. {a.applicant.name} sees exactly what you write, so make it specific and kind.</p>
        {!offer && (
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Main reasons (choose at least one)</legend>
            <div className="toggle-grid">{REASONS.map((r) => <button key={r} type="button" className="chip" aria-pressed={reasons.includes(r)} onClick={() => tog(reasons, setReasons, r)}>{r}</button>)}</div>
          </fieldset>
        )}
        {unmet && (
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Which requirement?</legend>
            <div className="toggle-grid">{listing.rules.map((r) => { const l = ruleLabel(r); return <button key={r.id} type="button" className="chip" aria-pressed={rules.includes(l)} onClick={() => tog(rules, setRules, l)}>{l}</button>; })}</div>
          </fieldset>
        )}
        <label className="field"><span>{offer ? 'Message with next steps' : 'What would make them a stronger candidate next time?'}</span>
          <textarea className="input" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={offer ? 'Congratulations! Please bring your certified ID and…' : 'Your application was strong in… To be more competitive, we recommend…'} />
          <small style={{ color: message.trim().length >= MIN ? 'var(--yes)' : undefined }}>{message.trim().length} characters (minimum {MIN})</small>
        </label>
        {!offer && (
          <label className="field"><span>Suggest a course (optional)</span>
            <select className="select" value={next} onChange={(e) => setNext(e.target.value)}>
              <option value="">No suggestion</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.provider}</option>)}
            </select>
            <small>It appears in the applicant's feedback with a link to their study path.</small>
          </label>
        )}
        {err && <ErrorBox error={err} />}
        <button className={`btn btn-block ${offer ? 'btn-primary' : 'btn-dark'}`} disabled={!ok} onClick={go}>{offer ? 'Send offer' : 'Send feedback'}</button>
      </div>
    </Sheet>
  );
}
