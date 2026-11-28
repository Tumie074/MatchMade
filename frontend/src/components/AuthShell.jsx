import { Link } from '../router.jsx';
import { LogoMark } from './Geo.jsx';
import { useT, LanguagePicker } from '../i18n.jsx';

const KEYS = { '/signup': 'auth.signup', '/login': 'auth.login', '/consent': 'auth.consent', '/profile': 'auth.profile', '/profile-edit': 'auth.edit' };

const CARDS = [
  { a: -8, top: '4%', left: '12%', i: 'LB', c: '#0e1f44', org: 'Lumo Bank (fictional)', t: 'IT Graduate Programme', tag: '89% ready' },
  { a: 6, top: '34%', left: '40%', i: 'CF', c: '#3d84c6', org: 'Free short course', t: 'Cloud Fundamentals', tag: 'Opens 2 doors' },
  { a: -4, top: '64%', left: '8%', i: 'UD', c: '#2f7d32', org: 'Ubuntu Data Academy', t: 'Data Analytics Learnership', tag: 'You qualify' },
];

export default function AuthShell({ path, children }) {
  const t = useT();
  const [step, title, text] = t(KEYS[path] || 'auth.signup');
  return (
    <div className="auth-shell">
      <aside className="auth-side">
        <div className="cloud" style={{ width: 420, height: 180, left: '-20%', top: '30%' }} />
        <div className="cloud" style={{ width: 380, height: 160, right: '-25%', top: '70%', animationDirection: 'reverse' }} />
        <div className="row between" style={{ position: 'relative' }}><Link to="/" className="lp-brand"><LogoMark size={28} />Match Made</Link><LanguagePicker /></div>
        <div style={{ position: 'relative' }}>
          <span className="eyebrow">{step}</span>
          <h2 className="auth-title">{title}</h2>
          <p className="auth-text">{text}</p>
        </div>
        <div className="auth-cards">
          {CARDS.map((c) => (
            <div key={c.t} className="arc-card float" style={{ position: 'absolute', top: c.top, left: c.left, bottom: 'auto', transform: `rotate(${c.a}deg)`, animation: 'bob 6s ease-in-out infinite', animationDelay: `${c.a / 3}s` }}>
              <div className="o"><i style={{ background: c.c }}>{c.i}</i>{c.org}</div>
              <b>{c.t}</b>
              <span className="t">✓ {c.tag}</span>
            </div>
          ))}
        </div>
        <small style={{ position: 'relative', color: 'var(--muted)' }}>{t('auth.small')}</small>
      </aside>
      <div className="auth-main">{children}</div>
    </div>
  );
}
