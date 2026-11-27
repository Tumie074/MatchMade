import { useMemo, useState } from 'react';
import { api } from '../api/index.js';
import { Link } from '../router.jsx';
import { ErrorBox, fmtDate, Loading, toast, useAsync } from '../components/UI.jsx';
import * as Ic from '../components/Icons.jsx';

// Personal calendar: everything you like lands here automatically.
const KIND = {
  closing: { label: 'Closing date', color: 'var(--brand)', bg: 'var(--brand-50)' },
  reminder: { label: 'Reminder', color: '#7a78a8', bg: '#f1f0f8' },
  event: { label: 'Event', color: 'var(--forest)', bg: '#e3f1ed' },
  interview: { label: 'Interview', color: 'var(--plum)', bg: '#f6e6f6' },
  programme: { label: 'Study application', color: '#8a4b00', bg: 'var(--check-bg)' },
  feedback: { label: 'Feedback due', color: 'var(--no)', bg: 'var(--no-bg)' },
};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function toIcs(entries) {
  const esc = (t) => String(t).replace(/[,;\\]/g, (m) => '\\' + m);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Match Made//EN', 'X-WR-CALNAME:Match Made'];
  for (const e of entries) {
    const d = e.date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${e.id}@matchmade`);
    if (e.time) lines.push(`DTSTART:${d}T${e.time.replace(':', '')}00`); else lines.push(`DTSTART;VALUE=DATE:${d}`);
    lines.push(`SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.subtitle || '')}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export default function Calendar() {
  const cal = useAsync(() => api.getCalendar(), []);
  const events = useAsync(() => api.getEvents(), []);
  const now = new Date();
  const [month, setMonth] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const [day, setDay] = useState(iso(now));

  const byDay = useMemo(() => {
    const m = {};
    for (const e of cal.data || []) (m[e.date] ||= []).push(e);
    return m;
  }, [cal.data]);

  if (cal.loading && !cal.data) return <div className="page"><Loading /></div>;
  if (cal.error) return <div className="page"><ErrorBox error={cal.error} /></div>;

  const first = new Date(month);
  const offset = (first.getDay() + 6) % 7; // Monday first
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(offset).fill(null), ...Array.from({ length: daysIn }, (_, i) => iso(new Date(month.getFullYear(), month.getMonth(), i + 1)))];
  const todayIso = iso(now);
  const upcoming = (cal.data || []).filter((e) => e.date >= todayIso);
  const dayList = byDay[day] || [];

  async function toggleEvent(e) {
    if (e.liked) { await api.unlike('event', e.id); toast('Removed from your calendar'); }
    else { await api.like('event', e.id); toast('Added to your calendar'); }
    events.reload(); cal.reload();
  }
  function exportAll() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toIcs(upcoming)], { type: 'text/calendar' }));
    a.download = 'matchmade-calendar.ics';
    a.click();
  }

  return (
    <div className="page stack-lg">
      <div className="row between">
        <h1 className="display" style={{ fontSize: 30 }}>My <em>calendar</em></h1>
      </div>
      <p className="muted small" style={{ marginTop: -8 }}>Like an opportunity, event or course and its dates appear here, with reminders.</p>

      <section className="card" aria-label="Month">
        <div className="row between" style={{ marginBottom: 10 }}>
          <button className="icon-btn" style={{ boxShadow: 'none', background: 'var(--bg)' }} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><Ic.Left /></button>
          <b>{month.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })}</b>
          <button className="icon-btn" style={{ boxShadow: 'none', background: 'var(--bg)' }} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><Ic.Right /></button>
        </div>
        <div className="cal-grid" role="grid">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <div key={i} className="cal-h" aria-hidden="true">{d}</div>)}
          {cells.map((c, i) => c ? (
            <button key={c} className={`cal-d${c === todayIso ? ' today' : ''}${c === day ? ' sel' : ''}${c < todayIso ? ' past' : ''}`} onClick={() => setDay(c)} aria-label={`${fmtDate(c)}${byDay[c] ? `, ${byDay[c].length} items` : ''}`} aria-pressed={c === day}>
              <span>{Number(c.slice(8))}</span>
              <i>{(byDay[c] || []).slice(0, 3).map((e) => <b key={e.id} style={{ background: KIND[e.kind].color }} />)}</i>
            </button>
          ) : <div key={'x' + i} />)}
        </div>
        <div className="row wrap" style={{ gap: 10, marginTop: 10 }}>
          {Object.entries(KIND).map(([k, v]) => <span key={k} className="tiny row" style={{ gap: 4 }}><b style={{ width: 8, height: 8, borderRadius: 9, background: v.color, display: 'inline-block' }} />{v.label}</span>)}
        </div>
      </section>

      <section className="stack" aria-label="Selected day">
        <b className="small">{fmtDate(day)}</b>
        {dayList.length === 0 ? <div className="small muted">Nothing on this day.</div> : dayList.map((e) => <Entry key={e.id} e={e} />)}
      </section>

      <section className="stack" aria-label="Coming up">
        <div className="row between"><h2 className="h3">Coming up</h2><button className="btn btn-sm btn-ghost" onClick={exportAll} disabled={!upcoming.length}><Ic.Out size={16} />Add all to phone (.ics)</button></div>
        {upcoming.length === 0 && <div className="card empty">Tap the heart on any opportunity or event to fill your calendar.</div>}
        {upcoming.slice(0, 12).map((e) => <Entry key={e.id} e={e} showDate />)}
      </section>

      <section className="stack" aria-label="Events for you">
        <h2 className="h3">Events for you</h2>
        {events.data?.map((e) => (
          <article key={e.id} className="card row" style={{ alignItems: 'flex-start' }}>
            <div className="date-chip"><b>{new Date(e.date + 'T00:00:00').getDate()}</b><span>{new Date(e.date + 'T00:00:00').toLocaleDateString('en-ZA', { month: 'short' })}</span></div>
            <div className="grow">
              <b>{e.title}</b>
              <div className="small muted">{e.org} · {e.time} · {e.place}</div>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                {e.for_you && e.goals.length > 0 && <span className="tag">Matches your goals</span>}
                {!e.nearby && <span className="tag tag-check">Not in your province</span>}
              </div>
            </div>
            <button className="icon-btn" onClick={() => toggleEvent(e)} aria-pressed={e.liked} aria-label={e.liked ? `Remove ${e.title} from calendar` : `Like ${e.title} and add to calendar`}>
              {e.liked ? <Ic.HeartFill style={{ color: 'var(--brand)' }} /> : <Ic.Heart />}
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

function Entry({ e, showDate }) {
  const k = KIND[e.kind];
  const body = (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <span className="cal-bar" style={{ background: k.color }} />
      <div className="grow">
        <div className="tiny" style={{ color: k.color, fontWeight: 700 }}>{k.label}{showDate ? ` · ${fmtDate(e.date)}` : ''}{e.time ? ` · ${e.time}` : ''}</div>
        <b className="small">{e.title}</b>
        {e.subtitle && <div className="tiny muted">{e.subtitle}</div>}
      </div>
      {(e.link || e.url) && <Ic.Arrow size={18} />}
    </div>
  );
  const style = { textDecoration: 'none', color: 'inherit', background: k.bg, borderRadius: 16, padding: 12, display: 'block' };
  if (e.link) return <Link to={e.link} style={style}>{body}</Link>;
  if (e.url) return <a href={e.url} target="_blank" rel="noopener noreferrer" style={style}>{body}</a>;
  return <div style={style}>{body}</div>;
}
