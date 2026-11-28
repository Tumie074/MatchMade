import { api } from '../api/index.js';
import { Link } from '../router.jsx';
import { ErrorBox, fmtDate, Loading, useAsync } from '../components/UI.jsx';
import { OrgLogo } from '../components/Geo.jsx';
import * as Ic from '../components/Icons.jsx';

const STEPS = ['submitted', 'shortlisted', 'interview', 'outcome'];
const LABEL = { submitted: 'Applied', shortlisted: 'Shortlisted', interview: 'Interview', outcome: 'Outcome' };
const OUTCOME = { unsuccessful: ['tag-no', 'Unsuccessful'], successful: ['tag-yes', 'Successful'] };

export default function Applications() {
  const q = useAsync(() => api.getApplications(), []);
  if (q.loading && !q.data) return <div className="page"><Loading /></div>;
  if (q.error) return <div className="page"><ErrorBox error={q.error} /></div>;

  return (
    <div className="page stack-lg">
      <div>
        <h1 className="display" style={{ fontSize: 30 }}>Applied</h1>
        <p className="muted small">Track every application. Match Made partners must give you feedback, even when the answer is no.</p>
      </div>
      {q.data.length === 0 && <div className="card empty">No applications yet. After applying on an official portal, tap “I've applied” on the listing.</div>}
      {q.data.map((a) => {
        const reached = new Set(['submitted', ...(a.history || []), a.status]);
        if (a.interview) reached.add('interview');
        if (OUTCOME[a.status]) reached.add('outcome');
        return (
          <article key={a.id} className="card stack">
            <div className="row">
              <OrgLogo name={a.org} />
              <div className="grow">
                {a.opportunity_id ? <Link to={`/opp/${a.opportunity_id}`} style={{ color: 'inherit' }}><b>{a.title}</b></Link> : <b>{a.title}</b>}
                <div className="small muted">{a.org} · applied {fmtDate(a.applied_on)}</div>
              </div>
              {OUTCOME[a.status] && <span className={`tag ${OUTCOME[a.status][0]}`}>{OUTCOME[a.status][1]}</span>}
            </div>

            <ol className="steps" aria-label="Progress">
              {STEPS.map((s) => <li key={s} className={reached.has(s) ? 'on' : ''}>{s === 'outcome' && OUTCOME[a.status] ? OUTCOME[a.status][1] : LABEL[s]}</li>)}
            </ol>

            {a.interview && (
              <div className="card-soft small stack" style={{ gap: 8 }}>
                <div><b>Interview:</b> {fmtDate(a.interview.date)}{a.interview.time ? ` at ${a.interview.time}` : ''}{a.interview.duration ? ` · ${a.interview.duration} min` : ''}</div>
                {a.interview.mode === 'teams' || a.interview.mode === 'meet' ? (
                  <a className="btn btn-sm btn-primary" style={{ alignSelf: 'flex-start' }} href={a.interview.link} target="_blank" rel="noopener noreferrer">
                    Join on {a.interview.mode === 'teams' ? 'Microsoft Teams' : 'Google Meet'} ↗
                  </a>
                ) : (
                  <div className="row" style={{ gap: 6, alignItems: 'start' }}><Ic.Pin size={16} />
                    <span>In person: {a.interview.place} · <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.interview.place)}`} target="_blank" rel="noopener noreferrer">Directions ↗</a></span>
                  </div>
                )}
                {a.interview.notes && <div className="tiny">{a.interview.notes}</div>}
                <div className="tiny muted">Already in your calendar.</div>
              </div>
            )}

            {a.feedback ? (
              <div className="feedback">
                <div className="row" style={{ gap: 6 }}><Ic.Chat size={18} /><b className="small">Feedback from {a.feedback.given_by}</b><span className="tiny muted grow" style={{ textAlign: 'right' }}>{fmtDate(a.feedback.given_on)}</span></div>
                {a.feedback.reasons?.length > 0 && <div className="row wrap" style={{ gap: 6, margin: '8px 0' }}>{a.feedback.reasons.map((r) => <span key={r} className="tag">{r}</span>)}</div>}
                <p className="small" style={{ margin: 0 }}>{a.feedback.message}</p>
                {a.feedback.next_step && (
                  <Link to="/path" className="btn btn-sm btn-primary" style={{ marginTop: 10 }}><Ic.Route size={16} />Suggested next step: {a.feedback.next_step.name}</Link>
                )}
              </div>
            ) : a.partner ? (
              <div className={`small ${a.overdue ? '' : 'muted'}`} style={a.overdue ? { color: 'var(--no)' } : {}}>
                {a.overdue ? <><b>Feedback is overdue</b> (was due {fmtDate(a.feedback_due_on)}). We've reminded {a.org}; they can't post new listings until they reply.</> : <>Feedback guaranteed by {fmtDate(a.feedback_due_on)}.</>}
              </div>
            ) : (
              <div className="small muted">This employer isn't a Match Made partner yet, so feedback isn't guaranteed.</div>
            )}
          </article>
        );
      })}
    </div>
  );
}
