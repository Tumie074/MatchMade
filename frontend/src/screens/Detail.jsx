import { useState } from 'react';
import { api } from '../api/index.js';
import { docName, typeName, levelName } from '../api/reference.js';
import { Link } from '../router.jsx';
import { closesText, ErrorBox, fmtDate, Loading, Ring, Sheet, StatusTag, TopBack, toast, useAsync } from '../components/UI.jsx';
import { OrgLogo } from '../components/Geo.jsx';
import * as Ic from '../components/Icons.jsx';

// Plain-language scam explanations shown when a rule or advert trips the shield.
const FIX = {
  expired: (c) => `Older than ${Math.round(c.max_age_days / 30)} months. Re-certify at your nearest police station (usually free) and update it in Documents.`,
  missing: () => 'Not uploaded yet. Add it in Documents.',
  missing_date: () => 'Add the date it was certified so we can check it.',
  expiring: (c) => `Valid, but expires in ${c.days_left} days.`,
  valid: () => 'Valid for this advert.',
};

function ics(o) {
  const dt = o.closes_on.replace(/-/g, '');
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Match Made//EN', 'BEGIN:VEVENT', `UID:${o.id}@matchmade`, `DTSTART;VALUE=DATE:${dt}`, `SUMMARY:Closes: ${o.title} (${o.org.name})`, `DESCRIPTION:Apply on the official portal: ${o.official_url}`, 'BEGIN:VALARM', 'TRIGGER:-P3D', 'ACTION:DISPLAY', 'DESCRIPTION:Closing in 3 days', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
  a.download = `${o.title.replace(/\W+/g, '-')}.ics`;
  a.click();
}

const STATUS = { submitted: 'Submitted', shortlisted: 'Shortlisted', interview: 'Interview', unsuccessful: 'Unsuccessful', successful: 'Successful' };

export default function Detail({ id }) {
  const q = useAsync(() => api.getOpportunity(id), [id]);
  const [reportOpen, setReportOpen] = useState(false);
  const [showAdvert, setShowAdvert] = useState(false);
  if (q.loading && !q.data) return <div className="page"><Loading /></div>;
  if (q.error) return <div className="page"><TopBack title="" /><ErrorBox error={q.error} /></div>;

  const m = q.data, o = m.detail;
  const reload = q.reload;

  async function toggleSave() {
    if (m.saved) await api.unsave(o.id); else await api.save(o.id);
    toast(m.saved ? 'Removed from your calendar' : 'Liked — closing date and reminders added to your calendar');
    reload();
  }
  async function share(yes) {
    if (yes) { await api.postConsent({ consent_type: 'partner_share', opportunity_id: o.id }); toast(`You agreed to share your profile with ${o.org.name}`); reload(); }
  }
  async function applied() {
    try { await api.markApplied(o.id); toast('Tracking your application in Applied'); reload(); }
    catch (e) { toast(e.message); }
  }
  async function report(reason) {
    await api.reportOpportunity(o.id, reason);
    setReportOpen(false);
    toast('Thank you. Our team will review this listing.');
    reload();
  }

  const heading = { yes: 'You qualify', no: 'Not this time', check_needed: 'Almost — one thing to check' }[m.result];

  return (
    <div className="page stack-lg" style={{ paddingBottom: 120 }}>
      <TopBack title={o.org.name} right={
        <button className="icon-btn" onClick={toggleSave} aria-pressed={m.saved} aria-label={m.saved ? 'Unlike and remove from calendar' : 'Like and add to my calendar'}>{m.saved ? <Ic.HeartFill style={{ color: 'var(--brand)' }} /> : <Ic.Heart />}</button>
      } />

      <section className="card center stack">
        <div style={{ display: 'grid', placeItems: 'center' }}><OrgLogo name={o.org.name} /></div>
        <h1 className="h2">{o.title}</h1>
        <div className="muted small">{o.org.name} · {o.org.type}</div>
        <div className="row wrap" style={{ justifyContent: 'center', gap: 6 }}>
          <span className="tag">{typeName(o.type)}</span>
          <span className="tag tag-dark">{levelName(o.level)}</span>
          <span className="tag">{o.duration}</span>
          <span className="tag">{o.stipend}</span>
        </div>
      </section>

      {m.version_changes?.length > 0 && (
        <section className="card" style={{ background: 'var(--plum)', color: '#fff' }} aria-label="Advert changes">
          <b>This advert changed since you saved it</b>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
            {m.version_changes.map((c, i) => <li key={i} className="small">{c.text}</li>)}
          </ul>
        </section>
      )}

      <div className="kv">
        <div><span className="tiny muted">Closes</span><b>{fmtDate(o.closes_on)}</b><span className="tiny" style={{ color: 'var(--brand-700)' }}>{closesText(o.closes_on)}</span></div>
        <div><span className="tiny muted">Result</span><b style={{ color: m.result === 'yes' ? 'var(--yes)' : m.result === 'no' ? 'var(--no)' : 'var(--check)' }}>{m.result === 'yes' ? 'Yes' : m.result === 'no' ? 'No' : 'Check'}</b><span className="tiny muted">{m.rules_met.length}/{m.rules.length} rules</span></div>
        <div><span className="tiny muted">Ready</span><b>{m.readiness_pct}%</b><span className="tiny muted">documents</span></div>
      </div>

      <section className="card" aria-labelledby="rules-h">
        <div className="row between"><h2 id="rules-h" className="h3">{heading}</h2><StatusTag status={m.result} /></div>
        <p className="small muted" style={{ marginTop: 4 }}>Each rule below was read from the advert and checked against your profile. Here's why.</p>
        <ul className="list-plain">
          {m.rules.map((r) => (
            <li key={r.id} className="rule">
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <div className="grow"><b>{r.label}</b><div className="small muted">You: {r.user_value}</div></div>
                <StatusTag status={r.status} />
              </div>
              <div className="why" aria-label="Why">
                {r.evidence_path.map((step, i) => (
                  <span key={i} style={{ display: 'contents' }}>{i > 0 && <i aria-hidden="true">→</i>}<span>{step}</span></span>
                ))}
                {r.status === 'met' && <i aria-hidden="true">✓</i>}
              </div>
              {r.status === 'not_met' && r.kind === 'SKILL' && <Link to="/path" className="btn btn-sm btn-ghost" style={{ marginTop: 10 }}><Ic.Key size={16} />See how to unlock this</Link>}
              {r.status === 'unknown' && r.user_value === '—' && <Link to="/profile" className="btn btn-sm btn-ghost" style={{ marginTop: 10 }}>Complete your profile</Link>}
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="docs-h">
        <div className="row between"><h2 id="docs-h" className="h3">Documents checklist</h2><Ring pct={m.readiness_pct} /></div>
        <ul className="list-plain" style={{ marginTop: 6 }}>
          {m.checklist.map((c) => (
            <li key={c.type} className="doc-row">
              <span className="doc-ico" style={c.status === 'expired' || c.status === 'missing' ? { background: 'var(--no-bg)', color: 'var(--no)' } : c.status === 'valid' ? { background: 'var(--yes-bg)', color: 'var(--yes)' } : {}}>
                {c.status === 'valid' || c.status === 'expiring' ? <Ic.Check /> : <Ic.Doc />}
              </span>
              <div className="grow"><b className="small">{docName(c.type)}{c.max_age_days ? ` · max ${Math.round(c.max_age_days / 30)} months old` : ''}</b><div className="small muted">{FIX[c.status](c)}</div></div>
            </li>
          ))}
        </ul>
        {m.readiness_pct < 100 && <Link to="/documents" className="btn btn-ghost btn-block btn-sm" style={{ marginTop: 8 }}>Fix in Documents</Link>}
      </section>

      <section className="card stack" aria-labelledby="app-h">
        <div className="row"><span className="doc-ico"><Ic.Brief /></span><h2 id="app-h" className="h3 grow">Your application</h2></div>
        {m.application ? (
          <>
            <div className="small">You applied on <b>{fmtDate(m.application.applied_on)}</b> · status: <b>{STATUS[m.application.status]}</b></div>
            {m.application.feedback ? <div className="small muted">Feedback received — see it in Applied.</div>
              : m.application.feedback_due_on ? <div className="small muted">{o.org.name} must give you feedback by <b>{fmtDate(m.application.feedback_due_on)}</b>.</div> : null}
            <Link to="/applied" className="btn btn-ghost btn-sm">Open in Applied</Link>
          </>
        ) : (
          <>
            <p className="small muted" style={{ margin: 0 }}>Match Made never applies for you. Apply on the official portal, then tap below to track it{o.partner_id ? ' and get guaranteed feedback' : ''}.</p>
            <button className="btn btn-dark btn-sm" onClick={applied} disabled={o.partner_id && !m.partner_consent}>I've applied — track it</button>
            {o.partner_id && !m.partner_consent && <div className="tiny muted">Share your profile with {o.org.name} below first, so they can send you feedback.</div>}
          </>
        )}
        {m.feedback_stats && (
          <div className="tag tag-verified" style={{ alignSelf: 'flex-start' }}><Ic.Chat size={14} />Feedback guaranteed within {m.feedback_stats.due_days} days of closing{m.feedback_stats.overdue ? ` · ${m.feedback_stats.overdue} overdue right now` : ''}</div>
        )}
      </section>

      {o.partner_id && (
        <section className="card-soft stack" aria-label="Sharing">
          <b>Share your profile with {o.org.name}?</b>
          <p className="small muted" style={{ margin: 0 }}>This listing was posted by a verified partner. They only see your profile if you say yes. Saying no never changes your match result.</p>
          {m.partner_consent ? <span className="tag tag-yes"><Ic.Check size={14} />You agreed to share for this listing</span> : (
            <div className="row"><button className="btn btn-primary btn-sm grow" onClick={() => share(true)}>Yes, share</button><button className="btn btn-ghost btn-sm grow" onClick={() => toast('Not shared')}>Not now</button></div>
          )}
        </section>
      )}

      <section className="card stack" aria-labelledby="shield-h">
        <div className="row"><span className="doc-ico" style={{ background: 'var(--yes-bg)', color: 'var(--yes)' }}><Ic.Shield /></span><h2 id="shield-h" className="h3 grow">Why you can trust this listing</h2></div>
        {m.trust?.length ? (
          <ul className="list-plain stack" style={{ gap: 8 }}>
            {m.trust.map((t) => <li key={t} className="row small" style={{ alignItems: 'flex-start', gap: 8 }}><Ic.Check size={16} style={{ color: 'var(--yes)', flex: 'none', marginTop: 2 }} />{t}</li>)}
          </ul>
        ) : <div className="small">Checked on <b>{o.source.name.toLowerCase()}</b> on {fmtDate(o.verified_on)}. No application fees requested.</div>}
        <div className="small muted">Real employers and SETAs never ask you to pay to apply. If anyone asks for money, report it.</div>
        <button className="btn btn-ghost btn-sm" onClick={() => setReportOpen(true)} disabled={m.reported}><Ic.Flag size={16} />{m.reported ? 'Reported — thank you' : 'Report this listing'}</button>
      </section>

      <section className="card">
        <button className="row between btn-block" style={{ border: 0, background: 'none', padding: 0, color: 'inherit' }} aria-expanded={showAdvert} onClick={() => setShowAdvert(!showAdvert)}>
          <h2 className="h3">Original advert</h2><span className="small" style={{ color: 'var(--brand-700)' }}>{showAdvert ? 'Hide' : 'Show'}</span>
        </button>
        {showAdvert && <p className="advert" style={{ marginBottom: 0 }}>{o.advert}</p>}
      </section>

      {!m.saved && <button className="btn btn-ghost btn-block" onClick={toggleSave}><Ic.Heart />Like — add closing date to my calendar</button>}
      <button className="btn btn-ghost btn-block" onClick={() => ics(o)}><Ic.Cal />Add to my phone's calendar (.ics)</button>

      <div className="sticky-cta">
        <a className="btn btn-primary grow" href={o.official_url} target="_blank" rel="noopener noreferrer">Apply on official portal <Ic.Out size={18} /></a>
      </div>

      <Sheet open={reportOpen} onClose={() => setReportOpen(false)} label="Report listing">
        <div className="stack">
          <h2 className="h3">What's wrong with this listing?</h2>
          {['They asked me to pay a fee', 'The details are fake or wrong', 'The link is suspicious', 'Something else'].map((r) => (
            <button key={r} className="btn btn-ghost btn-block" onClick={() => report(r)}>{r}</button>
          ))}
          <p className="tiny muted center" style={{ margin: 0 }}>Listings with 3 or more reports are hidden until our team reviews them.</p>
        </div>
      </Sheet>
    </div>
  );
}
