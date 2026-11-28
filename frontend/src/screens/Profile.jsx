import { useMemo, useState } from 'react';
import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { navigate } from '../router.jsx';
import { AREAS, FIELDS, GOALS, INTERESTS, PROVINCES, QUALIFICATIONS, SKILLS, STATUSES } from '../api/reference.js';
import { ErrorBox, TopBack, toast } from '../components/UI.jsx';
import IntroVideo from '../components/IntroVideo.jsx';
import { PhotoPicker } from '../components/Photo.jsx';

const EMPTY = { name: '', nqf_level: '', qualification_title: '', field_of_study_code: '', average_pct: '', province_code: '', area_code: '', birth_year: '', employment_status: '', skill_codes: [], interests: [], goals: [], experience_years: 0, experience_field_code: '' };

export default function Profile({ editing }) {
  const { profile, setProfile } = useApp();
  const [f, setF] = useState(() => ({ ...EMPTY, ...(profile || {}) }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (k, code) => { const cur = f[k] || []; setF({ ...f, [k]: cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code] }); };

  const areas = useMemo(() => AREAS.filter((a) => a.province === f.province_code), [f.province_code]);
  const year = new Date().getFullYear();
  const required = ['nqf_level', 'field_of_study_code', 'province_code', 'birth_year', 'employment_status'];
  const done = required.filter((k) => f[k] !== '' && f[k] != null).length;
  const pct = Math.round((done / required.length) * 100);
  const leafFields = FIELDS.filter((x) => x.parent);

  async function save(e) {
    e.preventDefault();
    setErr(null);
    const by = Number(f.birth_year);
    if (by && (year - by < 15 || year - by > 40)) return setErr(new Error('Please check your birth year.'));
    const avg = f.average_pct === '' ? null : Number(f.average_pct);
    if (avg != null && (avg < 0 || avg > 100)) return setErr(new Error('Average must be between 0 and 100.'));
    setBusy(true);
    try {
      const saved = await api.putProfile({ ...f, nqf_level: Number(f.nqf_level), birth_year: by, average_pct: avg, experience_years: Number(f.experience_years || 0), experience_field_code: f.experience_years ? f.experience_field_code || null : null });
      setProfile(saved);
      toast(editing ? 'Profile updated — matches refreshed' : 'Profile saved');
      navigate('/home');
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  }

  return (
    <div className="page no-nav">
      {profile ? <TopBack title="Edit profile" /> : <span className="tag">Step 3 of 3</span>}
      {!profile && <h1 className="display" style={{ fontSize: 30, margin: '12px 0 6px' }}>Tell us about <em>you</em></h1>}
      <p className="muted small">About 3 minutes. Everything here is used only to check rules in adverts.</p>
      <div className="progress" style={{ margin: '8px 0 18px' }} aria-label={`${pct}% complete`}><i style={{ width: pct + '%' }} /></div>

      <form className="stack-lg" onSubmit={save}>
        <PhotoPicker name={f.name} />

        <label className="field"><span>First name (optional)</span>
          <input className="input" value={f.name} onChange={set('name')} autoComplete="given-name" />
        </label>

        <label className="field"><span>Highest qualification</span>
          <select className="select" required value={f.nqf_level} onChange={set('nqf_level')}>
            <option value="">Choose…</option>
            {QUALIFICATIONS.map((q) => <option key={q.nqf} value={q.nqf}>{q.name} (NQF {q.nqf})</option>)}
          </select>
          <small>Not finished yet? Choose the highest one you have completed.</small>
        </label>

        <label className="field"><span>Name of qualification (optional)</span>
          <input className="input" placeholder="e.g. BSc Computer Science" value={f.qualification_title} onChange={set('qualification_title')} />
        </label>

        <label className="field"><span>Field of study</span>
          <select className="select" required value={f.field_of_study_code} onChange={set('field_of_study_code')}>
            <option value="">Choose…</option>
            {FIELDS.filter((x) => !x.parent).map((top) => (
              <optgroup key={top.code} label={top.name}>
                {leafFields.filter((x) => x.parent === top.code || FIELDS.find((p) => p.code === x.parent)?.parent === top.code).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>

        <label className="field"><span>Academic average (%)</span>
          <input className="input" type="number" inputMode="numeric" min="0" max="100" placeholder="e.g. 68" value={f.average_pct ?? ''} onChange={set('average_pct')} />
          <small>From your latest transcript. Leave blank if you don't know; some listings will show "Check needed".</small>
        </label>

        <div className="row" style={{ gap: 12 }}>
          <label className="field grow"><span>Province</span>
            <select className="select" required value={f.province_code} onChange={(e) => setF({ ...f, province_code: e.target.value, area_code: '' })}>
              <option value="">Choose…</option>
              {PROVINCES.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
          </label>
          <label className="field grow"><span>Area</span>
            <select className="select" value={f.area_code} onChange={set('area_code')} disabled={!f.province_code}>
              <option value="">{f.province_code ? 'Choose…' : 'Province first'}</option>
              {areas.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
            </select>
          </label>
        </div>

        <label className="field"><span>Birth year</span>
          <input className="input" type="number" inputMode="numeric" min={year - 40} max={year - 15} required placeholder={String(year - 22)} value={f.birth_year} onChange={set('birth_year')} />
          <small>We use your birth year instead of your ID number.</small>
        </label>

        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Right now I am…</legend>
          <div className="toggle-grid">
            {STATUSES.map((s) => (
              <button type="button" key={s.code} className="chip" aria-pressed={f.employment_status === s.code} onClick={() => setF({ ...f, employment_status: s.code })}>{s.name}</button>
            ))}
          </div>
        </fieldset>

        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <label className="field grow"><span>Work experience</span>
            <select className="select" value={f.experience_years ?? 0} onChange={(e) => setF({ ...f, experience_years: Number(e.target.value) })}>
              <option value={0}>None yet</option>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n === 6 ? '6+ years' : `${n} ${n === 1 ? 'year' : 'years'}`}</option>)}
            </select>
            <small>Internships, learnerships and part-time work count.</small>
          </label>
          <label className="field grow"><span>In which field?</span>
            <select className="select" value={f.experience_field_code || ''} onChange={set('experience_field_code')} disabled={!f.experience_years}>
              <option value="">{f.experience_years ? 'Choose…' : '—'}</option>
              {FIELDS.filter((x) => x.parent).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
            </select>
          </label>
        </div>

        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Skills &amp; certificates I already have</legend>
          <div className="toggle-grid">
            {SKILLS.map((s) => (
              <button type="button" key={s.code} className="chip" aria-pressed={f.skill_codes.includes(s.code)} onClick={() => toggle('skill_codes', s.code)}>{s.name}</button>
            ))}
          </div>
          <small>This lets us show which short course would open the most new doors for you.</small>
        </fieldset>

        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>What do you want to become?</legend>
          <div className="toggle-grid">
            {GOALS.map((g) => (
              <button type="button" key={g.code} className="chip" aria-pressed={(f.goals || []).includes(g.code)} onClick={() => toggle('goals', g.code)}>{g.name}</button>
            ))}
          </div>
          <small>We'll plan what to study to unlock the opportunities for these goals (see My path).</small>
        </fieldset>

        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>I'm interested in</legend>
          <div className="toggle-grid">
            {INTERESTS.map((s) => (
              <button type="button" key={s.code} className="chip" aria-pressed={f.interests.includes(s.code)} onClick={() => toggle('interests', s.code)}>{s.name}</button>
            ))}
          </div>
        </fieldset>

        <IntroVideo />

        {err && <ErrorBox error={err} />}
        <button className="btn btn-primary btn-block" disabled={busy || done < required.length}>{busy ? 'Saving…' : profile ? 'Save changes' : 'Show my matches'}</button>
      </form>
    </div>
  );
}
