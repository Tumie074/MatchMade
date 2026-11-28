import { useT } from '../i18n.jsx';
import { LogoMark } from './Geo.jsx';
import { useEffect, useState } from 'react';
import { Link, useRoute } from '../router.jsx';
import * as Ic from './Icons.jsx';
import { DEMO, api } from '../api/index.js';

export function StatusTag({ status }) {
  const map = { met: ['tag-yes', 'Met'], not_met: ['tag-no', 'Not met'], unknown: ['tag-check', 'Check needed'], yes: ['tag-yes', 'You qualify'], no: ['tag-no', 'Not eligible'], check_needed: ['tag-check', 'Check needed'] };
  const [cls, txt] = map[status] || ['', status];
  const icon = status === 'met' || status === 'yes' ? <Ic.Check size={14} /> : status === 'not_met' || status === 'no' ? <Ic.X size={14} /> : <Ic.Q size={14} />;
  return <span className={`tag ${cls}`}>{icon}{txt}</span>;
}

export function Ring({ pct, label = 'ready', light }) {
  return (
    <span className={`ring${light ? ' light' : ''}`} style={{ '--p': pct }} role="img" aria-label={`${pct}% ${label}`}>
      <b>{pct}%</b>
    </span>
  );
}

export function daysUntil(iso) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const d = new Date(iso + 'T00:00:00');
  return Math.round((d - t) / 86400000);
}
export function closesText(iso) {
  const n = daysUntil(iso);
  if (n < 0) return 'Closed';
  if (n === 0) return 'Closes today';
  if (n === 1) return 'Closes tomorrow';
  if (n <= 6) return `Closes ${new Date(iso + 'T00:00:00').toLocaleDateString('en-ZA', { weekday: 'long' })}`;
  return `Closes in ${n} days`;
}
export const fmtDate = (iso) => new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });

export function TopBack({ title, right }) {
  return (
    <div className="topbar">
      <button className="icon-btn" onClick={() => (history.length > 1 ? history.back() : (location.hash = '#/home'))} aria-label="Go back"><Ic.Back /></button>
      <h1 className="h3 grow center">{title}</h1>
      {right || <span style={{ width: 44 }} />}
    </div>
  );
}

export function BottomNav() {
  const { path } = useRoute();
  const t = useT();
  const items = [
    ['/home', t('nav.home'), Ic.Home],
    ['/calendar', t('nav.calendar'), Ic.Cal],
    ['/path', t('nav.path'), Ic.Route],
    ['/applied', t('nav.applied'), Ic.Brief],
    ['/settings', t('nav.me'), Ic.User],
  ];
  return (
    <nav className="nav" aria-label="Main">
      <Link to="/home" className="nav-brand"><LogoMark size={28} />Match Made</Link>
      {items.map(([to, label, Icon]) => (
        <Link key={to} to={to} aria-current={path === to || (to === '/settings' && path === '/documents') ? 'page' : undefined}><Icon />{label}</Link>
      ))}
      <SignOutButton className="nav-signout" />
    </nav>
  );
}

// Same action as the recruiter portal's Sign out: end the session and return to the landing page.
export function SignOutButton({ className = 'btn btn-sm btn-ghost' }) {
  const t = useT();
  return (
    <button type="button" className={className} onClick={async () => { await api.logout(); window.google?.accounts?.id?.disableAutoSelect?.(); location.hash = '#/'; location.reload(); }}>
      {className.includes('nav-signout') && <Ic.Logout />}{t('nav.signout')}
    </button>
  );
}

/** NFR-01: show how much data this session has used. */
export function DataMeter() {
  const [kb, setKb] = useState(null);
  useEffect(() => {
    const calc = () => {
      try {
        const ent = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
        const bytes = ent.reduce((s, e) => s + (e.transferSize || e.encodedBodySize || 0), 0);
        setKb(bytes / 1024);
      } catch { setKb(null); }
    };
    calc();
    const t = setInterval(calc, 4000);
    return () => clearInterval(t);
  }, []);
  if (kb == null) return null;
  const txt = kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(2)} MB`;
  return <span className="meter" title="Data used by Match Made in this session"><i />This session: {txt}</span>;
}

export function DemoBanner() {
  if (!DEMO) return null;
  return <div className="banner-demo"><b>Demo mode</b> · fictional organisations modelled on real South African adverts</div>;
}

export function OfflineBanner() {
  const [off, setOff] = useState(typeof navigator !== 'undefined' && !navigator.onLine);
  useEffect(() => {
    const on = () => setOff(false), offf = () => setOff(true);
    addEventListener('online', on); addEventListener('offline', offf);
    return () => { removeEventListener('online', on); removeEventListener('offline', offf); };
  }, []);
  if (!off) return null;
  // Saved items only stay viewable offline in DEMO mode, where the offline helper (service worker) runs.
  return <div className="offline" role="status">{DEMO ? "You're offline — showing your saved opportunities." : "You're offline. Reconnect to load your matches and save changes."}</div>;
}

let toastSet = null;
export function toast(msg) { toastSet?.(msg); }
export function Toaster() {
  const [msg, setMsg] = useState(null);
  toastSet = setMsg;
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), 2600); return () => clearTimeout(t); } }, [msg]);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

export function Sheet({ open, onClose, children, label }) {
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function useAsync(fn, deps = []) {
  const [s, set] = useState({ loading: true, data: null, error: null });
  const run = () => {
    set((x) => ({ ...x, loading: true }));
    return fn().then((data) => set({ loading: false, data, error: null })).catch((error) => set({ loading: false, data: null, error }));
  };
  useEffect(() => { run(); }, deps); // eslint-disable-line
  return { ...s, reload: run };
}

export const Loading = () => <div className="empty" role="status">Loading…</div>;
export const ErrorBox = ({ error }) => <div className="error" role="alert">{error?.message || 'Something went wrong.'}</div>;
