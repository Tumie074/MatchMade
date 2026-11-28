import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { buildRules, draftFeedback, extractRules, ruleLabel } from '../api/engine.js';
import { areaName, FIELDS, LEVELS, levelName, PROVINCES, SKILLS, typeName } from '../api/reference.js';
import { ErrorBox, fmtDate, Loading, Sheet, toast, useAsync } from '../components/UI.jsx';
import { LogoMark } from '../components/Geo.jsx';
import * as Ic from '../components/Icons.jsx';
import { ApplicantAvatar } from '../components/Photo.jsx';

// Recruiter (partner) portal — built to make hiring quick:
//  * post any level (graduate, junior, intermediate) by pasting the advert; rules fill themselves in
//  * see, before posting, how many Match Made candidates already qualify; invite them in one tap
//  * every applicant arrives pre-screened, with a readiness score
//  * feedback is required, but drafted for you (one by one, or all remaining at once)
// Feedback rules: closing an application needs a reason + 40-character message;
// due within N days of closing; overdue feedback blocks new postings.

const REASONS = ["Didn't meet a requirement", 'Missing or expired documents', 'Position filled', 'Other candidates were a closer fit', 'Did not attend interview'];
const STATUS = { submitted: ['', 'New'], shortlisted: ['', 'Shortlisted'], interview: ['tag-dark', 'Interview'], unsuccessful: ['tag-no', 'Unsuccessful'], successful: ['tag-yes', 'Offer made'] };
const MIN = 40;

export default function Recruiter() {
  const { refreshSession } = useApp();
  const q = useAsync(() => api.getRecruiterOverview(), []);
  const [sel, setSel] = useState(null);
  const [sheet, setSheet] = useState(null); // { mode, app }
  const [posting, setPosting] = useState(false);
  const [bulk, setBulk] = useState(false);

  if (q.loading && !q.data) return <div className="page"><Loading /></div>;
  if (q.error) return <div className="page"><ErrorBox error={q.error} /></div>;
  const d = q.data;
  const listing = d.listings.find((l) => l.id === sel) || d.listings[0];
  const pending = listing ? listing.applicants.filter((a) => !a.feedback) : [];

  async function shortlist(a) { await api.setApplicationStatus(a.id, { status: 'shortlisted' }); toast(`${a.applicant.name} shortlisted`); q.reload(); }
  async function invite() { const r = await api.inviteQualified(listing.id); toast(`Invited ${r.invited} qualified candidates to apply`); q.reload(); }

  return (
    <div className="page no-nav stack-lg">
      <header className="row between wrap">
        <div className="row"><LogoMark /><div><b>Recruiter portal</b><div className="tiny muted">{d.org}</div></div></div>
        <div className="row">
          <button className="btn btn-sm btn-primary" onClick={() => setPosting(true)} disabled={!d.can_post} title={d.can_post ? '' : 'Give overdue feedback first'}>+ Post a role</button>
          <button className="btn btn-sm btn-ghost" onClick={async () => { await api.logout(); refreshSession(); }}>Sign out</button>
        </div>
      </header>
      {d.verified === false && <VerifyOrganisation org={d.organisation} onDone={q.reload} />}
      {d.verified && d.organisation?.registration_number && (
        <div className="tiny muted row" style={{ gap: 6 }}><Ic.Shield size={14} style={{ color: 'var(--yes)' }} />Verified organisation · CIPC {d.organisation.registration_number}</div>
      )}

      <div className="kv">
        <div><span className="tiny muted">Pre-screened applicants</span><b>{d.stats.applicants}</b></div>
        <div><span className="tiny muted">Feedback given</span><b>{d.stats.feedback_given} / {d.stats.applicants}</b></div>
        <div style={d.stats.overdue ? { background: 'var(--no-bg)', boxShadow: 'none' } : {}}><span className="tiny muted">Overdue</span><b style={{ color: d.stats.overdue ? 'var(--no)' : 'var(--yes)' }}>{d.stats.overdue}</b></div>
      </div>

      {d.stats.overdue > 0 ? (
        <div className="error row wrap" role="alert" style={{ gap: 10 }}>
          <span className="grow"><b>{d.stats.overdue} applicant{d.stats.overdue === 1 ? ' is' : 's are'} waiting for overdue feedback.</b> Posting is locked until you reply — it takes about a minute, we've drafted it for you.</span>
        </div>
      ) : (
        <div className="card-soft small"><Ic.Check size={16} style={{ verticalAlign: -3, color: 'var(--yes)' }} /> All feedback is up to date. Your listings show the “Responds on time” badge.</div>
      )}

      {!listing && (
        <div className="card empty">No roles yet. Post your first one: we show you how many candidates already qualify before you publish.</div>
      )}

      {listing && <>
      <div className="chips" role="tablist">
        {d.listings.map((l) => {
          const od = l.applicants.filter((a) => a.overdue).length;
          return <button key={l.id} role="tab" className="chip" aria-pressed={l.id === listing.id} onClick={() => setSel(l.id)}>{l.title} · {levelName(l.level)}{od ? ` · ${od} overdue` : ''}</button>;
        })}
      </div>

      <section className="card stack">
        <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
          <div>
            <h2 className="h3">{listing.title}</h2>
            <div className="small muted">{typeName(listing.type)} · {levelName(listing.level)} · {listing.closed ? `closed ${fmtDate(listing.closes_on)}` : `closes ${fmtDate(listing.closes_on)}`} · feedback due by <b>{fmtDate(listing.feedback_due_on)}</b></div>
          </div>
          <span className={`tag ${listing.closed ? 'tag-dark' : 'tag-yes'}`}>{listing.closed ? 'Closed' : 'Open'}</span>
        </div>

        {!listing.closed && (
          <div className="card-soft row wrap" style={{ gap: 10 }}>
            <Ic.User size={20} />
            <div className="grow small"><b>{listing.pool.qualified} candidates on Match Made already qualify</b> · {listing.pool.one_away} are one requirement away<div className="tiny muted">Anonymous until they apply and choose to share their profile with you.</div></div>
            {listing.invited ? <span className="tag tag-yes"><Ic.Check size={13} />Invited {listing.invited}</span>
              : <button className="btn btn-sm btn-primary" disabled={!listing.pool.qualified} onClick={invite}>Invite them to apply</button>}
          </div>
        )}

        <div className="row between wrap">
          <p className="tiny muted" style={{ margin: 0 }}>Every applicant below already meets your rules. Sorted by document readiness.</p>
          {pending.length > 1 && <button className="btn btn-sm btn-dark" onClick={() => setBulk(true)}><Ic.Chat size={16} />Send feedback to all {pending.length} remaining</button>}
        </div>

        <div className="admin-grid">
          {listing.applicants.length === 0 && <div className="empty">No applicants yet.</div>}
          {[...listing.applicants].sort((x, y) => y.match.readiness - x.match.readiness).map((a) => (
            <article key={a.id} className="card" style={{ boxShadow: 'inset 0 0 0 1.5px var(--line)' }}>
              <div className="row">
                <ApplicantAvatar a={a} />
                <div className="grow"><b>{a.applicant.name}</b><div className="tiny muted">{a.match.met}/{a.match.total} rules · {a.match.readiness}% docs ready</div></div>
                <span className={`tag ${a.overdue && !a.feedback ? 'tag-no' : STATUS[a.status][0]}`}>{a.overdue && !a.feedback ? 'Overdue' : STATUS[a.status][1]}</span>
              </div>
              {a.interview && <div className="tiny muted" style={{ marginTop: 8 }}><Ic.Cal size={13} /> {fmtDate(a.interview.date)} {a.interview.time} · {a.interview.mode && a.interview.mode !== 'in_person' ? <a href={a.interview.link} target="_blank" rel="noopener noreferrer">{a.interview.place}</a> : a.interview.place}</div>}
              {a.feedback ? (
                <div className="tiny muted" style={{ marginTop: 10 }}>Feedback sent {fmtDate(a.feedback.given_on)}</div>
              ) : (
                <div className="row wrap" style={{ gap: 6, marginTop: 12, alignItems: 'flex-start' }}>
                {a.applicant.has_video && <button className="btn btn-sm btn-ghost" onClick={() => setSheet({ mode: 'video', app: a })}>▶ Intro video</button>}
                <details className="respond">
                  <summary className="btn btn-sm btn-ghost">Respond ▾</summary>
                  <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                    {a.status === 'submitted' && <button className="btn btn-sm btn-ghost" onClick={() => shortlist(a)}>Shortlist</button>}
                    {a.status !== 'interview' && <button className="btn btn-sm btn-ghost" onClick={() => setSheet({ mode: 'interview', app: a })}><Ic.Cal size={16} />Interview</button>}
                    <button className="btn btn-sm btn-primary" onClick={() => setSheet({ mode: 'successful', app: a })}>Offer</button>
                    <button className="btn btn-sm btn-danger" onClick={() => setSheet({ mode: 'unsuccessful', app: a })}>Not successful</button>
                  </div>
                </details>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
      </>}

      {posting && <PostSheet onClose={() => setPosting(false)} onDone={(id) => { setPosting(false); setSel(id); q.reload(); }} />}
      {bulk && <BulkSheet listing={listing} apps={pending} onClose={() => setBulk(false)} onDone={() => { setBulk(false); q.reload(); }} />}
      {sheet?.mode === 'video' && <VideoSheet a={sheet.app} onClose={() => setSheet(null)} onInvite={() => setSheet({ mode: 'interview', app: sheet.app })} />}
      {sheet?.mode === 'interview' && <InterviewSheet a={sheet.app} listing={listing} onClose={() => setSheet(null)} onDone={() => { setSheet(null); q.reload(); }} />}
      {(sheet?.mode === 'unsuccessful' || sheet?.mode === 'successful') && (
        <FeedbackSheet mode={sheet.mode} a={sheet.app} listing={listing} courses={d.courses} onClose={() => setSheet(null)} onDone={() => { setSheet(null); q.reload(); }} />
      )}
    </div>
  );
}

// ---------- Post a role: paste advert -> rules fill in -> live candidate count -> post ----------
const PICK_FIELDS = FIELDS.filter((f) => f.parent);
const blank = () => {
  const t = new Date(); t.setDate(t.getDate() + 21);
  return { title: '', type: 'job', level: 'graduate', min_years: 0, exp_in_field: true, fields: [], min_nqf: '', min_average: '', provinces: [], skills: [], employment: [], closes_on: t.toISOString().slice(0, 10), pay: '', advert: '' };
};

function PostSheet({ onClose, onDone }) {
  const [f, setF] = useState(blank);
  const [pool, setPool] = useState(null);
  const [filled, setFilled] = useState(false);
  const [notes, setNotes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const rules = useMemo(() => buildRules(f), [f]);
  const tog = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });

  useEffect(() => { let on = true; api.previewListing(rules).then((p) => on && setPool(p)); return () => { on = false; }; }, [rules]);

  function fillFromAdvert() {
    const x = extractRules(f.advert);
    const lvl = x.min_years == null ? f.level : x.min_years >= 3 ? 'intermediate' : x.min_years >= 1 ? 'junior' : 'graduate';
    const firstLine = f.advert.split(/[.\n]/)[0];
    const title = f.title || (firstLine.match(/(?:hiring|for)\s+(?:an?\s+)?([A-Z][\w\s/-]{3,40}?)(?:\s+with|\s+to|,|$)/)?.[1] || '').trim();
    setF({ ...f, title, level: lvl, min_years: x.min_years ?? f.min_years, fields: x.fields || f.fields, min_nqf: x.min_nqf || f.min_nqf, min_average: x.min_average || f.min_average, provinces: x.provinces || f.provinces, skills: x.skills || f.skills, employment: x.employment || f.employment });
    setNotes(x.notes); setFilled(true);
  }
  async function post() {
    setBusy(true); setErr(null);
    try {
      const r = await api.postListing({ ...f, rules });
      toast(r.status === 'pending'
        ? 'Sent for review. It goes live once Match Made verifies your organisation.'
        : `Posted. ${r.pool.qualified} candidates already qualify.`);
      onDone(r.id);
    }
    catch (e) { setErr(e); } finally { setBusy(false); }
  }

  return (
    <Sheet open onClose={onClose} label="Post a role">
      <div className="stack" style={{ maxHeight: '82vh', overflowY: 'auto' }}>
        <h2 className="h3">Post a role</h2>
        <label className="field"><span>1. Paste your advert (optional)</span>
          <textarea className="input" rows={4} value={f.advert} onChange={(e) => { setF({ ...f, advert: e.target.value }); setFilled(false); }} placeholder="e.g. We are hiring an Intermediate Data Engineer with a degree in Computer Science, 3+ years of experience, Python and SQL. Based in Gauteng." />
        </label>
        <button className="btn btn-sm btn-ghost" disabled={f.advert.trim().length < 20} onClick={fillFromAdvert}><Ic.Sparkle size={16} />{filled ? 'Filled in — check below' : 'Fill in the rules for me'}</button>
        {notes.map((n) => <div key={n} className="error">{n}</div>)}

        <div className="small" style={{ fontWeight: 700 }}>2. Check the details</div>
        <label className="field"><span>Role title</span><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Level</legend>
          <div className="toggle-grid">{LEVELS.map((l) => <button key={l.code} type="button" className="chip" aria-pressed={f.level === l.code} onClick={() => setF({ ...f, level: l.code, min_years: l.min_years })}>{l.name} · {l.hint}</button>)}</div>
        </fieldset>
        <div className="row wrap" style={{ gap: 10 }}>
          <label className="field grow"><span>Type</span>
            <select className="select" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{['job', 'internship', 'learnership', 'bursary'].map((t) => <option key={t} value={t}>{typeName(t)}</option>)}</select></label>
          <label className="field grow"><span>Min. qualification</span>
            <select className="select" value={f.min_nqf} onChange={(e) => setF({ ...f, min_nqf: e.target.value })}><option value="">Any</option>{[4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>NQF {n}+</option>)}</select></label>
          <label className="field" style={{ width: 110 }}><span>Min. years</span>
            <input className="input" type="number" min="0" max="15" value={f.min_years} onChange={(e) => setF({ ...f, min_years: Number(e.target.value) })} /></label>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Fields of study (any of)</legend>
          <div className="toggle-grid">{PICK_FIELDS.map((x) => <button key={x.code} type="button" className="chip" aria-pressed={f.fields.includes(x.code)} onClick={() => tog('fields', x.code)}>{x.name}</button>)}</div>
        </fieldset>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Must-have skills</legend>
          <div className="toggle-grid">{SKILLS.map((x) => <button key={x.code} type="button" className="chip" aria-pressed={f.skills.includes(x.code)} onClick={() => tog('skills', x.code)}>{x.name}</button>)}</div>
        </fieldset>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Province (leave empty for anywhere / remote)</legend>
          <div className="toggle-grid">{PROVINCES.map((x) => <button key={x.code} type="button" className="chip" aria-pressed={f.provinces.includes(x.code)} onClick={() => tog('provinces', x.code)}>{x.name}</button>)}</div>
        </fieldset>
        <div className="row wrap" style={{ gap: 10 }}>
          <label className="field grow"><span>Min. average % (optional)</span><input className="input" type="number" min="0" max="100" value={f.min_average} onChange={(e) => setF({ ...f, min_average: e.target.value })} /></label>
          <label className="field grow"><span>Closing date</span><input className="input" type="date" value={f.closes_on} onChange={(e) => setF({ ...f, closes_on: e.target.value })} /></label>
          <label className="field grow"><span>Pay (optional)</span><input className="input" value={f.pay} onChange={(e) => setF({ ...f, pay: e.target.value })} placeholder="R25 000 / month" /></label>
        </div>

        <div className="card-soft">
          <b className="small">3. Who already qualifies</b>
          {pool && <>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--brand)' }}>{pool.qualified} <span className="small muted" style={{ fontWeight: 500 }}>candidates on Match Made</span></div>
            <div className="row wrap" style={{ gap: 6 }}>
              {LEVELS.map((l) => <span key={l.code} className="tag">{l.name}: {pool.by_level[l.code]}</span>)}
              <span className="tag tag-check">{pool.one_away} one requirement away</span>
            </div>
            {pool.qualified === 0 && rules.length > 0 && <div className="tiny" style={{ color: 'var(--check)', marginTop: 6 }}>Nobody qualifies yet. Try fewer must-have skills or a wider area.</div>}
          </>}
          <div className="tiny muted" style={{ marginTop: 6 }}>{rules.length ? rules.map(ruleLabel).join(' · ') : 'Add at least one requirement.'}</div>
        </div>
        {err && <ErrorBox error={err} />}
        <button className="btn btn-primary btn-block" disabled={busy || !f.title || !rules.length} onClick={post}>{busy ? 'Posting…' : 'Post role'}</button>
      </div>
    </Sheet>
  );
}

// ---------- Bulk feedback: one reason, personal drafts for everyone remaining ----------
function BulkSheet({ listing, apps, onClose, onDone }) {
  const [reason, setReason] = useState(listing.closed ? 'Position filled' : 'Other candidates were a closer fit');
  const [msgs, setMsgs] = useState(() => Object.fromEntries(apps.map((a) => [a.id, draftFeedback(a.applicant ? { ...a.applicant, match: a.match } : a, listing.title, reason)])));
  const [busy, setBusy] = useState(false);
  function pick(r) { setReason(r); setMsgs(Object.fromEntries(apps.map((a) => [a.id, draftFeedback({ ...a.applicant, match: a.match }, listing.title, r)]))); }
  const ok = apps.every((a) => (msgs[a.id] || '').trim().length >= MIN);
  async function send() {
    setBusy(true);
    for (const a of apps) await api.setApplicationStatus(a.id, { status: 'unsuccessful', feedback: { reasons: [reason], message: msgs[a.id].trim(), next_step: null } });
    toast(`Feedback sent to ${apps.length} applicants`);
    onDone();
  }
  return (
    <Sheet open onClose={onClose} label="Send feedback to all remaining">
      <div className="stack" style={{ maxHeight: '82vh', overflowY: 'auto' }}>
        <h2 className="h3">Feedback to {apps.length} applicants</h2>
        <p className="small muted" style={{ margin: 0 }}>Pick the main reason. We draft a personal message for each person. Edit any of them, then send.</p>
        <div className="toggle-grid">{REASONS.filter((r) => r !== REASONS[0]).map((r) => <button key={r} type="button" className="chip" aria-pressed={reason === r} onClick={() => pick(r)}>{r}</button>)}</div>
        {apps.map((a) => (
          <label key={a.id} className="field"><span>{a.applicant.name}</span>
            <textarea className="input" rows={3} value={msgs[a.id]} onChange={(e) => setMsgs({ ...msgs, [a.id]: e.target.value })} />
          </label>
        ))}
        <button className="btn btn-dark btn-block" disabled={!ok || busy} onClick={send}>{busy ? 'Sending…' : `Send ${apps.length} messages`}</button>
      </div>
    </Sheet>
  );
}

const MEETING = {
  teams: { label: 'Microsoft Teams', short: 'Teams', host: /^https:\/\/teams\.(microsoft|live)\.com\//i, example: 'https://teams.microsoft.com/l/meetup-join/…' },
  meet: { label: 'Google Meet', short: 'Google Meet', host: /^https:\/\/meet\.google\.com\//i, example: 'https://meet.google.com/abc-defg-hij' },
  in_person: { label: 'In person', short: 'In person' },
};

function VerifyOrganisation({ org, onDone }) {
  const [f, setF] = useState({ registration_number: org?.registration_number || '', website: org?.website || 'https://' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const sent = !!org?.registration_number;
  async function send(e) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api.updateOrganisation(f); toast('Sent. A Match Made reviewer will check it, usually the same day.'); onDone(); }
    catch (e2) { setErr(e2); } finally { setBusy(false); }
  }
  return (
    <section className="card stack" style={{ background: 'var(--check-bg)', boxShadow: 'none' }} aria-labelledby="verify-h">
      <h2 id="verify-h" className="h3" style={{ color: 'var(--check)' }}>Verify your organisation</h2>
      <p className="small" style={{ margin: 0 }}>
        To keep young people safe from fake adverts, your listings wait for a Match Made reviewer until we've checked your
        company registration on CIPC, your website, and that your email belongs to your organisation.
        {sent && <b> We've received your details and are checking them.</b>}
      </p>
      <form className="row wrap" style={{ gap: 8, alignItems: 'flex-end' }} onSubmit={send}>
        <label className="field" style={{ flex: '1 1 200px' }}><span>CIPC registration number</span>
          <input className="input" placeholder="2019/123456/07" value={f.registration_number} onChange={(e) => setF({ ...f, registration_number: e.target.value.trim() })} pattern="\d{4}/\d{6}/\d{2}" required />
        </label>
        <label className="field" style={{ flex: '1 1 220px' }}><span>Website</span>
          <input className="input" type="url" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value.trim() })} required />
        </label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : sent ? 'Update details' : 'Send for verification'}</button>
      </form>
      {err && <ErrorBox error={err} />}
    </section>
  );
}

function VideoSheet({ a, onClose, onInvite }) {
  const [url, setUrl] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let u = null;
    api.getApplicantVideo(a.id).then((b) => { u = URL.createObjectURL(b); setUrl(u); }).catch(setErr);
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [a.id]);
  return (
    <Sheet open onClose={onClose} label={`${a.applicant.name}'s introduction`}>
      <div className="stack">
        <h2 className="h3">{a.applicant.name} introduces themselves</h2>
        {!url && !err && <div className="iv-frame" style={{ display: 'grid', placeItems: 'center' }}><span className="small muted">Loading video…</span></div>}
        {url && <video src={url} controls autoPlay playsInline className="iv-frame" />}
        {err && <ErrorBox error={err} />}
        <p className="tiny muted" style={{ margin: 0 }}>Shared with you because {a.applicant.name} applied to your listing. Please don't download or forward it.</p>
        {!a.feedback && a.status !== 'interview' && <button className="btn btn-primary btn-block" onClick={onInvite}><Ic.Cal size={16} />Invite to an interview</button>}
      </div>
    </Sheet>
  );
}

function InterviewSheet({ a, listing, onClose, onDone }) {
  const [f, setF] = useState({ date: '', time: '10:00', duration: 30, mode: 'teams', link: '', place: 'Khanyisa Skills Institute, Braamfontein', notes: '' });
  const [err, setErr] = useState(null);
  const online = f.mode !== 'in_person';
  const m = MEETING[f.mode];
  const linkOk = !online || m.host.test(f.link.trim());
  const ok = f.date && f.time && (online ? linkOk : f.place.trim().length > 3);
  const title = `Interview: ${listing?.title || 'Match Made role'} (${a.applicant.name})`;

  // Opens the recruiter's own Teams / Meet in a new tab to create the meeting; they paste the link back here.
  function createMeeting() {
    if (f.mode === 'teams') {
      const start = f.date ? new Date(`${f.date}T${f.time}:00`) : null;
      const q = new URLSearchParams({ subject: title });
      if (start) { q.set('startTime', start.toISOString()); q.set('endTime', new Date(start.getTime() + f.duration * 60000).toISOString()); }
      window.open(`https://teams.microsoft.com/l/meeting/new?${q}`, '_blank', 'noopener');
    } else {
      window.open('https://meet.google.com/new', '_blank', 'noopener');
    }
  }
  async function go() {
    const interview = { date: f.date, time: f.time, duration: f.duration, mode: f.mode, notes: f.notes.trim(),
      link: online ? f.link.trim() : '', place: online ? m.label : f.place.trim() };
    try { await api.setApplicationStatus(a.id, { status: 'interview', interview }); toast(`Invite sent. It's in ${a.applicant.name}'s calendar.`); onDone(); }
    catch (e) { setErr(e); }
  }
  return (
    <Sheet open onClose={onClose} label="Invite to interview">
      <div className="stack">
        <h2 className="h3">Invite {a.applicant.name} to an interview</h2>
        <div className="row" style={{ gap: 10 }}>
          <label className="field grow"><span>Date</span><input className="input" type="date" min={new Date().toISOString().slice(0, 10)} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="field" style={{ width: 120 }}><span>Time</span><input className="input" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
          <label className="field" style={{ width: 110 }}><span>Length</span>
            <select className="input" value={f.duration} onChange={(e) => setF({ ...f, duration: Number(e.target.value) })}>{[15, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n} min</option>)}</select>
          </label>
        </div>
        <div className="field"><span>How</span>
          <div className="row wrap" role="radiogroup" aria-label="Interview type" style={{ gap: 8 }}>
            {Object.entries(MEETING).map(([k, v]) => (
              <button key={k} type="button" role="radio" aria-checked={f.mode === k} className="chip" aria-pressed={f.mode === k} onClick={() => setF({ ...f, mode: k })}>
                {k === 'in_person' ? <Ic.Pin size={16} /> : <Ic.Cal size={16} />} {v.label}
              </button>
            ))}
          </div>
        </div>
        {online ? (
          <>
            <button type="button" className="btn btn-ghost" onClick={createMeeting}>
              {f.mode === 'teams' ? 'Create the meeting in Teams' : 'Create a Google Meet link'} ↗
            </button>
            <label className="field"><span>Meeting link</span>
              <input className="input" inputMode="url" placeholder={m.example} value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} />
            </label>
            {f.link && !linkOk && <p className="tiny" style={{ margin: 0, color: 'var(--no)' }}>That doesn't look like a {m.label} link. Copy it from the meeting you created.</p>}
          </>
        ) : (
          <label className="field"><span>Address</span><input className="input" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} /></label>
        )}
        <label className="field"><span>Note for the applicant (optional)</span>
          <input className="input" placeholder={online ? 'e.g. Join 5 minutes early, camera on if you can' : 'e.g. Bring your certified ID; ask for Lerato at reception'} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        </label>
        <p className="tiny muted" style={{ margin: 0 }}>Added to the applicant's Match Made calendar with a reminder, so fewer no-shows.</p>
        {err && <ErrorBox error={err} />}
        <button className="btn btn-primary btn-block" disabled={!ok} onClick={go}>Send invite</button>
      </div>
    </Sheet>
  );
}

function FeedbackSheet({ mode, a, listing, courses, onClose, onDone }) {
  const offer = mode === 'successful';
  const [reasons, setReasons] = useState(offer ? ['Offer made'] : []);
  const [rules, setRules] = useState([]);
  const [message, setMessage] = useState(offer ? `Congratulations, ${a.applicant.name.split(' ')[0]}! We'd like to offer you the ${listing.title}. Please reply to confirm, and bring your certified ID to your first day.` : '');
  const [drafted, setDrafted] = useState(offer);
  const [next, setNext] = useState('');
  const [err, setErr] = useState(null);
  const unmet = reasons.includes(REASONS[0]);
  const ok = message.trim().length >= MIN && reasons.length > 0 && (!unmet || rules.length > 0);

  function tog(r) {
    const list = reasons.includes(r) ? reasons.filter((x) => x !== r) : [...reasons, r];
    setReasons(list);
    // Draft the message from the first reason, unless the recruiter already edited it.
    if ((!message || drafted) && list.length) { setMessage(draftFeedback({ ...a.applicant, match: a.match }, listing.title, list[0])); setDrafted(true); }
  }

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
        <p className="small muted" style={{ margin: 0 }}>{offer ? 'Edit the message if you like, then send.' : 'Pick a reason and we draft the message. Edit it so it is specific and kind — the applicant sees exactly this.'}</p>
        {!offer && (
          <div className="toggle-grid">{REASONS.map((r) => <button key={r} type="button" className="chip" aria-pressed={reasons.includes(r)} onClick={() => tog(r)}>{r}</button>)}</div>
        )}
        {unmet && (
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Which requirement?</legend>
            <div className="toggle-grid">{listing.rules.map((r) => { const l = ruleLabel(r); return <button key={r.id} type="button" className="chip" aria-pressed={rules.includes(l)} onClick={() => setRules(rules.includes(l) ? rules.filter((x) => x !== l) : [...rules, l])}>{l}</button>; })}</div>
          </fieldset>
        )}
        <label className="field"><span>Message</span>
          <textarea className="input" rows={5} value={message} onChange={(e) => { setMessage(e.target.value); setDrafted(false); }} placeholder="Pick a reason above to get a draft." />
          <small style={{ color: message.trim().length >= MIN ? 'var(--yes)' : undefined }}>{message.trim().length} characters (minimum {MIN}){drafted ? ' · drafted for you' : ''}</small>
        </label>
        {!offer && (
          <label className="field"><span>Suggest a course (optional)</span>
            <select className="select" value={next} onChange={(e) => setNext(e.target.value)}>
              <option value="">No suggestion</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.provider}</option>)}
            </select>
          </label>
        )}
        {err && <ErrorBox error={err} />}
        <button className={`btn btn-block ${offer ? 'btn-primary' : 'btn-dark'}`} disabled={!ok} onClick={go}>{offer ? 'Send offer' : 'Send feedback'}</button>
      </div>
    </Sheet>
  );
}
