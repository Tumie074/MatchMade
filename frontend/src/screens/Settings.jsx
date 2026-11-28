import { useT, LanguagePicker } from '../i18n.jsx';
import { useState } from 'react';
import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { Link } from '../router.jsx';
import { areaName, fieldName, goalName, provinceName, qualName, skillName, statusName } from '../api/reference.js';
import { DataMeter, ErrorBox, Loading, Sheet, toast, useAsync } from '../components/UI.jsx';
import * as Ic from '../components/Icons.jsx';

const CHANNELS = { push: 'Phone notifications', email: 'Email', ics: 'Calendar file (.ics)' };

export default function Settings() {
  const t = useT();
  const { profile, user, refreshSession } = useApp();
  const prefs = useAsync(() => api.getPrefs(), []);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState(null);

  async function update(i, patch) {
    const next = prefs.data.map((p, j) => (j === i ? { ...p, ...patch } : p));
    await api.putPrefs(next); prefs.reload();
  }
  function toggleOffset(i, d) {
    const cur = prefs.data[i].offsets_days;
    update(i, { offsets_days: cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => b - a) });
  }
  async function exportIt() {
    const data = await api.exportData();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'matchmade-my-data.json';
    a.click();
    toast('Your data was downloaded');
  }
  async function del() {
    try { await api.deleteMe(); await refreshSession(); } catch (e) { setErr(e); }
  }

  return (
    <div className="page stack-lg">
      <h1 className="display" style={{ fontSize: 30 }}>Me &amp; <em>privacy</em></h1>

      <section className="card stack" aria-labelledby="p-h">
        <div className="row between"><h2 id="p-h" className="h3">{t('set.profile')}</h2><Link to="/profile" className="btn btn-sm btn-ghost">{t('set.edit')}</Link></div>
        <dl className="small" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 14px', margin: 0 }}>
          <dt className="muted">Qualification</dt><dd style={{ margin: 0 }}>{profile.qualification_title || qualName(profile.nqf_level)} (NQF {profile.nqf_level})</dd>
          <dt className="muted">Field</dt><dd style={{ margin: 0 }}>{fieldName(profile.field_of_study_code)}</dd>
          <dt className="muted">Average</dt><dd style={{ margin: 0 }}>{profile.average_pct ?? '—'}{profile.average_pct != null ? '%' : ''}</dd>
          <dt className="muted">Lives in</dt><dd style={{ margin: 0 }}>{profile.area_code ? areaName(profile.area_code) + ', ' : ''}{provinceName(profile.province_code)}</dd>
          <dt className="muted">Birth year</dt><dd style={{ margin: 0 }}>{profile.birth_year}</dd>
          <dt className="muted">Status</dt><dd style={{ margin: 0 }}>{statusName(profile.employment_status)}</dd>
          <dt className="muted">Experience</dt><dd style={{ margin: 0 }}>{profile.experience_years ? `${profile.experience_years} yrs${profile.experience_field_code ? ' in ' + fieldName(profile.experience_field_code) : ''}` : 'None yet (graduate)'}</dd>
          <dt className="muted">Goals</dt><dd style={{ margin: 0 }}>{(profile.goals || []).map(goalName).join(', ') || '—'}</dd>
          <dt className="muted">Skills</dt><dd style={{ margin: 0 }}>{(profile.skill_codes || []).map(skillName).join(', ') || '—'}</dd>
        </dl>
      </section>

      <Link to="/documents" className="card row" style={{ textDecoration: 'none', color: 'inherit' }}>
        <span className="doc-ico"><Ic.Folder /></span>
        <div className="grow"><b>My documents</b><div className="small muted">CV, certified copies and expiry dates</div></div>
        <Ic.Right />
      </Link>

      <section className="card stack" aria-labelledby="l-h">
        <div className="row between"><h2 id="l-h" className="h3">{t('set.language')}</h2><LanguagePicker /></div>
        <p className="small muted" style={{ margin: 0 }}>{t('set.languageNote')}</p>
      </section>

      <section className="card stack" aria-labelledby="r-h">
        <h2 id="r-h" className="h3 row"><Ic.Bell size={20} />{t('set.reminders')}</h2>
        {prefs.loading && !prefs.data ? <Loading /> : prefs.data.map((p, i) => (
          <div key={p.channel} className="stack" style={{ borderTop: i ? '1px solid var(--line)' : 0, paddingTop: i ? 12 : 0 }}>
            <label className="row between">
              <b className="small">{CHANNELS[p.channel]}</b>
              <input type="checkbox" checked={p.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} style={{ width: 22, height: 22, accentColor: 'var(--brand)' }} />
            </label>
            {p.enabled && (
              <div className="toggle-grid" role="group" aria-label={`${CHANNELS[p.channel]} timing`}>
                {[7, 3, 1].map((d) => <button key={d} className="chip" aria-pressed={p.offsets_days.includes(d)} onClick={() => toggleOffset(i, d)}>{d} {d === 1 ? 'day' : 'days'} before</button>)}
              </div>
            )}
          </div>
        ))}
      </section>

      <section className="card stack" aria-labelledby="pr-h">
        <h2 id="pr-h" className="h3 row"><Ic.Shield size={20} />{t('set.data')}</h2>
        <p className="small muted" style={{ margin: 0 }}>Signed in as {user.email}. We never store your ID number.</p>
        <button className="btn btn-ghost btn-block" onClick={exportIt}>Download my data</button>
        <button className="btn btn-danger btn-block" onClick={() => setConfirm(true)}><Ic.Trash size={18} />Delete my account and documents</button>
        <button className="btn btn-ghost btn-block" onClick={async () => { await api.logout(); refreshSession(); }}>Sign out</button>
        {err && <ErrorBox error={err} />}
      </section>
      <div className="center"><DataMeter /></div>

      <Sheet open={confirm} onClose={() => setConfirm(false)} label="Delete account">
        <div className="stack">
          <h2 className="h3">Delete everything?</h2>
          <p className="small muted" style={{ margin: 0 }}>Your profile, documents, saved items and consent records will be permanently deleted. This cannot be undone.</p>
          <button className="btn btn-danger btn-block" onClick={del}>Yes, delete permanently</button>
          <button className="btn btn-ghost btn-block" onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      </Sheet>
    </div>
  );
}
