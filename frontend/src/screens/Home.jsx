import { useT } from '../i18n.jsx';
import { useMemo, useState } from 'react';
import { api } from '../api/index.js';
import { useApp } from '../App.jsx';
import { Link } from '../router.jsx';
import { areaName, fieldName, provinceName, typeName, INTERESTS, LEVELS, levelName } from '../api/reference.js';
import { closesText, daysUntil, DataMeter, ErrorBox, Loading, Ring, toast, useAsync } from '../components/UI.jsx';
import { OrgLogo, GeoCorner } from '../components/Geo.jsx';
import * as Ic from '../components/Icons.jsx';

const TABS = [
  ['yes', 'Qualified'],
  ['near', '1 rule away'],
  ['check', 'Check'],
];

export default function Home({ savedOnly }) {
  const t = useT();
  const { profile } = useApp();
  const matches = useAsync(() => api.getMatches(), []);
  const unlock = useAsync(() => (savedOnly ? Promise.resolve([]) : api.getUnlock()), [savedOnly]);
  const [tab, setTab] = useState('yes');
  const [type, setType] = useState('all');
  const [level, setLevel] = useState('all');

  const all = matches.data || [];
  const groups = useMemo(() => ({
    yes: all.filter((m) => m.result === 'yes'),
    near: all.filter((m) => m.near_miss),
    check: all.filter((m) => m.result === 'check_needed'),
    saved: all.filter((m) => m.saved),
  }), [all]);

  const list = (savedOnly ? groups.saved : groups[tab]).filter((m) => (type === 'all' || m.opportunity.type === type) && (level === 'all' || m.opportunity.level === level));
  const urgent = groups.yes.filter((m) => daysUntil(m.opportunity.closes_on) <= 3);
  const lowReady = groups.yes.filter((m) => m.readiness_pct < 100).sort((a, b) => daysUntil(a.opportunity.closes_on) - daysUntil(b.opportunity.closes_on))[0];
  const expired = lowReady?.checklist.find((c) => c.status === 'expired');
  const topUnlock = unlock.data?.[0];

  const where = profile.area_code ? `${areaName(profile.area_code)}, ${provinceName(profile.province_code)}` : provinceName(profile.province_code);
  const initials = (profile.name || 'You').slice(0, 1).toUpperCase();

  return (
    <div className="page stack-lg">
      <header className="topbar" style={{ marginBottom: 0 }}>
        <span className="avatar" aria-hidden="true">{initials}</span>
        <div className="grow">
          <div className="small muted">{savedOnly ? t('home.saved') : `${t('home.hello')}${profile.name ? ', ' + profile.name : ''}`}</div>
          <div className="row small" style={{ gap: 4 }}><Ic.Pin size={16} /><b>{where}</b></div>
        </div>
        <Link to="/settings" className="icon-btn" aria-label="Reminders and settings"><Ic.Bell /></Link>
      </header>

      {matches.loading && <Loading />}
      {matches.error && <ErrorBox error={matches.error} />}

      <div className="home-top">
      {!matches.loading && !savedOnly && (
        <section className="card-hero" aria-label="Your door status">
          <GeoCorner size={110} style={{ position: 'absolute', right: -26, top: -26, opacity: 0.9 }} />
          <div className="small muted" style={{ maxWidth: '75%' }}>
            {[profile.qualification_title || fieldName(profile.field_of_study_code), profile.average_pct != null && profile.average_pct !== '' ? `${profile.average_pct}% avg` : null, provinceName(profile.province_code)].filter(Boolean).join(' · ')}
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 800, margin: '10px 0 6px', letterSpacing: '-.02em' }}>
            {groups.yes.length === 1 ? t('home.qualify1') : t('home.qualifyN', { n: groups.yes.length })}
          </h1>
          <div className="row wrap" style={{ gap: 8 }}>
            {urgent.length > 0 && <span className="tag" style={{ background: '#fff', color: 'var(--brand-700)' }}><Ic.Clock size={14} />{urgent.length} {closesText(urgent[0].opportunity.closes_on).replace(/^C/, 'c')}</span>}
            {groups.near.length > 0 && <span className="tag" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}>{t('home.oneAway', { n: groups.near.length })}</span>}
          </div>
        </section>
      )}

      {!matches.loading && !savedOnly && (lowReady || topUnlock) && (
        <section className="stack" aria-label="Actions">
          {lowReady && (
            <Link to={`/opp/${lowReady.opportunity_id}`} className="card row" style={{ textDecoration: 'none', color: 'inherit' }}>
              <Ring pct={lowReady.readiness_pct} />
              <div className="grow">
                <b>You're {lowReady.readiness_pct}% ready for {lowReady.opportunity.title}</b>
                <div className="small muted">{expired ? `Your ${expired.type === 'certified_id' ? 'certified ID copy' : 'certified copy'} is older than ${Math.round(expired.max_age_days / 30)} months.` : 'A document is missing.'}</div>
              </div>
              <Ic.Arrow />
            </Link>
          )}
          {topUnlock && (
            <Link to="/path" className="card row" style={{ textDecoration: 'none', background: 'var(--forest)', color: '#fff' }}>
              <span className="doc-ico" style={{ background: 'var(--mint)', color: 'var(--forest)' }}><Ic.Key /></span>
              <div className="grow">
                <b>{topUnlock.certificate.is_free ? 'Free: ' : ''}{topUnlock.certificate.name}</b>
                <div className="small" style={{ color: 'var(--mint)' }}>Opens {topUnlock.doors_opened} new {topUnlock.doors_opened === 1 ? 'door' : 'doors'} · {topUnlock.certificate.duration_hours} hours</div>
              </div>
              <Ic.Arrow />
            </Link>
          )}
        </section>
      )}
      </div>

      {!matches.loading && (
        <section className="stack" aria-label="Opportunities">
          {!savedOnly && (
            <div className="tabs" role="tablist">
              {TABS.map(([k, label]) => (
                <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                  {label}<span className="count">{groups[k].length}</span>
                </button>
              ))}
            </div>
          )}
          <div className="chips" role="group" aria-label="Filter by type">
            {[['all', 'All'], ...INTERESTS.map((i) => [i.code, i.name])].map(([k, l]) => (
              <button key={k} className="chip" aria-pressed={type === k} onClick={() => setType(k)}>{l}</button>
            ))}
          </div>
          <div className="chips" role="group" aria-label="Filter by role level">
            {[['all', 'Any level'], ...LEVELS.map((l) => [l.code, `${l.name} · ${l.hint}`])].map(([k, l]) => (
              <button key={k} className="chip" aria-pressed={level === k} onClick={() => setLevel(k)}>{l}</button>
            ))}
          </div>
          {!savedOnly && tab === 'near' && <p className="small muted" style={{ margin: 0 }}>You meet every rule except one. Many of these can be unlocked with a short course.</p>}
          {!savedOnly && tab === 'check' && <p className="small muted" style={{ margin: 0 }}>We couldn't decide one rule from your profile. Open the listing to see which one.</p>}
          {list.length === 0 && <div className="empty">{savedOnly ? 'Nothing liked yet. Tap the heart on any opportunity.' : 'Nothing here yet.'}</div>}
          <div className="match-grid">
            {list.map((m) => <MatchCard key={m.opportunity_id} m={m} onChange={matches.reload} />)}
          </div>
        </section>
      )}
      <div className="center"><DataMeter /></div>
    </div>
  );
}

export function MatchCard({ m, onChange }) {
  const o = m.opportunity;
  const failed = m.rules_failed[0];
  const unknown = m.rules_unknown[0];
  const hero = m.result === 'yes' && daysUntil(o.closes_on) <= 3;

  async function toggleSave(e) {
    e.preventDefault();
    if (m.saved) { await api.unsave(o.id); toast('Removed from your calendar'); }
    else { await api.save(o.id); toast('Liked — closing date and reminders added to your calendar'); }
    onChange?.();
  }

  return (
    <article className={hero ? 'card-hero' : 'card'}>
      <Link to={`/opp/${o.id}`} className="match" aria-label={`${o.title} at ${o.org.name}`}>
        <div className="org">
          <OrgLogo name={o.org.name} onBrand={hero} />
          <div className="grow">
            <div className="small" style={{ fontWeight: 650 }}>{o.org.name}</div>
            <div className={`tiny ${hero ? '' : 'muted'}`} style={hero ? { opacity: 0.8 } : {}}>{typeName(o.type)} · {levelName(o.level)} · {o.stipend}</div>
          </div>
          {m.result === 'yes' && <Ring pct={m.readiness_pct} light={hero} />}
        </div>
        <h2 className="match-title">{o.title}</h2>
        <div className="row wrap" style={{ gap: 6 }}>
          {o.source?.trusted && <span className={`tag ${hero ? '' : 'tag-verified'}`} style={hero ? { background: 'rgba(255,255,255,.18)', color: '#fff' } : {}}><Ic.Shield size={14} />Verified portal</span>}
          <span className="tag" style={hero ? { background: '#fff', color: 'var(--brand-700)' } : {}}><Ic.Clock size={14} />{closesText(o.closes_on)}</span>
          {m.changed_since_saved && <span className="tag changed">Changed</span>}
          {m.applied && <span className="tag tag-dark"><Ic.Brief size={14} />Applied</span>}
        </div>
        {m.result === 'yes' && (
          <div className="badges" aria-label="Rules you meet">
            {m.rules_met.slice(0, 4).map((r) => <span key={r.id} className="tag tag-yes" style={hero ? { background: 'rgba(255,255,255,.92)' } : {}}><Ic.Check size={13} />{r.badge}</span>)}
          </div>
        )}
        {m.near_miss && failed && <div className="miss"><b>One rule away:</b> {failed.label}{unknown ? ' · plus 1 to check' : ''}</div>}
        {m.result === 'check_needed' && unknown && <div className="miss"><b>Check needed:</b> {unknown.label}</div>}
      </Link>
      <div className="row" style={{ marginTop: 14 }}>
        <Link to={`/opp/${o.id}`} className={`btn btn-sm grow ${hero ? '' : 'btn-primary'}`} style={hero ? { background: '#fff', color: 'var(--brand-700)' } : {}}>View checklist</Link>
        <button className="icon-btn" onClick={toggleSave} aria-pressed={m.saved} aria-label={m.saved ? 'Unlike and remove from calendar' : 'Like and add to my calendar'}>
          {m.saved ? <Ic.HeartFill style={{ color: 'var(--brand)' }} /> : <Ic.Heart />}
        </button>
      </div>
    </article>
  );
}
