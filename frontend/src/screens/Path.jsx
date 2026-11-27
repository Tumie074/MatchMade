import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { GOALS, goalName, skillName, fieldName, typeName } from '../api/reference.js';
import { Link } from '../router.jsx';
import { closesText, ErrorBox, fmtDate, Loading, toast, useAsync } from '../components/UI.jsx';
import { DoorMap } from '../components/Geo.jsx';
import * as Ic from '../components/Icons.jsx';

// "I want to become X" -> what to study, in order, to unlock the opportunities for X.
export default function Path() {
  const { profile, setProfile } = useApp();
  const q = useAsync(() => api.getPath(), [profile]);

  async function toggleGoal(code) {
    const goals = (profile.goals || []).includes(code) ? profile.goals.filter((g) => g !== code) : [...(profile.goals || []), code];
    setProfile(await api.putProfile({ ...profile, goals }));
  }

  return (
    <div className="page stack-lg">
      <div>
        <h1 className="display" style={{ fontSize: 30 }}>My <em>path</em></h1>
        <p className="muted small">Tell us what you want to become. We check every opportunity for it and plan what to study, in order, to unlock them.</p>
      </div>

      <section className="stack" aria-label="Your goals">
        <b className="small">I want to become…</b>
        <div className="toggle-grid">
          {GOALS.map((g) => (
            <button key={g.code} className="chip" aria-pressed={(profile.goals || []).includes(g.code)} onClick={() => toggleGoal(g.code)}>{g.name}</button>
          ))}
        </div>
      </section>

      {q.loading && !q.data && <Loading />}
      {q.error && <ErrorBox error={q.error} />}
      {q.data && q.data.paths.length === 0 && <div className="card empty">Choose at least one goal above to see your path.</div>}
      {q.data?.paths.map((p) => <GoalPath key={p.goal} p={p} reload={q.reload} />)}
      <p className="tiny muted center">Courses and qualifications here are demo examples. Partners such as NEMISA, TVET colleges and universities can list their real programmes.</p>
    </div>
  );
}

function GoalPath({ p, reload }) {
  const { setProfile } = useApp();
  const more = p.after - p.open.length;

  async function finished(item) {
    setProfile(await api.completeCertificate(item.id));
    toast(`${item.name} added to your skills. Matches updated.`);
  }
  async function likeProgramme(s) {
    if (s.liked) { await api.unlike('programme', s.item.id); toast('Removed from your calendar'); }
    else { await api.like('programme', s.item.id); toast('Apply-by date added to your calendar'); }
    reload();
  }

  return (
    <section className="stack" aria-label={goalName(p.goal)}>
      <div className="card-hero" style={{ background: 'var(--forest)' }}>
        <div className="small" style={{ color: 'var(--mint)' }}>Goal</div>
        <h2 style={{ fontSize: 24, fontWeight: 800, margin: '4px 0 10px' }}>{goalName(p.goal)}</h2>
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="tag" style={{ background: 'var(--mint)', color: 'var(--forest)' }}>Open to you now: {p.open.length} of {p.total}</span>
          {p.steps.length > 0 && <span className="tag" style={{ background: 'rgba(255,255,255,.16)', color: '#fff' }}>{p.steps.length} {p.steps.length === 1 ? 'step' : 'steps'} unlock {more} more</span>}
        </div>
      </div>

      {p.open.length > 0 && (
        <div className="card">
          <b className="small">You can apply now</b>
          <ul className="list-plain" style={{ marginTop: 6 }}>
            {p.open.map((o) => (
              <li key={o.id} className="doc-row"><span className="tag tag-yes"><Ic.Check size={13} /></span>
                <Link to={`/opp/${o.id}`} className="grow small" style={{ color: 'inherit' }}><b>{o.title}</b> · {o.org}<div className="tiny muted">{typeName(o.type)} · {closesText(o.closes_on)}</div></Link></li>
            ))}
          </ul>
        </div>
      )}

      {p.steps.map((s, i) => {
        const it = s.item;
        const cert = it.kind === 'certificate';
        return (
          <article key={it.id} className="card stack">
            <div className="row between">
              <span className="tag tag-dark">Step {i + 1} · {cert ? 'Short course' : `Qualification · NQF ${it.nqf}`}</span>
              <span className={`tag ${it.cost_zar === 0 ? 'tag-yes' : ''}`}>{it.cost_zar === 0 ? (it.funding || 'Free') : `R${it.cost_zar.toLocaleString('en-ZA')}`}</span>
            </div>
            <h3 className="match-title" style={{ margin: 0 }}>{it.name}</h3>
            <div className="small muted">{it.provider} · {cert ? `${it.duration_hours} hours` : it.duration}{it.teaches?.length ? ` · teaches ${it.teaches.map(skillName).join(', ')}` : ''}{!cert ? ` · ${fieldName(it.field)}` : ''}</div>
            {cert && s.opens.length > 0 && (
              <div style={{ background: 'var(--cream)', borderRadius: 18, padding: 10 }}>
                <DoorMap cert={it.name} skills={it.teaches.map(skillName)} opens={s.opens} />
              </div>
            )}
            {s.opens.length > 0 ? (
              <ul className="list-plain stack">
                {s.opens.map((o, n) => (
                  <li key={o.id}><Link to={`/opp/${o.id}`} className="row small" style={{ color: 'inherit' }}><span className="tag" style={{ minWidth: 26, justifyContent: 'center' }}>{n + 1}</span><span>Opens <b>{o.title}</b> · {o.org}</span></Link></li>
                ))}
              </ul>
            ) : (
              <div className="miss">Gets you closer: meets {s.fixes} more {s.fixes === 1 ? 'requirement' : 'requirements'}. Combine with the next step.</div>
            )}
            {!cert && <div className="small"><Ic.Cal size={16} style={{ verticalAlign: -3 }} /> Applications close <b>{fmtDate(it.apply_by)}</b> ({closesText(it.apply_by).replace(/^Closes/, 'closes').replace(/^closes /, '')})</div>}
            <div className="row wrap">
              <a className="btn btn-primary btn-sm grow" href={it.url} target="_blank" rel="noopener noreferrer">{cert ? 'Start course' : 'View programme'} <Ic.Out size={16} /></a>
              {cert ? <button className="btn btn-ghost btn-sm" onClick={() => finished(it)}>I've finished it</button>
                : <button className="btn btn-ghost btn-sm" onClick={() => likeProgramme(s)} aria-pressed={s.liked}>{s.liked ? <Ic.HeartFill size={16} style={{ color: 'var(--brand)' }} /> : <Ic.Heart size={16} />}{s.liked ? 'In calendar' : 'Add to calendar'}</button>}
            </div>
          </article>
        );
      })}

      {p.experience_builders?.length > 0 && (
        <div className="card stack" style={{ background: 'var(--brand-50)', boxShadow: 'none' }}>
          <b className="small"><Ic.Brief size={16} style={{ verticalAlign: -3 }} /> Some {goalName(p.goal).toLowerCase()} roles need work experience</b>
          <p className="small muted" style={{ margin: 0 }}>Junior and intermediate roles ask for 1–5 years. These open-to-you internships and learnerships count as experience:</p>
          {p.experience_builders.map((o) => <Link key={o.id} to={`/opp/${o.id}`} className="row small" style={{ color: 'inherit' }}><Ic.Arrow size={16} /><span><b>{o.title}</b> · {o.org} · {o.duration}</span></Link>)}
        </div>
      )}

      {p.unreachable.length > 0 && (
        <details className="card">
          <summary className="small" style={{ cursor: 'pointer' }}><b>Out of reach for now ({p.unreachable.length})</b> — a course can't change these rules</summary>
          <ul className="list-plain" style={{ marginTop: 8 }}>
            {p.unreachable.map((u) => (
              <li key={u.id} className="doc-row" style={{ alignItems: 'flex-start' }}>
                <div className="grow small"><Link to={`/opp/${u.id}`} style={{ color: 'inherit' }}><b>{u.title}</b></Link> · {u.org}
                  <div className="tiny muted">{u.reasons.join(' · ')}</div></div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
